# Đặc tả Use Case — DATN-K64-SV107

> Năm luồng quan trọng nhất của đồ án. Mỗi use case ghi rõ tác nhân, tiền điều kiện,
> luồng chính, luồng lỗi, hậu điều kiện và vị trí mã nguồn tương ứng.
>
> **Lưu ý đồng bộ (tuần 13):** Tài liệu này là bản 5 UC giai đoạn trước, mã UC trong file này **khác và không được dùng** để đối chiếu quyển đồ án/checklist. Bộ 8 Use Case chính thức đã được phê duyệt theo `docs/final/usecase-final.md` và `docs/final/usecase-review.md` gồm: `UC-01` Đăng nhập hệ thống, `UC-02` Quản lý hồ sơ và tài khoản học viên, `UC-03` Thiết lập lịch làm việc và khung giờ bận, `UC-04` Xác nhận hoàn thành buổi tập và trừ gói tập, `UC-05` Gửi yêu cầu đổi lịch tập, `UC-06` Phê duyệt/từ chối yêu cầu đổi lịch, `UC-07` Gửi và tiếp nhận yêu cầu liên hệ, `UC-11` Quản lý lịch buổi tập. Các UC-08, UC-09, UC-10, UC-12 là Use Case hỗ trợ (lưu ý UC-08 là “Xem thống kê tổng quan và cảnh báo chăm sóc”, không phải “Quản lý lịch buổi tập”). Một số chi tiết dưới đây đã cũ so với mã nguồn HEAD (xem ghi chú từng mục).

## Danh sách

| ID | Use case | Tác nhân chính | Độ ưu tiên |
|---|---|---|---|
| UC-01 | Tiếp nhận học viên mới (onboarding) | PT | Bắt buộc |
| UC-02 | Hoàn thành buổi tập và trừ gói | PT | Bắt buộc |
| UC-03 | Học viên xin đổi lịch và PT duyệt | Học viên, PT | Bắt buộc |
| UC-04 | Mô phỏng Zalo OA một chiều | Học viên, PT | Nên có |
| UC-05 | Cấu hình lịch làm việc tuần và chặn giờ | PT | Bắt buộc |

---

## UC-01 — Tiếp nhận học viên mới

**Tác nhân:** PT.
**Mục tiêu:** Tạo hồ sơ học viên và tài khoản đăng nhập để học viên dùng Cổng Học viên ngay.
**Tiền điều kiện:** PT đã đăng nhập; SĐT chưa tồn tại trong hệ thống.

**Luồng chính**

1. PT mở `Quản lý học viên` → bấm `+ Thêm học viên`.
2. Nhập tên, SĐT, mục tiêu, tổng số buổi (mặc định 24), trạng thái (mặc định `Đang tập`), ghi chú.
3. Giao diện gửi `POST /api/clients`.
4. Backend kiểm tra `Client.phone` chưa tồn tại.
5. Trong một transaction: tạo `Client`, sinh mật khẩu khởi tạo ngẫu nhiên (`generateInitialPassword`), băm bằng bcrypt, tạo `User` role `CLIENT` gắn `clientId`; trả `initialPassword` một lần cho PT.
6. Trả hồ sơ kèm `inactiveDays = 0`; danh sách và dashboard làm mới.
7. PT chuyển thông tin đăng nhập (SĐT + mật khẩu khởi tạo hiển thị một lần) cho học viên; tài khoản seed/demo dùng `123456`.

**Luồng lỗi**

- 4a. SĐT đã tồn tại → `409 Số điện thoại đã tồn tại trong hệ thống`; giao diện hiển thị lỗi ngay dưới ô nhập.
- 5a. Tạo `User` thất bại → transaction rollback, không có hồ sơ "mồ côi".
- 1a. Chưa đăng nhập → `401`; giao diện quay về màn hình đăng nhập.

**Hậu điều kiện:** Học viên xuất hiện trong danh sách, có thể đăng nhập ngay; PT có thể xếp buổi tập.

