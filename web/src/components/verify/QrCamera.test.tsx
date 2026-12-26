import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({ decodeQrImage: vi.fn() }));
vi.mock("@/lib/api", () => ({ smartGuardApi: { decodeQrImage: h.decodeQrImage } }));

import QrCamera, { CAMERA_DENIED, CAMERA_MISSING } from "./QrCamera";

const g = globalThis as { BarcodeDetector?: unknown };
const originalMedia = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
const proto = HTMLMediaElement.prototype;
const originalPlay = proto.play;
const videoProto = HTMLVideoElement.prototype;
const canvasProto = HTMLCanvasElement.prototype;
const originalGetContext = canvasProto.getContext;
const originalToBlob = canvasProto.toBlob;

const makeStream = () => {
  const track = { stop: vi.fn() };
  return { track, stream: { getTracks: () => [track] } as unknown as MediaStream };
};

const setMedia = (getUserMedia?: (...a: unknown[]) => Promise<MediaStream>) =>
  Object.defineProperty(navigator, "mediaDevices", {
    value: getUserMedia ? { getUserMedia } : undefined,
    configurable: true,
  });

const setVideoSize = (w: number, hgt: number) => {
  Object.defineProperty(videoProto, "videoWidth", { get: () => w, configurable: true });
  Object.defineProperty(videoProto, "videoHeight", { get: () => hgt, configurable: true });
};

const stubDetector = (results: (string | null | Error)[]) => {
  const formats: unknown[] = [];
  const detect = vi.fn(async () => {
    const next = results.length > 1 ? results.shift()! : results[0];
    if (next instanceof Error) throw next;
    return next === null ? [] : [{ rawValue: next }];
  });
  g.BarcodeDetector = class {
    constructor(o: { formats: string[] }) {
      formats.push(o.formats);
    }
    detect = detect;
  };
  return { detect, formats };
};

const renderCam = (over: Partial<Parameters<typeof QrCamera>[0]> = {}) => {
  const onScan = vi.fn();
  const onFail = vi.fn();
  render(<QrCamera onScan={onScan} onFail={onFail} nativeEveryMs={5} serverEveryMs={5} {...over} />);
  return { onScan, onFail };
};

const openCam = async () => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Quét bằng camera" }));
  return user;
};

