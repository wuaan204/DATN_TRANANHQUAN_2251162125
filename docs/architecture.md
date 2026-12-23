# Kiến trúc hệ thống — DATN-K64-SV107

> Mô tả trạng thái mã nguồn hiện tại (tháng 12/2026), không phải kiến trúc đề xuất.
> Đối chiếu: `src/backend/src/`, `src/my-app/src/`, `src/backend/prisma/schema.prisma`.

## 1. Tổng quan

```
┌──────────────────────────────────────────────┐
│              Zalo Mini App (WebView)          │
│  React 18 + Vite 5 + Tailwind + zmp-ui        │
│  ┌────────────────────────────────────────┐   │
│  │ pages/ (PT)      pages/client/ (Client)│   │
│  │ AppContext.jsx (state dùng chung)      │   │
│  │ services/api.js (fetch + JWT)          │   │
│  └────────────────────────────────────────┘   │
└───────────────────────┬──────────────────────┘
                        │ HTTPS, JSON, Bearer JWT
                        ▼
┌──────────────────────────────────────────────┐
│           NestJS 11 API (cổng 4000, /api)     │
│  Controller  →  Service  →  PrismaService     │
│  JwtAuthGuard + RolesGuard (PT | CLIENT)      │
│  ValidationPipe (whitelist + transform)       │
└───────────────────────┬──────────────────────┘
                        │ Prisma Client 6.19.3
                        ▼
┌──────────────────────────────────────────────┐
│         PostgreSQL trên Neon (cloud)          │
│  8 model: Client, Session, InBodyRecord,      │
│  InteractionLog, User, RescheduleRequest,     │
│  WorkSchedule, BlockedSlot                    │
└──────────────────────────────────────────────┘
```

- **Không có tầng Repository**: Controller → Service → `PrismaService` (đúng 2 tầng nghiệp vụ), giữ mã ngắn để dễ giải thích khi bảo vệ.
- **Không có SSR/BFF**: Mini App gọi trực tiếp REST API.
- **Không có hàng đợi/message broker**: mọi thao tác đồng bộ trong request; các thao tác nhiều bảng dùng transaction.

## 2. Thành phần frontend

| Thành phần | Vai trò | Đường dẫn |
|---|---|---|
| Entry point | Mount React, khóa Light Mode, xử lý hướng điều hướng | `src/my-app/src/app.js` |
| Router/shell | Chọn Login / Cổng Học viên / khu PT; sidebar PC + bottom bar mobile | `src/my-app/src/components/layout.jsx` |
| State dùng chung | Học viên, buổi tập, InBody, dashboard, yêu cầu đổi lịch, lịch làm việc, phiên đăng nhập | `src/my-app/src/context/AppContext.jsx` |
| Lớp API | `fetch`, gắn `Authorization: Bearer`, tự đăng xuất khi 401 | `src/my-app/src/services/api.js` |
| Tiện ích ngày | Quy đổi `YYYY-MM-DD` ↔ `DD/MM/YYYY`, dải 7 ngày thật | `src/my-app/src/utils/dateHelper.js` |
| Đồng bộ dữ liệu | Scheduler Polling 2.000 ms + Refresh on Focus/Visibility/Zalo lifecycle, backoff, chống race/response cũ | `src/my-app/src/utils/syncScheduler.mjs`, `src/my-app/src/context/AppContext.jsx` |
| Phân tích InBody | Chuẩn hóa dữ liệu thiếu/0, lọc thời gian tháng lịch, tính delta, tọa độ biểu đồ theo timestamp thực tế | `src/my-app/src/utils/inbodyAnalytics.mjs`, `src/my-app/src/components/inbody/InBodyAnalytics.jsx` |
| Giao diện PT | Dashboard, học viên, lịch/buổi tập, InBody, đăng nhập | `src/my-app/src/pages/` |
| Giao diện Học viên | Tổng quan, lịch tập, InBody, hồ sơ | `src/my-app/src/pages/client/` |

### 2.1 Route

