# Bảng đối chiếu đề cương — DATN-K64-SV107

**Đề tài:** Xây dựng Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện
**Sinh viên thực hiện:** Trần Anh Quân — Lớp 64HTTT3 — MSSV 2251162125
**Đề cương đối chiếu:** bản cập nhật mô hình **2 vai trò** (PT và Học viên), mục 1.1–1.3
**Vai trò trong hệ thống:** PT (quản trị) và Client (Học viên tự phục vụ), phân tách bằng RBAC
**Mốc mã nguồn:** commit `d017fee` + cây làm việc ngày 23/12/2026 (sau nâng cấp Polling + InBody)
**Phạm vi kiểm tra:** `src/backend/` (NestJS + Prisma), `src/my-app/` (React/ZaUI), `tests/`, `evidence/final-audit/logs/`, `evidence/inbody-ui/`

> Quy ước trạng thái:
> **Đạt** — đã hiện thực và có bằng chứng trong mã nguồn/log.
> **Điều chỉnh** — đáp ứng mục tiêu nhưng khác cách làm ban đầu, có giải thích ở mục 3.
> **Chưa** — không hiện thực; tất cả các mục `Chưa` dưới đây đều nằm ngoài phạm vi đề cương.

## 1. Kết luận nhanh

| Nhóm nội dung | Đạt | Điều chỉnh | Chưa | Ghi chú |
|---|---:|---:|---:|---|
| Phân quyền 2 vai trò (PT & Học viên) | 5 | 0 | 0 | JWT + RBAC + cách ly dữ liệu |
| 6 tính năng lõi của PT | 6 | 0 | 0 | Đúng mục 1.2 của đề cương |
| 4 tính năng Cổng Học viên | 3 | 1 | 0 | Zalo OA mô phỏng 1 chiều |
| Đồng bộ lịch làm việc PT ↔ Học viên | 3 | 0 | 0 | Polling 2s + Refresh on Focus/Visibility; không WebSocket/SSE/push |
| Zalo OA | 0 | 1 | 1 | Tích hợp chính thức nằm ngoài phạm vi |
| Nội dung ngoài phạm vi | 0 | 0 | 8 | Đề cương đã loại trừ |
| **Tổng** | **17** | **2** | **9** | Không có mục nào trong phạm vi cam kết ở trạng thái `Chưa` |

Trong phạm vi cam kết: **6/6 tính năng PT**, **4/4 tính năng Cổng Học viên** (1 mục điều chỉnh cách làm là Zalo OA mô phỏng), **5/5 nhóm phân quyền 2 vai trò** và **3/3 nhóm đồng bộ lịch làm việc** đã có bằng chứng trong mã nguồn.

## 2. Bảng đối chiếu chi tiết

