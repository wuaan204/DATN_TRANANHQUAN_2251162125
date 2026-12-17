# Phase 1A — Thiết kế dữ liệu & kế hoạch migration (bản rà soát, chưa thực thi)

> **Trạng thái:** tài liệu thiết kế Phase 1A. Chưa thay đổi Prisma schema, chưa tạo migration, chưa ghi dữ liệu.
> **Căn cứ:** quyết định D01–D15 đã phê duyệt, tệp `usecase_da_chinh_sua.docx` (12 Use Case) và ý kiến rà soát Phase 1A.
> **Lưu ý:** tài liệu Use Case mới chỉ tham chiếu mã BR-xx, chưa kèm bảng định nghĩa BR đầy đủ. Không dùng numbering UC/BR cũ trong `docs/use-cases.md` làm chuẩn.

## 1. Baseline đã xác minh

| Hạng mục | Kết quả |
|---|---|
| Branch / commit | `main`, `38fdc64` |
| Backend build | Thành công (`npm run build`) |
| Frontend build | Thành công (`538` module); cảnh báo chunk > 500 kB, cảnh báo Sass/Tailwind cũ |
| Baseline tests | `71/71` pass (`node --test --test-reporter=tap "tests/**/*.test.cjs"`) |
| Prisma schema validate | Hợp lệ (`npx prisma validate`); cảnh báo `package.json#prisma` sẽ bị bỏ ở Prisma 7 |
| Prisma migration history | **Không có `src/backend/prisma/migrations`**; git chỉ có commit khởi tạo schema; README dùng `prisma db push` |
| Database kiểm thử riêng | **Chưa cấu hình**; không có `DATABASE_URL_TEST`/`TEST_DATABASE_URL`; chưa kết nối DB nào trong Phase 1A |
| Test hiện có | Chủ yếu dùng Prisma giả lập; chưa có test PostgreSQL thật/HTTP/concurrency thật |
| Phase 1A | Chỉ tạo/ cập nhật tài liệu thiết kế và script audit read-only |

## 2. Nguyên tắc thiết kế

1. Mỗi thực thể nghiệp vụ có **một nguồn ngày tuyệt đối** theo lịch Việt Nam (`Asia/Ho_Chi_Minh`). Không lưu `Hôm nay`/`Ngày mai` làm dữ liệu nghiệp vụ.
2. Không lưu song song hai trường ngày cùng ý nghĩa. Snapshot ngày/giờ buổi gốc của yêu cầu đổi lịch là dữ liệu lịch sử có chủ đích, không phải nguồn ngày cạnh tranh.
3. Giữ tương thích API khi có thể; field hiển thị tiếng Việt có thể được tính từ dữ liệu chuẩn.
4. Migration theo hướng **additive trước → cập nhật đường đọc/ghi → backfill được duyệt → siết constraint → mới loại bỏ cột cũ**.
5. Không tự sửa/đoán dữ liệu cũ; bản ghi không xác định đưa vào báo cáo audit để xử lý có phê duyệt.
6. Ưu tiên cơ chế đơn giản, giải thích được trong đồ án; tránh nhiều tầng khóa/retry chồng chéo không cần thiết.

## 3. Mô hình dữ liệu đề xuất

### 3.1. `Session`

**Hiện tại:** `dateLabel String` bắt buộc + `sessionDate DateTime?` tùy chọn; `status` gồm 5 giá trị có `Cần nhắc lịch`; chưa có trạng thái nhắc riêng.

**Đề xuất cuối cùng:**

| Trường | Kiểu đề xuất | Ghi chú |
|---|---|---|
| `sessionDate` | `DATE NOT NULL` (sau migration/backfill) | Nguồn ngày tập duy nhất theo lịch Việt Nam |
| `time` | `String` | Một trong 7 khung chuẩn |
| `status` | `String` | `Sắp tới` (SCHEDULED), `Đã hoàn thành`, `Đã hủy`, `Vắng mặt` |
| `reminderStatus` | `String` | `Chưa nhắc` (NOT_REMINDED) / `Đã nhắc` (REMINDED), mặc định `Chưa nhắc` |
| `dateLabel` | **Loại bỏ khỏi lưu trữ ở giai đoạn cuối** | Không dùng làm nguồn; nếu cần tương thích API thì tính field hiển thị từ `sessionDate` khi đọc |

- Giữ giá trị `status` tiếng Việt để tương thích frontend/API hiện tại; định nghĩa hằng số semantic (`SCHEDULED` → `'Sắp tới'`, ...) dùng chung trong code.
- `Cần nhắc lịch` bị loại khỏi status nghiệp vụ. Khi migrate: `Cần nhắc lịch` → `Sắp tới` + `Chưa nhắc`; `Sắp tới` cũ cũng đặt `Chưa nhắc` (không suy đoán đã nhắc).
- `reminderStatus` không tham gia điều kiện chuyển trạng thái kết thúc.
- Không thêm trường thời lượng; thời điểm bắt đầu/kết thúc tính từ `sessionDate + time` bằng helper VN.

**Chuyển đổi `sessionDate` hiện tại sang `DATE` (làm rõ D10):**

- **Không** chạy `ALTER COLUMN "sessionDate" TYPE DATE` trực tiếp khi chưa đánh giá đủ dữ liệu/tác động.
- Phase 1B thêm cột chuyển tiếp `sessionDateCanonical DATE` (nullable); giữ nguyên cột cũ `sessionDate DateTime?` và `dateLabel String`.
- Backfill chỉ khi xác định chắc chắn (xem mục 5.3); bản ghi mâu thuẫn/thiếu dữ liệu được báo cáo.
- Phase 1C cập nhật đường đọc/ghi sang cột chuẩn; có thể đồng bộ/dual-write tạm thời trong giai đoạn chuyển tiếp nhưng **chỉ một nguồn được dùng để kiểm tra nghiệp vụ**.
- Phase 1D chỉ đổi tên cột chuẩn thành `sessionDate`, đặt `NOT NULL`, bỏ cột cũ sau khi xác minh toàn bộ dữ liệu và ứng dụng.

