# SmartGuard – QA Evaluation Tools

Thư mục này chứa dữ liệu mẫu (`scripts/qa/samples/`) và các công cụ kiểm tra cấu trúc, đo chất lượng thật trên môi trường local hoặc Render. Chạy mọi lệnh từ thư mục gốc repository.

## 1. Kiểm tra cấu trúc dataset (offline)

```powershell
python .\scripts\qa\validate_dataset.py
```

## 2. Đánh giá NER cục bộ

```powershell
python .\scripts\qa\eval_ner_local.py
```

Kết quả được ghi vào `scripts/qa/results/ner_local_evaluation.json`.

## 3. Chạy kiểm thử trên Render

```powershell
python .\scripts\qa\run_live_suite.py --confirm-render-side-effects --allow-external-service-calls
python .\scripts\qa\eval_ner_live.py --confirm-render-side-effects --allow-external-service-calls
```

## 4. Kết quả & báo cáo

- Kết quả JSON/CSV/TXT từng lần chạy nằm tại `scripts/qa/results/` (đã cấu hình trong `.gitignore` gốc).
- Báo cáo tổng hợp chính thức nằm tại [NFR2_ACCURACY_REPORT.md](../../docs/NFR2_ACCURACY_REPORT.md).
