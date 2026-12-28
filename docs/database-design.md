# Thiết kế CSDL — DATN-K64-SV107

> Tài liệu này đối chiếu trực tiếp `src/backend/prisma/schema.prisma` (8 model), 3 migration hiện hành và các ràng buộc nghiệp vụ tại tầng ứng dụng.
> Khi schema/migration thay đổi, cập nhật lại tệp này cùng lúc.

## 1. Tổng quan

- Hệ quản trị: **PostgreSQL** (Neon), truy cập qua **Prisma 6.19.3**.
- Tên bảng do Prisma sinh mặc định (`Client`, `Session`, …) — không dùng `@@map`.
- Khóa chính: `Int @id @default(autoincrement())` cho cả 8 model (PostgreSQL `SERIAL`).
- Kiểu thời gian: `DateTime` → `TIMESTAMP(3)`; `DateTime @db.Date` → `DATE`; `createdAt DateTime @default(now())` → `DEFAULT CURRENT_TIMESTAMP`; `updatedAt DateTime @updatedAt` do Prisma cập nhật khi ghi, **không** có trigger/default tự cập nhật tại CSDL.
- Trường trạng thái dùng **String**, không dùng enum PostgreSQL. Một số trường có `CHECK` từ migration SQL; các trường còn lại được kiểm soát ở tầng service/giao diện.
- Migration hiện hành: `20261217000000_baseline_schema`, `20261217000100_phase1b_additive`, `20261217000200_phase1d_constraints`.
- `CHECK`, chỉ mục duy nhất có điều kiện và backfill được viết trực tiếp trong migration SQL vì Prisma Schema không biểu diễn đầy đủ các ràng buộc này.

## 2. Sơ đồ quan hệ

```
Client 0..1 ────────────── 0..1 User          (User.clientId: nullable, UNIQUE, FK → Client.id)
Client 1 ───────────────── 0..* Session       (Session.clientId: NOT NULL, FK → Client.id)
Client 1 ───────────────── 0..* InBodyRecord  (InBodyRecord.clientId: NOT NULL, FK → Client.id)
Client 1 ───────────────── 0..* InteractionLog (InteractionLog.clientId: NOT NULL, FK → Client.id)
Client 1 ───────────────── 0..* RescheduleRequest (RescheduleRequest.clientId: NOT NULL, FK → Client.id)
Session 1 ──────────────── 0..* RescheduleRequest (RescheduleRequest.sessionId: NOT NULL, FK → Session.id)

Độc lập (cấu hình toàn hệ thống, 1 PT; không có khóa ngoại):
WorkSchedule, BlockedSlot
```

- Tất cả khóa ngoại hiện có dùng `ON DELETE CASCADE` và `ON UPDATE CASCADE`.
- `WorkSchedule` và `BlockedSlot` không có khóa ngoại tới `User` hay `Session`; quan hệ với buổi tập chỉ là phụ thuộc nghiệp vụ khi kiểm tra khả dụng.
- Sơ đồ PlantUML: [`diagrams/erd.puml`](diagrams/erd.puml).

## 3. Chi tiết bảng