### 3.2. `RescheduleRequest`

**Điều chỉnh sau rà soát:** không dùng `updatedAt` của Session làm điều kiện độc lập để vô hiệu hóa yêu cầu, vì nhắc lịch, sửa ghi chú hoặc cập nhật không liên quan ngày giờ cũng có thể làm đổi `updatedAt`.

| Trường | Kiểu đề xuất | Ghi chú |
|---|---|---|
| `requestedDate` | `DATE` (NOT NULL sau backfill) | Ngày mong muốn tuyệt đối; thay `requestedDateLabel` |
| `requestedTime` | `String` | Khung giờ mong muốn |
| `status` | `String` | `PENDING`, `APPROVED`, `REJECTED`, `INVALIDATED` |
| `reason` | `String` | Lý do học viên, không bắt buộc |
| `ptNote` | `String` | Ghi chú PT; lý do từ chối bắt buộc do service kiểm tra |
| `originalSessionDate` | `DATE?` | Snapshot **ngày tập gốc** tại thời điểm gửi |
| `originalTime` | `String?` | Snapshot **khung giờ gốc** tại thời điểm gửi |
| `invalidatedAt` | `DateTime?` | Thời điểm chuyển `INVALIDATED` |
| `invalidatedReason` | `String?` | Nguyên nhân không còn hiệu lực |
| `requestedDateLabel` | **Loại bỏ khỏi lưu trữ ở giai đoạn cuối** | Chỉ còn là input quy đổi ở DTO/UI |

- **Không có `originalSessionUpdatedAt`** và **chưa bổ sung `scheduleRevision`** trong phạm vi này.
- Cách xác định buổi gốc bị thay đổi:
  1. So sánh `Session.sessionDate` hiện tại với `originalSessionDate` và `Session.time` với `originalTime`.
  2. Kiểm tra trạng thái buổi hiện tại phải là `Sắp tới` (nếu đã hoàn thành/hủy/vắng → không hợp lệ).
  3. Chủ động chuyển các yêu cầu `PENDING` sang `INVALIDATED` **trong cùng transaction** khi buổi bị đổi lịch trực tiếp, bị hủy, hoàn thành, ghi nhận vắng mặt hoặc học viên bị lưu trữ.
- Chỉ cân nhắc `scheduleRevision` sau này nếu phát sinh đường cập nhật lịch không đi qua cơ chế đóng PENDING; không thêm trước để tránh phức tạp không cần thiết.
- Yêu cầu PENDING cũ thiếu snapshot ngày/giờ gốc: audit báo cáo, xử lý thủ công; không tự đoán.
- Partial unique index: tối đa một `PENDING` trên mỗi buổi.
- Không có ràng buộc giữ chỗ khung mới (D08).
- Cơ chế hết hiệu lực: kiểm tra tại thời điểm đọc/danh sách (hiển thị đúng trạng thái hiệu lực) và tại thời điểm duyệt/từ chối; khi phát hiện thì ghi `INVALIDATED` + lý do bằng giao dịch không bị rollback bởi exception. Không có background job.

### 3.3. `BlockedSlot`

| Trường | Kiểu đề xuất | Ghi chú |
|---|---|---|
| `blockedDate` | `DATE` (NOT NULL sau backfill) | Ngày chặn tuyệt đối theo lịch VN |
| `time` | `String` | `ALL` hoặc 1 trong 7 khung chuẩn |
| `reason` | `String` | Lý do |
| `createdAt` | `DateTime` | Giữ nguyên |
| `normalizedDate` | **Loại bỏ ở giai đoạn cuối** | Cột cũ `DD/MM/YYYY` giữ lại trong giai đoạn chuyển tiếp |

- Thêm cột `blockedDate DATE` nullable ở Phase 1B; backfill từ `normalizedDate` hợp lệ; báo cáo bản ghi lỗi.
- Unique `(blockedDate, time)` sau khi code chuyển đổi; xung đột `ALL` ↔ một khung giờ kiểm tra trong transaction có khóa lịch.

### 3.4. `Client`

- Thêm `zaloRevision Int @default(0)` (D12). Tin nhắn mới: transaction tăng revision + lưu nội dung + bật cờ; PT xác nhận kèm revision; revision lệch → 409, không tắt cờ.
- `lastWorkoutDate` giữ `DateTime?`; giá trị ghi theo ngày của buổi hoàn thành muộn nhất (chuẩn hóa theo VN); không dùng `lastInteractionAt` thay thế.
- `createdAt` tạm dùng làm ngày bắt đầu theo dõi khi chưa có trường riêng (D11); không thêm trường mới.
- `packageTotal`, `packageUsed`, `status`: thêm check constraint sau khi dữ liệu hợp lệ: `packageTotal >= 1`, `packageUsed >= 0`, `packageUsed <= packageTotal`.
- Không tự động hợp nhất học viên/tài khoản trùng số điện thoại sau chuẩn hóa.
- Lưu trữ học viên theo D04: transaction khóa Client, từ chối nếu còn buổi `SCHEDULED` đang diễn ra/đã quá giờ chưa ghi nhận kết quả; yêu cầu PT xử lý trước; khi hợp lệ mới set `isArchived`, hủy buổi chưa diễn ra, giải phóng khung, chuyển PENDING → `INVALIDATED`, giữ lịch sử.

### 3.5. `InteractionLog`