**PT** (10 route): `/`, `/dashboard-client`, `/clients`, `/client-detail`, `/client-add`, `/workouts`, `/workout-detail`, `/workout-add`, `/progress`, `/progress-add`.

**Học viên** (4 tab): `/client/home`, `/client/sessions`, `/client/inbody`, `/client/profile`; `/client` tự chuyển về `/client/home`.

**Chung**: màn hình đăng nhập hiển thị khi chưa có token hợp lệ.

### 2.2 Quy ước giao diện

- Chỉ Light Mode; `app.js` xóa class dark và đặt `color-scheme: light`.
- `zmp-ui` chỉ dùng các thành phần đã kiểm chứng (`Page`, `Header`, `App`, `ZMPRouter`, `AnimationRoutes`…); card/badge/pill dựng bằng HTML + Tailwind.
- Chỉ dùng `useState`/`useEffect`; không dùng `useMemo`, `useCallback`, `useReducer`, `useLayoutEffect` (quy ước trong `src/my-app/AGENTS.md`, đã kiểm tra bằng grep).
- Một vùng cuộn mỗi trang; header sticky có vùng an toàn; bottom bar dùng `env(safe-area-inset-bottom)`.

### 2.3 Đồng bộ dữ liệu tự động và InBody

- Frontend dùng một scheduler tập trung (`src/my-app/src/utils/syncScheduler.mjs`) với chu kỳ mặc định **2.000 ms**; chỉ chọn các nguồn dữ liệu cần thiết theo vai trò (PT/CLIENT) và route đang hoạt động (ví dụ PT `/`: `clients + dashboard + sessions`; CLIENT `/client/inbody`: `portalProfile + portalInbody`).
- Scheduler chỉ có một timer và một request đồng bộ tại một thời điểm; gộp trigger trùng, chạy lại sau request cũ nếu có refresh on focus đến muộn, tạm dừng khi tab ẩn/Zalo `AppPaused`, refresh ngay khi visible/focus/Zalo `AppResumed`, backoff khi lỗi (2s → 4s → 8s → 16s → 30s) và reset khi thành công.
- Chống race condition bằng sequence guard (`createLatestRequestGuard`), `authVersionRef` và theo dõi mutation đang chạy; polling/focus không bật `isLoading` toàn cục và chỉ setState khi dữ liệu thực sự thay đổi (`dataEqual.mjs`).
- Không dùng WebSocket/SSE/push; không thay đổi API contract, backend hay schema. Trạng thái polling không phải push tức thời, độ trễ xấp xỉ một chu kỳ + phản hồi API.
- InBody dùng chung component `InBodyAnalytics` cho PT và học viên: 4 thẻ chỉ số tương tác, biểu đồ đường SVG theo ngày đo thực tế, bộ lọc 1/3/6 tháng/tất cả, tooltip; dữ liệu thiếu không bị chuyển thành 0.

## 3. Thành phần backend

| Module | Trách nhiệm | Endpoint chính |
|---|---|---|
| `app` | Health check | `GET /api/health` |
| `auth` | Đăng nhập, hồ sơ người dùng, JWT, guard | `POST /api/auth/login`, `GET /api/auth/me` |
| `clients` | Hồ sơ học viên, Zalo CRM, seed demo | `/api/clients` |
| `sessions` | Buổi tập, khung giờ, điểm danh | `/api/sessions` |
| `inbody` | Chỉ số InBody | `/api/inbody` |
| `interactions` | Ghi chú tương tác | `/api/interactions` |
| `dashboard` | Số liệu tổng hợp | `GET /api/dashboard` |
| `reschedule-requests` | Yêu cầu đổi lịch, duyệt/từ chối | `/api/reschedule-requests` |
| `client-portal` | Dữ liệu self-service của học viên | `/api/client-portal` |
| `work-schedule` | Giờ làm việc, chặn ngày/giờ | `/api/work-schedule` |
| `prisma` | `PrismaService` dùng chung (global) | — |

