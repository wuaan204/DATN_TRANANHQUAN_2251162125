# Bảng số liệu G2 — DATN-K64-SV107

> Tệp này do `python scripts/reproduce_results.py` sinh tự động từ log đo thật
> trong `evidence/final-audit/logs/` và mã nguồn hiện tại. Không có số liệu ước lượng.

## 1. Tóm tắt

| Chỉ số | Giá trị |
|---|---|
| Hoàn thành tính năng theo đề cương | 10/10 (100.00%) |
| Tính năng PT | 6/6 |
| Tính năng Cổng Học viên | 4/4 |
| Test tự động đạt | 333/333 (100.00%) |
| Build backend | passed (15029 ms) |
| Build frontend | passed (15618 ms) |
| Schema CSDL | 8/8 model (100.00%) |
| Hợp đồng API | 33/33 endpoint (100.00%) |
| API health | online |

## 2. Đối chiếu đề cương với mã nguồn

| Mã | Vai trò | Tính năng | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| PT-01 | PT | Quản lý khách hàng, gói tập, trạng thái | Đạt | `src/backend/src/clients/clients.service.ts`<br>`src/backend/src/clients/clients.controller.ts` |
| PT-02 | PT | Lịch làm việc T2-CN, chặn giờ, buổi tập, hoàn thành transaction | Đạt | `src/backend/src/work-schedule/work-schedule.service.ts`<br>`src/backend/src/sessions/sessions.service.ts`<br>`src/backend/src/sessions/slot-availability.ts` |
| PT-03 | PT | Theo dõi InBody và chênh lệch lần đo | Đạt | `src/backend/src/inbody/inbody.service.ts`<br>`src/my-app/src/pages/progress.jsx` |
| PT-04 | PT | Lịch sử tương tác và việc cần làm tiếp theo | Đạt | `src/backend/src/interactions/interactions.service.ts`<br>`src/my-app/src/pages/clients.jsx` |
| PT-05 | PT | Cảnh báo khách vắng >= 7 ngày | Đạt | `src/backend/src/common/inactive-days.ts`<br>`src/backend/src/dashboard/dashboard.service.ts` |
| PT-06 | PT | Dashboard tổng hợp một lần gọi API | Đạt | `src/backend/src/dashboard/dashboard.service.ts`<br>`src/backend/src/dashboard/dashboard.controller.ts` |
| CL-01 | CLIENT | Cổng Học viên: hồ sơ, gói tập còn lại | Đạt | `src/backend/src/client-portal/client-portal.service.ts`<br>`src/my-app/src/pages/client/profile.jsx` |
| CL-02 | CLIENT | Lịch tập, khung trống ẩn danh, xin đổi lịch | Đạt | `src/backend/src/client-portal/client-portal.service.ts`<br>`src/backend/src/reschedule-requests/reschedule-requests.service.ts`<br>`src/my-app/src/pages/client/sessions.jsx` |
| CL-03 | CLIENT | Tiến độ InBody chỉ đọc | Đạt | `src/backend/src/client-portal/client-portal.service.ts`<br>`src/my-app/src/pages/client/inbody.jsx` |
| CL-04 | CLIENT | Nhắn tin Zalo OA (mô phỏng 1 chiều) | Điều chỉnh | `src/backend/src/client-portal/client-portal.service.ts`<br>`src/my-app/src/components/client/zalo-message-panel.jsx` |

## 3. Bảng đo chi tiết