**Điều chỉnh sau rà soát:** dùng bộ `kind` 4 giá trị theo đề xuất, kèm `eventType` để phân biệt các hành động cụ thể mà không mở rộng thành audit log chuyên biệt.

| Trường | Kiểu đề xuất | Ghi chú |
|---|---|---|
| `kind` | `String?` | `INTERNAL_NOTE`, `CLIENT_CONTACT`, `SESSION_EVENT`, `SYSTEM_EVENT`; legacy để `NULL` |
| `eventType` | `String?` | Mã hành động cụ thể; legacy để `NULL` |

**Bảng phân biệt:**

| Nghiệp vụ | `kind` | `eventType` |
|---|---|---|
| PT thêm ghi chú nội bộ | `INTERNAL_NOTE` | `NOTE_CREATED` |
| Học viên gửi liên hệ | `CLIENT_CONTACT` | `CONTACT_SENT` |
| PT xác nhận đã xử lý liên hệ | `CLIENT_CONTACT` | `CONTACT_CONFIRMED` |
| PT xác nhận đã nhắc lịch | `SYSTEM_EVENT` | `REMINDER_CONFIRMED` |
| Hoàn thành buổi tập | `SESSION_EVENT` | `SESSION_COMPLETED` |
| Duyệt yêu cầu đổi lịch | `SESSION_EVENT` | `RESCHEDULE_APPROVED` |
| Từ chối yêu cầu đổi lịch | `SESSION_EVENT` | `RESCHEDULE_REJECTED` |

- Legacy rows: cả `kind` và `eventType` để `NULL`; **không suy đoán** loại từ nội dung cũ.
- `INTERNAL_NOTE` không cập nhật `lastInteractionAt` hay `lastWorkoutDate`.
- `lastWorkoutDate` chỉ cập nhật theo nghiệp vụ hoàn thành buổi tập (UC-04), không cập nhật vì ghi chú/duyệt đổi lịch.
- Không tạo bảng audit log riêng, không lưu snapshot toàn bộ trạng thái trước/sau.

### 3.6. Các bảng khác

- `InBodyRecord`: giữ nguyên schema; audit giá trị bất thường/ngày tương lai/đơn vị.
- `WorkSchedule`: giữ nguyên schema; audit thiếu/thừa/trùng ngày/slot.
- `User`: giữ nguyên schema; chuẩn hóa số điện thoại là thay đổi dữ liệu có kiểm soát sau audit.

## 4. Concurrency, lock order và chứng minh bất biến

### 4.1. Các cơ chế sử dụng

| Cơ chế | Dùng cho | Lý do |
|---|---|---|
| PostgreSQL advisory xact lock toàn cục cho lịch (`calendar` lock) | Tạo/đổi/hủy/vắng/hoàn thành/nhắc buổi, duyệt/từ chối yêu cầu, chặn/mở khung, cập nhật lịch làm việc, lưu trữ học viên | Tuần tự hóa mọi thay đổi có thể ảnh hưởng lịch/availability; MVP một PT, tần suất ghi thấp nên khóa toàn cục đơn giản, dễ chứng minh, tránh deadlock do khóa nhiều ngày |
| Row lock `SELECT ... FOR UPDATE` trên `Client` | Tạo lịch, hoàn thành, đổi/hủy/vắng/nhắc (để cập nhật client/đóng request), duyệt/từ chối, lưu trữ, gia hạn | Tuần tự hóa các bất biến theo từng học viên: `availableToBook`, gói tập, lưu trữ, revision liên hệ |
| Conditional update (`UPDATE ... WHERE ...`) | Chuyển trạng thái Session/Request, tăng revision liên hệ, tăng `packageUsed` có điều kiện | Chỉ thao tác thắng được đổi trạng thái dữ liệu; request thua nhận count = 0 và rollback/ báo lỗi; không phụ thuộc giá trị đọc trước |
| Partial unique index | `Session(sessionDate, time) WHERE status = 'Sắp tới'`; `RescheduleRequest(sessionId) WHERE status = 'PENDING'` | Bảo vệ bất biến trực tiếp ở DB, kể cả khi có đường code khác/quên khóa; chống hai request đồng thời |
| Transaction | Gom các cập nhật nhiều bảng thành một đơn vị | Không để dữ liệu dở dang khi lỗi giữa chừng |

**Không dùng đồng thời `SERIALIZABLE` toàn cục/retry khi chưa cần.** Các cơ chế trên bảo vệ đúng từng bất biến; advisory lock đảm bảo tuần tự hóa lịch, còn constraint/conditional update bảo vệ tính đúng đắn cuối cùng. Nếu Neon pooler không hỗ trợ advisory xact lock, phải kiểm chứng trước khi triển khai và chuyển sang phương án đã test (ví dụ transaction `SERIALIZABLE` + retry giới hạn hoặc bảng lock đơn giản) — chưa chốt thay thế trong Phase 1A.

### 4.2. Thứ tự lấy khóa thống nhất (lock hierarchy)

**Quy tắc bất biến:**

1. **Calendar advisory lock** (nếu nghiệp vụ cần) luôn lấy **đầu tiên**.
2. **Client row lock** luôn lấy **sau calendar lock** (nếu cần), chỉ khóa đúng một Client trong phạm vi MVP.
3. **Session/Request/BlockedSlot row locks** chỉ lấy sau Client lock (nếu có); nếu tác động nhiều Session/Request thì thao tác theo thứ tự `id` tăng dần.
4. **InteractionLog** ghi sau cùng; không khóa ngược lên các bảng trên.
5. Nghiệp vụ chỉ cần Client (không cần calendar) như gửi/xác nhận liên hệ, gia hạn gói, cập nhật hồ sơ **chỉ lấy Client row lock và tuyệt đối không lấy calendar lock sau đó**.
6. Không có transaction nào được lấy calendar lock sau khi đã giữ Client/Session/Request lock.

