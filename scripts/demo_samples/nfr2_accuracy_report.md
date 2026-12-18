# SmartGuard – QA-1: Báo cáo đo NFR-2

**Ngày kiểm thử:** 18/12/2026
**API:** `https://smartguard-hcmus-api.onrender.com/api/v1`
**Phạm vi:** NER, tactic classification bổ trợ, VietQR/QR-image và pHash.

## 1. Tóm tắt trạng thái

| Hạng mục | Kết quả đã quan sát | Trạng thái nghiệm thu |
|---|---|---|
| Dataset văn bản | 32 mẫu: 22 SCAM, 10 CLEAN | Đạt số lượng QA-1; nguồn hỗn hợp paraphrase và synthetic |
| Dataset VietQR | 10 payload: 5 hợp lệ, 5 không hợp lệ | Đạt số lượng QA-1; toàn bộ payload tổng hợp |
| Ảnh | 5 PNG | Đạt số lượng; cần hoàn thiện rà soát quyền sử dụng/nguồn ảnh trước khi public |
| NER Render | Micro P=80.95%, R=77.27%, F1=79.07%; exact sample 10/16 | Chưa đạt ngưỡng tham chiếu 90% |
| VietQR Render trước bản vá | 8/10 khớp kỳ vọng (80%); VQR-09 và VQR-10 FAIL | Chưa đạt |
| VietQR sau bản vá local | `test_vision.py`: 12 PASS; toàn bộ `backend/tests`: 64 PASS | Test local PASS; chưa xác minh bản vá trên Render |
| QR-image | Lần kiểm thử Render trước bản vá: payload giải mã chính xác nhưng `is_valid` sai với payload thiếu Tag 38 | Chưa xác minh lại trên Render sau bản vá |
| pHash | 4/4 ảnh có pHash; khoảng cách đối chiếu trả về 64 do không có approved reference hashes | Chưa đo được độ chính xác đối sánh ảnh |
| Báo cáo thật/Neo4j | Chưa submit, chưa approve, chưa xác minh node/edge trên AuraDB | Chưa hoàn thành |

## 2. NER – kết quả Render trên tập tổng hợp có ground truth

Tập `ner_eval_samples.json` có 16 mẫu synthetic controlled. Toàn bộ 16 request nhận HTTP 200.

| Loại thực thể | TP | FP | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|
| Số điện thoại | 3 | 0 | 2 | 100.00% | 60.00% | 75.00% |
| Số tài khoản | 4 | 3 | 1 | 57.14% | 80.00% | 66.67% |
| URL | 6 | 1 | 2 | 85.71% | 75.00% | 80.00% |
| Social profile | 4 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| **Micro** | **17** | **4** | **5** | **80.95%** | **77.27%** | **79.07%** |

Khớp toàn bộ thực thể trên từng mẫu: 10/16 (62.50%).

### Sai lệch cụ thể

| Mẫu | Sai lệch |
|---|---|
| NER-P03 | Bỏ sót số điện thoại dạng `+84`; nhận nhầm phần số `84912345678` thành bank account |
| NER-P04 | Bỏ sót số cố định `0281234567`; nhận nhầm thành bank account |
| NER-B04 | Bỏ sót bank account 7 chữ số `1234567` |
| NER-U02 | Lấy thừa dấu chấm cuối URL |
| NER-U03 | Bỏ sót URL dạng `www...` không có scheme |
| NER-C01 | Nhận nhầm mã đơn hàng `202612180945` thành bank account |

**Kết luận NER:** Micro F1 79.07% là chỉ số F1 trên tập tổng hợp 16 mẫu, không được gọi là Accuracy. Kết quả này thấp hơn ngưỡng tham chiếu 90%; cần Backend xử lý regex/logic và QA kiểm thử hồi quy sau khi triển khai.

## 3. VietQR và QR image

### Render trước bản vá

| Payload | Expected | Actual | Kết quả |
|---|---|---|---|
| VQR-01 đến VQR-08 | Theo nhãn/fields trong dataset | Khớp kỳ vọng | 8 PASS |
| VQR-09 | Không hợp lệ do thiếu Tag 38 | HTTP 200, được chấp nhận | FAIL |
| VQR-10 | Không hợp lệ do CRC sai | HTTP 200, được chấp nhận | FAIL |

Tỷ lệ khớp: 8/10 = 80.00%.

Ảnh `vietqr_sample_01.png` giải mã được chuỗi payload chính xác trong lần kiểm thử trước bản vá, nhưng API báo payload hợp lệ dù thiếu Tag 38.

### Bản vá local