| ID | Mục đề cương | Cam kết | Kết quả thực tế | Trạng thái | Minh chứng |
|---|---|---|---|---|---|
| A-01 | 1.1 | Đăng nhập bằng SĐT + mật khẩu, băm bcrypt, JWT 7 ngày, mọi API nghiệp vụ qua `JwtAuthGuard` và `RolesGuard` | Đã hiện thực; mật khẩu so sánh bằng `bcryptjs.compare`, JWT ký qua `JwtModule` với hạn 7 ngày; mỗi controller nghiệp vụ khai báo `@UseGuards(JwtAuthGuard, RolesGuard)`, guard do `AuthModule` toàn cục cung cấp | Đạt | `src/backend/src/auth/auth.service.ts`, `auth.module.ts`, `jwt-auth.guard.ts`, `roles.guard.ts` |
| A-02 | 1.1 | Tự cấp tài khoản CLIENT khi PT tạo hồ sơ, cùng transaction, mật khẩu khởi tạo sinh ngẫu nhiên hiển thị một lần, không có đăng ký công khai | `ClientsService.create()` tạo `Client` + `User` role `CLIENT` trong một transaction, dùng `generateInitialPassword()`, chỉ trả `initialPassword` trong response tạo; không tồn tại route đăng ký. Tài khoản seed/demo dùng mật khẩu demo cố định `123456` | Đạt | `src/backend/src/clients/clients.service.ts`, `src/backend/src/common/password.ts` |
| A-03 | 1.1 | Lưu trữ hồ sơ thì khóa tài khoản (403), giữ nguyên lịch sử | `AuthService.login()` chặn `CLIENT` có `client.isArchived`; xóa học viên là xóa mềm | Đạt | `auth.service.ts`, `clients.service.ts` |
| A-04 | 1.1 | `clientId` luôn lấy từ JWT; học viên không đọc dữ liệu người khác; khung đã đặt che danh tính | `ClientPortalService` và `RescheduleRequestsService` đọc `user.clientId`; truy vấn luôn lọc theo `clientId`; yêu cầu đổi lịch của người khác trả 404; Availability Engine trả `Đã có lịch` cho CLIENT | Đạt | `client-portal.service.ts`, `reschedule-requests.service.ts`, `sessions/slot-availability.ts` |
| A-05 | 1.1 | Giao diện rẽ nhánh sau đăng nhập: PT vào khu quản trị, Học viên vào Cổng Học viên 4 tab | `RootShell` chọn `AppShell` hoặc `ClientPortalShell`; CLIENT chỉ gọi các API `/client-portal/*` và `/reschedule-requests` | Đạt | `src/my-app/src/context/AppContext.jsx`, `components/layout.jsx`, `pages/login.jsx` |
| B-01 | 1.2.1 | Quản lý khách hàng: thêm, xem, sửa, lưu trữ mềm; gia hạn gói; trạng thái Đang tập/Tạm nghỉ/Hết hạn; giữ lịch sử | Đủ CRUD + `renew` + `remove` xóa mềm; trạng thái lưu trên `Client.status`; lịch sử buổi tập/InBody/ghi chú còn nguyên | Đạt | `src/backend/src/clients/clients.service.ts`, `clients.controller.ts`, `src/my-app/src/pages/clients.jsx` |
| B-02 | 1.2.2 | Lịch làm việc T2–CN trên 7 khung giờ; chặn ngày/giờ kèm lý do; xếp, đổi, hủy, vắng; hoàn thành trong transaction; duyệt yêu cầu sau khi kiểm tra lại khung giờ | `WorkSchedule` 7 dòng + `BlockedSlot` unique theo ngày/giờ; `SessionsService.complete()` chạy trong `$transaction`, kiểm tra đã đến/quá thời điểm kết thúc (UTC+7), trừ đúng 1 buổi, đồng bộ `progressText`; `approve()` kiểm tra lại bằng `assertSlotBookable` | Đạt | `work-schedule/work-schedule.service.ts`, `sessions/sessions.service.ts`, `reschedule-requests/reschedule-requests.service.ts`, `components/work-schedule-panel.jsx`, `pages/workouts.jsx` |
| B-03 | 1.2.3 | Nhập, sửa, xóa InBody (cân nặng, mỡ, cơ, BMI); tự tính chênh lệch so với lần đo trước | Đủ CRUD InBody; component dùng chung `InBodyAnalytics` hiển thị 4 thẻ chỉ số + biểu đồ đường tương tác, bộ lọc 1/3/6 tháng/tất cả, delta so với lần trước và trong giai đoạn; đơn vị kg/%/điểm %/kg/m²; dữ liệu thiếu hiển thị `--`, không tự chuyển thành 0 | Đạt | `src/backend/src/inbody/inbody.service.ts`, `inbody.controller.ts`, `src/my-app/src/pages/progress.jsx`, `src/my-app/src/components/inbody/InBodyAnalytics.jsx`, `src/my-app/src/utils/inbodyAnalytics.mjs` |
| B-04 | 1.2.4 | Lịch sử tương tác, việc cần làm tiếp theo, đánh dấu đã xử lý, trạng thái tin Zalo | `InteractionLog` có `content`, `nextAction`, `isActionDone`; API tạo, xem, bật/tắt trạng thái; giao diện hiển thị timeline và cờ Zalo | Đạt | `src/backend/src/interactions/interactions.service.ts`, `interactions.controller.ts`, `src/my-app/src/pages/clients.jsx` |
| B-05 | 1.2.5 | **Cảnh báo học viên lâu ngày chưa tập**, không dùng AI | `calcInactiveDaysFromWorkout()` tính theo `lastWorkoutDate`, fallback `createdAt` khi chưa từng hoàn thành; `DashboardService` chỉ lấy học viên chưa lưu trữ, `Đang tập`, lọc `inactiveDays >= 7`, sắp xếp lâu nhất trước; không dùng `lastInteractionAt`; ghi chú/liên hệ/nhắn tin không đặt lại mốc | Đạt | `src/backend/src/common/inactive-days.ts`, `dashboard/dashboard.service.ts`, `src/my-app/src/pages/dashboard.jsx` |
| B-06 | 1.2.6 | Dashboard tổng hợp một lần gọi API | `getSummary()` gom 8 truy vấn bằng `Promise.all`, trả tổng khách, đang tập, buổi trong tuần, InBody, chờ Zalo, buổi hôm nay, yêu cầu chờ duyệt, danh sách cảnh báo học viên lâu ngày chưa tập | Đạt | `src/backend/src/dashboard/dashboard.service.ts`, `dashboard.controller.ts`, `src/my-app/src/pages/dashboard.jsx` |
| C-01 | 1.3.1 | Học viên xem hồ sơ, mục tiêu, trạng thái, số buổi còn lại; không thấy ghi chú nội bộ | `getProfile()` dùng `select` không có `note`, trả `remainingSessions`; giao diện Hồ sơ hiển thị tiến độ gói | Đạt | `src/backend/src/client-portal/client-portal.service.ts`, `src/my-app/src/pages/client/profile.jsx` |
| C-02 | 1.3.2 | Học viên xem lịch tập, khung trống thật, khung bị chặn; khung đã đặt chỉ hiện “Đã có lịch”; gửi và theo dõi yêu cầu đổi lịch | `getSessions()` lọc theo `clientId`; Availability Engine dùng chung; `sessions.jsx` tải lại khung giờ khi đổi ngày; trạng thái PENDING/APPROVED/REJECTED kèm `ptNote` | Đạt | `client-portal.service.ts`, `reschedule-requests.service.ts`, `src/my-app/src/pages/client/sessions.jsx` |
| C-03 | 1.3.3 | Học viên xem lịch sử InBody và chênh lệch, chỉ đọc | `getInbody()` chỉ trả bản ghi của `clientId` trong JWT; trang InBody dùng chung `InBodyAnalytics` (4 thẻ 2x2 mobile, biểu đồ tương tác, bộ lọc thời gian, lịch sử dưới biểu đồ), không có nút sửa/xóa | Đạt | `client-portal.service.ts`, `src/my-app/src/pages/client/inbody.jsx`, `src/my-app/src/components/inbody/InBodyAnalytics.jsx` |
| C-04 | 1.3.4 | Gửi nhanh nội dung tới PT qua Zalo OA; CRM bật cờ chưa đọc, lưu tin cuối, tạo lịch sử tương tác, hiện trạng thái chờ/đã tiếp nhận | Luồng **mô phỏng 1 chiều** đã chạy: `POST /api/client-portal/zalo-message` ghi `Client.hasUnreadZalo`, `lastZaloMessage`, `lastZaloTime`, `lastInteractionAt` và tạo `InteractionLog`; không gửi qua hạ tầng Zalo | Điều chỉnh | `src/backend/src/client-portal/client-portal.service.ts`, `client-portal.controller.ts`, `src/my-app/src/components/client/zalo-message-panel.jsx` |
| D-01 | 1.2.2 + 1.3.2 | PT và Học viên thấy cùng một lịch làm việc, cùng thứ tự ưu tiên khung giờ | Một `buildSlotAvailability()` dùng chung cho GET availability, PT tạo/đổi lịch, CLIENT tạo yêu cầu và PT duyệt; thứ tự: nghỉ → ngoài giờ → chặn → đã đặt → trống | Đạt | `src/backend/src/sessions/slot-availability.ts`, `sessions.service.ts`, `reschedule-requests.service.ts` |
| D-02 | 1.2.2 + 1.3.2 | Thay đổi lịch làm việc/chặn giờ của PT được phản ánh trên Cổng Học viên | Sau mỗi lần lưu lịch hoặc chặn giờ, frontend gọi lại work-schedule và làm mới khung giờ; scheduler polling theo màn hình phát tín hiệu refresh âm thầm cho panel/bảng ca trống đang mở sau chu kỳ thành công; phiên khác nhận thay đổi khi quay lại ứng dụng/focus hoặc trong chu kỳ Polling kế tiếp (không đảm bảo tức thời); backend kiểm tra lại khi ghi nên không thể đặt vào khung vừa chặn | Đạt | `src/my-app/src/context/AppContext.jsx`, `components/work-schedule-panel.jsx`, `pages/client/sessions.jsx`, `src/my-app/src/utils/syncScheduler.mjs` |
| D-03 | 1.3.2 (diễn giải “real-time”) | Cập nhật thay đổi gần thời gian thực tới thiết bị đang mở (WebSocket/SSE/push hoặc Polling được chấp thuận) | Đã triển khai **Polling 2.000 ms** cấu hình tập trung (`syncScheduler.mjs`) kết hợp **Refresh on Focus/Visibility/pageshow/online/Zalo resume**, polling theo vai trò + màn hình đang hoạt động, tạm dừng khi tab ẩn/Zalo `AppPaused`, một chu kỳ tại một thời điểm, gộp trigger trùng, chống response cũ ghi đè, tạm nhường khi mutation, backoff 4→8→16→30 giây và reset 2 giây khi thành công. Không dùng WebSocket/SSE/push; không đảm bảo cập nhật tức thời hay tối đa 2 giây; backend vẫn chặn trùng khi ghi | Đạt | `src/my-app/src/utils/syncScheduler.mjs`, `src/my-app/src/context/AppContext.jsx`, `src/backend/src/sessions/slot-availability.ts` |
| E-01 | 1.3.4 | Luồng Zalo OA một chiều để minh hoạ | Đã mô phỏng đúng một chiều Học viên → CRM của PT; không có hội thoại hai chiều, không có socket, không gửi tin thật | Điều chỉnh | `client-portal.service.ts` (`sendZaloMessage`), `zalo-message-panel.jsx` |
| E-02 | 1.3.4 + mục 2 | Tích hợp Zalo OA chính thức: đăng ký OA doanh nghiệp, webhook xác thực, gửi tin qua OA/ZNS | Không thực hiện vì cần pháp nhân/doanh nghiệp và xác thực OA; endpoint `/clients/:id/zalo-webhook` chỉ là giả lập nội bộ, không đăng ký với Zalo | Chưa | `src/backend/src/clients/clients.controller.ts` (route mô phỏng), `docs/proposal.md` mục 2 |
| F-01 | Mục 2 | Thanh toán, hóa đơn | Không hiện thực — ngoài phạm vi đề cương | Chưa | `docs/proposal.md` mục 2 |
| F-02 | Mục 2 | Thông báo chủ động qua Zalo OA/ZNS chính thức | Không hiện thực — ngoài phạm vi đề cương | Chưa | `docs/proposal.md` mục 2 |
| F-03 | Mục 2 | Gợi ý bằng AI hoặc học máy | Không hiện thực; cảnh báo học viên lâu ngày chưa tập chỉ dùng quy tắc `>= 7 ngày` theo `lastWorkoutDate`/`createdAt` | Chưa | `docs/proposal.md` mục 2, `dashboard.service.ts` |
| F-04 | Mục 2 | Ứng dụng di động native riêng | Không hiện thực; sản phẩm là Zalo Mini App | Chưa | `docs/proposal.md` mục 2 |
| F-05 | Mục 2 | Tích hợp thiết bị IoT/wearable | Không hiện thực — ngoài phạm vi đề cương | Chưa | `docs/proposal.md` mục 2 |
| F-06 | Mục 2 | Ảnh tiến độ, video, tệp đính kèm | Không hiện thực — ngoài phạm vi đề cương | Chưa | `docs/proposal.md` mục 2 |
| F-07 | Mục 2 | Nhiều PT/multi-tenant | Không hiện thực; `WorkSchedule` là cấu hình toàn cục cho một PT | Chưa | `src/backend/prisma/schema.prisma`, `work-schedule.service.ts` |
| F-08 | 1.1 (mở rộng) | Học viên tự đổi mật khẩu sau khi nhận tài khoản | Không hiện thực; tài khoản học viên mới do PT cấp với mật khẩu ngẫu nhiên hiển thị một lần, chưa có màn hình tự đổi mật khẩu; tài khoản seed/demo dùng `123456` | Chưa | `auth.service.ts`, `clients.service.ts`, `common/password.ts` |