**Vì sao tránh deadlock:** mọi transaction có nhiều khóa đều tuân theo một thứ tự tổng quát `calendar → Client → Session → Request → InteractionLog`; transaction chỉ giữ Client không bao giờ chờ calendar, nên không thể tạo chu trình chờ. Khóa `updateMany` trên nhiều Session/Request không gây chu trình vì không có transaction nào giữ các row đó trước khi lấy calendar/Client.

### 4.3. Trình tự từng nghiệp vụ

| Nghiệp vụ | Thứ tự khóa và thao tác chính |
|---|---|
| **Tạo lịch** | Calendar lock → Client row lock (`clientId`) → kiểm tra client chưa archived/`Đang tập`/hồ sơ hợp lệ → đếm `scheduledSessions` kể cả quá giờ → kiểm tra `availableToBook > 0` → kiểm tra availability (work schedule, blocked slot, session active) → insert Session (`SCHEDULED`, reminder `Chưa nhắc`) → commit. Partial unique index chặn trùng khung. |
| **Đổi lịch trực tiếp** | Calendar lock → Client row lock → Session row lock/read → kiểm tra Session `SCHEDULED`, chưa bắt đầu, khung mới khác khung cũ, khung mới khả dụng → cập nhật ngày/giờ, giữ status `SCHEDULED`, reset `reminderStatus = 'Chưa nhắc'` → đóng các `RescheduleRequest` PENDING của buổi thành `INVALIDATED` (lý do đổi lịch trực tiếp) → không xóa cờ Zalo → commit. |
| **Hoàn thành buổi tập** | Calendar lock → Client row lock → conditional update Session `WHERE id=? AND status='SCHEDULED'` (count=1) → kiểm tra thời điểm kết thúc, gói còn buổi → conditional tăng `Client.packageUsed` (`packageUsed < packageTotal`) → cập nhật `lastWorkoutDate = max(ngày buổi hoàn thành muộn nhất)`, trạng thái gói → đóng PENDING thành `INVALIDATED` → ghi InteractionLog `SESSION_EVENT/SESSION_COMPLETED` → commit; bất kỳ count ≠ 1 rollback. |
| **Hủy buổi** | Calendar lock → Client row lock → Session row lock/read → kiểm tra `SCHEDULED` và trước giờ bắt đầu → conditional update `SCHEDULED → CANCELLED` → đóng PENDING → không trừ gói → commit. |
| **Ghi nhận vắng mặt** | Calendar lock → Client row lock → Session row lock/read → kiểm tra `SCHEDULED` và từ giờ kết thúc trở đi → conditional update `SCHEDULED → ABSENT` → đóng PENDING → không trừ gói → commit. |
| **Nhắc lịch** | Calendar lock → Client row lock → Session row lock/read → kiểm tra `SCHEDULED`, chưa bắt đầu → cập nhật `reminderStatus = 'Đã nhắc'` (không đổi business status) → ghi InteractionLog `SYSTEM_EVENT/REMINDER_CONFIRMED` → commit. |
| **Chặn khung / mở lại** | Calendar lock → kiểm tra ngày/slot hợp lệ, trùng lặp, xung đột `ALL` ↔ slot, buổi đang giữ chỗ → insert/delete BlockedSlot → commit; unique `(blockedDate, time)` hỗ trợ. |
| **Thay đổi lịch làm việc** | Calendar lock → kiểm tra đủ 7 ngày/không trùng/slot hợp lệ, tìm buổi đang giữ chỗ bị ảnh hưởng → nếu có xung đột trả danh sách buổi, không ghi → nếu hợp lệ upsert 7 dòng → commit. |
| **Duyệt yêu cầu đổi lịch** | Calendar lock → Client row lock → Session row lock/read → kiểm tra request `PENDING`, client chưa archived, Session `SCHEDULED`, chưa bắt đầu, ngày/giờ hiện tại khớp snapshot `originalSessionDate/originalTime`, ngày mong muốn chưa qua, khung mới khả dụng → cập nhật Session sang ngày/giờ mới, reset reminder `Chưa nhắc` → conditional update Request `PENDING → APPROVED` → ghi InteractionLog `SESSION_EVENT/RESCHEDULE_APPROVED`; không xóa cờ Zalo → commit. Nếu khung mới bị chiếm: rollback, giữ PENDING; nếu request/buổi không còn hợp lệ: ghi `INVALIDATED` bền vững, không đổi lịch. |
| **Từ chối yêu cầu đổi lịch** | Calendar lock → Client row lock → Request row/conditional update `PENDING → REJECTED` (chỉ request còn PENDING) → kiểm tra `ptNote` bắt buộc sau trim → ghi InteractionLog `SESSION_EVENT/RESCHEDULE_REJECTED` → không đổi lịch → commit. |
| **Lưu trữ học viên** | Calendar lock → Client row lock → kiểm tra còn Session `SCHEDULED` đang diễn ra/đã quá giờ (bắt đầu <= hiện tại) chưa ghi nhận → nếu còn, từ chối và trả danh sách → nếu hợp lệ: cập nhật các Session chưa diễn ra sang `CANCELLED`, đóng PENDING → `INVALIDATED`, set `isArchived = true`, giữ lịch sử → commit. |
| **Gửi liên hệ / xác nhận PT** | Chỉ Client row lock/conditional update (không calendar lock) → kiểm tra `isArchived = false` → tăng `zaloRevision`/kiểm tra revision → ghi InteractionLog tương ứng trong cùng transaction. Không chờ calendar lock nên không tạo chu trình với archive. |
| **Gia hạn gói / sửa hồ sơ** | Chỉ Client row lock (không calendar lock) → kiểm tra dữ liệu/hợp lệ → cập nhật nguyên tử; tạo lịch/hoàn thành cùng học viên sẽ chờ Client lock nên thấy dữ liệu mới. |

