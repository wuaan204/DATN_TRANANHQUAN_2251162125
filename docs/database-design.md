# Thiết kế CSDL — DATN-K64-SV107

> Tài liệu này chép trực tiếp từ `src/backend/prisma/schema.prisma` (8 model).
> Khi schema thay đổi, cập nhật lại tệp này cùng lúc.

## 1. Tổng quan

- Hệ quản trị: **PostgreSQL** (Neon), truy cập qua **Prisma 6.19.3**.
- Tên bảng do Prisma sinh mặc định (`Client`, `Session`, …) — không dùng `@@map`.
- Khóa chính: `Int @id @default(autoincrement())` cho cả 8 model.
- Thời gian: `createdAt DateTime @default(now())`, `updatedAt DateTime @updatedAt` (trừ `InBodyRecord`, `InteractionLog`, `BlockedSlot` không có `updatedAt`).
- Trường trạng thái dùng **String tự do**, không dùng enum PostgreSQL; giá trị hợp lệ nằm ở tầng service/giao diện.

## 2. Sơ đồ quan hệ

```
                 ┌──────────────┐
                 │    Client    │
                 └──┬───┬───┬───┘
       1-n          │   │   │          1-1
   ┌────────────────┘   │   └──────────────┐
   ▼                    ▼                  ▼
┌─────────┐      ┌──────────────┐    ┌──────────┐
│ Session │      │ InBodyRecord │    │   User   │
└────┬────┘      └──────────────┘    └──────────┘
     │ 1-n
     ▼
┌───────────────────┐        (Client cũng 1-n RescheduleRequest)
│ RescheduleRequest │
└───────────────────┘

Độc lập (cấu hình toàn hệ thống, 1 PT):
┌──────────────┐      ┌─────────────┐
│ WorkSchedule │      │ BlockedSlot │
└──────────────┘      └─────────────┘
```

## 3. Chi tiết bảng

### 3.1 `Client` — học viên

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK, autoincrement | Khóa chính |
| `name` | String | bắt buộc | Họ tên học viên |
| `phone` | String | **unique**, bắt buộc | SĐT, cũng là tài khoản đăng nhập |
| `goal` | String | bắt buộc | Mục tiêu tập (giảm cân, tăng cơ, …) |
| `packageTotal` | Int | mặc định `24` | Tổng số buổi của gói |
| `packageUsed` | Int | mặc định `0` | Số buổi đã hoàn thành |
| `status` | String | mặc định `"Đang tập"` | `Đang tập` / `Tạm nghỉ` / `Hết hạn` |
| `lastWorkoutDate` | DateTime? | null | Ngày tập gần nhất |
| `lastInteractionAt` | DateTime | mặc định `now()` | Mốc tính `inactiveDays` |
| `note` | String | mặc định `""` | Ghi chú nội bộ của PT (không trả cho học viên) |
| `hasUnreadZalo` | Boolean | mặc định `false` | Khách đang chờ PT phản hồi |
| `lastZaloMessage` | String | mặc định `""` | Nội dung tin gần nhất |
| `lastZaloTime` | String | mặc định `""` | Nhãn thời gian (`Vừa xong`, `Vừa liên hệ`, …) |
| `isArchived` | Boolean | mặc định `false` | Xóa mềm |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm tạo |
| `updatedAt` | DateTime | `@updatedAt` | Thời điểm cập nhật |

Quan hệ: `sessions[]`, `inBodyRecords[]`, `interactionLogs[]`, `user User?` (1-1), `rescheduleRequests[]`.

