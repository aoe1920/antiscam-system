# text_scam_model.npz

Trọng số của mô hình chấm chữ dùng trong `text_filter_service.py`: TF-IDF (từ 1–2, ký tự 3–5, có dấu và bỏ dấu) kết hợp LinearSVC đã hiệu chỉnh xác suất, theo công thức M1 trong PA03. Tệp chỉ chứa mảng số và danh sách n-gram, đọc bằng `numpy` với `allow_pickle=False`.

- **5 đầu ra:** mức giống lừa đảo và 4 đòn tâm lý (URGENCY, DEPOSIT, COMMISSION, AUTHORITY).
- **Link bị bỏ khỏi chữ** ở cả lúc huấn luyện lẫn lúc chạy, vì link đã có `UrlService` kiểm tra. Chữ còn dưới 8 từ thì không chấm, lúc đó từ khóa tự quyết định.
- **Dữ liệu huấn luyện, 6.573 tin từ 4 bộ dữ liệu công khai (không dùng tin tổng hợp):**
  - `trannguyenthaituan/vietnamese_sms_dataset`, 1.669 SMS (CC BY 4.0)
  - `undertheseanlp/UTS2017_Bank`, 1.682 bình luận (Apache 2.0)
  - `5CD-AI/Vietnamese-Ecommerce-Multi-turn-Chat`, 1.223 đoạn chat (Apache 2.0; nguồn không nói rõ người hay máy viết)
  - `VinNLP/VietJobs`, 1.999 tin tuyển dụng (MIT)
- **Nhãn 4 đòn là nhãn máy**, hai lượt gán độc lập, kappa 0,82 đến 0,92. Chưa có người kiểm tra nên chưa phải nhãn chuẩn theo PA03.
- **Ngưỡng:** hai mức do người dùng chọn (`protection_mode`). `STRICT` (mặc định) nhắc nhẹ từ 40%, cảnh báo rõ từ 60%. `RELAXED` nhắc nhẹ từ 70%, cảnh báo rõ từ 85%. Chọn bằng kiểm định chéo trên dữ liệu huấn luyện, đổi ở `TextFilterService.THRESHOLDS`.

Muốn đổi hàm chuẩn hóa chữ trong `TextScamModel` thì phải huấn luyện lại. Không dùng các bộ dữ liệu trên để báo cáo độ chính xác, trừ phần test đã tách riêng.

# vn_sms_train.csv

Tập `train.csv` (2.394 SMS tiếng Việt: 1.754 hợp lệ, 640 rác/lừa đảo) từ `trannguyenthaituan/vietnamese_sms_dataset` (giấy phép **CC BY 4.0**, đã ẩn danh PII `[PHONE]`, `[BANK_ACC]`, `[MONEY]`, `[TIME]`).

- Dùng trong `VietnameseScamMLClassifier` (`ml_classifier_service.py`) để cân bằng lớp `CLEAN` khi phân loại loại lừa đảo chi tiết và làm bộ phân loại dự phòng nếu thiếu `text_scam_model.npz`.
- Tập `test.csv` (597 SMS) được tách riêng hoàn toàn để đánh giá, không đưa vào huấn luyện.