**Kết luận chứng minh:** global calendar lock biến các thay đổi lịch/trạng thái/ pending thành tuần tự; Client lock bảo vệ gói/archive/liên hệ theo từng học viên; unique index là lớp bảo vệ độc lập ở DB cho khung giờ/PENDING; conditional update bảo vệ chuyển trạng thái và revision. Không có transaction nào lấy khóa ngược thứ tự nên không deadlock; mọi thất bại nghiệp vụ đều rollback hoặc trả lỗi trước khi commit.

## 5. Migration SQL đề xuất (chưa thực thi)

> Không đặt SQL vào `prisma/migrations` ở Phase 1A. Chưa chạy trên database nào.

### 5.1. Phase 1B — additive, tương thích

```sql
-- Các cột mới đều nullable hoặc có default; service cũ vẫn chạy được.
ALTER TABLE "Session"
  ADD COLUMN "sessionDateCanonical" DATE,
  ADD COLUMN "reminderStatus" TEXT NOT NULL DEFAULT 'Chưa nhắc';

ALTER TABLE "RescheduleRequest"
  ADD COLUMN "requestedDate" DATE,
  ADD COLUMN "originalSessionDate" DATE,
  ADD COLUMN "originalTime" TEXT,
  ADD COLUMN "invalidatedReason" TEXT,
  ADD COLUMN "invalidatedAt" TIMESTAMP(3);

ALTER TABLE "BlockedSlot"
  ADD COLUMN "blockedDate" DATE;

ALTER TABLE "Client"
  ADD COLUMN "zaloRevision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "InteractionLog"
  ADD COLUMN "kind" TEXT,
  ADD COLUMN "eventType" TEXT;

CREATE INDEX "Session_sessionDateCanonical_time_idx"
  ON "Session" ("sessionDateCanonical", "time");
CREATE INDEX "RescheduleRequest_sessionId_status_idx"
  ON "RescheduleRequest" ("sessionId", "status");
CREATE INDEX "BlockedSlot_blockedDate_idx"
  ON "BlockedSlot" ("blockedDate");
```

### 5.2. Backfill dữ liệu (bằng script audit/backfill có duyệt, không đoán)

- `Session.sessionDateCanonical` (từ dữ liệu cũ):
  - Chỉ điền tự động khi có ngày xác định duy nhất: `dateLabel` là ngày cụ thể `DD/MM/YYYY` hợp lệ và `sessionDate` null; hoặc `sessionDate` có mặt và ngày theo VN khớp ngày cụ thể trong `dateLabel`.
  - Bản ghi có `dateLabel` tương đối (`Hôm nay`/`Ngày mai`), ngày sai định dạng, thiếu cả hai nguồn hoặc hai nguồn mâu thuẫn: **báo cáo, không tự suy đoán**.
  - Không dùng `createdAt` để suy ra ngày tập cũ.
  - Không thay đổi trực tiếp cột `sessionDate` cũ trong giai đoạn này.
- `RescheduleRequest.requestedDate`:
  - Backfill khi `requestedDateLabel` là ngày cụ thể hợp lệ.
  - Nhãn tương đối/sai định dạng: báo cáo.
  - Snapshot `originalSessionDate`/`originalTime` của yêu cầu cũ không thể tái tạo chính xác: để `NULL`, báo cáo PENDING cũ; không tự duyệt.
- `BlockedSlot.blockedDate`: backfill khi `normalizedDate` là `DD/MM/YYYY` hợp lệ; bản ghi lỗi báo cáo.
- Số điện thoại D14: audit trước; chỉ chuẩn hóa bản ghi không gây trùng; trùng sau chuẩn hóa thì báo cáo, không tự hợp nhất.
- Trạng thái cũ: `Cần nhắc lịch` → `Sắp tới` + `Chưa nhắc`; `Sắp tới` → `Sắp tới` + `Chưa nhắc`; giá trị lạ báo cáo.
- Không xóa/không làm mất dữ liệu cũ.

Ví dụ cập nhật theo ID sau khi danh sách audit được duyệt:

```sql
UPDATE "Session"
SET "sessionDateCanonical" = $1::date
WHERE "id" = $2
  AND "sessionDateCanonical" IS NULL;
```

### 5.3. Phase 1C — cập nhật đường đọc/ghi

- Các service đọc/ghi ngày bằng cột chuẩn; không lưu nhãn tương đối.
- `status` chỉ ghi 4 giá trị nghiệp vụ; `reminderStatus` ghi 2 giá trị.
- Request mới ghi snapshot `originalSessionDate`/`originalTime` + `requestedDate`; không dùng `updatedAt` để kiểm tra thay đổi lịch.
- InteractionLog ghi `kind` + `eventType` cho bản ghi mới; legacy giữ `NULL`.
- Đóng PENDING chủ động trong các transaction đổi/hủy/hoàn thành/vắng/archive.
- API có thể trả field hiển thị tương thích (`dateLabel`, `normalizedDate`, `requestedDateLabel`) tính từ ngày chuẩn.

### 5.4. Phase 1D — siết constraint (sau khi code tương thích và test pass)

