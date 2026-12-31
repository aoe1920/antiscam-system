-- Khiếu nại và quản trị. Chạy lại nhiều lần được, không xóa dữ liệu cũ.
-- Trên Supabase: mở SQL Editor, dán cả tệp rồi bấm Run.
-- Ảnh giấy tờ cần một bucket Storage riêng tư tên dispute-documents (hoặc tên đặt ở SUPABASE_KYC_BUCKET),
-- tạo tay ở mục Storage với "Public bucket" tắt.

ALTER TABLE evidence_attachments ADD COLUMN IF NOT EXISTS receipt_check JSONB;
ALTER TABLE evidence_attachments ADD COLUMN IF NOT EXISTS receipt_checked_at TIMESTAMP WITH TIME ZONE;

CREATE INDEX IF NOT EXISTS idx_disputes_applicant ON disputes(applicant_id);
CREATE INDEX IF NOT EXISTS idx_disputes_status_deadline ON disputes(status, deadline_at);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
