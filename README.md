# DATN-K64-SV107 — Xây dựng Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện

Repository đồ án tốt nghiệp theo chuẩn **GPRS v1.0**. Loại đồ án: `web_application`.

Ứng dụng Web: src/ theo framework; bắt buộc có kiểm thử API/e2e trong tests/ và docs/api-specification.md.

## Quy ước
- Mỗi tuần: `reports/week-XX/report.yaml` (bắt buộc), `evidence/week-XX/manifest.yaml`, `ai-logs/week-XX.yaml` (nếu dùng AI).
- Task ID và tiêu chí nghiệm thu lấy từ LMS (`.gpmas/tasks.yaml` là bản xuất để tham khảo).
- Commit theo Conventional Commits kèm Task ID, ví dụ `feat(auth): implement login [W04-T01]`.
  Loại: feat, fix, test, docs, refactor, experiment, research, report, evidence, chore.
- Nhánh: `feature/W04-T01-login`, `fix/W04-T02-token`, `experiment/W08-T01-baseline`, `docs/W10-T01-thesis`.
- Nộp tuần trên LMS bằng nút "Nộp phiên bản" — hệ thống tự lấy commit đầu nhánh mặc định; không cần tải tệp lên LMS.
- Chạy `python scripts/validate_submission.py` trước khi nộp.
- Không commit token, mật khẩu, dữ liệu cá nhân hay dữ liệu không có giấy phép.

## Cách chạy
(Điền hướng dẫn cài đặt và chạy.)