```sql
-- Chỉ chạy sau khi đã xác nhận không còn NULL/giá trị không hợp lệ.
ALTER TABLE "Session"
  ALTER COLUMN "sessionDateCanonical" SET NOT NULL;

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_status_allowed"
    CHECK ("status" IN ('Sắp tới', 'Đã hoàn thành', 'Đã hủy', 'Vắng mặt')),
  ADD CONSTRAINT "Session_reminder_status_allowed"
    CHECK ("reminderStatus" IN ('Chưa nhắc', 'Đã nhắc'));

CREATE UNIQUE INDEX "Session_active_slot_unique"
  ON "Session" ("sessionDateCanonical", "time")
  WHERE "status" = 'Sắp tới';

ALTER TABLE "RescheduleRequest"
  ADD CONSTRAINT "RescheduleRequest_status_allowed"
    CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'INVALIDATED'));

CREATE UNIQUE INDEX "RescheduleRequest_one_pending_per_session"
  ON "RescheduleRequest" ("sessionId")
  WHERE "status" = 'PENDING';

-- Sau khi xử lý các PENDING legacy thiếu snapshot (không tự đoán):
-- ALTER TABLE "RescheduleRequest"
--   ADD CONSTRAINT "RescheduleRequest_pending_has_baseline"
--   CHECK ("status" <> 'PENDING' OR (
--     "originalSessionDate" IS NOT NULL AND "originalTime" IS NOT NULL
--   ));

ALTER TABLE "BlockedSlot"
  ALTER COLUMN "blockedDate" SET NOT NULL,
  ADD CONSTRAINT "BlockedSlot_time_allowed"
    CHECK ("time" = 'ALL' OR "time" IN (
      '06:30 - 07:30', '07:45 - 08:45', '09:00 - 10:00',
      '14:00 - 15:00', '16:00 - 17:00', '18:00 - 19:00', '19:30 - 20:30'
    ));

DROP INDEX IF EXISTS "BlockedSlot_normalizedDate_time_key";
CREATE UNIQUE INDEX "BlockedSlot_blockedDate_time_key"
  ON "BlockedSlot" ("blockedDate", "time");

ALTER TABLE "Client"
  ADD CONSTRAINT "Client_package_total_positive" CHECK ("packageTotal" >= 1),
  ADD CONSTRAINT "Client_package_used_nonnegative" CHECK ("packageUsed" >= 0),
  ADD CONSTRAINT "Client_package_used_not_over_total" CHECK ("packageUsed" <= "packageTotal");

ALTER TABLE "InteractionLog"
  ADD CONSTRAINT "InteractionLog_kind_allowed"
    CHECK ("kind" IS NULL OR "kind" IN (
      'INTERNAL_NOTE', 'CLIENT_CONTACT', 'SESSION_EVENT', 'SYSTEM_EVENT'
    )),
  ADD CONSTRAINT "InteractionLog_event_type_allowed"
    CHECK ("eventType" IS NULL OR "eventType" IN (
      'NOTE_CREATED', 'CONTACT_SENT', 'CONTACT_CONFIRMED',
      'REMINDER_CONFIRMED', 'SESSION_COMPLETED',
      'RESCHEDULE_APPROVED', 'RESCHEDULE_REJECTED'
    ));
```

Sau khi code không còn dùng cột cũ và đã xác minh đủ dữ liệu, thực hiện đổi tên/bỏ cột cũ trong migration riêng đã được duyệt:

```sql
-- Chỉ thực hiện sau khi chuyển đổi hoàn toàn đường đọc/ghi và có backup.
ALTER TABLE "Session" RENAME COLUMN "sessionDate" TO "legacySessionDate";
ALTER TABLE "Session" RENAME COLUMN "sessionDateCanonical" TO "sessionDate";
ALTER TABLE "Session" DROP COLUMN "legacySessionDate";
ALTER TABLE "Session" DROP COLUMN "dateLabel";

ALTER TABLE "RescheduleRequest" DROP COLUMN "requestedDateLabel";
ALTER TABLE "BlockedSlot" RENAME COLUMN "normalizedDate" TO "legacyNormalizedDate";
ALTER TABLE "BlockedSlot" RENAME COLUMN "blockedDate" TO "normalizedDate";
ALTER TABLE "BlockedSlot" DROP COLUMN "legacyNormalizedDate";
```

> Tên index unique cũ phải kiểm tra bằng `\d` trên DB đích trước khi viết migration cuối; không giả định tên nếu DB được tạo thủ công.

## 6. Migration baseline, schema drift và rollback

### 6.1. Xác định schema database hiện tại (không ghi)

- Nguồn mô hình: `src/backend/prisma/schema.prisma`.
- Trên **bản sao audit read-only** (không dùng production):
  - Kiểm tra bảng `_prisma_migrations` bằng `to_regclass`/query read-only (script audit thực hiện).
  - Xuất cấu trúc schema-only và so sánh với `schema.prisma`: dùng `prisma migrate diff` giữa DB audit và schema, hoặc kiểm tra `information_schema`/`pg_dump --schema-only` để rà bảng/cột/index/constraint.
  - Ghi nhận drift (cột/index/constraint thiếu/thừa) trước khi tạo baseline; không sửa DB audit.
- Không chạy `prisma db pull` ghi đè schema trong Phase 1A; nếu dùng `--print`/diff chỉ để đọc, kiểm tra không tạo thay đổi file.

### 6.2. Tạo baseline migration

- Baseline phản ánh **schema hiện tại** tại thời điểm chốt Phase 1, không phải schema đề xuất Phase 1B.
- Trên DB test trống (hoặc thư mục tạo mới), sinh SQL baseline từ schema hiện tại:
  - `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` (đưa vào thư mục migration baseline sau khi rà soát).
- **Không chạy baseline `CREATE TABLE` trên database đã tồn tại bảng.**
- Baseline chỉ được áp dụng lần đầu trên database trống; với database đã tồn tại và đã được xác minh khớp baseline, mới dùng `prisma migrate resolve --applied <baseline>` trên **bản sao/test** theo quy trình được duyệt. **Không chạy resolve trên production trong Phase 1A/1B nếu chưa có phê duyệt riêng.**
- Không sửa nội dung migration baseline sau khi đã áp dụng/đánh dấu; checksum trong `_prisma_migrations` phải khớp.

