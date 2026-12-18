# SmartGuard – QA-1 Demo Samples

## Mục đích

Bộ dữ liệu này phục vụ kiểm thử QA-1 cho các chức năng nhận diện kịch bản lừa đảo, trích xuất thực thể, giải mã VietQR/QR và đối chiếu ảnh pHash. Dữ liệu kiểm thử không được dùng để thực hiện giao dịch tài chính hoặc liên hệ với cá nhân/tổ chức được nhắc đến.

## Thành phần hiện có

| Tệp/thư mục | Nội dung | Số lượng |
|---|---|---:|
| `text_samples.json` | Mẫu văn bản SCAM và CLEAN dùng đánh giá tactic | 32 (22 SCAM, 10 CLEAN) |
| `vietqr_samples.json` | Payload VietQR hợp lệ, không hợp lệ và trường hợp biên | 10 (5 hợp lệ, 5 không hợp lệ) |
| `ner_eval_samples.json` | Mẫu NER tổng hợp có ground truth | 16 |
| `images/` | Ảnh chứng từ minh họa và ảnh QR | 5 PNG |

## Phân loại nguồn và giới hạn

- `text_samples.json`: 22 mẫu SCAM gồm 21 mẫu diễn đạt lại từ nguồn cảnh báo công khai và 1 mẫu công khai nguyên văn; 10 mẫu CLEAN được tổng hợp để làm đối chứng.
- `vietqr_samples.json`: 10 payload tổng hợp, không đại diện cho giao dịch hoặc tài khoản thật.
- `ner_eval_samples.json`: 16 mẫu tổng hợp có nhãn `expected_entities`, được tách riêng khỏi tập tactic để không làm thay đổi kết quả đánh giá tactic.
- `images/vietqr_sample_01.png` là ảnh QR tổng hợp. Các ảnh chứng từ còn lại là ảnh minh họa tham khảo; cần kiểm tra lại quyền sử dụng, nguồn gốc và thông tin cá nhân hiển thị trước khi công khai repository.

**Không mô tả toàn bộ bộ dữ liệu là dữ liệu thật thu thập nguyên văn.** Nguồn, URL và ghi chú của các mẫu văn bản được lưu trong từng record của JSON. Tập NER và VietQR là dữ liệu tổng hợp có kiểm soát.

## Chạy kiểm tra dữ liệu

Từ thư mục gốc repository:

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\validate_qa1_dataset.py
```

## Chạy đánh giá NER cục bộ

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\evaluate_ner_local.py
```

Kết quả của script NER được ghi vào `scripts/qa1/results/ner_local_evaluation.json`. Đây là đánh giá source local, không phải kết quả của Render.

## Chạy kiểm thử API Render

Các runner API nằm trong `scripts/qa1/`:

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_full_tests.py --confirm-render-side-effects --allow-external-service-calls
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_ner_render.py --confirm-render-side-effects --allow-external-service-calls
```

Hai lệnh trên gửi request đến Render. `/verify/post` có thể ghi thêm `lookup_history`; tùy cấu hình triển khai, việc phân tích có thể gọi dịch vụ Gemini hoặc Google Safe Browsing. Chỉ chạy khi đã chấp nhận các tác động này.

## Quy tắc lưu trữ và commit

- Commit các JSON mẫu, README, ảnh đã được phép công khai và script QA cần thiết.
- Không commit `.venv/`, `.env`, `__pycache__/`, `.pytest_cache/`, file `.bak`, ZIP trung gian, thư mục `_qa1_vietqr_fix/` hoặc kết quả tạm trong `scripts/qa1/results/`.
- Chỉ đưa ảnh chứng từ lên repository công khai sau khi xác minh quyền sử dụng và rà soát thông tin cá nhân/nhạy cảm.
- Không tự động gửi các mẫu tổng hợp lên `/reports/submit` để tạo dữ liệu đồ thị được gọi là dữ liệu thật.

### Danh sách ảnh trong bộ mẫu

- `images/receipt_authority_scam.png`
- `images/receipt_delivery_scam.png`
- `images/receipt_rental_scam.png`
- `images/receipt_task_scam.png`
- `images/vietqr_sample_01.png`

Các ảnh được giữ nguyên từ repository đầu vào. Trước khi push lên repository công khai, hãy xác nhận quyền sử dụng và rà soát thông tin cá nhân/tài khoản hiển thị trong screenshot. Nếu chưa xác nhận được, giữ repository ở chế độ private hoặc chưa stage nhóm ảnh.

## Chạy toàn bộ QA-1 trên Render

Có thể chạy hai suite bằng một lệnh (script sẽ yêu cầu xác nhận trước khi gửi request):

```powershell
.\.venv\Scripts\python.exe .\scripts\qa1\run_qa1_all_render.py
```

Kết quả chi tiết được lưu trong `scripts/qa1/results/` (thư mục này được Git bỏ qua).