## 3. Giải thích các mục `Điều chỉnh` và phạm vi đồng bộ

### 3.1. Zalo OA mô phỏng một chiều (C-04, E-01)

Đề cương đã ghi rõ: do ràng buộc xác thực doanh nghiệp khi đăng ký Zalo OA chính thức, đồ án **mô phỏng luồng Zalo OA một chiều**. Cách hiện thực:

1. Học viên bấm nút “Nhắn tin” ở giữa thanh điều hướng dưới cùng, nhập nội dung và gửi.
2. `POST /api/client-portal/zalo-message` lấy `clientId` từ JWT (không nhận từ body), chạy một transaction:
   - cập nhật `Client.hasUnreadZalo = true`, `lastZaloMessage`, `lastZaloTime = "Vừa xong"`, `lastInteractionAt`;
   - tạo `InteractionLog` với nội dung `[Zalo OA - Học viên nhắn]: ...` và `nextAction = "Phản hồi tin nhắn Zalo của học viên"`.
3. PT thấy cờ chưa đọc trên Dashboard/lịch sử tương tác; Học viên thấy trạng thái “Đang chờ PT tiếp nhận” hoặc “PT đã tiếp nhận”.

**Ràng buộc thương mại khiến không thể làm OA thật trong phạm vi đồ án:**

