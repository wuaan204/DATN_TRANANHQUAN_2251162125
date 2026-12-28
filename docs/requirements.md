# Yêu cầu hệ thống — DATN-K64-SV107

> Tài liệu chuyển từ phạm vi MVP ([mvp-scope.md](mvp-scope.md)) sang yêu cầu kiểm thử được.
> Mọi giá trị dưới đây lấy từ mã nguồn đang chạy trong `src/backend/` và `src/my-app/`.

## 1. Quy ước

- `FR-PT-xx`: yêu cầu chức năng cho vai trò PT.
- `FR-CL-xx`: yêu cầu chức năng cho vai trò Học viên.
- `BR-xx`: quy tắc nghiệp vụ dùng chung.
- `NFR-xx`: yêu cầu phi chức năng.
- Mức ưu tiên: **B** (bắt buộc cho MVP), **N** (nên có), **K** (không làm trong 10 tuần triển khai, tuần 3–12).

## 2. Tác nhân

| Tác nhân | Mô tả | Xác thực |
|---|---|---|
| PT | Personal Trainer / quản trị viên, toàn quyền trên dữ liệu của mình | SĐT + mật khẩu, role `PT` |
| Học viên | Khách tập của PT, chỉ thấy dữ liệu của mình | Tài khoản do PT cấp tự động với mật khẩu khởi tạo sinh ngẫu nhiên hiển thị một lần (tài khoản seed/demo dùng `123456`), role `CLIENT` |
| Hệ thống | Job/seed/CI, không có giao diện | Script và workflow |

## 3. Yêu cầu chức năng — PT

| ID | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-PT-01 | Đăng nhập bằng SĐT + mật khẩu | B | Sai tài khoản/mật khẩu trả 401 với thông báo chung; thành công trả JWT 7 ngày + `user.role` |
| FR-PT-02 | Đăng xuất | B | Xóa token và toàn bộ state trong bộ nhớ; quay về màn hình đăng nhập |
| FR-PT-03 | Xem dashboard | B | Một lần gọi trả đủ: tổng học viên, đang tập, buổi trong tuần, số bản ghi InBody, khách chờ Zalo, buổi hôm nay, số yêu cầu chờ |
| FR-PT-04 | Danh sách học viên | B | Chỉ trả học viên chưa lưu trữ; sắp xếp khách chờ Zalo trước, sau đó `updatedAt` giảm dần; mỗi dòng có `inactiveDays` |
| FR-PT-05 | Lọc CRM trên giao diện | N | Lọc `Tất cả`, `Chờ phản hồi Zalo`, `Vắng >= 7 ngày` (nhãn giao diện hiện tại của cảnh báo học viên lâu ngày chưa tập), `Sắp hết gói`, `Đang tập`; pill lọc cuộn ngang trên iPhone |
| FR-PT-06 | Thêm học viên | B | Tạo hồ sơ + tài khoản CLIENT trong cùng transaction; mật khẩu khởi tạo sinh ngẫu nhiên hiển thị một lần cho PT; SĐT trùng trả 409 |
| FR-PT-07 | Xem chi tiết học viên | B | Trả hồ sơ kèm buổi tập, InBody, ghi chú; 404 nếu đã lưu trữ |
| FR-PT-08 | Sửa hồ sơ | B | Sửa tên/mục tiêu/gói/trạng thái/ghi chú; đổi SĐT thì đồng bộ `User.phone` và `User.name`; SĐT trùng trả 409 |
| FR-PT-09 | Lưu trữ học viên | B | Xóa mềm `isArchived = true`; ẩn khỏi danh sách/dashboard; giữ lịch sử |
| FR-PT-10 | Đánh dấu đã liên hệ Zalo | B | `hasUnreadZalo = false`, `lastZaloTime = "Vừa liên hệ"`, cập nhật `lastInteractionAt` |
| FR-PT-11 | Mô phỏng webhook Zalo đến | N | Ghi nhận tin nhắn, bật cờ chưa đọc, tạo `InteractionLog` |
| FR-PT-12 | Seed 500 học viên / reset demo | N | Seed idempotent theo SĐT; reset xóa học viên mẫu và khôi phục 5 học viên gốc |
| FR-PT-13 | Xem 7 khung giờ trống/bận của một ngày | B | Trả đủ 7 khung giờ kèm `isAvailable`, `unavailableReason`, `bookedBy`, `sessionId` |
| FR-PT-14 | Tạo buổi tập | B | Chỉ tạo khi khung giờ trống; `progressText = "Buổi packageUsed/packageTotal"` tại thời điểm tạo |
| FR-PT-15 | Đổi lịch buổi tập | B | Kiểm tra khung giờ mới (bỏ qua chính buổi đang đổi); trả `confirmationMessage` để PT gửi Zalo |
| FR-PT-16 | Hoàn thành buổi tập | B | Chỉ khi thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc dự kiến (UTC+7), buổi còn `Sắp tới`, học viên chưa lưu trữ và gói còn buổi; Transaction: buổi `Đã hoàn thành`, `packageUsed + 1`, đồng bộ `progressText` các buổi còn lại, cập nhật `lastWorkoutDate`; trước giờ kết thúc trả 400 và không đổi dữ liệu |
| FR-PT-17 | Hủy / vắng mặt | B | Buổi `Đã hủy`/`Vắng mặt`; khung giờ được trả tự do ngay; không hủy được buổi đã hoàn thành |
| FR-PT-18 | Ghi nhận nhắc lịch tập | N | Cập nhật `reminderStatus` từ `Chưa nhắc` sang `Đã nhắc` (không đổi trạng thái buổi tập), ghi `InteractionLog` `SYSTEM_EVENT/REMINDER_CONFIRMED` và cập nhật `lastInteractionAt`; gọi lặp không tạo thêm lịch sử; chỉ ghi nhận trong CRM, không gửi thông báo tự động qua Zalo OA/ZNS |
| FR-PT-19 | Nhập / sửa / xóa InBody | B | Lưu cân nặng, mỡ, cơ, BMI; sửa/xóa bản ghi; cân nặng/cơ/BMI phải > 0, tỷ lệ mỡ trong 1–100 (mỡ 150% trả 400) |
| FR-PT-20 | Ghi chú tương tác | B | Thêm nội dung + việc tiếp theo; đánh dấu xong/bỏ đánh dấu; xóa ghi chú |
| FR-PT-21 | Duyệt / từ chối yêu cầu đổi lịch | B | Duyệt đổi buổi thật trong transaction; từ chối giữ nguyên lịch và lưu `ptNote` |
| FR-PT-22 | Xem / sửa lịch làm việc 7 thứ | B | Đúng 7 ngày, không trùng; `activeSlots` là tập con của 7 khung giờ chuẩn |
| FR-PT-23 | Chặn / mở lại ngày hoặc khung giờ | B | Chặn `ALL` hoặc 1 khung giờ; trùng ngày+giờ trả 409; mở lại xóa bản ghi |

