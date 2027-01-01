-- Mã mời gia đình, quyền xem lịch sử cảnh báo và loại thông báo mà từng máy xử lý được.
-- Chạy lại nhiều lần được. Cần có 01-init.sql và 02-family-groups.sql trước.

CREATE TABLE IF NOT EXISTS family_invite_codes (
    code_hash CHAR(64) PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_family_invite_codes_user ON family_invite_codes(user_id);

-- Có dòng ở đây nghĩa là user_id cho viewer_id xem. Không có dòng là không được xem.
CREATE TABLE IF NOT EXISTS family_history_grants (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    viewer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, viewer_id),
    CHECK (user_id <> viewer_id)
);

CREATE INDEX IF NOT EXISTS idx_family_history_grants_viewer ON family_history_grants(viewer_id);

ALTER TABLE user_devices ADD COLUMN IF NOT EXISTS capabilities TEXT[] NOT NULL DEFAULT '{}';
