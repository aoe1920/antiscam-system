from enum import Enum
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

class EntityType(str, Enum):
    PHONE = "phone_number"
    BANK_ACCOUNT = "bank_account"
    QR_CODE = "qr_code"
    POST_CONTENT = "post_content"
    IMAGE_HASH = "image_hash"

class RiskLevel(str, Enum):
    SAFE = "SAFE"
    CAUTION = "CAUTION"
    HIGH_RISK = "HIGH_RISK"
    CRITICAL = "CRITICAL"

class ProtectionMode(str, Enum):
    """How early message text is flagged. The user picks it in the app; STRICT is the default."""

    STRICT = "STRICT"
    RELAXED = "RELAXED"

class PenaltyBreakdown(BaseModel):
    graph_penalty: float = Field(0.0, description="Điểm phạt liên kết đồ thị (0-100), trọng số 0.40")
    psychology_penalty: float = Field(0.0, description="Điểm phạt thao túng tâm lý NLP (0-100), trọng số 0.25")
    community_penalty: float = Field(0.0, description="Điểm phạt lịch sử báo cáo cộng đồng (0-100), trọng số 0.20")
    image_penalty: float = Field(0.0, description="Điểm phạt băm tri giác ảnh lừa đảo pHash (0-100), trọng số 0.15")

class VietQRData(BaseModel):
    is_valid: bool = False
    bank_bin: Optional[str] = None
    account_number: Optional[str] = None
    amount: Optional[float] = None
    purpose: Optional[str] = None
    raw_payload: Optional[str] = None

class VerifyEntityRequest(BaseModel):
    entity_type: EntityType
    entity_value: str = Field(..., min_length=1, max_length=256)

class VerifyPostRequest(BaseModel):
    content: str = Field(..., description="Nội dung bài đăng, tin nhắn tuyển dụng hoặc cho thuê trọ")
    image_hashes: List[str] = Field(default_factory=list, description="Danh sách 64-bit hex pHash trích xuất từ ảnh")
    qr_payloads: List[str] = Field(default_factory=list, description="Chuỗi EMVCo Napas VietQR giải mã từ ảnh")
    phone_numbers: List[str] = Field(default_factory=list, description="Các số điện thoại phát hiện trong bài")
    bank_accounts: List[str] = Field(default_factory=list, description="Các số tài khoản phát hiện trong bài")
    protection_mode: ProtectionMode = Field(ProtectionMode.STRICT, description="Mức cảnh báo cho phần chữ: STRICT (khắt khe) hoặc RELAXED (nới lỏng)")

class VerificationResult(BaseModel):
    success: bool = True
    entity_type: str
    entity_value: str
    credit_score: float = Field(..., ge=0.0, le=100.0)
    risk_level: RiskLevel
    penalties: PenaltyBreakdown
    detected_patterns: List[str] = Field(default_factory=list)
    detected_tactics: List[str] = Field(default_factory=list, description="Danh sách nhãn đòn tâm lý phát hiện được (URGENCY, DEPOSIT, COMMISSION, AUTHORITY)")
    extracted_entities: Dict[str, List[str]] = Field(default_factory=dict, description="Thực thể trích xuất tự động từ văn bản/bài đăng")
    recognized_banks: List[Dict[str, Optional[str]]] = Field(default_factory=list, description="Ngân hàng nhận ra được của từng số tài khoản trong nội dung: account, bank_name, logo_url")
    what_if_scenarios: List[str] = Field(default_factory=list)
    trigger_sos: bool = False
    is_whitelisted: bool = False
    graph_depth: int = 0
    ml_scam_probability: Optional[float] = None
    ml_category: Optional[str] = None
    message: str = "Thẩm định hoàn tất"
    score_explanation: Optional[Dict[str, Any]] = Field(None, description="Từng khoản trừ từ 100 xuống điểm cuối")
    graph_path: Optional[Dict[str, Any]] = Field(None, description="Đường ngắn nhất tới tố cáo đã duyệt")
    graph_note: Optional[str] = Field(None, description="Có giá trị khi chưa xem được các mối liên kết")
