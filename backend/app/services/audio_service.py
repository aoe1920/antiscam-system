import base64
import io
import json
import math
import os
import re
import struct
import unicodedata
import urllib.request
import wave
from typing import Any, Dict, List, Optional

from backend.app.core.config import settings
from backend.app.schemas.verification import RiskLevel, VerifyPostRequest
from backend.app.services import score_explanation, what_if_service
from backend.app.services.nlp_service import NLPService
from backend.app.services.verification_service import VerificationService


class AudioService:

    MAX_AUDIO_BYTES = 8 * 1024 * 1024
    SUPPORTED_MIME_BY_EXT = {
        ".wav": "audio/wav",
        ".mp3": "audio/mpeg",
        ".m4a": "audio/mp4",
        ".aac": "audio/aac",
        ".ogg": "audio/ogg",
        ".opus": "audio/ogg",
        ".webm": "audio/webm",
        ".mp4": "video/mp4",
        ".flac": "audio/flac",
    }
    VISHING_SIGNAL_FAMILIES = {
        "AUTHORITY_PRESSURE": re.compile(
            r"lenh bat|bat tam giam|tam giu|khoi to|trieu tap|niem phong|phong toa|chuyen an"
            r"|rua tien|buon lau|ma tuy|cuong che|no thue|phat nguoi|khoa (sim|thue bao)|cat dien"
            r"|dinh chi thue bao|co quan dieu tra|dieu tra vien|vien kiem sat|toa an"
            r"|(lien quan|dinh liu)[^.?!]{0,20}(vu an|duong day|dieu tra)"
            r"|(toi|chung toi|day) (la|o) [^.?!]{0,15}(cong an|canh sat|thanh tra|cuc thue|bo cong an)"
        ),
        "SECRECY_ISOLATION": re.compile(
            r"khong (duoc |nen |can )?(noi|ke|tiet lo|bao|chia se)[^.?!]{0,12}"
            r"(ai|nguoi nha|gia dinh|nguoi than|vo|chong|con|ngan hang|cong an dia phuong)"
            r"|giu bi mat|bi mat (dieu tra|nha nuoc)|phong kin|o mot minh|tuyet doi khong"
            r"|khong (duoc )?(ngat|tat|cup|dung)[^.?!]{0,8}(may|ket noi|cuoc goi|video)"
            r"|xoa (het )?(lich su|tin nhan|cuoc tro chuyen)"
        ),
        "CREDENTIAL_OR_DEVICE_HIJACK": re.compile(
            r"(doc|cung cap|gui|nhap|bao|cho [a-z]+ (biet|xin))[^.?!]{0,20}"
            r"(otp|ma xac (thuc|nhan)|mat khau|cvv|ma pin|so the)"
            r"|\bapk\b|tro nang|accessibility|chia se man hinh|dieu khien tu xa"
            r"|anydesk|teamviewer|ultraviewer|quet (khuon )?mat|sinh trac hoc qua"
            r"|(tai|cai|cai dat)[^.?!]{0,15}(ung dung|app|phan mem)[^.?!]{0,25}(link|duong dan|tin nhan|zalo)"
        ),
        "COERCED_FUND_MOVEMENT": re.compile(
            r"tai khoan (tam giu|an toan|giam dinh|cua co quan|dieu tra|kho bac|chuyen an)"
            r"|(chuyen|nop|gui|nap|dong)[^.?!]{0,25}(de |nham )?(xac minh|chung minh|doi chieu|bao ve tai san)"
            r"|phi (bao lanh|giai ngan|mo khoa|mo bang|kich hoat|rut tien|xac minh|ho so)"
            r"|tat toan|so tiet kiem|rut (het|toan bo) tien|ke khai (tai san|so du)"
            r"|tu dong khau tru|thu hoi von|ky quy"
        ),
        "EMERGENCY_OR_KIDNAP_PANIC": re.compile(
            r"cap cuu|tien mo|vien phi|tai nan|va cham giao thong|bat coc|chuoc"
            r"|bi giu (nguoi|lai)|dang o (benh vien|don cong an)|tieng con khoc"
        ),
    }

    NEGATED_CONTEXT = re.compile(
        r"(khong bao gio|chang bao gio|dung bao gio|khong (nen|duoc|he|yeu cau)|dung|canh giac|canh bao)[^.?!]{0,30}$"
    )
    NEGATION_EXEMPT_FAMILIES = {"SECRECY_ISOLATION"}

    @staticmethod
    def fold_vietnamese(text: str) -> str:
        decomposed = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
        stripped = "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")
        return re.sub(r"\s+", " ", stripped)

    @classmethod
    def evaluate_vishing_coercion(cls, transcript: str) -> List[str]:
        if not transcript or not transcript.strip():
            return []
        folded = cls.fold_vietnamese(transcript)
        matched_families: List[str] = []
        for family, pattern in cls.VISHING_SIGNAL_FAMILIES.items():
            for match in pattern.finditer(folded):
                negated = family not in cls.NEGATION_EXEMPT_FAMILIES and cls.NEGATED_CONTEXT.search(
                    folded[max(0, match.start() - 45):match.start()]
                )
                if not negated:
                    matched_families.append(family)
                    break
        return matched_families

    @classmethod
    def resolve_mime_type(cls, filename: Optional[str], content_type: Optional[str]) -> str:
        ctype = (content_type or "").strip().lower()
        if ctype.startswith(("audio/", "video/")) and ctype != "audio/wave":
            return ctype
        ext = os.path.splitext((filename or "").lower())[1]
        return cls.SUPPORTED_MIME_BY_EXT.get(ext, "audio/wav")

    @classmethod
    def inspect_wav_acoustics(cls, audio_bytes: bytes) -> Dict[str, Any]:
        if len(audio_bytes) < 44 or audio_bytes[:4] != b"RIFF" or audio_bytes[8:12] != b"WAVE":
            return {"is_wav": False, "duration_sec": None, "acoustic_cues": []}
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
                channels = wf.getnchannels()
                sample_width = wf.getsampwidth()
                framerate = wf.getframerate()
                n_frames = wf.getnframes()
                duration = round(n_frames / float(framerate), 2) if framerate > 0 else 0.0
                if sample_width != 2 or n_frames < 200 or framerate <= 0:
                    return {"is_wav": True, "duration_sec": duration, "acoustic_cues": []}
                max_frames = min(n_frames, framerate * 20)
                raw_frames = wf.readframes(max_frames)
            total_samples = len(raw_frames) // 2
            if total_samples < 200:
                return {"is_wav": True, "duration_sec": duration, "acoustic_cues": []}
            samples = struct.unpack(f"<{total_samples}h", raw_frames[: total_samples * 2])
            if channels > 1:
                samples = samples[::channels]
            window = max(160, framerate // 25)
            rms_values: List[float] = []
            zcr_values: List[float] = []
            for start in range(0, len(samples) - window, window):
                chunk = samples[start : start + window]
                energy = sum(s * s for s in chunk) / float(window)
                rms = math.sqrt(energy)
                if rms > 250.0:
                    rms_values.append(rms)
                    crossings = sum(
                        1 for idx in range(len(chunk) - 1) if (chunk[idx] >= 0) != (chunk[idx + 1] >= 0)
                    )
                    zcr_values.append(crossings / float(window))

            cues: List[str] = []
            if len(rms_values) >= 8:
                mean_rms = sum(rms_values) / len(rms_values)
                std_rms = math.sqrt(sum((x - mean_rms) ** 2 for x in rms_values) / len(rms_values))
                cv_rms = std_rms / (mean_rms or 1.0)
                mean_zcr = sum(zcr_values) / len(zcr_values)
                std_zcr = math.sqrt(sum((x - mean_zcr) ** 2 for x in zcr_values) / len(zcr_values))
                cv_zcr = std_zcr / (mean_zcr or 1e-6)
                if cv_rms < 0.08 and cv_zcr < 0.07:
                    cues.append(
                        "Biên độ và tần số âm thanh đều bất thường (nghi ngờ giọng đọc tổng hợp TTS/AI hoặc ghép âm)"
                    )
            return {"is_wav": True, "duration_sec": duration, "acoustic_cues": cues}
        except Exception:
            return {"is_wav": False, "duration_sec": None, "acoustic_cues": []}

    @classmethod
    def transcribe_with_gemini(cls, audio_bytes: bytes, mime_type: str) -> Dict[str, Any]:
        keys = NLPService._next_gemini_keys()
        if not keys or not audio_bytes:
            return {
                "transcribed": False,
                "transcript": "",
                "synthetic_voice_suspected": False,
                "voice_cues": [],
            }
        model_name = settings.GEMINI_MODEL or "gemini-3.1-flash-lite-preview"
        encoded = base64.b64encode(audio_bytes).decode("ascii")
        prompt = (
            "Nghe tệp âm thanh/cuộc gọi tiếng Việt này, chép lại nguyên văn lời nói tiếng Việt và nhận xét xem "
            "giọng nói có dấu hiệu giọng đọc AI/TTS, cắt ghép bất thường hoặc thao túng đe dọa không. "
            "Chỉ trả về JSON hợp lệ: "
            '{"transcript": "lời nói nguyên văn", "synthetic_voice_suspected": false, "voice_cues": ["nhận xét ngắn"]}'
        )
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": mime_type, "data": encoded}},
                    ]
                }
            ]
        }
        body = json.dumps(payload).encode("utf-8")
        for key in keys:
            try:
                endpoint = (
                    "https://generativelanguage.googleapis.com/v1beta/models/"
                    f"{model_name}:generateContent?key={key}"
                )
                req = urllib.request.Request(endpoint, data=body, headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=12.0) as resp:
                    raw = json.loads(resp.read().decode("utf-8"))
                answer = raw["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(answer[answer.find("{") : answer.rfind("}") + 1])
                return {
                    "transcribed": True,
                    "transcript": str(parsed.get("transcript") or "").strip(),
                    "synthetic_voice_suspected": bool(parsed.get("synthetic_voice_suspected")),
                    "voice_cues": [str(x) for x in (parsed.get("voice_cues") or []) if str(x).strip()][:4],
                }
            except Exception:
                continue
        return {
            "transcribed": False,
            "transcript": "",
            "synthetic_voice_suspected": False,
            "voice_cues": [],
        }

    @classmethod
    def analyze_audio_or_stream(
        cls,
        audio_bytes: Optional[bytes] = None,
        filename: Optional[str] = None,
        content_type: Optional[str] = None,
        transcript_text: Optional[str] = None,
        is_realtime_call: bool = False,
        verification_service: Optional[VerificationService] = None,
    ) -> Dict[str, Any]:
        if audio_bytes is not None and len(audio_bytes) > cls.MAX_AUDIO_BYTES:
            raise ValueError("Tệp âm thanh vượt quá giới hạn 8MB")

        acoustic_info = cls.inspect_wav_acoustics(audio_bytes) if audio_bytes else {
            "is_wav": False,
            "duration_sec": None,
            "acoustic_cues": [],
        }
        transcript = (transcript_text or "").strip()
        stt_source = "client_stream_stt" if transcript else "none"
        synthetic_voice_suspected = bool(acoustic_info["acoustic_cues"])
        voice_cues: List[str] = list(acoustic_info["acoustic_cues"])

        if audio_bytes and not transcript:
            mime_type = cls.resolve_mime_type(filename, content_type)
            gem = cls.transcribe_with_gemini(audio_bytes, mime_type=mime_type)
            if gem["transcribed"] and gem["transcript"]:
                transcript = gem["transcript"]
                stt_source = "gemini_multimodal_stt"
            if gem["synthetic_voice_suspected"]:
                synthetic_voice_suspected = True
            for cue in gem["voice_cues"]:
                if cue not in voice_cues:
                    voice_cues.append(cue)

        svc = verification_service or VerificationService()
        if transcript:
            post_res = svc.verify_post(
                VerifyPostRequest(content=transcript),
                allow_llm=not is_realtime_call,
                open_short_links=not is_realtime_call,
            )
            result_dict = post_res.model_dump()
        else:
            empty_res = svc.verify_post(VerifyPostRequest(content=""))
            result_dict = empty_res.model_dump()

        if synthetic_voice_suspected:
            result_dict["detected_patterns"] = list(result_dict.get("detected_patterns") or []) + voice_cues
            result_dict["credit_score"] = round(max(0.0, float(result_dict["credit_score"]) - 15.0), 1)
            if result_dict["credit_score"] < 40.0:
                result_dict["risk_level"] = "CRITICAL"
            elif result_dict["credit_score"] < 65.0 and result_dict["risk_level"] == "SAFE":
                result_dict["risk_level"] = "HIGH_RISK"
            elif result_dict["credit_score"] < 85.0 and result_dict["risk_level"] == "SAFE":
                result_dict["risk_level"] = "CAUTION"
            score_explanation.adjust(
                result_dict["score_explanation"],
                "SYNTHETIC_VOICE",
                "Giọng nói có dấu hiệu do máy tạo nên bị trừ thêm điểm",
                result_dict["credit_score"],
                RiskLevel(result_dict["risk_level"]),
            )

        coercion_families = cls.evaluate_vishing_coercion(transcript)
        high_severity_voice = (
            "CREDENTIAL_OR_DEVICE_HIJACK" in coercion_families
            or "COERCED_FUND_MOVEMENT" in coercion_families
            or "SECRECY_ISOLATION" in coercion_families
            or len(coercion_families) >= 2
        )
        if coercion_families:
            existing_patterns = list(result_dict.get("detected_patterns") or [])
            existing_patterns.append(f"Tín hiệu thao túng cuộc gọi: {', '.join(coercion_families)}")
            result_dict["detected_patterns"] = existing_patterns
            if high_severity_voice and result_dict.get("risk_level") == "SAFE":
                result_dict["risk_level"] = "HIGH_RISK"
                result_dict["credit_score"] = min(float(result_dict["credit_score"]), 48.0)
                score_explanation.adjust(
                    result_dict["score_explanation"],
                    "CALL_COERCION",
                    "Lời nói trong cuộc gọi có dấu hiệu ép buộc nên điểm bị hạ thêm",
                    result_dict["credit_score"],
                    RiskLevel.HIGH_RISK,
                )
        result_dict["what_if_scenarios"] = what_if_service.complete(
            result_dict["what_if_scenarios"], RiskLevel(result_dict["risk_level"]), "phone_number"
        )

        immediate_hangup = bool(
            transcript and (
                high_severity_voice
                or result_dict.get("risk_level") in ("HIGH_RISK", "CRITICAL")
            )
        )
        advisory = (
            "CẢNH BÁO KHẨN: Phát hiện kịch bản thao túng, chiếm quyền thiết bị hoặc ép chuyển tiền qua cuộc gọi. Hãy cúp máy ngay và kiểm chứng qua kênh chính thức."
            if immediate_hangup
            else "Lưu ý: Cảnh báo giọng nói tổng hợp chỉ mang tính hỗ trợ; luôn gọi video hoặc gọi lại số quen thuộc khi có yêu cầu chuyển tiền."
        )

        return {
            "transcript": transcript,
            "stt_source": stt_source,
            "is_realtime_call": is_realtime_call,
            "duration_sec": acoustic_info["duration_sec"],
            "synthetic_voice_suspected": synthetic_voice_suspected,
            "voice_cues": voice_cues,
            "coercion_families": coercion_families,
            "immediate_hangup_alert": immediate_hangup,
            "advisory": advisory,
            "verification": result_dict,
        }