- Zalo OA chính thức yêu cầu tài khoản doanh nghiệp đã xác thực (giấy phép kinh doanh, mã số thuế, người đại diện), không cấp cho tài khoản sinh viên cá nhân.
- Cần xác minh quyền sở hữu tên miền/website và trả phí xác thực OA theo quy định của Zalo.
- Muốn gửi tin chủ động cần đăng ký mẫu ZNS/OA message và được Zalo duyệt nội dung.
- Webhook thật phải được đăng ký với Zalo và xác thực chữ ký; môi trường thử nghiệm của đồ án không có các thông tin này.

Vì vậy đồ án **không tuyên bố** đã tích hợp Zalo OA thật. Hệ thống chỉ chứng minh luồng nghiệp vụ: tin nhắn của Học viên đi vào CRM, bật cờ chưa đọc, sinh việc cần làm cho PT và hiển thị trạng thái tiếp nhận. Nhắc lịch tập cũng là nghiệp vụ nội bộ: `remind()` chỉ cập nhật `Session.reminderStatus` và ghi `InteractionLog` `SYSTEM_EVENT/REMINDER_CONFIRMED`, không gửi thông báo qua Zalo OA/ZNS. Khi bảo vệ, hạn chế này được nêu rõ (E-02 = `Chưa`, ngoài phạm vi).

