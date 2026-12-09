"""
Khởi tạo tự động lược đồ 19 bảng PostgreSQL (01-init.sql) và dữ liệu danh mục ban đầu lên Supabase.
Đọc kết nối từ biến môi trường DATABASE_URL hoặc tệp .env cục bộ.
"""

import os
from pathlib import Path

import psycopg


def _load_dsn() -> str:
    dsn = os.getenv("DATABASE_URL", "")
    if not dsn and Path(".env").exists():
        for line in Path(".env").read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("DATABASE_URL="):
                dsn = line.split("=", 1)[1].strip()
                break
    if not dsn:
        raise RuntimeError("Thiếu biến môi trường DATABASE_URL trong .env")
    return dsn.replace("postgresql+asyncpg://", "postgresql://").replace("postgresql+psycopg://", "postgresql://")


def main() -> None:
    dsn = _load_dsn()
    sql = Path("backend/init-db/01-init.sql").read_text(encoding="utf-8")

    seed_catalog_sql = """
    INSERT INTO banks (bin, code, short_name, name, account_no_regex, is_napas_supported, is_active) VALUES
        ('970415', 'ICB', 'VietinBank', 'Ngân hàng TMCP Công Thương Việt Nam', '^[0-9]{8,16}$', TRUE, TRUE),
        ('970422', 'MB', 'MBBank', 'Ngân hàng TMCP Quân Đội', '^[0-9]{9,15}$', TRUE, TRUE),
        ('970436', 'VCB', 'Vietcombank', 'Ngân hàng TMCP Ngoại Thương Việt Nam', '^[0-9]{10,13}$', TRUE, TRUE),
        ('970407', 'TCB', 'Techcombank', 'Ngân hàng TMCP Kỹ Thương Việt Nam', '^[0-9]{10,14}$', TRUE, TRUE),
        ('970418', 'BIDV', 'BIDV', 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', '^[0-9]{12,14}$', TRUE, TRUE)
    ON CONFLICT (bin) DO NOTHING;

    INSERT INTO incident_categories (code, name, description, base_penalty_score, is_active) VALUES
        ('DEPOSIT_SCAM', 'Lừa đặt cọc phòng trọ / nhà ở', 'Thúc ép chuyển cọc giữ chỗ trước khi xem phòng', 35.0, TRUE),
        ('TASK_SCAM', 'Tuyển CTV nạp tiền làm nhiệm vụ', 'Việc nhẹ lương cao, nạp tiền hưởng hoa hồng đơn hàng ảo', 40.0, TRUE),
        ('AUTHORITY_IMPERSONATION', 'Mạo danh cơ quan công quyền', 'Giả danh công an, viện kiểm sát, tòa án đe dọa rửa tiền', 50.0, TRUE),
        ('PHISHING', 'Giả mạo đường dẫn ngân hàng / dịch vụ công', 'Website đánh cắp thông tin đăng nhập và mã OTP', 45.0, TRUE)
    ON CONFLICT (code) DO NOTHING;

    INSERT INTO malicious_domains (domain, threat_type, target_brand, is_active, reported_count) VALUES
        ('vietcombank-verify-login.com', 'FAKE_BANK', 'Vietcombank', TRUE, 12),
        ('bidv-ibanking-check.vn', 'FAKE_BANK', 'BIDV', TRUE, 9),
        ('dichvucong-capnhat-cccd.net', 'PHISHING', 'Cổng Dịch vụ công', TRUE, 18),
        ('shopee-nhiemvu-ctv.top', 'SCAM_ECOMMERCE', 'Shopee', TRUE, 25)
    ON CONFLICT (domain) DO NOTHING;
    """

    with psycopg.connect(dsn, autocommit=True) as conn:
        with conn.cursor() as cur:
            cur.execute(sql)
            cur.execute(seed_catalog_sql)
            cur.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                ORDER BY table_name;
                """
            )
            tables = [r[0] for r in cur.fetchall()]
            cur.execute("SELECT COUNT(*) FROM system_configs;")
            cfg_count = cur.fetchone()[0]
            cur.execute("SELECT COUNT(*) FROM banks;")
            bank_count = cur.fetchone()[0]

    print(f"Supabase PostgreSQL initialized: {len(tables)} tables")
    for idx, name in enumerate(tables, 1):
        print(f"  {idx:02d}. {name}")
    print(f"Seeded rows -> system_configs: {cfg_count}, banks: {bank_count}")


if __name__ == "__main__":
    main()
