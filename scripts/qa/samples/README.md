# SmartGuard – Demo Samples

Bộ dữ liệu mẫu dùng cho kiểm thử nhận diện thủ đoạn lừa đảo, trích xuất thực thể (NER), giải mã VietQR/QR và đối sánh pHash.

## Thành phần

| Tệp/thư mục | Nội dung | Số lượng |
|---|---|---:|
| `text_samples.json` | Mẫu văn bản `SCAM` và `CLEAN` dùng đánh giá tactic | 32 (22 `SCAM`, 10 `CLEAN`) |
| `vietqr_samples.json` | Payload VietQR hợp lệ, không hợp lệ và trường hợp biên | 10 (5 hợp lệ, 5 không hợp lệ) |
| `ner_eval_samples.json` | Mẫu NER tổng hợp có ground truth `expected_entities` | 16 |
| `images/` | 4 ảnh biên lai minh họa đã ẩn PII và 1 ảnh VietQR tổng hợp | 5 PNG |

## Nguồn gốc & nguyên tắc trung thực dữ liệu

- `text_samples.json`: 22 mẫu `SCAM` gồm 21 mẫu diễn đạt lại từ cảnh báo công khai và 1 mẫu công khai nguyên văn; 10 mẫu `CLEAN` đối chứng tổng hợp.
- `vietqr_samples.json` và `ner_eval_samples.json`: dữ liệu tổng hợp có kiểm soát, không đại diện cho tài khoản/giao dịch thật.
- `images/vietqr_sample_01.png`: ảnh QR tổng hợp. Bốn ảnh `receipt_*.png` là ảnh minh họa đã ẩn thông tin cá nhân để kiểm thử pHash.
- Không mô tả dữ liệu tổng hợp là dữ liệu thật thu thập nguyên văn, và không gán nhãn lừa đảo lên số điện thoại/số tài khoản cá nhân giả định.

## Chạy kiểm tra & xem báo cáo

- Hướng dẫn chạy toàn bộ runner: [scripts/qa/README.md](../README.md).
- Báo cáo đo mới nhất: [docs/NFR2_ACCURACY_REPORT.md](../../../docs/NFR2_ACCURACY_REPORT.md).