### 3.2 `Session` — buổi tập

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, **onDelete: Cascade** | Học viên của buổi |
| `dateLabel` | String | bắt buộc | `Hôm nay` / `Ngày mai` / `DD/MM/YYYY` |
| `sessionDate` | DateTime? | null | Ngày thật (tùy chọn) để sắp xếp/kiểm tra |
| `time` | String | bắt buộc | Một trong 7 khung giờ chuẩn |
| `workoutType` | String | bắt buộc | Loại buổi (Full Body, Upper, …) |
| `exercises` | String[] | mặc định `[]` | Danh sách bài tập (mảng PostgreSQL) |
| `progressText` | String | mặc định `""` | Chuỗi `Buổi X/Y` hiển thị |
| `status` | String | mặc định `"Sắp tới"` | `Sắp tới` / `Cần nhắc lịch` / `Đã hoàn thành` / `Đã hủy` / `Vắng mặt` |
| `note` | String | mặc định `""` | Ghi chú buổi tập |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm tạo |
| `updatedAt` | DateTime | `@updatedAt` | Thời điểm cập nhật |

Quan hệ: `client`, `rescheduleRequests[]`. Không có unique cứng trên `(dateLabel, time)`: chống trùng do Availability Engine kiểm tra trước khi ghi.

### 3.3 `InBodyRecord` — chỉ số InBody

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, Cascade | Học viên |
| `measuredAt` | DateTime | mặc định `now()` | Thời điểm đo |
| `weight` | Float | bắt buộc | Cân nặng (kg) |
| `bodyFat` | Float | bắt buộc | Tỷ lệ mỡ (%) |
| `muscleMass` | Float | bắt buộc | Khối lượng cơ (kg) |
| `bmi` | Float | bắt buộc | BMI |
| `note` | String | mặc định `""` | Ghi chú lần đo |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm tạo |

### 3.4 `InteractionLog` — lịch sử tương tác

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `clientId` | Int | FK → `Client.id`, Cascade | Học viên |
| `content` | String | bắt buộc | Nội dung trao đổi / sự kiện |
| `nextAction` | String | mặc định `""` | Việc cần làm tiếp theo |
| `isActionDone` | Boolean | mặc định `false` | Đã xử lý việc tiếp theo |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm ghi |

### 3.5 `User` — tài khoản đăng nhập

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `phone` | String | **unique** | Tài khoản đăng nhập |
| `passwordHash` | String | bắt buộc | Mật khẩu đã băm bcrypt |
| `name` | String | bắt buộc | Tên hiển thị |
| `role` | String | mặc định `"CLIENT"` | `PT` / `CLIENT` |
| `clientId` | Int? | **unique**, FK → `Client.id`, Cascade | PT để null; CLIENT trỏ tới hồ sơ của mình |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm tạo |
| `updatedAt` | DateTime | `@updatedAt` | Thời điểm cập nhật |

Quan hệ 1-1: mỗi `Client` có tối đa một `User`.

### 3.6 `RescheduleRequest` — yêu cầu đổi lịch

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `sessionId` | Int | FK → `Session.id`, Cascade | Buổi muốn đổi |
| `clientId` | Int | FK → `Client.id`, Cascade | Người gửi |
| `requestedDateLabel` | String | bắt buộc | Ngày mong muốn |
| `requestedTime` | String | bắt buộc | Khung giờ mong muốn |
| `reason` | String | mặc định `""` | Lý do |
| `status` | String | mặc định `"PENDING"` | `PENDING` / `APPROVED` / `REJECTED` |
| `ptNote` | String | mặc định `""` | Phản hồi của PT |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm gửi |
| `updatedAt` | DateTime | `@updatedAt` | Thời điểm xử lý |

### 3.7 `WorkSchedule` — giờ làm việc theo thứ

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `dayOfWeek` | Int | **unique** | `1` = T2 … `6` = T7, `0` = CN |
| `dayLabel` | String | bắt buộc | `T2`…`T7`, `CN` |
| `isWorking` | Boolean | mặc định `true` | Có làm việc ngày này |
| `activeSlots` | String[] | mặc định `[]` | Tập con của 7 khung giờ chuẩn |
| `updatedAt` | DateTime | `@updatedAt` | Thời điểm cập nhật |

Luôn có đúng 7 dòng; service tự tạo nếu thiếu (`createMany({ skipDuplicates: true })`).