### 3.2. Cơ chế đồng bộ dữ liệu (D-03)

Hệ thống **không dùng WebSocket/SSE/push** nhưng đã triển khai **Polling 2.000 ms kết hợp Refresh on Focus/Visibility/Zalo resume** theo yêu cầu thực tế của giảng viên hướng dẫn:

- Scheduler tập trung tại `src/my-app/src/utils/syncScheduler.mjs`: chu kỳ mặc định 2.000 ms, một timer duy nhất, chỉ một chu kỳ đồng bộ tại một thời điểm, chống trigger trùng và chạy lại nếu có focus đến muộn.
- Nguồn dữ liệu chọn theo vai trò + route (`getSyncSources`): PT `/` gồm clients + dashboard + sessions; PT `/workouts` gồm clients + sessions + requests + work-schedule; CLIENT `/client/inbody` gồm portalProfile + portalInbody… Không gọi toàn bộ `refreshAllData()` mỗi chu kỳ.
- Tạm dừng khi tab ẩn hoặc Zalo `AppPaused`; refresh ngay khi tab visible/focus/Zalo `AppResumed`; gọi lại sau khi request cũ kết thúc để không mất trigger; lỗi mạng -> backoff 2s → 4s → 8s → 16s → 30s, thành công reset 2s.
- Chống race condition bằng sequence guard (`createLatestRequestGuard`), `authVersionRef`, theo dõi mutation đang chạy; không bật `isLoading` toàn cục và chỉ `setState` khi dữ liệu thực sự thay đổi.
- PT lưu lịch làm việc/chặn giờ → frontend gọi lại `/api/work-schedule` và phát tín hiệu refresh âm thầm cho các panel/bảng ca trống đang mở; scheduler cũng tự cập nhật khung giờ.
- Mọi thao tác ghi (tạo buổi, đổi lịch, gửi yêu cầu, duyệt yêu cầu) đều gọi `assertSlotBookable()` trên server, nên dữ liệu cũ trên giao diện không thể tạo ra đặt trùng.