## 4. Yêu cầu chức năng — Học viên

| ID | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-CL-01 | Đăng nhập | B | Tài khoản do PT cấp tự động khi tạo hồ sơ (không có đăng ký công khai); tài khoản bị lưu trữ trả 403 `Tài khoản học viên đã bị tạm khóa` |
| FR-CL-02 | Xem hồ sơ của mình | B | Trả tên, SĐT, mục tiêu, trạng thái, gói tập, `remainingSessions`; **không** trả `Client.note` nội bộ |
| FR-CL-03 | Xem lịch tập của mình | B | Chỉ buổi của `clientId` trong JWT; kèm yêu cầu đổi lịch đã gửi |
| FR-CL-04 | Xem InBody của mình | B | Chỉ bản ghi của bản thân, mới nhất trước |
| FR-CL-05 | Xem khung giờ trống | B | Không thấy tên học viên khác; khung đã đặt hiển thị `Đã có lịch`; tôn trọng lịch làm việc và khung bị chặn của PT |
| FR-CL-06 | Gửi yêu cầu đổi lịch | B | Chỉ cho buổi của mình, chưa hoàn thành/đã hủy; khung giờ phải trống; tạo `PENDING` |
| FR-CL-07 | Theo dõi yêu cầu | B | Thấy `PENDING`/`APPROVED`/`REJECTED` và `ptNote` |
| FR-CL-08 | Gửi tin Zalo OA (mô phỏng) | N | Nội dung rỗng trả 400; thành công bật `hasUnreadZalo`, lưu tin gần nhất, tạo `InteractionLog` |
| FR-CL-09 | Đăng xuất | B | Xóa token và state Cổng Học viên |
| FR-CL-10 | Xem tổng quan cá nhân | N | Tab Tổng quan hiển thị tiến độ gói, buổi tập kế tiếp và trạng thái tin Zalo OA gần nhất |

