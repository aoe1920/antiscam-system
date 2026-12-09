from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, Optional
import uuid


def _uuid_str() -> str:
    return str(uuid.uuid4())


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


try:
    from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, Numeric, String, Text
    from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

    SQLALCHEMY_AVAILABLE = True

    class Base(DeclarativeBase):
        pass

except ImportError:  # pragma: no cover - fallback when sqlalchemy is not installed locally
    SQLALCHEMY_AVAILABLE = False

    class Base:  # type: ignore[no-redef]
        pass


@dataclass
class User:
    __tablename__ = "users"
    id: str = field(default_factory=_uuid_str)
    full_name: str = ""
    phone: str = ""
    email: Optional[str] = None
    hashed_password: str = ""
    role: str = "user"
    status: str = "active"
    suspended_until: Optional[str] = None
    last_lat: Optional[float] = None
    last_lng: Optional[float] = None
    community_group: Optional[str] = None
    avatar_url: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)
    updated_at: str = field(default_factory=_now_iso)


@dataclass
class UserDevice:
    __tablename__ = "user_devices"
    id: str = field(default_factory=_uuid_str)
    user_id: str = ""
    device_uuid: str = ""
    fcm_token: str = ""
    device_model: Optional[str] = None
    os_name: str = "android"
    os_version: Optional[str] = None
    is_active: bool = True
    last_active_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class FamilyGuardian:
    __tablename__ = "family_guardians"
    id: str = field(default_factory=_uuid_str)
    user_id: str = ""
    guardian_id: str = ""
    relationship: str = ""
    is_confirmed: bool = False
    can_receive_sos: bool = True
    can_view_history: bool = False
    created_at: str = field(default_factory=_now_iso)


@dataclass
class SosAlert:
    __tablename__ = "sos_alerts"
    id: str = field(default_factory=_uuid_str)
    user_id: str = ""
    trigger_source: str = "CALL_SCREENER"
    suspicious_value: Optional[str] = None
    credit_score: float = 0.0
    lat: Optional[float] = None
    lng: Optional[float] = None
    address: Optional[str] = None
    status: str = "ACTIVE"
    resolved_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class SosAlertRecipient:
    __tablename__ = "sos_alert_recipients"
    id: str = field(default_factory=_uuid_str)
    alert_id: str = ""
    guardian_id: str = ""
    fcm_message_id: Optional[str] = None
    delivery_status: str = "PENDING"
    delivered_at: Optional[str] = None
    read_at: Optional[str] = None


@dataclass
class Bank:
    __tablename__ = "banks"
    id: str = field(default_factory=_uuid_str)
    bin: str = ""
    code: str = ""
    short_name: str = ""
    name: str = ""
    account_no_regex: str = r"^[0-9]{6,19}$"
    logo_url: Optional[str] = None
    is_napas_supported: bool = True
    is_active: bool = True
    created_at: str = field(default_factory=_now_iso)


@dataclass
class BankAccount:
    __tablename__ = "bank_accounts"
    id: str = field(default_factory=_uuid_str)
    bank_id: str = ""
    account_number: str = ""
    account_holder_name: Optional[str] = None
    risk_level: str = "UNKNOWN"
    total_reports: int = 0
    is_blacklisted: bool = False
    first_reported_at: Optional[str] = None
    last_reported_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class PhoneNumber:
    __tablename__ = "phone_numbers"
    id: str = field(default_factory=_uuid_str)
    phone_number: str = ""
    carrier: Optional[str] = None
    telecom_type: str = "MOBILE"
    risk_level: str = "UNKNOWN"
    total_reports: int = 0
    is_blacklisted: bool = False
    first_reported_at: Optional[str] = None
    last_reported_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class MaliciousDomain:
    __tablename__ = "malicious_domains"
    id: str = field(default_factory=_uuid_str)
    domain: str = ""
    original_url: Optional[str] = None
    threat_type: str = "PHISHING"
    target_brand: Optional[str] = None
    is_active: bool = True
    reported_count: int = 1
    created_at: str = field(default_factory=_now_iso)


