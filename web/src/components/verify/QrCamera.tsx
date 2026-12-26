"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import DetailSheet from "@/components/overview/DetailSheet";
import { smartGuardApi } from "@/lib/api";

export const CAMERA_DENIED = "Trình duyệt chưa cho dùng camera. Hãy cho phép quyền camera hoặc chọn ảnh QR.";
export const CAMERA_MISSING = "Không mở được camera trên thiết bị này. Hãy chọn ảnh QR thay thế.";

type Detect = (video: HTMLVideoElement) => Promise<string | null>;

interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]>;
}

function nativeDetector(): Detect | null {
  const Ctor = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
  if (!Ctor) return null;
  let detector: BarcodeDetectorLike;
  try {
    detector = new Ctor({ formats: ["qr_code"] });
  } catch {
    return null;
  }
  return async (video) => {
    const found = await detector.detect(video);
    const hit = found.find((f) => typeof f.rawValue === "string" && f.rawValue.trim());
    return hit?.rawValue?.trim() ?? null;
  };
}

function serverDetector(): Detect {
  const canvas = document.createElement("canvas");
  return async (video) => {
    if (!video.videoWidth || !video.videoHeight) return null;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (!blob) return null;
    const payload = await smartGuardApi.decodeQrImage(new File([blob], "camera.jpg", { type: "image/jpeg" }));
    return payload && payload.trim() ? payload.trim() : null;
  };
}

interface Props {
  onScan: (payload: string) => void;
  onFail: (message: string) => void;
  nativeEveryMs?: number;
  serverEveryMs?: number;
}

export default function QrCamera({ onScan, onFail, nativeEveryMs = 250, serverEveryMs = 1200 }: Props) {
  const [supported, setSupported] = useState(false);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handlers = useRef({ onScan, onFail });
  handlers.current = { onScan, onFail };

  useEffect(() => {
    setSupported(typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function");
  }, []);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  const close = useCallback(() => {
    stop();
    setOpen(false);
  }, [stop]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const fail = (message: string) => {
      if (!alive) return;
      stop();
      setOpen(false);
      handlers.current.onFail(message);
    };

    (async () => {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch (err) {
        const name = (err as { name?: string } | null)?.name;
        fail(name === "NotAllowedError" || name === "SecurityError" ? CAMERA_DENIED : CAMERA_MISSING);
        return;
      }
      if (!alive) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        fail(CAMERA_MISSING);
        return;
      }
      video.srcObject = stream;
      try {
        await video.play();
      } catch {
        fail(CAMERA_MISSING);
        return;
      }
      if (!alive) return;
      setReady(true);

      const native = nativeDetector();
      const detect = native ?? serverDetector();
      const every = native ? nativeEveryMs : serverEveryMs;
      const tick = async () => {
        if (!alive) return;
        let payload: string | null = null;
        try {
          payload = await detect(video);
        } catch {
          payload = null;
        }
        if (!alive) return;
        if (payload) {
          alive = false;
          stop();
          setOpen(false);
          handlers.current.onScan(payload);
          return;
        }
        timer = setTimeout(tick, every);
      };
      timer = setTimeout(tick, every);
    })();

    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      stop();
    };
  }, [open, stop, nativeEveryMs, serverEveryMs]);

  if (!supported) return null;

  return (
    <>
      <button type="button" className="vf-cam" onClick={() => setOpen(true)}>
        <Camera size={16} aria-hidden="true" />
        Quét bằng camera
      </button>
      <DetailSheet open={open} onClose={close} title="Quét mã QR" subtitle="Đưa mã QR vào giữa khung, hệ thống tự đọc khi rõ nét." className="vf-cam-sheet">
        <div className="vf-cam-view" data-ready={ready ? "" : undefined}>
          <video ref={videoRef} className="vf-cam-video" playsInline muted aria-label="Hình ảnh từ camera" />
          <span className="vf-cam-frame" aria-hidden="true" />
          {!ready && <p className="vf-cam-wait">Đang mở camera…</p>}
        </div>
        <p className="vf-muted" role="status">
          {ready ? "Đang tìm mã QR…" : "Nếu trình duyệt hỏi, hãy cho phép dùng camera."}
        </p>
      </DetailSheet>
    </>
  );
}
