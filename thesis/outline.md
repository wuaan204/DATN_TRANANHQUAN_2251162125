# Dàn ý quyển đồ án tốt nghiệp — DATN-K64-SV107

**Đề tài:** Xây dựng Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện

**Cấu trúc:** 4 chương theo quy chuẩn Khoa CNTT - ĐH Thủy Lợi, phân bổ khối lượng nội dung 20% / 30% / 40% / 10%. Dàn ý này ánh xạ trực tiếp từng chương tới tài liệu thiết kế, mã nguồn và minh chứng đã có trong repository để chuẩn bị viết bản thảo sau mốc đóng băng G2 (20/12).

## 1. Tổng quan phân bổ

| Chương | Nội dung chính | Tỉ trọng | Nguồn tài liệu và mã nguồn chính |
|---|---|---:|---|
| Chương 1 | Tổng quan & Khảo sát | 20% | `docs/proposal.md`, `docs/literature-notes.md`, `docs/mvp-scope.md`, `docs/upgrade-scope.md` |
| Chương 2 | Phân tích & Thiết kế | 30% | `docs/requirements.md`, `docs/use-cases.md`, `docs/architecture.md`, `docs/database-design.md`, `docs/api-specification.md`, `src/backend/prisma/schema.prisma` |
| Chương 3 | Xây dựng & Kiểm thử | 40% | `src/backend/src/`, `src/my-app/src/`, `tests/`, `experiments/results/`, `evidence/week-11/logs/`, `evidence/week-11/screenshots/` |
| Chương 4 | Kết luận | 10% | `docs/proposal-compliance.md`, `defense/demo-script.md`, `experiments/results/metrics_summary.md`, `CHANGELOG.md` |

## 2. Chương 1 — Tổng quan & Khảo sát (20%)

Mục tiêu: trình bày bối cảnh ngành fitness, nhu cầu quản lý khách hàng của Personal Trainer, khảo sát hiện trạng và xác định phạm vi MVP.

- **1.1. Bối cảnh và lý do chọn đề tài:** dựa trên `docs/proposal.md` (tổng quan, mục tiêu, nội dung chính).
- **1.2. Khảo sát tài liệu và nghiên cứu liên quan:** tổng hợp từ `docs/literature-notes.md`.
- **1.3. Khảo sát hiện trạng và phân tích đối thủ:** các sản phẩm quản lý PT, lựa chọn Zalo Mini App; tham chiếu `docs/proposal.md`.
- **1.4. Phạm vi MVP 2 vai trò (PT & Học viên):** đối chiếu `docs/mvp-scope.md` và `docs/upgrade-scope.md`; 6 tính năng PT, 4 tab Cổng Học viên, đồng bộ lịch làm việc, Zalo OA mô phỏng.
- **1.5. Mục tiêu và câu hỏi nghiên cứu:** rút ra từ `docs/proposal.md` và `docs/proposal-compliance.md`.
- **Hình/bảng dự kiến:** sơ đồ bối cảnh, bảng so sánh giải pháp (lưu tại `thesis/figures/`).

## 3. Chương 2 — Phân tích & Thiết kế (30%)

Mục tiêu: mô tả yêu cầu, tác nhân, kiến trúc hệ thống, dữ liệu và hợp đồng API cho mô hình 2 vai trò.

- **2.1. Yêu cầu chức năng và phi chức năng:** `docs/requirements.md` (`FR-PT-xx`, `FR-CL-xx`, `BR-xx`, `NFR-xx`).
- **2.2. Tác nhân và use case:** `docs/use-cases.md` (PT, Học viên, luồng phân quyền RBAC).
- **2.3. Kiến trúc hệ thống:** `docs/architecture.md`; backend NestJS + Prisma, Zalo Mini App React/ZaUI, Cloudflare Named Tunnel.
- **2.4. Thiết kế cơ sở dữ liệu:** `docs/database-design.md` và `src/backend/prisma/schema.prisma` (8 model: `User`, `Client`, `Session`, `InBodyRecord`, `InteractionLog`, `RescheduleRequest`, `WorkSchedule`, `BlockedSlot`).
- **2.5. Thiết kế hợp đồng API:** `docs/api-specification.md` (33/33 endpoint đã kiểm chứng, phân tách role `PT` / `CLIENT`).
- **2.6. Thiết kế giao diện 2 vai trò:** mô tả AppShell cho PT và ClientPortalShell 4 tab; tham chiếu ảnh chụp trong `evidence/week-11/screenshots/`.
- **2.7. Thiết kế kế hoạch kiểm thử:** `docs/test-plan.md`.
- **Hình/bảng dự kiến:** sơ đồ kiến trúc, ERD, bảng endpoint, sơ đồ luồng đổi lịch 2 chiều và Zalo OA mô phỏng.