Bản vá local bổ sung kiểm tra Tag 38, CRC-16/CCITT-FALSE và cấu trúc TLV. QA ghi nhận:

- `backend/tests/test_vision.py`: 12 passed.
- `backend/tests`: 64 passed.

**Chưa có lần chạy 10 payload và ảnh QR trên Render sau khi Backend tích hợp/deploy bản vá.** Vì vậy không được ghi VietQR Production đã đạt 100%.

## 4. pHash

Bốn ảnh chứng từ trả về pHash thành công:

| Ảnh | pHash | Hamming distance trả về |
|---|---|---:|
| `receipt_rental_scam.png` | `8fb1b1c6f0f0d087` | 64 |
| `receipt_task_scam.png` | `c6b469e9b42ad16a` | 64 |
| `receipt_authority_scam.png` | `bfd0c3d0c9e0cb64` | 64 |
| `receipt_delivery_scam.png` | `a3dd867ad8255925` | 64 |

Chưa có hash từ báo cáo `APPROVED` để làm tập tham chiếu; kết quả distance 64 không chứng minh thuật toán có độ chính xác cao hoặc thấp. Kiểm tra ngưỡng Hamming cục bộ đã xác nhận d=0,1,10 được chấp nhận và d=11,64 bị loại. Cần cặp ảnh tham chiếu gốc/biến đổi và negative controls để đánh giá tích hợp.

## 5. Tactic classification – chỉ số bổ trợ, không phải NFR-2

Trên 32 mẫu văn bản qua `/verify/post`:

- Exact tactic match: 11/32 (34.38%).
- Micro Precision: 85.71%; Recall: 29.27%; F1: 43.64%.
- CLEAN false positives: 2/10.

Đây là kết quả chất lượng phân loại tactic, không gộp vào điểm NFR-2 vì tiêu chí NFR-2 được mô tả cho NER, QR/VietQR và ngưỡng pHash.

## 6. Luồng report và Neo4j – đang bị chặn

QA chưa đăng ký tài khoản, chưa gửi `/reports/submit`, chưa moderation `APPROVED` và chưa xác minh graph trên AuraDB.

Rà soát source snapshot đã thấy các rủi ro cần Backend xác nhận trước khi nạp dữ liệu thật:

1. `submit_report()` tạo `report_id` dạng `rep_...` ở RAM; `SupabasePgStore.insert_report()` tự sinh UUID DB riêng và không trả ID đó về để đồng bộ.
2. `insert_report()` nuốt ngoại lệ DB (`except Exception: pass`), do đó cần xác minh persistence thay vì chỉ dựa HTTP 201.
3. `moderate_report()` tìm report trong `REPORT_STORE` RAM.
4. `OutboxSyncService.sync_approved_report()` vẫn có thể ghi `SYNCED` vào registry RAM khi `neo4j_driver` là `None`, không chứng minh Neo4j đã ghi dữ liệu.

Đây là phát hiện từ source snapshot trong ZIP, không phải xác nhận độc lập rằng phiên bản Render hiện tại chắc chắn giống hệt source này. Cần Backend xác minh bản deploy và sửa/khẳng định luồng persistence trước khi submit báo cáo thật.

## 7. Kết luận NFR-2

**Chưa đủ cơ sở xác nhận NFR-2 đạt >=90%.** Hiện có một phép đo NER controlled synthetic với Micro F1=79.07%, VietQR Render trước bản vá 80%, bản vá mới chỉ được kiểm thử local, và pHash chưa có reference set để tính precision/recall. NER/VietQR/pHash phải được trình bày riêng theo đúng metric và ground truth; không lấy trung bình các tỷ lệ để tạo một con số NFR-2 tổng hợp.

## 8. Việc còn lại trước khi đóng QA-1

1. Backend xác nhận/integrate bản vá VietQR và deploy; QA chạy lại 10 payload + QR image trên Render.
2. Backend xử lý hoặc xác nhận các lỗi NER; QA chạy lại 16 mẫu và ghi nhận hồi quy.
3. Bổ sung cặp ảnh pHash gốc/biến đổi cùng negative controls; kiểm tra approved hash được đọc từ DB.
4. Backend xác nhận report ID, lưu DB, moderation persistence và Neo4j sync thực sự.
5. Sau xác nhận an toàn, đăng ký tài khoản, submit hồ sơ có nguồn hợp lệ, phối hợp approve và kiểm tra node/relationship trực tiếp trên AuraDB.
6. Cập nhật bảng kết quả cuối cùng và bằng chứng; chỉ kết luận đạt NFR-2 nếu từng tiêu chí có metric và ground truth đạt ngưỡng PA04.
