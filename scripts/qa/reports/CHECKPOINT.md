# SmartGuard — checkpoint audit toàn dataset (28/12/2026)

## Trạng thái
- Input đúng Project Sources: antiscam-system-new.zip; SHA256 `0f0f5319a614352238218e04986553deae0df04a96f318198cdf3bb5b8cd596d`; CRC PASS.
- Đối chiếu PA01–PA04 các mục liên quan, API schemas/models, SQL, init_postgres/init_neo4j, graph_service, repositories, url_service, vision_service, QA validator và collector exporter.
- Bản source đang dùng có GraphService **không** hỗ trợ URL/TARGETS_URL. Bản scratch work/repo_test trước đó đã có patch ở 2 file Backend graph; chỉ dùng dataset trong bản đó làm baseline, KHÔNG dùng Backend của nó làm chuẩn.
- Canonical SHA256 Graph baseline khớp merge_metadata: 62be4a6fe353050262ba93deee6eac34d8d17014bce25f509ee576bc7998c00f.
- 113 file trong samples và 50 file Backend đã đối chiếu byte với bản ZIP input: không thay đổi. Không có repo Git được checkout từ ZIP; không commit/push. Không gọi endpoint, không ghi DB, không truy cập URL IOC.
- Chưa có bằng chứng về trạng thái phê duyệt production; tất cả phone/bank/url/case/edge đều production_approved=false.

## Đã hoàn thành
- Phone 414 (211+203); Bank 649 (278+371); URL 1743 (1671+72); Graph 250 cases, 1263 nodes, 1013 edges. JSON parse nghiêm ngặt không duplicate key. ID và khóa logic kiểm tra không trùng; tất cả prefix baseline ở 3 IOC files và graph lists khớp nguyên vẹn. Text 1000, NER 500, VietQR 500 giống baseline; text/NER không trùng content chính xác; 105 PNG decode đầy đủ Pillow không hỏng và không trùng byte.
- Phone 414/414 format cơ bản; 1 SERVICE cần mapping HOTLINE theo SQL. Giữ nguyên phone_type nguồn; tạo projection telecom_type.
- Bank 649/649 khớp regex mặc định 6–19 chữ số. Trong static seed catalog 5 ngân hàng: 341 khớp regex, 26 lệch regex, 282 không nằm catalog seed (không kết luận chúng thiếu trong DB thật). Không tự sửa số, không tự bịa bank_id UUID.
- URL 1743/1743 chạy qua chính 2 hàm normalize_url và _decode_idn_domain nguyên bản (AST chỉ lấy method thuần, không khởi tạo service/network). 1735 normalized strings khác, 127 domain khác; 0 va chạm lookup normalized URL trong tập đã kiểm tra. Giữ raw URL, scope, label; dùng projection cho lookup. 72 label null không được tự gán phishing; không mở rộng exact URL sang cả shared host.
- Graph: 0 dangling edge, 0 lệch case/edge danh sách, 0 lỗi trỏ edge/node/case ở các row mới. 6 nhóm BankAccount.value trùng giữa ngân hàng; không gộp. 4 URL node và 4 TARGETS_URL không hỗ trợ bởi GraphService hiện tại, gồm 1 baseline và 3 mới. 250 case có status REPORTED, không thể ghi thành APPROVED. 6 case thiếu source name nhưng có source_url và title; chưa suy diễn tên nguồn. 82 case thiếu source_date, 3 nhóm source_url lặp (5 bản ghi dư, không đồng nghĩa trùng vụ).
- 8 dataset_ref cũ trỏ url_graph_additions.json không hiện diện trong ZIP; kiểm tra handoff/candidate cũ trước khi sửa ref. Nhiều node mới GRAPH_ONLY nhưng hàng IOC có graph_node_id; đang dùng liên kết ID rõ ràng, không tự thay ý nghĩa trạng thái.
- Validator QA-1 bản gốc FAIL vì cố định đúng 5 PNG. Patch chỉ scripts/qa/validate_dataset.py: kiểm tra năm fixture gốc theo tên, chấp nhận PNG bổ sung nhưng kiểm tra tất cả chữ ký. Đã chạy PASS: 1000 text, 500 QR, 500 NER, 105 PNG.
- validate_vn_three_tier.py PASS (19,627 URL source-listed, 2,991 SMS source-label, 120 QR synthetic, 2,000 graph nodes synthetic, 1,356 synthetic edges, 11 case metadata, 0 release-approved IOC). Không thay đổi addon.
- NER local bằng eval_ner_local.py: FAIL F1 89.59% (<90), precision 94.03%, recall 85.55%, exact match 76.2%. Đây là fixture baseline, không phải kết quả do thêm 200 vụ. NFR-2 tổng thể chưa được xác nhận.
- VietQR dùng trực tiếp VisionService.parse_vietqr_tlv offline: FAIL 76/500 sai validity (424/500=84.8%), thêm 50 trường amount/purpose sai trên 35 mẫu; không kiểm tra bank_name qua DB. Các nhóm semantic/CRC/TLV/URL cần review đặc tả; không sửa nhãn expected để ép PASS.
- pHash runtime BLOCKED: imagehash không cài trong executor; ảnh decode PASS không chứng minh pHash hoặc quyền sử dụng.
- Tạo script QA đọc-only `audit_dataset_compat.py`, `build_qa_projection.py`. Projection có 414 phone, 649 bank, 1743 URL, 1263 graph flags, risk UNKNOWN, import_allowed=false; không phải import payload. Không chạm file nguồn/frozen labels.