Đây không phải push tức thời hay đồng bộ tức thời: chu kỳ cấu hình 2.000 ms được đặt lại sau khi chu kỳ trước hoàn tất; độ trễ thực tế phụ thuộc thời gian phản hồi API, trạng thái hoạt động của ứng dụng và backoff khi lỗi, nên không có bảo đảm cập nhật trong tối đa 2 giây. Dữ liệu tạm dừng cập nhật khi tab ẩn/Zalo chạy nền và được làm mới khi quay lại. Cơ chế này đáp ứng kịch bản hai phiên PT/học viên tự cập nhật mà không cần F5; không cần thay đổi backend/API/schema, nhưng cần đánh giá hiệu năng khi mở rộng quy mô người dùng.

## 4. Các mục `Chưa`

Tất cả mục `Chưa` đều **nằm ngoài phạm vi** đã ghi trong đề cương, trừ E-02 là tích hợp Zalo OA chính thức cũng đã được đề cương loại trừ:

- Thanh toán/hóa đơn, ZNS/OA chủ động, AI/học máy, app native, IoT/wearable, ảnh/video/tệp đính kèm, đa PT, đăng ký công khai.
- Không có mục nào thuộc 6 tính năng PT, 4 tính năng Cổng Học viên, RBAC hoặc đồng bộ lịch làm việc bị bỏ dở.

## 5. Kiểm chứng và tái lập