### 3.1 `Client` — học viên

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK, autoincrement | Khóa chính |
| `name` | String | bắt buộc | Họ tên học viên |
| `phone` | String | **unique**, bắt buộc | SĐT, cũng là tài khoản đăng nhập (service tạo `User` cùng SĐT) |
| `goal` | String | bắt buộc | Mục tiêu tập (giảm cân, tăng cơ, …) |
| `packageTotal` | Int | bắt buộc, mặc định `24`, CHECK `>= 1` | Tổng số buổi của gói |
| `packageUsed` | Int | bắt buộc, mặc định `0`, CHECK `>= 0` và `<= packageTotal` | Số buổi đã hoàn thành |
| `status` | String | bắt buộc, mặc định `"Đang tập"` | `Đang tập` / `Tạm nghỉ` / `Hết hạn` (kiểm soát ở tầng ứng dụng, không CHECK DB) |
| `lastWorkoutDate` | DateTime? | null | Ngày của buổi tập `Đã hoàn thành` muộn nhất; mốc tính cảnh báo học viên lâu ngày chưa tập khi học viên đã từng hoàn thành buổi tập |
| `lastInteractionAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm tương tác gần nhất (ghi chú/Zalo/nhắc lịch…); **không** dùng để tính cảnh báo học viên lâu ngày chưa tập |
| `note` | String | bắt buộc, mặc định `""` | Ghi chú nội bộ của PT (không trả cho học viên) |
| `hasUnreadZalo` | Boolean | bắt buộc, mặc định `false` | Khách đang chờ PT phản hồi |
| `lastZaloMessage` | String | bắt buộc, mặc định `""` | Nội dung tin liên hệ gần nhất |
| `lastZaloTime` | String | bắt buộc, mặc định `""` | Thời gian của yêu cầu liên hệ gần nhất: backend ghi chuỗi ISO khi học viên gửi yêu cầu mới; dữ liệu seed/cũ có thể là nhãn hiển thị (`Vừa xong`, `2 ngày trước`, …) |
| `zaloRevision` | Int | bắt buộc, mặc định `0`, CHECK `>= 0` | Bộ đếm phiên bản yêu cầu liên hệ; tăng mỗi lần học viên gửi yêu cầu mới; dùng để PT xác nhận đúng phiên bản đang xem |
| `isArchived` | Boolean | bắt buộc, mặc định `false` | Xóa mềm |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm tạo; mốc tính cảnh báo học viên lâu ngày chưa tập nếu học viên chưa từng hoàn thành buổi tập |
| `updatedAt` | DateTime | bắt buộc, `@updatedAt` | Thời điểm cập nhật (Prisma ghi khi cập nhật) |

Quan hệ: `sessions[]` (1–n), `inBodyRecords[]` (1–n), `interactionLogs[]` (1–n), `user User?` (0..1–0..1), `rescheduleRequests[]` (1–n).

### 3.2 `Session` — buổi tập

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, **onDelete: Cascade**, bắt buộc | Học viên của buổi |
| `dateLabel` | String | bắt buộc | Nhãn ngày hiển thị tương thích: `Hôm nay` / `Ngày mai` / `DD/MM/YYYY`; trường legacy được giữ, nghiệp vụ dùng `sessionDateCanonical` |
| `sessionDate` | DateTime? | null | Timestamp ngày tương thích dữ liệu cũ; được ghi đồng bộ khi tạo/duyệt đổi lịch nhưng không dùng làm nguồn kiểm tra nghiệp vụ |
| `sessionDateCanonical` | DateTime (`DATE`) | bắt buộc (`NOT NULL` từ Phase 1D) | Ngày tập chuẩn theo lịch Việt Nam; nguồn chính để sắp xếp, kiểm tra khả dụng/trùng lịch |
| `time` | String | bắt buộc | Một trong 7 khung giờ chuẩn (kiểm tra ở tầng ứng dụng, không CHECK DB) |
| `workoutType` | String | bắt buộc | Loại buổi (Full Body, Upper, …) |
| `exercises` | String[] | `DEFAULT '{}'`; migration baseline **không đặt NOT NULL** (Prisma khai báo `String[] @default([])`) | Danh sách bài tập (mảng PostgreSQL) |
| `progressText` | String | bắt buộc, mặc định `""` | Chuỗi `Buổi X/Y` hiển thị |
| `status` | String | bắt buộc, mặc định `"Sắp tới"`, CHECK 4 giá trị hiện hành | `Sắp tới` / `Đã hoàn thành` / `Đã hủy` / `Vắng mặt`. Giá trị legacy `Cần nhắc lịch` chỉ còn nhánh đọc tương thích trong mã nguồn, không thuộc CHECK hiện hành |
| `reminderStatus` | String | bắt buộc, mặc định `"Chưa nhắc"`, CHECK 2 giá trị | `Chưa nhắc` / `Đã nhắc`; tách biệt khỏi trạng thái buổi tập |
| `note` | String | bắt buộc, mặc định `""` | Ghi chú buổi tập |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm tạo |
| `updatedAt` | DateTime | bắt buộc, `@updatedAt` | Thời điểm cập nhật |

Ràng buộc bổ sung tại CSDL: chỉ mục `(sessionDateCanonical, time)`; chỉ mục duy nhất có điều kiện `Session_active_slot_unique` trên `(sessionDateCanonical, time) WHERE status = 'Sắp tới'` — mỗi ngày + khung giờ có tối đa một buổi `Sắp tới`.
Quan hệ: `client` (n–1), `rescheduleRequests[]` (1–n).

### 3.3 `InBodyRecord` — chỉ số InBody

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, Cascade, bắt buộc | Học viên |
| `measuredAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm đo |
| `weight` | Float (`DOUBLE PRECISION`) | bắt buộc; giá trị hợp lệ kiểm tra ở tầng ứng dụng | Cân nặng (kg) |
| `bodyFat` | Float (`DOUBLE PRECISION`) | bắt buộc; giá trị hợp lệ kiểm tra ở tầng ứng dụng | Tỷ lệ mỡ (%) |
| `muscleMass` | Float (`DOUBLE PRECISION`) | bắt buộc; giá trị hợp lệ kiểm tra ở tầng ứng dụng | Khối lượng cơ (kg) |
| `bmi` | Float (`DOUBLE PRECISION`) | bắt buộc; giá trị hợp lệ kiểm tra ở tầng ứng dụng | BMI |
| `note` | String | bắt buộc, mặc định `""` | Ghi chú lần đo |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm tạo bản ghi |