## File bàn giao / cách chạy Windows
Giải nén checkpoint ZIP ra thư mục tạm. Nếu phê duyệt, copy đúng 3 file dưới scripts/qa/ sang root repo đang dùng. Không thay samples hay backend. Từ root repo:
```powershell
git branch --show-current
git status --short
python scripts/qa/validate_dataset.py
python scripts/qa/validate_vn_three_tier.py
python scripts/qa/audit_dataset_compat.py > qa_audit.json
python scripts/qa/build_qa_projection.py > qa_projection.json
python scripts/qa/eval_ner_local.py
git diff --stat
git diff -- scripts/qa/validate_dataset.py
```
PowerShell cũ có thể dùng cmd /c để redirect UTF-8; chỉ lưu các JSON kết quả ở thư mục tạm, không commit. Script audit có output tình trạng STRUCTURAL_AUDIT_ONLY_NOT_IMPORT_APPROVAL, không exit nonzero cho blocker nội dung; đọc các trường báo cáo. QR test cần pydantic; Pillow optional, nếu thiếu chỉ kiểm chữ ký ảnh. Các file kết quả có sẵn để không cần chạy lại.

## Checkpoint tiếp theo (chưa làm)
1. Rà lại mapping thực tế của catalog DB local (read-only, không dùng credentials Production), 26 regex conflicts, 282 seed-missing, 6 source names, 82 missing dates và 8 ref cũ; tìm bằng chứng về 3 nhóm URL nguồn lặp; dedup toàn batch collector/addon, xác minh online provenance/quyền sử dụng. Không tuyên bố source valid hoặc nonduplicate với external corpus từ kiểm tra này. URL ngày nguồn thiếu nhiều: phone 72, bank 183, URL 1702 (source_date/published_at vắng); giữ null, không bịa.
2. Phân loại QR lỗi backend hay fixture dựa trên tiêu chuẩn/PA02–PA04 và NER lỗi bằng IDs audit; lập bug report Backend, không sửa backend hay expected.
3. Kiểm tra image manifest/quyền sử dụng, cài imagehash offline nếu có, test pHash, text tactic quality và ground truth. Kiểm tra GraphService exact URL, bank number-only và semantics APPROVED cùng Backend owner.
4. Không thấy importer từ 4 JSON samples vào hệ thống trong Python repo đã rà; collector exporter không đồng nghĩa importer. Cần thống nhất với Backend mapping, quyền duyệt lịch sử nguồn, database cô lập. Chỉ tạo QA offline projection/test-only import khi thực sự có cơ chế an toàn, không chuyển REPORTED thành APPROVED/blacklisted. Không import hoặc test live.
5. Chạy web local sau khi có môi trường cô lập; inspect docker-compose / config và endpoint, xác minh cả Supabase/Postgres/Neo4j local trước bất kỳ thao tác ghi; chạy baseline rồi mới data mới. Không coi local web chạy được là production chắc chắn chạy. Git branch qa-data, no git add ., không commit/push tự động.
6. End-to-end import and Web/Android integration NOT_RUN; production readiness BLOCKED. User phê duyệt cuối.