| Nội dung | Lệnh / tệp | Kết quả thực tế |
|---|---|---|
| Test tự động P1-02 ngày 26/12/2026 | `node --test --test-concurrency=1 --test-reporter=tap <31 tệp>` trên PostgreSQL 19 local cô lập `127.0.0.1:55434` | **346/346 đạt (100%), 0 lỗi, 0 bỏ qua; 236/236 integration đạt; 110 unit tests đạt** — log `evidence/p1-02-uc04-completion-time/logs/test-run.log`; bổ sung kiểm thử điều kiện thời gian hoàn thành UC-04 (backend, HTTP, frontend eligibility) |
| Test tự động final audit 23/12/2026 (lịch sử) | `node --test --test-concurrency=1 --test-reporter=tap <30 tệp>` trên PostgreSQL 19 local cô lập `127.0.0.1:55433` | **333/333 đạt (100%), 0 lỗi, 0 bỏ qua; 234/234 integration đạt; 99 unit tests đạt** — log `evidence/final-audit/logs/test-run.log`; gồm 8 ca scheduler/lifecycle/cleanup (`auto-sync.test.cjs`) và 9 ca phân tích InBody (`inbody-analytics.test.cjs`) |
| Test lịch sử tuần 13 (HEAD `1cf04b0`) | `node --test --test-concurrency=1 --test-reporter=tap <28 tệp>` | **316/316 đạt (100%)** — log `evidence/week-13/logs/test-run.log` (giữ nguyên minh chứng lịch sử) |
| Build backend | `cd src/backend && npm run build` | **passed**, 15.029 ms, log `evidence/final-audit/logs/backend-build.log` |
| Build frontend | `cd src/my-app && npm run build` (`vite build .`) | **passed**, 15.618 ms, 548 module, JS 559,55 kB, CSS 157,79 kB, log `evidence/final-audit/logs/frontend-build.log` |
| Bảng số G2 | `python scripts/reproduce_results.py` | sinh `experiments/results/metrics_summary.csv` và `.md` từ log `evidence/final-audit/logs/` (ưu tiên final-audit; fallback tuần 13/tuần 11) |
| Báo cáo tuần | `python scripts/validate_submission.py --reports` | 0 lỗi schema; W04-S01 có minh chứng E-W04-001, E-W04-002; báo cáo tuần 13 hợp lệ cấu trúc |
| Hợp đồng API | `tests/integration/schema-api-contract.test.cjs` | 33/33 endpoint bắt buộc, 8/8 model Prisma |
| Ảnh minh họa InBody | `python`/Chrome headless + backend local | 10 ảnh `evidence/inbody-ui/*` khai báo E-W13-055..064; chỉ là minh họa giao diện, không phải UAT/thiết bị thật |

Nội dung test tự động đã bao phủ:

- Quy đổi ngày/giờ Việt Nam UTC+7, ngày nhuận, ngày không có thật, nhãn `Hôm nay`/`Ngày mai`.
- Thứ tự ưu tiên khung giờ, chặn cả ngày/chặn một giờ, che tên học viên khác, chống trùng khung giờ.
- Hoàn thành buổi trong transaction: chỉ khi đã đến/quá thời điểm kết thúc (UTC+7), trừ đúng 1 buổi, không hoàn thành hai lần, tự chuyển `Hết hạn`, đồng bộ tiến độ các buổi còn lại.
- RBAC `PT`/`CLIENT`, `clientId` lấy từ JWT, 404 khi xin đổi lịch buổi của người khác, không trả ghi chú nội bộ.
- Ngưỡng cảnh báo học viên lâu ngày chưa tập `>= 7 ngày` theo `lastWorkoutDate`/`createdAt`, lịch làm việc đúng 7 thứ, chống chặn trùng ngày + giờ.
- Schema Prisma, hợp đồng 33 endpoint và 7 khung giờ backend/frontend khớp nhau.
- Scheduler polling: chu kỳ 2.000 ms, chọn nguồn theo vai trò/màn hình, không chạy chồng request, gộp trigger, focus đến muộn không bị mất, backoff tăng dần/reset, tạm nhường khi mutation, ẩn tab/Zalo pause dừng, visible/resume refresh, cleanup listener/timer.
- InBody: giá trị 0 hợp lệ vs dữ liệu thiếu, format kg/%/điểm %/kg/m², lọc tháng lịch (cuối tháng/năm nhuận), tọa độ trục X theo timestamp thực tế, 0/1/trùng điểm, không NaN/0 giả.

## 6. Hạn chế đã biết