### 3.1 Nhóm endpoint theo quyền

| Nhóm | Endpoint | Ghi chú |
|---|---|---|
| Công khai | `GET /api/health`, `POST /api/auth/login` | Không cần token |
| Đã đăng nhập | `GET /api/auth/me` | Trả hồ sơ của chính mình |
| PT | `/api/clients`, `/api/inbody`, `/api/interactions`, `/api/dashboard` | `@Roles('PT')` ở cấp controller |
| PT | `/api/sessions` (trừ `availability`), `/api/reschedule-requests` (GET/approve/reject) | `@Roles('PT')` |
| PT | `PUT /api/work-schedule`, `POST/DELETE /api/work-schedule/blocked-slots` | Ghi cấu hình |
| PT | `GET /api/work-schedule` | Từ Phase 6B chỉ PT đọc cấu hình lịch làm việc |
| PT + CLIENT | `GET /api/sessions/availability` | Học viên thấy lý do an toàn, không thấy tên khách khác |
| CLIENT | `/api/client-portal/*` | `@Roles('CLIENT')`, `clientId` lấy từ JWT |
| CLIENT | `POST /api/reschedule-requests` | Chỉ buổi của mình |

### 3.2 Luồng xác thực

```
POST /auth/login  →  tìm User theo phone
                  →  chặn CLIENT đã lưu trữ (403)
                  →  so sánh bcrypt
                  →  ký JWT 7 ngày { sub, phone, role, clientId, name }
                  →  trả accessToken + user

Request sau       →  JwtAuthGuard giải mã token, gắn req.user
                  →  RolesGuard so role với @Roles
                  →  Service dùng req.user.clientId cho dữ liệu học viên
```

- `AuthModule` là `@Global`, export `JwtModule` và hai guard.
- Token lưu ở `localStorage` với khóa `pt_crm_token` (giới hạn của đồ án).
- 401 ở bất kỳ route không phải login → xóa token, phát sự kiện `pt-auth-expired`, xóa state.
- `authVersionRef` bỏ qua phản hồi đến muộn của phiên đăng nhập trước.

### 3.3 Availability Engine (thành phần dùng chung quan trọng nhất)

`src/backend/src/sessions/slot-availability.ts` là nguồn duy nhất xét trạng thái 7 khung giờ:

1. Ngày PT nghỉ (`WorkSchedule.isWorking = false` hoặc chưa có dòng).
2. Khung giờ ngoài `activeSlots`.
3. `BlockedSlot` cho cả ngày (`ALL`) hoặc đúng khung giờ.
4. Đã có buổi đang hoạt động (không tính `Đã hủy`, `Vắng mặt`).
5. Còn trống.

Hàm `assertSlotBookable()` được gọi ở: PT tạo buổi, PT đổi lịch, học viên tạo yêu cầu, PT duyệt yêu cầu. Nhờ vậy bốn đường đặt lịch không thể lệch quy tắc.

### 3.4 Xử lý ngày và múi giờ

- Backend dùng offset cố định **UTC+7** (`date-utils.ts`), không phụ thuộc timezone server.
- `resolveDateLabel()` nhận `Hôm nay`, `Ngày mai`, `DD/MM/YYYY` → `{ normalizedDate, dayOfWeek, dayLabel }`.
- `getSameDayLabels()` trả các nhãn cùng ngày để chặn/đặt lịch không bị lọt.
- Frontend dựng ngày bằng `new Date(y, m - 1, d)`, không dùng `new Date("YYYY-MM-DD")` (tránh lệch ngày do UTC).

## 4. Cấu hình chạy

| Hạng mục | Giá trị |
|---|---|
| Cổng backend | `PORT` hoặc `4000` |
| Tiền tố API | `/api` |
| CORS | `https://h5.zdn.vn`, `zbrowser://h5.zdn.vn`, `http://localhost:3000`, `http://localhost:2999`, `FRONTEND_URL` |
| Validation | `ValidationPipe({ whitelist: true, transform: true })` |
| JWT | `JWT_SECRET`, hết hạn `7d` |
| Frontend API base | `VITE_API_URL` (mặc định `http://localhost:4000/api`) |
| Build frontend | `npm run build` (`vite build .`) → `src/my-app/www/` |
| Seed | `npm run prisma:seed` (PT + 5 học viên + 7 lịch làm việc) |

