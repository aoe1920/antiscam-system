"""Three steps of what usually happens next, chosen by rules so that they never wait for an outside service."""

from typing import List, Optional, Sequence

from backend.app.schemas.verification import RiskLevel

WARNING_LEVELS = (RiskLevel.HIGH_RISK, RiskLevel.CRITICAL)
MIN_STEPS = 3

STEPS = {
    "phone_number": (
        "Người gọi tự xưng nhân viên ngân hàng, giao hàng hoặc người quen để bạn tin và nghe máy lâu.",
        "Trong cuộc gọi, họ dọa hoặc hối thúc để bạn không kịp hỏi người nhà.",
        "Họ bảo bạn chuyển tiền, đọc mã OTP hoặc cài ứng dụng lạ, lấy được tiền rồi chặn số.",
    ),
    "bank_account": (
        "Người bán, chủ nhà hoặc nhà tuyển dụng giả gửi số tài khoản này và hối bạn chuyển tiền giữ chỗ.",
        "Nhận được tiền, họ viện cớ như thiếu phí hồ sơ hay sai nội dung để bạn chuyển khoản thêm.",
        "Họ rút hết tiền rồi chặn liên lạc, nên rất khó lấy lại số tiền đã chuyển.",
    ),
    "vietqr": (
        "Kẻ gian gửi hoặc dán mã QR này và nói là để đặt cọc, đóng phí hay nhận quà.",
        "Bạn quét mã, tiền chuyển khoản vào tài khoản đã bị tố cáo chứ không tới nơi họ nói.",
        "Họ báo chưa nhận được, bảo quét lại hoặc chuyển thêm tiền, rồi chặn liên lạc.",
    ),
    "domain": (
        "Bạn nhận tin nhắn kèm đường dẫn, mở ra là trang giả trông giống trang thật.",
        "Trang giả bảo nhập mật khẩu, số thẻ, mã OTP hoặc tải ứng dụng về máy.",
        "Kẻ gian dùng thông tin vừa nhập để vào tài khoản của bạn và chuyển hết tiền đi.",
    ),
    "content": (
        "Đối tượng tạo lòng tin hoặc thúc ép làm nhanh để người nhận không kịp kiểm tra.",
        "Dẫn dụ chuyển tiền, đưa mã OTP, giấy tờ, bấm đường dẫn hoặc cài ứng dụng lạ.",
        "Chiếm đoạt tiền hoặc tài khoản, rồi đòi đóng thêm phí hoặc chặn liên lạc.",
    ),
}

FIRST_STEPS = {
    ("phone_number", "AUTHORITY_IMPERSONATION"): "Người gọi tự xưng công an hoặc tòa án, nói bạn có liên quan tới một vụ án.",
    ("phone_number", "TASK_SCAM"): "Người gọi mời làm việc nhẹ lương cao, trả một ít tiền thật để bạn tin.",
    ("phone_number", "DEPOSIT_SCAM"): "Người gọi nói đang giữ phòng hoặc hàng cho bạn và có nhiều người khác hỏi.",
    ("phone_number", "PHISHING"): "Người gọi báo tài khoản của bạn có vấn đề và sẽ gửi đường dẫn để xử lý.",
    ("bank_account", "AUTHORITY_IMPERSONATION"): "Người tự xưng công an bảo chuyển tiền vào tài khoản này để kiểm tra.",
    ("bank_account", "TASK_SCAM"): "Nhà tuyển dụng giả bảo nạp tiền vào tài khoản này để nhận nhiệm vụ và hoa hồng.",
}


def steps_for(kind: str, incident_type: Optional[str] = None) -> List[str]:
    steps = list(STEPS.get(kind, STEPS["content"]))
    steps[0] = FIRST_STEPS.get((kind, incident_type or ""), steps[0])
    return [f"Bước {number}: {step}" for number, step in enumerate(steps, 1)]


def complete(
    scenarios: Sequence[str], level: RiskLevel, kind: str, incident_type: Optional[str] = None
) -> List[str]:
    """A risky result always has at least three steps, and a safe one has none."""
    if level == RiskLevel.SAFE:
        return []
    if level in WARNING_LEVELS and len(scenarios) < MIN_STEPS:
        return steps_for(kind, incident_type)
    return list(scenarios)