### 3.4 `InteractionLog` — lịch sử tương tác

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, Cascade, bắt buộc | Học viên |
| `content` | String | bắt buộc | Nội dung trao đổi / sự kiện |
| `kind` | String? | NULL; CHECK nếu khác NULL | `INTERNAL_NOTE` / `CLIENT_CONTACT` / `SESSION_EVENT` / `SYSTEM_EVENT`; dữ liệu legacy để NULL |
| `eventType` | String? | NULL; CHECK nếu khác NULL; phải cùng NULL hoặc cùng khác NULL với `kind` | Mã hành động cụ thể (xem mục 5) |
| `nextAction` | String | bắt buộc, mặc định `""` | Việc cần làm tiếp theo |
| `isActionDone` | Boolean | bắt buộc, mặc định `false` | Đã xử lý việc tiếp theo |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm ghi |

### 3.5 `User` — tài khoản đăng nhập

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `phone` | String | **unique**, bắt buộc | Tài khoản đăng nhập |
| `passwordHash` | String | bắt buộc | Mật khẩu đã băm bcrypt |
| `name` | String | bắt buộc | Tên hiển thị |
| `role` | String | bắt buộc, mặc định `"CLIENT"` | `PT` / `CLIENT` (kiểm tra ở tầng ứng dụng, không CHECK DB) |
| `clientId` | Int? | **unique**, NULL, FK → `Client.id`, Cascade | Quan hệ **0..1–0..1**: mỗi `Client` có tối đa một `User` và mỗi `User` liên kết tối đa một `Client`; `Client` có thể chưa có tài khoản; `User` có thể không liên kết `Client` (tài khoản PT). Quy tắc `CLIENT` bắt buộc liên kết và `PT` phải để NULL do tầng ứng dụng kiểm soát |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm tạo |
| `updatedAt` | DateTime | bắt buộc, `@updatedAt` | Thời điểm cập nhật |

Ghi chú: `UNIQUE` trên cột nullable cho phép nhiều tài khoản PT cùng có `clientId = NULL`; CSDL không có ràng buộc CHECK liên kết `role` với `clientId`.