### 6.3. Phát hiện schema drift

- Trên DB test/audit:
  - `prisma migrate status` để xem migration đã áp dụng/chưa áp dụng.
  - `prisma migrate diff` giữa DB đích và schema/migration để kiểm tra lệch cấu trúc.
  - Kiểm tra checksum migration trong `_prisma_migrations`.
- Nếu phát hiện drift: dừng, ghi nhận khác biệt, không tự động sửa; xử lý bằng migration mới hoặc quyết định baseline lại có phê duyệt.

### 6.4. Kiểm tra migration trên DB trống và bản sao DB cũ

1. **DB trống:** tạo database test mới → `prisma migrate deploy` (baseline + migration Phase 1) → chạy schema/API contract tests → seed test → kiểm tra.
2. **Bản sao DB cũ:** khôi phục dump/Neon branch vào database test riêng → xác minh baseline khớp → (trên bản sao) đánh dấu baseline đã áp dụng nếu đủ điều kiện → chạy migration additive → chạy audit/backfill thử → kiểm tra số lượng/dữ liệu trước-sau → chạy constraint/concurrency tests.
3. Không chạy bước nào trên production; mọi kết quả ghi vào báo cáo test.

### 6.5. Rollback / khôi phục

- Trước migration: tạo backup logic/toàn bộ hoặc Neon branch/snapshot; ghi lại commit, checksum, thời điểm.
- Với migration additive: chuẩn bị rollback SQL riêng (drop cột/index mới nếu chưa có dữ liệu cần giữ; nếu đã backfill dữ liệu phải khôi phục từ backup thay vì xóa mù).
- Prisma không tự chạy down migration; không dùng `prisma migrate reset` để xử lý sự cố.
- Nếu migration lỗi giữa chừng: dừng, kiểm tra transaction/trạng thái `_prisma_migrations`, khôi phục từ backup/branch trên DB test trước; production chỉ khôi phục theo kế hoạch được duyệt.
- Baseline trên DB đã tồn tại: nếu đánh dấu sai, không tự xóa bản ghi `_prisma_migrations`; khôi phục backup/branch và làm lại theo quy trình.

## 7. Database test environment & kiểm tra an toàn

### 7.1. Tách hai database/branch riêng biệt

| Mục đích | Biến môi trường đề xuất | Đặc điểm |
|---|---|---|
| Audit dữ liệu read-only | `AUDIT_DATABASE_URL` + `AUDIT_DATABASE_NAME` + `AUDIT_DB_CONFIRM=READ_ONLY_AUDIT` | Bản sao/branch dữ liệu cần audit; chỉ SELECT trong transaction READ ONLY; không dùng cho test ghi/xóa |
| Automated test có ghi/xóa | `TEST_DATABASE_URL` + `TEST_DATABASE_NAME` + `TEST_DB_CONFIRM=PT_MANAGER_TEST` | Database/schema trống hoặc disposable; được phép tạo/xóa bảng/dữ liệu; tuyệt đối không phải production |

- Không dùng `DATABASE_URL` production cho bất kỳ test/audit nào.
- Không yêu cầu gửi credentials trong chat; người dùng tự cấu hình biến môi trường cục bộ hoặc secret manager, không commit file chứa URL thật.

### 7.2. Hướng dẫn tạo môi trường

**Phương án Neon (khuyến nghị nếu dùng Neon):**
1. Tạo project/branch riêng cho audit từ nhánh dữ liệu hiện có (hoặc restore snapshot vào project/branch mới); tuyệt đối không trỏ vào nhánh production.
2. Tạo một project/branch riêng khác cho automated test (database trống).
3. Lấy connection string của từng nhánh; lưu vào biến môi trường cục bộ (không ghi vào repo, không dán vào chat):
   - `AUDIT_DATABASE_URL`, `AUDIT_DATABASE_NAME`, `AUDIT_DB_CONFIRM=READ_ONLY_AUDIT`;
   - `TEST_DATABASE_URL`, `TEST_DATABASE_NAME`, `TEST_DB_CONFIRM=PT_MANAGER_TEST`.
4. Kiểm tra `current_database()`/host khớp đúng nhánh trước khi chạy.

**Phương án PostgreSQL local:**
1. Tạo hai database và role riêng, ví dụ `pt_manager_audit` (read-only user) và `pt_manager_test` (role test có quyền DDL/DML trên database test).
2. Khôi phục bản dump/backup cần audit vào `pt_manager_audit`.
3. Để `pt_manager_test` trống hoặc chỉ chứa dữ liệu test disposable.
4. Cấu hình biến môi trường tương ứng; không dùng chuỗi kết nối production.

### 7.3. Cơ chế kiểm tra an toàn (fail-closed)

- **Audit script** (`scripts/audit-data-readonly.cjs`):
  - Bắt buộc `AUDIT_DATABASE_URL`, `AUDIT_DATABASE_NAME`, `AUDIT_DB_CONFIRM=READ_ONLY_AUDIT`; không đọc `.env`.
  - Từ chối nếu URL trỏ cùng host/port/database với `DATABASE_URL` (nếu biến này có trong môi trường) hoặc `TEST_DATABASE_URL`.
  - Sau khi kết nối, kiểm tra `current_database()` khớp `AUDIT_DATABASE_NAME`; mở transaction và chạy `SET TRANSACTION READ ONLY`, sau đó xác minh `SHOW transaction_read_only` trả `on`; nếu không thì dừng.
  - Không in URL/mật khẩu; che số điện thoại mẫu.