## 5. Quyết định thiết kế và lý do

| Quyết định | Lý do |
|---|---|
| Một Availability Engine dùng chung | Tránh 4 nơi tự kiểm tra lịch rồi lệch nhau |
| Hai tầng Controller → Service | Đủ rõ cho đồ án, không thêm Repository làm phức tạp |
| `clientId` chỉ lấy từ JWT | Chống học viên đọc/ghi dữ liệu người khác |
| Refresh dữ liệu theo vai trò | Học viên không gọi `/clients` hay `/dashboard`; cách ly dữ liệu ở tầng gọi |
| Transaction cho điểm danh, duyệt đổi lịch, Zalo | Không để trạng thái nửa vời giữa hai bảng |
| Xóa mềm học viên | Giữ lịch sử tập/InBody/ghi chú |
| Lịch làm việc global | MVP có đúng một PT; thêm `ptId` khi mở rộng |
| Chuỗi `DD/MM/YYYY` làm nguồn ngày | Khớp hợp đồng frontend/backend; đổi sang `DateTime` sẽ phải migrate |
| Mô phỏng Zalo OA 1 chiều | Không cần tài khoản doanh nghiệp, vẫn chứng minh được luồng CRM |
| Cập nhật lạc quan ở frontend | Số buổi và trạng thái đúng ngay, sau đó mới đồng bộ lại |

## 6. Giới hạn và rủi ro kiến trúc

- **Test tự động** có 30 tệp/333 ca `node:test` (99 unit + 234 integration) chạy trên mã đã build; final audit ngày 23/12/2026 trên working tree sau nâng cấp Polling + InBody đạt **333/333**, 234/234 integration trên PostgreSQL 19 local cluster cô lập (`127.0.0.1:55433`, đủ 3 migration); log `evidence/final-audit/logs/test-run.log`. Log lịch sử tuần 13 (28 tệp/316 ca) vẫn giữ tại `evidence/week-13/logs/test-run.log`; frontend chưa có test component render thực.
- **JWT trong `localStorage`** có thể bị đọc nếu XSS; production nên dùng `nativeStorage` và CSP chặt hơn. `JwtAuthGuard` kiểm tra lại tài khoản/hồ sơ mỗi request nên hồ sơ lưu trữ bị chặn ngay cả khi token cũ còn hạn.
- **`sessionDate`/`sessionDateCanonical` đã được cập nhật** khi duyệt đổi lịch (nợ cũ đã sửa).
- **Không có WebSocket/SSE/push; đã có Polling 2.000 ms + Refresh on Focus/Visibility/Zalo resume** theo vai trò/màn hình, tạm dừng khi app nền, backoff và chống race/response cũ. Đồng bộ tự cập nhật không cần F5 nhưng không phải push tức thời.
- **Bundle >500 kB** (final audit 23/12/2026: JS 559,55 kB, CSS 157,79 kB, 548 module), chưa code-split.
- **Một PT toàn hệ thống**: `WorkSchedule` và `BlockedSlot` không có khóa ngoại tới PT.
- **Không có HTTPS nội bộ** khi chạy local; production cần reverse proxy và biến môi trường thật.
- **Phụ thuộc Google Fonts** cho Quicksand; có fallback nhưng vẫn cần mạng.

## 7. Tài liệu liên quan

- Phạm vi: [mvp-scope.md](mvp-scope.md)
- Yêu cầu: [requirements.md](requirements.md)
- Use case: [use-cases.md](use-cases.md)
- CSDL chi tiết: [database-design.md](database-design.md)
- Kiểm thử: [test-plan.md](test-plan.md)
- Hướng dẫn chạy: [README](../README.md)
