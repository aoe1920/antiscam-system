from backend.app.services.nlp_service import NLPService

def test_safe_normal_text():
    text = "Chào các bạn, hôm nay thời tiết Sài Gòn rất đẹp."
    penalty, patterns, scenarios = NLPService.analyze_text_manipulation(text)
    assert penalty == 0.0
    assert len(patterns) == 0

def test_rental_deposit_scam_detection():
    text = "Phòng trọ cao cấp Q10 full nội thất giá rẻ bất ngờ, đang có nhiều người hỏi xem phòng, ai cọc giữ phòng trước thì được."
    penalty, patterns, scenarios = NLPService.analyze_text_manipulation(text)
    assert penalty >= 35.0
    assert any("Lừa cọc phòng trọ" in p for p in patterns)
    assert len(scenarios) == 3

def test_recruitment_task_scam_detection():
    text = "Tuyển cộng tác viên Shopee việc nhẹ lương cao, hoàn tiền cả gốc lẫn lãi sau khi nạp tiền làm nhiệm vụ."
    penalty, patterns, scenarios = NLPService.analyze_text_manipulation(text)
    assert penalty >= 40.0
    assert any("Tuyển dụng CTV ảo" in p for p in patterns)

def test_authority_impersonation_detection():
    text = "Đây là cán bộ điều tra Bộ Công An, có lệnh bắt tạm giam đối tượng liên quan đường dây rửa tiền, chuyển tiền xác minh ngay."
    penalty, patterns, scenarios = NLPService.analyze_text_manipulation(text)
    assert penalty >= 50.0
    assert any("Mạo danh công an" in p for p in patterns)


def test_ner_extraction_handles_plus84_landline_short_accounts_urls_and_order_ids():
    ent_p = NLPService.extract_vietnamese_entities("Liên hệ +84912345678 hoặc tổng đài 0281234567.")
    assert ent_p["phone_numbers"] == ["0281234567", "0912345678"]
    assert ent_p["bank_accounts"] == []

    ent_b = NLPService.extract_vietnamese_entities("Số tài khoản ngắn: 1234567. STK nhận: 12345678.")
    assert ent_b["bank_accounts"] == ["1234567", "12345678"]

    ent_c = NLPService.extract_vietnamese_entities("Đơn hàng có mã 202612180945 đã hoàn tất.")
    assert ent_c["bank_accounts"] == []

    ent_u = NLPService.extract_vietnamese_entities("Xem tại https://example.org/check. Hoặc www.example.net/help")
    assert ent_u["urls"] == ["https://example.org/check", "www.example.net/help"]


def test_tactic_rules_avoid_clean_delivery_and_maintenance_false_positives():
    t1, _ = NLPService.classify_tactics(
        "Kiện hàng đi gấp trước 17h00, kiểm tra đúng sản phẩm rồi mới thanh toán COD."
    )
    assert t1 == []

    t2, _ = NLPService.classify_tactics(
        "Đơn hàng đã thanh toán trước, không phát sinh thêm bất kỳ khoản phí nào."
    )
    assert t2 == []

    t3, _ = NLPService.classify_tactics(
        "Ứng viên không phải đóng bất kỳ khoản phí giữ chỗ hay đặt cọc nào."
    )
    assert t3 == []