1. Hai ca kiểm tra tĩnh frontend cũ (`#305` phase5-frontend.test.cjs:91, `#309` phase6b-frontend.test.cjs:42) đã được đồng bộ theo refactor UI tách `PackageSummaryCard` và câu chữ BMI/chiều cao tương đương (có phê duyệt); chạy lại đạt 316/316, không bỏ qua test. Final audit 23/12/2026 đạt 333/333; P1-02 ngày 26/12/2026 đạt 346/346 sau khi cập nhật quy tắc thời gian hoàn thành UC-04 (không xóa/bỏ qua test cũ).
2. JWT lưu trong `localStorage` (phạm vi đồ án), chưa dùng `nativeStorage` của Zalo.
3. Font Quicksand tải từ Google Fonts; có fallback nhưng phụ thuộc mạng khi demo.
4. Bundle frontend còn cảnh báo >500 kB (final audit 23/12/2026: 559,55 kB, 548 module), chưa code-split.
5. Test integration chạy trên PostgreSQL test riêng có migration (tuần 13 dùng cluster local tạm 127.0.0.1:55432; final audit 23/12/2026 dùng cluster local 127.0.0.1:55433) và HTTP NestJS thật; frontend vẫn chưa có test component render, chỉ có kiểm tra tĩnh + test hành vi thuần cho scheduler/InBody; kiểm thử E2E trên Zalo Simulator/thiết bị thật vẫn là minh chứng thủ công. Cấu hình `src/backend/.env.test` hiện trỏ Neon riêng chưa được xác nhận là DB test cô lập — không tự động dùng.
6. Chưa kiểm thử trên điện thoại Android/Zalo thật; mới kiểm thử Zalo Dev Simulator, iframe 375/390/440px và Chrome headless desktop/mobile cho ảnh InBody; chưa có UAT độc lập.
7. `WorkSchedule` là cấu hình toàn cục cho một PT; nếu mở rộng nhiều PT phải thêm khóa ngoại `ptId`.
8. Zalo OA/ZNS chưa được tích hợp chính thức; Zalo Mini App chỉ là nền tảng chạy ứng dụng. Luồng liên hệ chỉ mô phỏng một chiều trong CRM, không có hội thoại hai chiều, không gửi tin thật; nhắc lịch chỉ ghi nhận trạng thái và lịch sử nội bộ, không gửi thông báo tự động.
9. Không có WebSocket/SSE/push; đã triển khai Polling 2.000 ms + Refresh on Focus/Visibility/pageshow/online/Zalo resume (tạm dừng khi nền, backoff, chống race/response cũ). Đây không phải cập nhật tức thời; độ trễ phụ thuộc chu kỳ, phản hồi API, trạng thái ứng dụng và backoff, không bảo đảm tối đa 2 giây; chưa đánh giá hiệu năng Polling khi mở rộng quy mô.
10. Đã có kiểm thử nội bộ do sinh viên tự thực hiện thủ công, trực tiếp trên cả hai vai trò PT/Học viên, phạm vi MVP và các Use Case chính; **chưa có PT/học viên thực tế tham gia đánh giá độc lập (chưa có UAT độc lập)** và chưa có kết quả từng ca/ngày kiểm thử được xác nhận (checklist 8 Use Case chính gồm 18 ca đang ở trạng thái `NOT RUN`). 26 ảnh chụp 19/12/2026 và 10 ảnh InBody 23/12/2026 chỉ minh họa giao diện quyển đồ án, không phải minh chứng UAT hay kiểm thử tự động. Video demo đã nén và commit tại `evidence/week-12/demo/demo_video.mp4` (manifest tuần 13 E-W13-041 `type: demo_video`; 65.825.543 bytes ~62,8 MiB; 2:36; 1244×680; H.264; không có luồng audio); bản `defense/demo_video.mp4` được ignore và giữ local.

## 7. Xác nhận của sinh viên

Tôi xác nhận bảng đối chiếu trên phản ánh đúng mã nguồn và minh chứng hiện có tại thời điểm 20/12/2026. Các mục `Điều chỉnh` và `Chưa` đã được giải thích trung thực, không che giấu phần chưa làm được.

**Sinh viên thực hiện:** Trần Anh Quân
**MSSV:** 2251162125 — **Lớp:** 64HTTT3
**Ngày xác nhận:** 20/12/2026

Chữ ký: .....................................................
