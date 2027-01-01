-- Liệt kê tố cáo và cảnh báo khu vực đang nằm ở điểm mặc định cũ (10.762622, 106.682333).
-- Chỉ đọc, không sửa dữ liệu. Các dòng này không có nơi xảy ra thật, quản trị cần xem lại từng dòng.
-- Muốn sửa: mở báo cáo trên trang quản trị, chọn đúng nơi xảy ra hoặc bỏ vị trí.

SELECT sr.id AS report_id,
       sr.status,
       sr.entity_type,
       aa.id AS area_alert_id,
       aa.sent_at,
       sr.created_at
FROM scam_reports sr
LEFT JOIN area_alerts aa ON aa.report_id = sr.id
WHERE (abs(sr.lat - 10.762622) < 0.000001 AND abs(sr.lng - 106.682333) < 0.000001)
   OR (abs(aa.lat - 10.762622) < 0.000001 AND abs(aa.lng - 106.682333) < 0.000001)
ORDER BY sr.created_at DESC;