| Mã số liệu | Nội dung | Giá trị | Đơn vị | Nguồn | Ghi chú |
|---|---|---|---|---|---|
| proposal.feature_completion | Tỉ lệ hoàn thành tính năng theo đề cương (10 tính năng) | 100.00 | % | đối chiếu đề cương với mã nguồn (probe file + marker) | 10/10 tính năng có bằng chứng mã nguồn |
| proposal.pt_features | Tính năng PT đã hiện thực | 6 | /6 | src/backend/src + src/my-app/src | 6 nhóm chức năng PT trong đề cương |
| proposal.client_features | Tính năng Cổng Học viên đã hiện thực | 4 | /4 | src/backend/src/client-portal + src/my-app/src/pages/client | 4 nhóm chức năng học viên trong đề cương |
| proposal.adjusted_items | Hạng mục phải điều chỉnh so với đề cương | 1 | hạng mục | docs/proposal-compliance.md | Zalo OA mô phỏng 1 chiều do chưa có OA doanh nghiệp xác thực |
| test.total | Tổng số test tự động | 333 | test | evidence/final-audit/logs/test-run.log | node:test, chạy trên mã backend đã build |
| test.passed | Số test đạt | 333 | test | evidence/final-audit/logs/test-run.log |  |
| test.failed | Số test lỗi | 0 | test | evidence/final-audit/logs/test-run.log |  |
| test.pass_rate | Tỉ lệ test tự động đạt | 100.00 | % | evidence/final-audit/logs/test-run.log | passed / total |
| test.duration | Thời gian chạy test | 31777.41 | ms | evidence/final-audit/logs/test-run.log |  |
| build.backend.status | Trạng thái build backend (NestJS) | passed |  | evidence/final-audit/logs/backend-build.log | exit_code=0 |
| build.backend.duration | Thời gian build backend | 15029 | ms | evidence/final-audit/logs/backend-build.log | wall-clock đo bằng stopwatch |
| build.frontend.status | Trạng thái build frontend (ZMP/Vite) | passed |  | evidence/final-audit/logs/frontend-build.log | exit_code=0 |
| build.frontend.duration | Thời gian build frontend | 15618 | ms | evidence/final-audit/logs/frontend-build.log | Vite báo built in 13.55s |
| build.frontend.modules | Số module frontend được build | 548 | module | evidence/final-audit/logs/frontend-build.log |  |
| build.frontend.js_bundle | Kích thước JS bundle | 559.55 | kB | evidence/final-audit/logs/frontend-build.log | chưa code-split; có cảnh báo >500 kB |
| build.frontend.css_bundle | Kích thước CSS bundle | 157.79 | kB | evidence/final-audit/logs/frontend-build.log |  |
| database.models | Số model Prisma đã kiểm chứng | 8 | /8 | src/backend/prisma/schema.prisma | Client, Session, InBodyRecord, InteractionLog, User, RescheduleRequest, WorkSchedule, BlockedSlot |
| database.schema_coverage | Độ phủ schema CSDL | 100.00 | % | src/backend/prisma/schema.prisma | 8 model lõi của hệ thống 2 vai trò |
| api.endpoints | Endpoint hợp đồng đã kiểm chứng | 33 | /33 | quét @Controller/@Get/@Post... trong src/backend/src | phát hiện 39 route trong mã nguồn |
| api.endpoint_coverage | Độ phủ hợp đồng API | 100.00 | % | quét controller + test hợp đồng | kiểm tra tĩnh, không phải load test |
| api.health_status | Trạng thái đo API health | online |  | http://127.0.0.1:4000/api/health | 3 lần gọi GET /api/health khi backend đang chạy |
| api.health_latency_avg | Độ trễ trung bình GET /api/health | 64.15 | ms | http://127.0.0.1:4000/api/health | 3 lần gọi khi backend đang chạy |

## 4. Cách tái lập

```bash
# 1. Build backend để test chạy trên mã thật
cd src/backend && npm ci && npx prisma generate && npm run build

# 2. Chạy test và lưu log (DB test cô lập)
node --test --test-concurrency=1 --test-reporter=tap "tests/**/*.test.cjs"

# 3. Sinh lại bảng số (không cần Internet hay database)
python scripts/reproduce_results.py
```

## 5. Giới hạn và tính trung thực

- Số test/build lấy từ log thật trong `evidence/final-audit/logs/`; nếu log thiếu, script
  chạy lại test hoặc đo bundle thật, không điền số giả.
- Độ phủ API là kiểm tra **hợp đồng tĩnh** (route + phân quyền), không phải đo tải.
- Test tích hợp chạy trên PostgreSQL test riêng đã áp dụng migration và dùng HTTP
  NestJS thật; test đơn vị không cần database. Kiểm thử E2E trên Zalo Simulator
  hoặc thiết bị thật vẫn là minh chứng thủ công.
- Zalo OA được đánh dấu **Điều chỉnh**: luồng 1 chiều mô phỏng, ghi trực tiếp vào CRM,
  không gửi qua hạ tầng Zalo do chưa có OA doanh nghiệp được xác thực.