## 5. Bảy khung giờ chuẩn

Khai báo tại `src/backend/src/sessions/sessions.constants.ts`, khớp hằng số frontend:

| # | Khung giờ |
|---|---|
| 1 | `06:30 - 07:30` |
| 2 | `07:45 - 08:45` |
| 3 | `09:00 - 10:00` |
| 4 | `14:00 - 15:00` |
| 5 | `16:00 - 17:00` |
| 6 | `18:00 - 19:00` |
| 7 | `19:30 - 20:30` |

## 6. Quy tắc nghiệp vụ

| ID | Quy tắc | Nơi cài đặt |
|---|---|---|
| BR-01 | Mỗi khung giờ của một ngày chỉ có tối đa **một** buổi đang hoạt động | `slot-availability.ts`, unique theo truy vấn |
| BR-02 | Buổi `Đã hủy` hoặc `Vắng mặt` **không** chiếm khung giờ | `INACTIVE_SESSION_STATUSES` |
| BR-03 | Thứ tự xét khung giờ: PT nghỉ → ngoài giờ làm → PT chặn → đã có buổi → trống | `buildSlotAvailability` |
| BR-04 | PT nghỉ / ngoài giờ / bị chặn trả 409 kèm đúng lý do; trùng buổi trả `Khung giờ này đã có học viên đặt` | `assertSlotBookable` |
| BR-05 | Buổi mới hiển thị tiến độ theo số buổi **đã hoàn thành** (`Buổi 0/24` với khách mới) | `sessions.service.ts` `create()` |
| BR-06 | Chỉ hoàn thành khi buổi `Sắp tới`, học viên chưa lưu trữ, gói còn buổi và thời điểm hiện tại >= thời điểm kết thúc dự kiến (UTC+7); trừ đúng **1** buổi; không hoàn thành hai lần; từ chối trước giờ kết thúc không làm đổi dữ liệu | `complete()` |
| BR-07 | Hoàn thành buổi cập nhật `progressText` cho mọi buổi `Sắp tới`/`Cần nhắc lịch` còn lại của cùng học viên | `tx.session.updateMany` |
| BR-08 | Khi `packageUsed >= packageTotal`, trạng thái khách tự chuyển `Hết hạn` | `complete()` |
| BR-09 | Không hủy/đổi lịch buổi `Đã hoàn thành`; không xin đổi lịch buổi `Đã hoàn thành` hoặc `Đã hủy` | `sessions.service.ts`, `reschedule-requests.service.ts` |
| BR-10 | Học viên chỉ đổi lịch buổi của mình; buổi người khác trả **404** (không lộ tồn tại) | `reschedule-requests.service.ts` `create()` |
| BR-11 | PT duyệt đổi lịch phải kiểm tra lại khung giờ; nếu vừa bị chiếm thì 409 và yêu cầu vẫn `PENDING` | `approve()` |
| BR-12 | Duyệt đổi lịch cập nhật ngày/giờ buổi, reset nhắc lịch và tạo `InteractionLog`; **không xóa** cờ chưa đọc/liên hệ Zalo của học viên | `approve()` |
| BR-13 | SĐT là duy nhất trong `Client` và `User`; đổi SĐT phải đồng bộ cả hai | `clients.service.ts` |
| BR-14 | Xóa học viên là **xóa mềm**; học viên đã lưu trữ không đăng nhập được | `remove()`, `auth.service.ts` |
| BR-15 | **Cảnh báo học viên lâu ngày chưa tập** chỉ tính học viên chưa lưu trữ, trạng thái `Đang tập`, ngưỡng **≥ 7 ngày** theo `lastWorkoutDate` (nếu chưa từng hoàn thành thì tính từ `createdAt`); **không dùng `lastInteractionAt`**; hoạt động liên hệ, nhắn tin và thêm ghi chú không làm đặt lại mốc. Ngưỡng 7 ngày là quy tắc nghiệp vụ của MVP, không phải chuẩn chung của ngành; phân biệt với `Vắng mặt` (không tham gia một buổi đã lên lịch) | `dashboard.service.ts`, `inactive-days.ts` |
| BR-16 | Lịch làm việc có đúng 7 thứ; `activeSlots` chỉ chứa khung giờ chuẩn | `work-schedule.service.ts` |
| BR-17 | Chặn trùng cùng `normalizedDate` + `time` bị từ chối (409), kể cả khi hai request đồng thời | `@@unique` + bắt `P2002` |
| BR-18 | Ngày nghiệp vụ dùng `DD/MM/YYYY`; `Hôm nay`/`Ngày mai` được quy đổi tại thời điểm gọi theo UTC+7 | `date-utils.ts` |
| BR-19 | `clientId` của học viên luôn lấy từ JWT, không lấy từ body/query | `client-portal`, `reschedule-requests` |
| BR-20 | Mật khẩu lưu bằng bcrypt; JWT sống 7 ngày; sai tài khoản/mật khẩu dùng chung một thông báo | `auth.service.ts`, `auth.module.ts` |
| BR-21 | Một ngày bị chặn `ALL` thì toàn bộ 7 khung giờ không đặt được | `buildSlotAvailability` |
| BR-22 | Chặn ngày `03/12/2026` cũng chặn nhãn `Ngày mai` nếu cùng ngày | `getSameDayLabels` |