### 3.6 `RescheduleRequest` — yêu cầu đổi lịch

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `sessionId` | Int | FK → `Session.id`, Cascade, bắt buộc | Buổi muốn đổi |
| `clientId` | Int | FK → `Client.id`, Cascade, bắt buộc | Người gửi |
| `requestedDateLabel` | String | bắt buộc | Nhãn ngày mong muốn tương thích dữ liệu cũ (legacy); service ghi kèm giá trị `DD/MM/YYYY` từ `requestedDate` |
| `requestedDate` | DateTime (`DATE`) | bắt buộc (`NOT NULL` từ Phase 1D) | Ngày mong muốn chuẩn; dùng kiểm tra hiệu lực và duyệt yêu cầu |
| `requestedTime` | String | bắt buộc | Khung giờ mong muốn; kiểm tra thuộc 7 khung chuẩn ở tầng ứng dụng (không CHECK DB) |
| `originalSessionDate` | DateTime (`DATE`) | bắt buộc (`NOT NULL` từ Phase 1D) | Ảnh chụp ngày buổi gốc tại thời điểm gửi yêu cầu |
| `originalTime` | String | bắt buộc (`NOT NULL` từ Phase 1D) | Ảnh chụp khung giờ buổi gốc tại thời điểm gửi yêu cầu |
| `reason` | String | bắt buộc, mặc định `""` | Lý do |
| `status` | String | bắt buộc, mặc định `"PENDING"`, CHECK 4 giá trị | `PENDING` / `APPROVED` / `REJECTED` / `INVALIDATED` |
| `ptNote` | String | bắt buộc, mặc định `""` | Phản hồi của PT |
| `invalidatedReason` | String? | NULL | Lý do yêu cầu chuyển sang `INVALIDATED` |
| `invalidatedAt` | DateTime? | NULL | Thời điểm yêu cầu chuyển sang `INVALIDATED` |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm gửi |
| `updatedAt` | DateTime | bắt buộc, `@updatedAt` | Thời điểm xử lý gần nhất |

Ràng buộc bổ sung tại CSDL: chỉ mục `(sessionId, status)`; chỉ mục duy nhất có điều kiện `RescheduleRequest_one_pending_per_session` trên `(sessionId) WHERE status = 'PENDING'` — mỗi buổi có tối đa một yêu cầu đang chờ.
Quan hệ: `session` (n–1), `client` (n–1).

### 3.7 `WorkSchedule` — giờ làm việc theo thứ

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `dayOfWeek` | Int | **unique**, bắt buộc | `1` = T2 … `6` = T7, `0` = CN |
| `dayLabel` | String | bắt buộc | `T2`…`T7`, `CN` |
| `isWorking` | Boolean | bắt buộc, mặc định `true` | Có làm việc ngày này |
| `activeSlots` | String[] | `DEFAULT '{}'`; migration baseline **không đặt NOT NULL** (Prisma khai báo `String[] @default([])`) | Tập con của 7 khung giờ chuẩn |
| `updatedAt` | DateTime | bắt buộc, `@updatedAt` | Thời điểm cập nhật |

Đủ 7 dòng và giá trị `activeSlots` hợp lệ do tầng ứng dụng bảo đảm (`createMany({ skipDuplicates: true })`), không phải ràng buộc số dòng/CHECK tại CSDL.

### 3.8 `BlockedSlot` — ngày/giờ bị chặn

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `normalizedDate` | String | bắt buộc, nằm trong `UNIQUE(normalizedDate, time)` | `DD/MM/YYYY` theo UTC+7; trường legacy được giữ và sinh từ `blockedDate` |
| `blockedDate` | DateTime (`DATE`) | bắt buộc (`NOT NULL` từ Phase 1D), nằm trong `UNIQUE(blockedDate, time)` | Ngày chặn chuẩn; nguồn chính để kiểm tra khả dụng và chống chặn trùng |
| `time` | String | bắt buộc, CHECK | `ALL` hoặc một trong 7 khung giờ chuẩn |
| `reason` | String | bắt buộc, mặc định `"PT bận / Nghỉ"` | Lý do (PT thấy; học viên thấy lý do an toàn) |
| `createdAt` | DateTime | bắt buộc, mặc định `now()` | Thời điểm chặn |

Ràng buộc bổ sung: chỉ mục trên `blockedDate`. Quy tắc không chặn đồng thời `ALL` và một khung giờ trong cùng ngày được kiểm tra trong transaction tại tầng ứng dụng, không phải ràng buộc loại trừ tại CSDL.

## 4. Ràng buộc và chỉ mục quan trọng