### 3.8 `BlockedSlot` — ngày/giờ bị chặn

| Trường | Kiểu | Ràng buộc / mặc định | Ý nghĩa |
|---|---|---|---|
| `id` | Int | PK | Khóa chính |
| `normalizedDate` | String | bắt buộc, nằm trong unique ghép | `DD/MM/YYYY` theo UTC+7 |
| `time` | String | bắt buộc, nằm trong unique ghép | `ALL` hoặc một khung giờ chuẩn |
| `reason` | String | mặc định `"PT bận / Nghỉ"` | Lý do (PT thấy; học viên thấy lý do an toàn) |
| `createdAt` | DateTime | mặc định `now()` | Thời điểm chặn |

Ràng buộc: `@@unique([normalizedDate, time])` — chống chặn trùng, đồng thời bảo vệ khi hai request đến đồng thời (service bắt mã lỗi `P2002`).

## 4. Ràng buộc và chỉ mục quan trọng

| Ràng buộc | Bảng | Tác dụng |
|---|---|---|
| `phone @unique` | `Client` | Không trùng học viên; khóa seed idempotent |
| `phone @unique` | `User` | Không trùng tài khoản đăng nhập |
| `clientId @unique` | `User` | Quan hệ 1-1 User ↔ Client |
| `dayOfWeek @unique` | `WorkSchedule` | Mỗi thứ đúng một cấu hình |
| `@@unique([normalizedDate, time])` | `BlockedSlot` | Không chặn trùng ngày + giờ |
| `onDelete: Cascade` | `Session`, `InBodyRecord`, `InteractionLog`, `User`, `RescheduleRequest` | Xóa học viên/buổi tập không để dữ liệu mồ côi |

> `Session` **không** có unique `(dateLabel, time)`. Việc chống trùng khung giờ do `slot-availability.ts` đảm bảo ở tầng nghiệp vụ; đây là điểm cần lưu ý nếu có ghi trực tiếp vào CSDL.

## 5. Giá trị chuỗi hợp lệ (không ràng buộc ở DB)

| Trường | Giá trị |
|---|---|
| `Client.status` | `Đang tập`, `Tạm nghỉ`, `Hết hạn` |
| `Session.status` | `Sắp tới`, `Cần nhắc lịch`, `Đã hoàn thành`, `Đã hủy`, `Vắng mặt` |
| `User.role` | `PT`, `CLIENT` |
| `RescheduleRequest.status` | `PENDING`, `APPROVED`, `REJECTED` |
| `BlockedSlot.time` | `ALL` + 7 khung giờ chuẩn |
| `Session.time` | 7 khung giờ chuẩn |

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

## 8. Hạn chế đã biết

- Ngày nghiệp vụ lưu dạng chuỗi `DD/MM/YYYY`; muốn truy vấn khoảng ngày bằng SQL phải chuyển kiểu hoặc thêm cột `DateTime`.
- `sessionDate` không được cập nhật khi PT duyệt đổi lịch; chỉ `dateLabel` đúng.
- Trạng thái là chuỗi tự do, gõ sai sẽ không bị CSDL chặn.
- `WorkSchedule`/`BlockedSlot` không có `ptId`; chỉ phù hợp mô hình một PT.
- `User` của học viên tạo trước giai đoạn phân quyền (nếu có) không tự động được bổ sung.
- Không lưu lịch sử thay đổi gói tập; chỉ có giá trị hiện tại và log tương tác.

## 9. Truy vết

- Schema gốc: [`src/backend/prisma/schema.prisma`](../src/backend/prisma/schema.prisma)
- Seed: [`src/backend/prisma/seed.ts`](../src/backend/prisma/seed.ts), [`src/backend/src/common/seed-data.ts`](../src/backend/src/common/seed-data.ts)
- Kiến trúc: [architecture.md](architecture.md)
- Yêu cầu & quy tắc: [requirements.md](requirements.md)