@dataclass
class SocialProfile:
    __tablename__ = "social_profiles"
    id: str = field(default_factory=_uuid_str)
    platform: str = "FACEBOOK"
    profile_url: str = ""
    display_name: Optional[str] = None
    risk_level: str = "UNKNOWN"
    total_reports: int = 0
    is_blacklisted: bool = False
    first_reported_at: Optional[str] = None
    last_reported_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class IncidentCategory:
    __tablename__ = "incident_categories"
    id: str = field(default_factory=_uuid_str)
    code: str = ""
    name: str = ""
    description: Optional[str] = None
    base_penalty_score: float = 25.0
    is_active: bool = True
    created_at: str = field(default_factory=_now_iso)


@dataclass
class ScamReport:
    __tablename__ = "scam_reports"
    id: str = field(default_factory=_uuid_str)
    reporter_id: Optional[str] = None
    category_id: Optional[str] = None
    entity_type: str = "bank_account"
    entity_value: str = ""
    bank_account_id: Optional[str] = None
    phone_number_id: Optional[str] = None
    domain_id: Optional[str] = None
    social_profile_id: Optional[str] = None
    title: str = ""
    description: str = ""
    scam_amount: float = 0.0
    status: str = "PENDING"
    sync_status: str = "PENDING"
    reviewer_id: Optional[str] = None
    reviewer_note: Optional[str] = None
    reviewed_at: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class EvidenceAttachment:
    __tablename__ = "evidence_attachments"
    id: str = field(default_factory=_uuid_str)
    report_id: str = ""
    file_type: str = "BANK_TRANSFER_RECEIPT"
    file_url: str = ""
    file_size_bytes: Optional[int] = None
    ocr_extracted_text: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class ImageHash:
    __tablename__ = "image_hashes"
    id: str = field(default_factory=_uuid_str)
    report_id: str = ""
    attachment_id: Optional[str] = None
    phash: str = ""
    image_url: str = ""
    created_at: str = field(default_factory=_now_iso)


@dataclass
class LookupHistory:
    __tablename__ = "lookup_history"
    id: str = field(default_factory=_uuid_str)
    user_id: Optional[str] = None
    channel: str = "WEB"
    entity_type: str = "phone_number"
    entity_value: str = ""
    credit_score: float = 100.0
    risk_level: str = "SAFE"
    penalty_breakdown: Optional[Dict[str, Any]] = None
    what_if_text: Optional[str] = None
    ip_address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class Dispute:
    __tablename__ = "disputes"
    id: str = field(default_factory=_uuid_str)
    report_id: str = ""
    applicant_id: Optional[str] = None
    applicant_name: str = ""
    applicant_phone: str = ""
    citizen_id_hash: str = ""
    reason: str = ""
    citizen_id_front_url: str = ""
    citizen_id_back_url: str = ""
    bank_confirmation_url: Optional[str] = None
    status: str = "PROCESSING"
    sync_status: str = "PENDING"
    deadline_at: Optional[str] = None
    reviewer_id: Optional[str] = None
    resolution_note: Optional[str] = None
    resolved_at: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class AuditLog:
    __tablename__ = "audit_logs"
    id: str = field(default_factory=_uuid_str)
    actor_id: Optional[str] = None
    action: str = ""
    target_table: str = ""
    target_id: str = ""
    old_values: Optional[Dict[str, Any]] = None
    new_values: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    created_at: str = field(default_factory=_now_iso)


@dataclass
class SystemConfig:
    __tablename__ = "system_configs"
    id: str = field(default_factory=_uuid_str)
    config_key: str = ""
    config_value: str = ""
    value_type: str = "FLOAT"
    description: Optional[str] = None
    updated_by: Optional[str] = None
    updated_at: str = field(default_factory=_now_iso)


@dataclass
class AreaAlert:
    __tablename__ = "area_alerts"
    id: str = field(default_factory=_uuid_str)
    report_id: str = ""
    lat: float = 0.0
    lng: float = 0.0
    radius_m: int = 3000
    community_group: Optional[str] = None
    content: str = ""
    recipient_count: int = 0
    sent_at: str = field(default_factory=_now_iso)


ALL_TABLES = [
    User,
    UserDevice,
    FamilyGuardian,
    SosAlert,
    SosAlertRecipient,
    Bank,
    BankAccount,
    PhoneNumber,
    MaliciousDomain,
    SocialProfile,
    IncidentCategory,
    ScamReport,
    EvidenceAttachment,
    ImageHash,
    LookupHistory,
    Dispute,
    AuditLog,
    SystemConfig,
    AreaAlert,
]