| Ràng buộc / chỉ mục | Bảng | Tác dụng |
|---|---|---|
| `phone @unique` | `Client` | Không trùng học viên; khóa seed idempotent |
| `phone @unique` | `User` | Không trùng tài khoản đăng nhập |
| `clientId @unique` | `User` | Quan hệ 0..1–0..1 `User` ↔ `Client`; nhiều `NULL` (PT) vẫn hợp lệ |
| `dayOfWeek @unique` | `WorkSchedule` | Mỗi thứ đúng một cấu hình |
| `@@unique([normalizedDate, time])` | `BlockedSlot` | Không chặn trùng ngày legacy + giờ |
| `@@unique([blockedDate, time])` | `BlockedSlot` | Không chặn trùng ngày chuẩn + giờ |
| `Session_active_slot_unique` (partial unique) | `Session` | Mỗi `(sessionDateCanonical, time)` có tối đa một buổi `Sắp tới` |
| `RescheduleRequest_one_pending_per_session` (partial unique) | `RescheduleRequest` | Mỗi buổi có tối đa một yêu cầu `PENDING` |
| `Session_sessionDateCanonical_time_idx` | `Session` | Hỗ trợ truy vấn/kiểm tra lịch theo ngày chuẩn + giờ |
| `RescheduleRequest_sessionId_status_idx` | `RescheduleRequest` | Hỗ trợ lọc yêu cầu theo buổi + trạng thái |
| `BlockedSlot_blockedDate_idx` | `BlockedSlot` | Hỗ trợ tra cứu ngày chặn chuẩn |
| `Client.packageTotal >= 1`, `packageUsed >= 0`, `packageUsed <= packageTotal`, `zaloRevision >= 0` | `Client` | CHECK toàn vẹn dữ liệu gói tập và bộ đếm liên hệ |
| `Session.status`, `Session.reminderStatus` | `Session` | CHECK giá trị trạng thái hợp lệ |
| `RescheduleRequest.status` | `RescheduleRequest` | CHECK `PENDING`, `APPROVED`, `REJECTED`, `INVALIDATED` |
| `BlockedSlot.time` | `BlockedSlot` | CHECK `ALL` hoặc 7 khung giờ chuẩn |
| `InteractionLog.kind`, `eventType`, cặp `kind/eventType` | `InteractionLog` | CHECK giá trị và ràng buộc cùng NULL/cùng khác NULL |
| `onDelete: Cascade`, `onUpdate: Cascade` | 6 khóa ngoại | Xóa/cập nhật `Client`/`Session` lan truyền theo quan hệ |

> `Session` **không** có unique trên `(dateLabel, time)`; việc chống trùng khung giờ dùng ngày chuẩn `sessionDateCanonical` và được bảo vệ thêm bởi partial unique `Session_active_slot_unique`. `Session.time`, `RescheduleRequest.requestedTime`, quy tắc 7 dòng `WorkSchedule`, quan hệ `role`–`clientId` của `User` và xung đột `ALL` ↔ khung giờ của `BlockedSlot` là quy tắc tầng ứng dụng, không phải CHECK/constraint tương ứng tại CSDL.

## 5. Giá trị chuỗi và mức thực thi ràng buộc

| Trường | Giá trị hợp lệ | Thực thi |
|---|---|---|
| `Client.status` | `Đang tập`, `Tạm nghỉ`, `Hết hạn` | Tầng ứng dụng/UI; không CHECK DB |
| `Session.status` | `Sắp tới`, `Đã hoàn thành`, `Đã hủy`, `Vắng mặt` | CHECK DB; `Cần nhắc lịch` chỉ còn nhánh đọc legacy trong mã |
| `Session.reminderStatus` | `Chưa nhắc`, `Đã nhắc` | CHECK DB |
| `RescheduleRequest.status` | `PENDING`, `APPROVED`, `REJECTED`, `INVALIDATED` | CHECK DB |
| `BlockedSlot.time` | `ALL` + 7 khung giờ chuẩn | CHECK DB |
| `InteractionLog.kind` | `INTERNAL_NOTE`, `CLIENT_CONTACT`, `SESSION_EVENT`, `SYSTEM_EVENT` | CHECK DB (khi khác NULL) |
| `InteractionLog.eventType` | `NOTE_CREATED`, `CONTACT_SENT`, `CONTACT_CONFIRMED`, `REMINDER_CONFIRMED`, `SESSION_COMPLETED`, `RESCHEDULE_APPROVED`, `RESCHEDULE_REJECTED` | CHECK DB (khi khác NULL), cùng NULL/khác NULL với `kind` |
| `User.role` | `PT`, `CLIENT` | Tầng ứng dụng; không CHECK DB |
| `Session.time` | 7 khung giờ chuẩn | Tầng ứng dụng; không CHECK DB |
| `RescheduleRequest.requestedTime` | 7 khung giờ chuẩn | Tầng ứng dụng; không CHECK DB |