## 4. Chương 3 — Xây dựng & Kiểm thử (40%)

Mục tiêu: trình bày hiện thực thực tế, kết quả build, kết quả kiểm thử tự động và đánh giá theo đề cương.

- **3.1. Môi trường và công nghệ:** TypeScript, JavaScript, Python; NestJS, React, Prisma, Tailwind CSS, Zalo Mini App (`project.yaml`).
- **3.2. Hiện thực backend:** các module trong `src/backend/src/` gồm auth/RBAC, clients, sessions, inbody, interactions, dashboard, work-schedule, reschedule-requests, client-portal, prisma.
- **3.3. Hiện thực Zalo Mini App:** các trang PT trong `src/my-app/src/pages/`, Cổng Học viên trong `src/my-app/src/pages/client/`, `src/my-app/src/components/BrandLogo.jsx`, `src/my-app/src/context/AppContext.jsx`, `src/my-app/src/services/api.js`.
- **3.4. Kiểm thử tự động:** 5 tệp trong `tests/unit/` và `tests/integration/`, kết quả 71/71 test đạt, 0 lỗi (`evidence/week-11/logs/test-run.log`).
- **3.5. Kết quả build và số đo kỹ thuật:** `experiments/results/metrics_summary.md`, `experiments/results/metrics_summary.csv`, log build tại `evidence/week-11/logs/backend-build.log` và `evidence/week-11/logs/frontend-build.log`.
- **3.6. Đối chiếu đề cương 2 vai trò:** `docs/proposal-compliance.md` (Đạt / Điều chỉnh / Chưa; giải thích Zalo OA mô phỏng và đồng bộ theo request).
- **3.7. Minh chứng giao diện:** 10 ảnh chụp đã ẩn thông tin cá nhân trong `evidence/week-11/screenshots/`:
  - `01-auth-login-2role.jpg`
  - `02-pt-dashboard-desktop.jpg`
  - `03-pt-clients-filters.jpg`
  - `04-pt-schedule-real-calendar.jpg`
  - `05-pt-working-schedule-config_1.jpg`
  - `05-pt-working-schedule-config_2.jpg`
  - `06-pt-inbody-delta-interactions_1.jpg`
  - `06-pt-inbody-delta-interactions_2.jpg`
  - `07-client-portal-reschedule.jpg`
  - `08-client-zalo-oa-and-pt-approval.jpg`
- **3.8. Kết quả thử nghiệm và hạn chế:** dựa trên `experiments/results/metrics_summary.md` và `docs/proposal-compliance.md`; nêu rõ giới hạn Zalo OA mô phỏng, đồng bộ không dùng WebSocket/push.
- **Hình/bảng dự kiến:** ảnh màn hình từ `evidence/week-11/screenshots/`, bảng kết quả test/build, bảng đối chiếu đề cương.

## 5. Chương 4 — Kết luận (10%)

Mục tiêu: tổng kết kết quả đạt được, hạn chế, bài học kinh nghiệm và hướng phát triển.

- **4.1. Kết quả đạt được:** tóm tắt MVP 2 vai trò từ `CHANGELOG.md` và `experiments/results/metrics_summary.md`.
- **4.2. Hạn chế:** Zalo OA chưa tích hợp chính thức, chưa có WebSocket/SSE/push, chưa đổi mật khẩu học viên (theo `docs/proposal-compliance.md`).
- **4.3. Hướng phát triển:** tích hợp Zalo OA/ZNS chính thức, đồng bộ thời gian thực, mở rộng nhiều PT/multi-tenant.
- **4.4. Bài học kinh nghiệm:** quy trình kiểm thử tự động, CI và quản lý minh chứng theo tuần.
- **4.5. Tài liệu tham khảo:** cập nhật `thesis/references.bib` từ `docs/literature-notes.md`.

## 6. Kế hoạch triển khai viết bản thảo

1. Sau khi chốt video demo end-to-end và đóng băng G2 ngày 20/12, khóa phạm vi nội dung theo `docs/proposal-compliance.md`.
2. Viết bản thảo Chương 1 và Chương 2 từ các tài liệu đã có trong `docs/` và sơ đồ trong `src/backend/prisma/schema.prisma`.
3. Viết Chương 3 gắn trực tiếp với mã nguồn trong `src/`, kết quả trong `experiments/results/` và ảnh minh chứng trong `evidence/week-11/screenshots/`.
4. Hoàn thiện Chương 4 và danh mục tài liệu tham khảo, biên tập thống nhất thuật ngữ và định dạng theo quy chuẩn Khoa CNTT - ĐH Thủy Lợi.
5. Lưu bản thảo từng chương trong `thesis/chapters/` và hình vẽ trong `thesis/figures/`.