describe("QrCamera", () => {
  beforeEach(() => {
    proto.play = vi.fn().mockResolvedValue(undefined);
    setVideoSize(640, 480);
  });
  afterEach(() => {
    if (originalMedia) Object.defineProperty(navigator, "mediaDevices", originalMedia);
    else delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    delete g.BarcodeDetector;
    proto.play = originalPlay;
    canvasProto.getContext = originalGetContext;
    canvasProto.toBlob = originalToBlob;
    delete (videoProto as { videoWidth?: number }).videoWidth;
    delete (videoProto as { videoHeight?: number }).videoHeight;
    h.decodeQrImage.mockReset();
  });

  it("trình duyệt không có camera API thì không hiện nút", () => {
    setMedia(undefined);
    renderCam();
    expect(screen.queryByRole("button", { name: "Quét bằng camera" })).toBeNull();
  });

  it("mở camera sau, đọc mã bằng BarcodeDetector rồi tắt camera và trả mã về", async () => {
    const { track, stream } = makeStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    setMedia(getUserMedia);
    const { detect, formats } = stubDetector([null, "  000201010212  "]);
    const { onScan, onFail } = renderCam();
    await openCam();
    expect(screen.getByRole("dialog", { name: "Quét mã QR" })).toBeInTheDocument();
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: "environment" }, audio: false });
    await waitFor(() => expect(onScan).toHaveBeenCalledWith("000201010212"));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(detect).toHaveBeenCalledTimes(2);
    expect(formats).toEqual([["qr_code"]]);
    expect(track.stop).toHaveBeenCalled();
    expect(onFail).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("hiện trạng thái đang mở rồi đang tìm mã khi camera đã chạy", async () => {
    let give!: (s: MediaStream) => void;
    setMedia(() => new Promise<MediaStream>((r) => (give = r)));
    stubDetector([null]);
    renderCam();
    await openCam();
    expect(screen.getByText("Đang mở camera…")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("cho phép dùng camera");
    give(makeStream().stream);
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Đang tìm mã QR…"));
    expect(screen.queryByText("Đang mở camera…")).toBeNull();
  });

  it("bỏ qua kết quả rỗng và lỗi đọc khung hình, quét tiếp tới khi có mã", async () => {
    setMedia(vi.fn().mockResolvedValue(makeStream().stream));
    const { detect } = stubDetector([new Error("blur"), "   ", "QR-OK"]);
    const { onScan } = renderCam();
    await openCam();
    await waitFor(() => expect(onScan).toHaveBeenCalledWith("QR-OK"));
    expect(detect).toHaveBeenCalledTimes(3);
  });

  it("người dùng chặn quyền camera thì báo cách xử lý và đóng khung", async () => {
    setMedia(vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "NotAllowedError" })));
    const { onFail, onScan } = renderCam();
    await openCam();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(CAMERA_DENIED));
    expect(onScan).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("trang không chạy HTTPS (SecurityError) cũng coi là bị chặn quyền", async () => {
    setMedia(vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "SecurityError" })));
    const { onFail } = renderCam();
    await openCam();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(CAMERA_DENIED));
  });

  it("máy không có camera thì gợi ý chọn ảnh", async () => {
    setMedia(vi.fn().mockRejectedValue(Object.assign(new Error("x"), { name: "NotFoundError" })));
    const { onFail } = renderCam();
    await openCam();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(CAMERA_MISSING));
  });

  it("video không phát được thì tắt luồng camera và báo lỗi", async () => {
    const { track, stream } = makeStream();
    setMedia(vi.fn().mockResolvedValue(stream));
    proto.play = vi.fn().mockRejectedValue(new Error("no"));
    const { onFail } = renderCam();
    await openCam();
    await waitFor(() => expect(onFail).toHaveBeenCalledWith(CAMERA_MISSING));
    expect(track.stop).toHaveBeenCalled();
  });

  it("đóng khung quét thì tắt camera và không trả mã nào", async () => {
    const { track, stream } = makeStream();
    setMedia(vi.fn().mockResolvedValue(stream));
    const { detect } = stubDetector([null]);
    const { onScan } = renderCam();
    const user = await openCam();
    await waitFor(() => expect(detect).toHaveBeenCalled());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(track.stop).toHaveBeenCalled();
    const calls = detect.mock.calls.length;
    await new Promise((r) => setTimeout(r, 40));
    expect(detect.mock.calls.length).toBe(calls);
    expect(onScan).not.toHaveBeenCalled();
  });

  it("đóng khung trước khi camera kịp mở thì tắt luồng trả về muộn", async () => {
    let give!: (s: MediaStream) => void;
    setMedia(() => new Promise<MediaStream>((r) => (give = r)));
    const { track, stream } = makeStream();
    renderCam();
    const user = await openCam();
    await user.keyboard("{Escape}");
    give(stream);
    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(proto.play).not.toHaveBeenCalled();
  });

  it("không có BarcodeDetector thì chụp khung hình gửi máy chủ giải mã", async () => {
    setMedia(vi.fn().mockResolvedValue(makeStream().stream));
    const drawImage = vi.fn();
    canvasProto.getContext = vi.fn(() => ({ drawImage })) as unknown as typeof canvasProto.getContext;
    canvasProto.toBlob = function (cb: BlobCallback, type?: string) {
      cb(new Blob(["jpg"], { type }));
    };
    h.decodeQrImage.mockResolvedValueOnce(null).mockResolvedValueOnce(" 000201 ");
    const { onScan } = renderCam();
    await openCam();
    await waitFor(() => expect(onScan).toHaveBeenCalledWith("000201"));
    expect(h.decodeQrImage).toHaveBeenCalledTimes(2);
    const sent = h.decodeQrImage.mock.calls[0][0] as File;
    expect(sent).toBeInstanceOf(File);
    expect(sent.type).toBe("image/jpeg");
    expect(drawImage.mock.calls[0].slice(1)).toEqual([0, 0, 640, 480]);
  });

  it("BarcodeDetector không hỗ trợ QR thì chuyển sang giải mã ở máy chủ", async () => {
    setMedia(vi.fn().mockResolvedValue(makeStream().stream));
    g.BarcodeDetector = class {
      constructor() {
        throw new TypeError("unsupported");
      }
    };
    canvasProto.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as unknown as typeof canvasProto.getContext;
    canvasProto.toBlob = function (cb: BlobCallback, type?: string) {
      cb(new Blob(["jpg"], { type }));
    };
    h.decodeQrImage.mockResolvedValue("SRV");
    const { onScan } = renderCam();
    await openCam();
    await waitFor(() => expect(onScan).toHaveBeenCalledWith("SRV"));
  });

  it("khung hình chưa có kích thước thì chưa gửi máy chủ", async () => {
    setMedia(vi.fn().mockResolvedValue(makeStream().stream));
    setVideoSize(0, 0);
    canvasProto.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as unknown as typeof canvasProto.getContext;
    renderCam();
    await openCam();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Đang tìm mã QR…"));
    await new Promise((r) => setTimeout(r, 40));
    expect(h.decodeQrImage).not.toHaveBeenCalled();
  });
});