## 7. Yêu cầu phi chức năng

| ID | Yêu cầu | Cách kiểm chứng |
|---|---|---|
| NFR-01 | Toàn bộ giao diện tiếng Việt, thuật ngữ thống nhất (học viên, buổi tập, gói tập) | Rà soát màn hình |
| NFR-02 | Dùng tốt trên màn hình 375–440px, có vùng an toàn trên/dưới | Kiểm tra iframe 375/390/440px trong `progress.md` |
| NFR-03 | Chạy trong WebView Zalo (Android/iOS) và Zalo Dev Simulator | Kiểm thử simulator + iframe |
| NFR-04 | Mỗi trang chỉ có một vùng cuộn, không cuộn lồng | Kiểm tra DOM/scroll |
| NFR-05 | Chỉ chế độ sáng; không phụ thuộc Dark Mode của thiết bị | `app.js` khóa `color-scheme: light` |
| NFR-06 | Dashboard tổng hợp trong **một** lần gọi API | `dashboard.service.ts` dùng `Promise.all` |
| NFR-07 | Thao tác seed 500 học viên hoàn tất **dưới 2 giây** trên Neon | feat-018 ghi 1013 ms |
| NFR-08 | Build phải qua ở cả hai phía trước khi coi là hoàn thành | `npm run build` trong `src/backend`, `src/my-app` |
| NFR-09 | Bảo mật: bcrypt, JWT, RBAC; học viên không đọc được dữ liệu người khác; ẩn ghi chú nội bộ | Kiểm thử 37/37 feat-018 |
| NFR-10 | Toàn vẹn dữ liệu: thao tác nhiều bảng dùng transaction; quan hệ xóa Cascade | Đọc service + schema |
| NFR-11 | Mã dễ đọc để bảo vệ: Controller → Service → Prisma, chú thích tiếng Việt, chỉ dùng `useState`/`useEffect` | Quy ước `src/my-app/AGENTS.md` |
| NFR-12 | Báo cáo tuần và minh chứng phải qua JSON Schema trước khi nộp | `python scripts/validate_submission.py --reports` |
| NFR-13 | Không lưu token/mật khẩu/dữ liệu cá nhân trong repo | `.gitignore`, `.env.example` |
| NFR-14 | Thời gian phản hồi API thông thường dưới 1 giây với dữ liệu seed | Cảm nhận qua smoke test; chưa đo tự động |
| NFR-15 | Có thể chạy lại toàn bộ môi trường từ README | Làm theo [README](../README.md) |
| NFR-16 | Kiểm chứng luồng hai chiều Học viên → PT → Học viên: gửi yêu cầu, PT duyệt/từ chối, học viên thấy trạng thái mới | Kiểm thử E2E feat-019, feat-023; [test-plan.md](test-plan.md) |
| NFR-17 | Không có đăng ký công khai: tài khoản học viên do PT cấp khi tạo hồ sơ và bị khóa khi lưu trữ | feat-018; `auth.service.ts`, `clients.service.ts` |
| NFR-18 | Cập nhật dữ liệu tự động bằng Polling 2.000 ms cho các nguồn được hỗ trợ theo vai trò + màn hình; tạm dừng khi tab ẩn/Zalo `AppPaused`; làm mới khi visible/focus/pageshow/online/Zalo `AppResumed`; không dùng WebSocket/SSE/push; không đảm bảo cập nhật tức thời hoặc giới hạn cứng 2 giây | `syncScheduler.mjs`, `AppContext.jsx`, `auto-sync.test.cjs` |

## 8. Ràng buộc và giới hạn đã biết