**Mã nguồn:** `src/backend/src/clients/clients.service.ts` (`create`), `src/backend/src/common/auth-constants.ts`, `src/my-app/src/pages/clients.jsx`.

---

## UC-02 — Hoàn thành buổi tập và trừ gói

**Tác nhân:** PT.
**Mục tiêu:** Ghi nhận buổi đã dạy, trừ đúng 1 buổi và đồng bộ tiến độ ở mọi màn hình.
**Tiền điều kiện:** Buổi tập tồn tại, đang `Sắp tới`, thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc dự kiến (UTC+7), học viên chưa lưu trữ và gói chưa dùng hết.

**Luồng chính**

1. PT mở `Lịch & Buổi tập`, chọn buổi, bấm `Hoàn thành` (nút chỉ khả dụng từ thời điểm kết thúc).
2. Giao diện gọi `PATCH /api/sessions/:id/complete`.
3. Backend mở transaction, đọc buổi tập kèm học viên.
4. Từ chối nếu buổi đã hoàn thành, chưa đến thời điểm kết thúc, học viên đã lưu trữ hoặc gói đã hết buổi.
5. Tính `newPackageUsed = packageUsed + 1` và `progressText = "Buổi X/Y"`.
6. Cập nhật buổi: `status = "Đã hoàn thành"`, `progressText` mới.
7. Cập nhật các buổi `Sắp tới`/`Cần nhắc lịch` còn lại của học viên sang cùng `progressText`.
8. Nếu `newPackageUsed >= packageTotal` → trạng thái khách `Hết hạn`.
9. Cập nhật khách: `packageUsed`, `status`, `lastWorkoutDate`, `lastInteractionAt`.
10. Trả `{ session, client }`; giao diện cập nhật lạc quan rồi làm mới dữ liệu.

**Luồng lỗi**

- 4a. Hoàn thành lần hai → `400 Buổi tập này đã được hoàn thành trước đó`.
- 4b. Chưa đến thời điểm kết thúc → `400 Chưa thể hoàn thành buổi tập trước thời điểm kết thúc`; không đổi dữ liệu.
- 2a. Gói đã dùng hết → giao diện cảnh báo và không gửi yêu cầu (feat-017).
- 3a. Buổi không tồn tại → `404`.

**Hậu điều kiện:** Số buổi đã dùng tăng đúng 1; bộ lọc, thẻ buổi và hồ sơ khách khớp nhau ngay cả sau khi tải lại.

**Mã nguồn:** `src/backend/src/sessions/sessions.service.ts` (`complete`), `src/my-app/src/context/AppContext.jsx`, `src/my-app/src/pages/workouts.jsx`.

---

## UC-03 — Học viên xin đổi lịch và PT duyệt

**Tác nhân:** Học viên (tạo yêu cầu), PT (duyệt/từ chối).
**Mục tiêu:** Đổi buổi tập sang khung giờ còn trống, có xác nhận của PT và lưu vết.
**Tiền điều kiện:** Học viên đã đăng nhập; buổi tập thuộc về học viên; buổi chưa hoàn thành/đã hủy.

**Luồng chính**

1. Học viên mở tab `Lịch tập`, chọn buổi, bấm `Xin đổi lịch`.
2. Chọn ngày từ dải 7 ngày thật hoặc date picker; giao diện gọi `GET /api/sessions/availability?dateLabel=...`.
3. Hệ thống trả 7 khung giờ; khung đã có người đặt chỉ hiển thị `Đã có lịch` (không lộ tên).
4. Học viên chọn khung trống, nhập lý do (tùy chọn), gửi `POST /api/reschedule-requests`.
5. Backend lấy `clientId` từ JWT; kiểm tra buổi thuộc học viên (nếu không → 404).
6. Kiểm tra trạng thái buổi và khung giờ bằng Availability Engine (bỏ qua chính buổi đang đổi).
7. Tạo `RescheduleRequest` trạng thái `PENDING`.
8. PT thấy banner trên Dashboard và thẻ yêu cầu đầu trang `Lịch & Buổi tập`.
9. PT bấm `Duyệt đổi lịch` → `PATCH /api/reschedule-requests/:id/approve`.
10. Trong transaction: kiểm tra lại khung giờ, dời buổi (`dateLabel`, `sessionDate`, `sessionDateCanonical`, `time`, `status = "Sắp tới"`, reset nhắc lịch), đặt yêu cầu `APPROVED` + `ptNote`, tạo `InteractionLog` (không xóa cờ Zalo của học viên).
11. Học viên thấy trạng thái `Đã duyệt`; buổi tập chuyển sang ngày mới.

