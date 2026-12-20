# Changelog

## [Unreleased] — 2026-12-20

### Kiểm thử, tái lập & minh chứng tuần 13

- Tái lập trên HEAD `1cf04b0`: build backend (13.459 ms) và frontend Vite (14.617 ms, 543 module, JS 538,31 kB) thành công; chạy 28 tệp/316 ca kiểm thử trên PostgreSQL 19 test cô lập local đạt **316/316 (100%)**, 234/234 ca integration đạt.
- Lần chạy đầu phát hiện 2 kiểm tra tĩnh frontend lỗi thời sau refactor UI `1cf04b0` (`#305` phase5-frontend.test.cjs:91, `#309` phase6b-frontend.test.cjs:42); sau phê duyệt, đã đồng bộ 2 test này theo `PackageSummaryCard` và câu chữ BMI/chiều cao tương đương, chạy lại đạt 316/316; chi tiết tại `evidence/week-13/results/test-reproduction.md`.
- Cập nhật `scripts/reproduce_results.py` và `scripts/validate_g2.py` đọc log tuần 13; sinh lại `experiments/results/metrics_summary.csv/.md`.
- Bổ sung `evidence/week-13/` (log, bảng đối chiếu mục tiêu, rà soát quyển đồ án read-only, rà soát kiểm thử nghiệm thu nội bộ/video, checklist 8 Use Case) và báo cáo tuần 13.
- Khai báo video demo đã nén `evidence/week-12/demo/demo_video.mp4` vào manifest `E-W13-041` (`type: demo_video`, 65.825.543 bytes ~62,8 MiB; 2:36; 1244×680; H.264; không có luồng audio); giữ bản local `defense/demo_video.mp4` được ignore. Ghi nhận trung thực kiểm thử nghiệm thu nội bộ do sinh viên tự thực hiện (chưa có PT/học viên độc lập tham gia, 26 ảnh 19/12/2026 chỉ minh họa giao diện, không phải UAT).
- Xác nhận **Polling chưa được triển khai** trong mã nguồn; đồng bộ hiện tại theo request/lần tải.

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

- Bổ sung bộ kiểm thử tự động trong `tests/` (unit + integration) đạt **71/71 test** với 0 lỗi tại thời điểm phát hành MVP (bộ test hiện tại gồm 28 tệp/316 ca).
- Thiết lập quy trình CI GitHub Actions chạy build backend và toàn bộ test tự động.
- Thêm `scripts/reproduce_results.py` sinh bảng số đo tái lập trong `experiments/results/`.
- Cập nhật đề cương và bảng đối chiếu tuân thủ cho mô hình **2 vai trò** (`docs/proposal-compliance.md`).
- Hoàn thiện kịch bản demo bảo vệ (`defense/demo-script.md`) và bộ **10 ảnh chụp minh chứng** đã ẩn thông tin cá nhân tại `evidence/week-11/screenshots/`.