- Test tự động hiện có 31 tệp/346 ca `node:test` (14 unit/110 ca + 17 integration/236 ca) chạy trên `src/backend/dist`; lần chạy P1-02 ngày 26/12/2026 đạt **346/346**, toàn bộ integration đạt trên PostgreSQL 19 local cô lập `127.0.0.1:55434`; log `evidence/p1-02-uc04-completion-time/logs/test-run.log`. Lịch sử final audit 23/12/2026 (30 tệp/333 ca) giữ tại `evidence/final-audit/logs/test-run.log`; tuần 13 (28 tệp/316 ca trên HEAD `1cf04b0`) giữ tại `evidence/week-13/logs/test-run.log`. Frontend chưa có test component render thực; đã có test hành vi thuần cho scheduler/cleanup (`auto-sync.test.cjs`), phân tích InBody (`inbody-analytics.test.cjs`) và điều kiện thời gian hoàn thành UC-04 (`session-completion-eligibility.test.cjs`), `tests/e2e` vẫn là kịch bản thủ công.
- JWT lưu trong `localStorage` (phạm vi đồ án), chưa dùng `nativeStorage`.
- Chưa kiểm thử trên điện thoại Zalo thật; mới dùng Zalo Dev Simulator, iframe 390px và Chrome headless mobile emulation cho ảnh minh họa InBody; chưa có UAT độc lập.
- Zalo OA/ZNS chưa được tích hợp chính thức; hệ thống là Zalo Mini App. Luồng liên hệ chỉ **mô phỏng 1 chiều** trong CRM (tin nhắn học viên ghi trực tiếp vào bảng CRM, không gửi qua hạ tầng Zalo thật vì chưa có OA doanh nghiệp được xác thực). Nhắc lịch chỉ ghi nhận `reminderStatus` và lịch sử tương tác nội bộ, không gửi thông báo tự động.
- Chưa có đủ minh chứng xác nhận đã thực hiện đánh giá độc lập với PT/khách hàng thực tế. Repository chỉ ghi nhận kiểm thử nội bộ do sinh viên tự thực hiện thủ công trên hai vai trò (chưa có kết quả từng ca/ngày kiểm thử được xác nhận); checklist 8 Use Case chính đang ở trạng thái `NOT RUN`. 26 ảnh giao diện ngày 19/12/2026 và 10 ảnh InBody ngày 23/12/2026 là hình minh họa giao diện, không phải UAT hay minh chứng kiểm thử tự động.
- Bundle frontend còn cảnh báo >500 kB (final audit 23/12/2026: JS 559,55 kB, CSS 157,79 kB, 548 module), chưa code-split.
- Không có WebSocket/SSE/push; **đã triển khai Polling 2.000 ms + Refresh on Focus/Visibility/pageshow/online/Zalo resume** theo vai trò/màn hình, tạm dừng khi tab ẩn/Zalo `AppPaused`, backoff khi lỗi API và chống race/response cũ. Dữ liệu thuộc các nguồn được hỗ trợ tự cập nhật khi ứng dụng đang hoạt động; đây không phải cập nhật tức thời, độ trễ phụ thuộc chu kỳ Polling, thời gian phản hồi API, trạng thái ứng dụng và backoff, không có bảo đảm cập nhật trong tối đa 2 giây. Polling phù hợp với phạm vi MVP nhưng cần đánh giá hiệu năng khi mở rộng quy mô. Không còn nợ `sessionDate` khi duyệt đổi lịch (`sessionDate`/`sessionDateCanonical` đã cập nhật).
- Font Quicksand tải từ Google Fonts, có fallback nhưng phụ thuộc mạng.

## 9. Truy vết

| Nhóm yêu cầu | Tài liệu liên quan | Mã nguồn |
|---|---|---|
| Hồ sơ, gói tập, Zalo CRM | [use-cases.md](use-cases.md) UC-01, UC-04 | `src/backend/src/clients/` |
| Buổi tập, khung giờ | [use-cases.md](use-cases.md) UC-02 | `src/backend/src/sessions/` |
| Đổi lịch | [use-cases.md](use-cases.md) UC-03 | `src/backend/src/reschedule-requests/` |
| Lịch làm việc | [use-cases.md](use-cases.md) UC-05 | `src/backend/src/work-schedule/` |
| CSDL | [database-design.md](database-design.md) | `src/backend/prisma/schema.prisma` |
| Kiểm thử | [test-plan.md](test-plan.md) | `src/my-app/feature_list.json` |