**Luồng lỗi**

- 4a. Nội dung không hợp lệ → `400`.
- 6a. Khung giờ vừa bị chiếm → `409`; yêu cầu không được tạo.
- 9a. PT duyệt khi khung giờ đã bị chiếm → `409`, yêu cầu vẫn `PENDING`.
- 9b. Yêu cầu đã xử lý → `400 Yêu cầu này đã được xử lý trước đó`.
- PT từ chối → `PATCH .../reject` đặt `REJECTED` + `ptNote`, giữ nguyên lịch cũ.
- Học viên đổi buổi của người khác → `404 Không tìm thấy buổi tập`.

**Hậu điều kiện:** Buổi tập nằm ở khung giờ đã duyệt; khung giờ cũ được trả tự do; có log để tra cứu.

**Mã nguồn:** `src/backend/src/reschedule-requests/reschedule-requests.service.ts`, `src/backend/src/sessions/slot-availability.ts`, `src/my-app/src/pages/client/sessions.jsx`, `src/my-app/src/pages/workouts.jsx`.

**Ghi chú đã biết:** Từ Phase 6B, duyệt đổi lịch cập nhật cả `sessionDate` và `sessionDateCanonical` (nợ kỹ thuật cũ đã được xử lý); yêu cầu không còn hiệu lực được chuyển trạng thái `INVALIDATED`.

---

## UC-04 — Mô phỏng Zalo OA một chiều

**Tác nhân:** Học viên (gửi), PT (tiếp nhận).
**Mục tiêu:** Đưa tin nhắn của học viên vào CRM của PT mà không cần OA production.
**Tiền điều kiện:** Học viên đã đăng nhập và có hồ sơ `Client`.

**Luồng chính**

1. Học viên bấm nút `Nhắn tin` (thanh dưới hoặc tab Hồ sơ) → mở panel.
2. Nhập nội dung hoặc chọn mẫu nhanh, bấm `Gửi tới PT`.
3. Gọi `POST /api/client-portal/zalo-message` với JWT.
4. Backend lấy `clientId` từ JWT; validate `messageText` không rỗng.
5. Transaction: cập nhật `hasUnreadZalo = true`, `lastZaloMessage`, `lastZaloTime = "Vừa xong"`, `lastInteractionAt`; tạo `InteractionLog` với nội dung `[Zalo OA - Học viên nhắn]: ...` và việc tiếp theo `Phản hồi tin nhắn Zalo của học viên`.
6. Panel hiển thị trạng thái `Đang chờ PT tiếp nhận`.
7. Dashboard PT tăng `unreadZaloCount`; danh sách học viên đưa khách này lên đầu.
8. PT bấm `Đã liên hệ` → `POST /api/clients/:id/zalo-contact`; cờ chưa đọc tắt, `lastZaloTime = "Vừa liên hệ"`.

**Luồng lỗi**

- 3a. Không có token → `401`.
- 4a. Nội dung rỗng → `400`.
- 3b. PT gọi endpoint của học viên → `403`.
- 3c. Tài khoản chưa gắn hồ sơ → `403 Tài khoản chưa liên kết hồ sơ học viên`.

**Biến thể phía PT:** `POST /api/clients/:id/zalo-webhook` mô phỏng tin nhắn đến, ghi log `Khách nhắn Zalo: ...`, dùng khi demo không đăng nhập học viên.