## 6. Khung giờ chuẩn

```
06:30 - 07:30    07:45 - 08:45    09:00 - 10:00
14:00 - 15:00    16:00 - 17:00    18:00 - 19:00
19:30 - 20:30
```

## 7. Dữ liệu seed

`npm run prisma:seed` tạo:

- 1 tài khoản PT: `0900000000` / `123456`.
- 5 học viên gốc (`DEFAULT_CLIENT_COUNT = 5`), mỗi người có tài khoản `CLIENT` mật khẩu `123456`.
- Buổi tập, chỉ số InBody và ghi chú tương tác mẫu đi kèm.
- 7 dòng `WorkSchedule`: T2–T7 làm việc đủ 7 khung giờ, CN nghỉ.

Theo minh chứng trong `feature_list.json` (feat-012/feat-013), trạng thái seed đã kiểm tra là **5 học viên, 5 buổi tập, 17 bản ghi InBody, 10 ghi chú**. Endpoint `POST /api/clients/demo/reset` khôi phục đúng trạng thái này.

## 8. Hạn chế và điểm cần lưu ý

- Ngày nghiệp vụ dùng cột `DATE` chuẩn (`sessionDateCanonical`, `blockedDate`, `requestedDate`, `originalSessionDate`). Các trường `dateLabel`, `sessionDate`, `requestedDateLabel`, `normalizedDate` là dữ liệu legacy/tương thích được giữ lại; khi ghi dữ liệu phải đồng bộ, không dùng nhãn legacy làm nguồn kiểm tra nghiệp vụ.
- `Session.sessionDate` và `Session.sessionDateCanonical` được cập nhật khi duyệt đổi lịch; nguồn kiểm tra là `sessionDateCanonical`.
- `Session.exercises` và `WorkSchedule.activeSlots`: Prisma khai báo `String[] @default([])` nhưng migration baseline không đặt `NOT NULL`; CSDL hiện cho phép `NULL` ở mức vật lý. Tầng ứng dụng luôn ghi mảng mặc định.
- Một số trường trạng thái đã có CHECK; `Client.status`, `User.role`, `Session.time`, `RescheduleRequest.requestedTime` chưa có CHECK tại CSDL. Quan hệ `role`–`clientId` của `User` cũng do tầng ứng dụng kiểm soát.
- `InteractionLog.kind` và `eventType` của bản ghi legacy để `NULL`, không suy đoán từ nội dung cũ.
- `WorkSchedule`/`BlockedSlot` không có `ptId`; chỉ phù hợp mô hình một PT.
- Hồ sơ `Client` có thể chưa có `User` (ví dụ dữ liệu cũ); hệ thống không tự động tạo bổ sung nếu không có luồng tương ứng.
- Không lưu lịch sử thay đổi gói tập; chỉ có giá trị hiện tại và log tương tác.
- Comment trong `schema.prisma` còn sót giá trị legacy `Cần nhắc lịch` ở `Session.status` và chưa liệt kê `INVALIDATED` ở `RescheduleRequest.status`; migration CHECK và logic service là căn cứ thực tế hiện hành.

## 9. Truy vết

- Schema gốc: [`src/backend/prisma/schema.prisma`](../src/backend/prisma/schema.prisma)
- Migration: [`src/backend/prisma/migrations`](../src/backend/prisma/migrations)
- ERD PlantUML: [`diagrams/erd.puml`](diagrams/erd.puml)
- Seed: [`src/backend/prisma/seed.ts`](../src/backend/prisma/seed.ts), [`src/backend/src/common/seed-data.ts`](../src/backend/src/common/seed-data.ts)
- Kiến trúc: [architecture.md](architecture.md)
- Yêu cầu & quy tắc: [requirements.md](requirements.md)
