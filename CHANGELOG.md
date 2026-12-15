# Changelog

## [v1.0.0-mvp] — 2026-12-13

### Tính năng

- Hoàn thiện hệ thống **PT Manager CRM** theo mô hình **2 vai trò** (PT và Học viên), phân tách bằng JWT + RBAC:
  - **6 module lõi cho PT**: Quản lý khách hàng, Lịch làm việc & Buổi tập, InBody, Tương tác, Cảnh báo khách vắng ≥ 7 ngày, Dashboard tổng hợp.
  - **Cổng Học viên 4 tab** (Tổng quan, Lịch tập, InBody, Hồ sơ) kèm đồng bộ khung giờ khả dụng thời gian thực theo từng request.
  - **Luồng xin đổi lịch 2 chiều**: Học viên gửi yêu cầu, PT duyệt/từ chối sau khi kiểm tra lại khung giờ và tránh trùng lịch.
  - **Zalo OA mô phỏng một chiều**: Học viên gửi tin nhắn, CRM ghi nhận cờ chưa đọc, lưu tin cuối và tạo lịch sử tương tác.

### Giao diện & thương hiệu

- Đồng bộ thương hiệu toàn ứng dụng với `BrandLogo`, cập nhật tiêu đề **PT Manager CRM** và thêm `favicon.svg`.

### Kiểm thử, tái lập & tài liệu

- Bổ sung bộ kiểm thử tự động trong `tests/` (unit + integration) đạt **71/71 test** với 0 lỗi.
- Thiết lập quy trình CI GitHub Actions chạy build backend và toàn bộ test tự động.
- Thêm `scripts/reproduce_results.py` sinh bảng số đo tái lập trong `experiments/results/`.
- Cập nhật đề cương và bảng đối chiếu tuân thủ cho mô hình **2 vai trò** (`docs/proposal-compliance.md`).
- Hoàn thiện kịch bản demo bảo vệ (`defense/demo-script.md`) và bộ **10 ảnh chụp minh chứng** đã ẩn thông tin cá nhân tại `evidence/week-11/screenshots/`.