**Hậu điều kiện:** PT thấy việc cần làm; lịch sử tương tác có bản ghi; không có hội thoại hai chiều.

**Mã nguồn:** `src/backend/src/client-portal/client-portal.service.ts`, `src/backend/src/clients/clients.service.ts` (`handleZaloWebhook`, `markZaloContacted`), `src/my-app/src/components/client/zalo-message-panel.jsx`.

---

## UC-05 — Cấu hình lịch làm việc tuần và chặn giờ

**Tác nhân:** PT.
**Mục tiêu:** Khai báo giờ PT thực sự làm việc để học viên chỉ đặt được trong giờ đó.
**Tiền điều kiện:** PT đã đăng nhập.

**Luồng chính**

1. PT mở `Lịch & Buổi tập` → tab `Lịch làm việc`.
2. Gọi `GET /api/work-schedule`; backend tự tạo 7 dòng mặc định nếu thiếu.
3. Giao diện hiển thị 7 ngày T2→CN; T2–T7 bật đủ 7 khung giờ, CN nghỉ.
4. PT bật/tắt ngày, chọn khung giờ, dùng preset `T2–T6` hoặc `Sao chép sang tất cả ngày làm việc`.
5. Bấm `Lưu thay đổi` → `PUT /api/work-schedule` với đúng 7 ngày.
6. Backend kiểm tra đủ và không trùng 7 thứ; upsert cả 7 dòng trong một transaction.
7. PT chặn ngày/giờ: nhập ngày, chọn `Cả ngày (Nghỉ)` hoặc 1 khung giờ, lý do → `POST /api/work-schedule/blocked-slots`.
8. Backend quy đổi ngày theo UTC+7, kiểm tra trùng, lưu `DD/MM/YYYY`.
9. Danh sách chặn hiển thị kèm nút `Mở lại` → `DELETE /api/work-schedule/blocked-slots/:id`.
10. Mọi màn hình đặt lịch (PT tạo/đổi lịch, học viên xin đổi) dùng chung Availability Engine.

**Luồng lỗi**

- 5a. Thiếu/trùng ngày → `400 Mỗi thứ từ T2 đến CN phải xuất hiện đúng 1 lần`.
- 5b. Khung giờ không thuộc 7 khung chuẩn → `400`.
- 7a. Chặn trùng ngày + giờ → `409 Ngày hoặc khung giờ này đã được chặn trước đó`.
- 9a. Xóa id không tồn tại → `404`.
- Học viên sửa lịch làm việc → `403`.

**Hậu điều kiện:** Khung giờ ngoài giờ làm, ngày nghỉ và giờ bị chặn không thể đặt; lý do chặn hiển thị cho PT, học viên chỉ thấy lý do an toàn.

**Mã nguồn:** `src/backend/src/work-schedule/work-schedule.service.ts`, `src/backend/src/sessions/slot-availability.ts`, `src/my-app/src/components/work-schedule-panel.jsx`, `src/my-app/src/pages/workouts.jsx`.

---

## Use case phụ

| ID | Use case | Tác nhân | Tóm tắt |
|---|---|---|---|
| UC-06 | Xem dashboard | PT | Một API trả số liệu tổng hợp + buổi hôm nay + cảnh báo học viên lâu ngày chưa tập |
| UC-07 | Nhập chỉ số InBody | PT | Tạo bản ghi, hiển thị chênh lệch so với lần trước |
| UC-08 | Ghi chú tương tác | PT | Thêm ghi chú + việc tiếp theo, đánh dấu xong, xóa |
| UC-09 | Hủy buổi / đánh dấu vắng | PT | Trả khung giờ về trạng thái trống |
| UC-10 | Seed dữ liệu demo | PT | Tạo 500 học viên mẫu hoặc khôi phục 5 học viên gốc |
| UC-11 | Xem tiến độ gói tập | Học viên | Đọc hồ sơ, số buổi còn lại, phần trăm đã dùng |
| UC-12 | Đăng nhập / đăng xuất | Cả hai | JWT 7 ngày; đăng xuất xóa token và state |
