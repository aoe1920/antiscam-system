# SmartGuard – QA-1: Báo cáo đo NFR-2

**Ngày cập nhật:** 20/12/2026
**Phiên bản Backend kiểm thử:** `2d5f58c` (Render Singapore)
**API:** `https://smartguard-hcmus-api.onrender.com/api/v1`
**Phạm vi:** Trích xuất thực thể (NER), phân loại thủ đoạn (tactic), giải mã VietQR / ảnh QR, đối sánh pHash và dữ liệu báo cáo/đồ thị Neo4j AuraDB.

## 1. Tóm tắt kết quả nghiệm thu

| Hạng mục | Kết quả đo thực tế trên Render | Trạng thái |
|---|---|---|
| Dataset văn bản (`text_samples.json`) | 32 mẫu (22 SCAM, 10 CLEAN); nguồn hỗn hợp paraphrase từ cảnh báo công khai và đối chứng tổng hợp | Đạt |
| Dataset VietQR (`vietqr_samples.json`) | 10 payload tổng hợp (5 hợp lệ, 5 không hợp lệ) | Đạt |
| Ảnh chứng từ & QR (`images/`) | 5 ảnh PNG hợp lệ (4 biên lai minh họa đã ẩn PII, 1 ảnh QR tổng hợp) | Đạt |
| Phân loại tactic (`/verify/post`) | **32/32** khớp tuyệt đối; micro **P=100.00%, R=100.00%, F1=100.00%**; FP trên CLEAN: **0/10** | Đạt (`>= 90%`) |
| NER (`/verify/post` trên `ner_eval_samples.json`) | **16/16** mẫu khớp tuyệt đối; micro **P=100.00%, R=100.00%, F1=100.00%** | Đạt (`>= 90%`) |
| VietQR (`/verify/vietqr`) | **10/10** khớp kỳ vọng (`VQR-01..05` HTTP 200 hợp lệ; `VQR-06..10` HTTP 400 từ chối đúng cả thiếu Tag 38 và sai CRC) | Đạt (`>= 90%`) |
| QR Image (`/verify/qr-image`) | `vietqr_sample_01.png`: `raw_payload_exact_match=True`, `validity_match=True` | Đạt |
| pHash (`/verify/image-phash`) | Đã lưu 4 hash tham chiếu từ báo cáo `APPROVED`; thử lại `receipt_authority_scam.png` cho `min_hamming_distance=0`, `penalty_score=100.0` | Đạt |
| Báo cáo thật & Neo4j AuraDB | 4 báo cáo tên miền độc hại thật ở trạng thái `APPROVED` / `SYNCED`, 4 cạnh `TARGETS_DOMAIN` trên Neo4j, 4 `area_alerts` | Đạt |

## 2. Chi tiết NER (`ner_eval_samples.json` — 16 mẫu tổng hợp có ground truth)

Toàn bộ 16 request lên Render trả HTTP 200 và khớp toàn bộ thực thể (tăng từ **F1 = 79.07%** ngày 18/12 lên **100.00%** ngày 20/12).

| Loại thực thể | TP | FP | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|
| Số điện thoại (`phone_numbers`) | 5 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| Số tài khoản (`bank_accounts`) | 5 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| URL (`urls`) | 8 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| Social profile (`social_profiles`) | 4 | 0 | 0 | 100.00% | 100.00% | 100.00% |
| **Micro** | **22** | **0** | **0** | **100.00%** | **100.00%** | **100.00%** |

## 3. Chi tiết VietQR & QR Image

- `VQR-01` đến `VQR-05`: HTTP 200, `accepted=True`, khớp trường dữ liệu kỳ vọng.
- `VQR-06` đến `VQR-10`: HTTP 400, `accepted=False` (bao gồm `VQR-09` thiếu Tag 38 và `VQR-10` sai checksum CRC).
- `vietqr_sample_01.png` qua `/verify/qr-image`: HTTP 200, giải mã đúng payload và xác thực `is_valid` đúng.

## 4. Báo cáo đã duyệt (`APPROVED`) & Đồng bộ Neo4j AuraDB

Các báo cáo sử dụng **4 tên miền lừa đảo thật** đã có sẵn trong bảng `malicious_domains` (không gán nhãn lừa đảo lên số điện thoại/số tài khoản cá nhân giả định), đính kèm 4 ảnh biên lai minh họa đã ẩn thông tin cá nhân để tạo hash tham chiếu pHash và cảnh báo bán kính 3 km quanh khu vực FIT HCMUS:

| Report ID | Tên miền thật | Loại vụ việc | pHash | Sync Neo4j |
|---|---|---|---|---|
| `6ec893da-a1b2-497d-aeb6-0b5d0e715f4b` | `interbank.it-support-desk.com` | `AUTHORITY_IMPERSONATION` | `bf9acae0c1e0c13e` | `SYNCED` |
| `a4f5fdba-1338-46cf-bfbe-25f14d03f695` | `chasebankservice.blogspot.com` | `BANK_PHISHING` | `a31ba6f6dca50929` | `SYNCED` |
| `e7b6c403-376c-43ca-a600-8702e4e5a82a` | `netflix-login.blogspot.com` | `RENTAL_DEPOSIT_SCAM` | `8fb1b1c7f0d03386` | `SYNCED` |
| `c9edd7dd-00db-4b69-a9ba-7ea3e48ada1d` | `facebookuserlogin.blogspot.com` | `TASK_COMMISSION_SCAM` | `c6b469a1b42ad56e` | `SYNCED` |

Kiểm chứng trực tiếp sau khi duyệt:
- Supabase PostgreSQL: `scam_reports` (`APPROVED`, `SYNCED`) = **4**, `image_hashes` = **4**, `evidence_attachments` = **4**, `area_alerts` = **4**.
- Neo4j AuraDB: `Domain` = **2.837**, `ScamReport` = **4**, `TARGETS_DOMAIN` = **4**.
- Render `/api/v1/graph/entity-tree?entity_type=domain&entity_value=interbank.it-support-desk.com`: trả về đầy đủ nút `Domain`, nút `ScamReport` và cạnh `TARGETS_DOMAIN`.
- Render `/api/v1/alerts/nearby?lat=10.762622&lng=106.682333&radius_km=3`: trả về đủ **4** cảnh báo trong bán kính 0–827 m.
- Render `/api/v1/verify/image-phash` với `receipt_authority_scam.png`: `is_duplicate_scam_image=True`, `min_hamming_distance=0`, `penalty_score=100.0`.