- **Test harness automated (Phase 1B+):**
  - Bắt buộc `TEST_DATABASE_URL`, `TEST_DATABASE_NAME`, `TEST_DB_CONFIRM=PT_MANAGER_TEST`; không fallback sang `DATABASE_URL`.
  - Kiểm tra `current_database()` khớp tên test; từ chối nếu trùng target với `DATABASE_URL` production hoặc `AUDIT_DATABASE_URL`.
  - Tạo marker table/row riêng trên database test (ví dụ `_pt_manager_test_marker`) và yêu cầu marker tồn tại trước khi test được ghi/xóa; xóa/tạo lại chỉ trong database test.
  - Mọi test ghi/xóa phải fail-fast nếu thiếu xác nhận/không đúng DB; không chỉ dựa vào tên file `.env`.
- Không yêu cầu người dùng gửi credentials; chỉ cần xác nhận đã cấu hình biến môi trường trên máy.

## 8. Script audit dữ liệu read-only

- Tệp: `scripts/audit-data-readonly.cjs`.
- Chỉ dùng `SELECT`; bắt buộc xác nhận database đích + transaction read-only.
- Báo cáo JSON gồm: migration history, trạng thái, ngày tương đối/lỗi/mâu thuẫn, trùng khung giờ, yêu cầu PENDING trùng/thiếu snapshot/không hợp lệ, BlockedSlot, WorkSchedule, số điện thoại, gói tập/`availableToBook`, archived sessions, InBody, InteractionLog (`kind`/`eventType` chưa có hoặc legacy NULL).
- Không tự ý chạy với production; chưa chạy với DB nào trong Phase 1A.

Cách chạy dự kiến (chỉ sau khi cấu hình database audit riêng):

```bash
AUDIT_DATABASE_URL="postgresql://..." \
AUDIT_DATABASE_NAME="pt_manager_audit" \
AUDIT_DB_CONFIRM="READ_ONLY_AUDIT" \
node scripts/audit-data-readonly.cjs
```

Đã kiểm tra tĩnh Phase 1A: `node --check` pass, `--help` hoạt động, thiếu biến xác nhận thì dừng. Chưa kết nối DB nào.

## 9. Rủi ro và điều kiện bắt buộc trước Phase 1B

1. **Phải có database test riêng** được cấu hình theo mục 7; không dùng `DATABASE_URL` production.
2. **Phải có database audit/bản sao read-only** để chạy audit trước khi backfill; kết quả audit và danh sách bản ghi mơ hồ phải được xem xét.
3. **Migration baseline phải được xác minh trên DB test và bản sao DB cũ trước**; không chạy baseline SQL trên bảng đã tồn tại; không `migrate resolve` production.
4. **Xác nhận schema drift** giữa `schema.prisma` và DB hiện tại; nếu drift phải xử lý trước khi baseline.
5. **Advisory lock trên Neon/pooler phải test thực tế**; nếu không hoạt động phải chọn phương án thay thế và test trước.
6. **Dữ liệu ngày cũ, PENDING thiếu snapshot, SĐT trùng sau chuẩn hóa** không được tự sửa; cần danh sách audit và quyết định xử lý.
7. **Không thêm `NOT NULL`/constraint phá vỡ** cho tới khi code đường đọc/ghi đã cập nhật, backfill được duyệt và test pass.
8. **Không mở rộng phạm vi:** không nhiều PT, chat realtime, Zalo OA thật, push, refresh token, bắt đổi mật khẩu, background job, audit log chuyên biệt, nhiều gói độc lập, API ghi chú buổi tập cục bộ.

## 10. Implementation Plan cập nhật

| Giai đoạn | Nội dung chính | Điều kiện thoát |
|---|---|---|
| Phase 1A (hiện tại) | Hoàn thiện thiết kế, lock order, baseline plan, test-env guidance, script audit safety | Chỉ cập nhật 2 tệp; chờ duyệt Phase 1B |
| Phase 1B | Tạo DB test/audit riêng; baseline migration; migration additive nullable; xác minh drift; test baseline trên DB trống và bản sao cũ | Không còn drift chưa xử lý; migration additive chạy được trên DB test; service cũ build/chạy |
| Phase 1C | Cập nhật đường đọc/ghi ngày/trạng thái/snapshot/revision/interaction; đóng PENDING chủ động; API tương thích | Build/test pass; audit xác nhận dữ liệu chưa xử lý được báo cáo |
| Phase 1D | Backfill được duyệt; test concurrency PostgreSQL thật; siết unique/check constraint; loại bỏ cột cũ khi an toàn | Test thật pass, không còn NULL/vi phạm, có backup/rollback |
| Phase 2 | UC-02 client/renew/archive, UC-03 work schedule, UC-04 complete, UC-11 schedule lifecycle | Phụ thuộc Phase 1C/1D; dùng lock order/constraint đã chốt |
| Phase 3 | UC-05/UC-06 reschedule với snapshot ngày/giờ, một PENDING/buổi, `INVALIDATED` bền vững | Phụ thuộc Phase 1 + UC-11 |
| Phase 4 | UC-01/UC-02 auth, phone D14, password init D01, JWT/archive D04/D15, renewal/archive | Phụ thuộc helper ngày/trạng thái và chính sách archive |
| Phase 5 | UC-07 contact revision, UC-08 dashboard D11, UC-09 InBody, UC-10 interaction kind/eventType, UC-12 portal | Phụ thuộc Phase 1C/1D |
| Phase 6 | Test PostgreSQL thật + HTTP/concurrency đầy đủ; cập nhật API spec, database design, requirements/BR, use-case, architecture, test plan; xác minh build | Chỉ tuyên bố hoàn thành khi có bằng chứng test; không sửa test để né lỗi |
