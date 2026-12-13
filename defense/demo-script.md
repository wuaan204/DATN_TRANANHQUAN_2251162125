# Kịch bản demo bảo vệ — DATN-K64-SV107

**Đề tài:** Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện
**Thời lượng:** 6–7 phút (có thể rút còn 5 phút nếu bỏ phần đối thoại)
**Mô hình demo:** một Mini App, hai vai trò — PT (`0900000000` / `123456`) và Học viên (`0901 234 567` / `123456`)
**Công cụ:** Zalo Dev Simulator hoặc trình duyệt ở iframe 390px, backend NestJS cổng `4000`

> Nguyên tắc khi demo: **không đọc code**, chỉ thao tác và nói ngắn gọn giá trị nghiệp vụ.
> Mỗi bước nêu: người dùng bấm gì → hệ thống làm gì → điều gì chứng minh được.

## 0. Chuẩn bị trước khi vào phòng (làm trước 10 phút)

| Việc cần làm | Lệnh / cách kiểm tra | Kỳ vọng |
|---|---|---|
| Backend sống | `cd src/backend && npm run start:dev` | Log `Backend đang chạy tại http://localhost:4000/api` |
| Health + DB | Mở `http://127.0.0.1:4000/api/health` | `{"status":"ok","database":"connected"}` |
| Nạp lại dữ liệu mẫu | `cd src/backend && npm run prisma:seed` | 5 học viên, tài khoản PT + 5 tài khoản học viên, 7 dòng lịch làm việc |
| Frontend | `cd src/my-app && npm run start` | Mở được app ở `localhost:3000` / Zalo Simulator |
| Tài khoản PT | `0900000000` / `123456` | Vào Dashboard |
| Tài khoản Học viên | `0901 234 567` / `123456` | Vào Cổng Học viên, tab Tổng quan |
| Hai cửa sổ | Cửa sổ 1: PT; Cửa sổ 2: Học viên (ẩn danh) | Chuyển vai trò không cần đăng xuất trình duyệt |
| Bản dự phòng | Video demo đã quay + ảnh chụp 4 màn hình chính | Sẵn sàng nếu mạng/tunnel lỗi |

**Mẹo:** dùng đúng dữ liệu seed để con số trong bài nói khớp với màn hình:

- Học viên **Nguyễn Văn An** (`0901 234 567`): gói **8/24**, InBody mới nhất **74.2 kg – 22.8% mỡ**.
- Học viên **Lê Văn Cường**: vắng **7 ngày**, trạng thái `Đang tập` → xuất hiện trong cảnh báo.
- Học viên **Phạm Thị Dung**: vắng 10 ngày nhưng `Tạm nghỉ` → **không** vào cảnh báo (đúng quy tắc chỉ tính khách đang tập).

## 1. Mở đầu (0:00 – 0:40)

**Lời nói:**

> “Đề tài của em là một Zalo Mini App duy nhất phục vụ hai vai trò: PT quản trị và Học viên tự tra cứu. Em sẽ demo đúng một vòng nghiệp vụ: PT cấu hình lịch → Học viên xem khung trống, xin đổi lịch và nhắn Zalo → PT duyệt và thấy lịch sử tương tác.”

**Thao tác:** mở màn hình đăng nhập, chỉ vào hai nút điền nhanh tài khoản mẫu.

## 2. PT đăng nhập — Dashboard và cảnh báo vắng ≥ 7 ngày (0:40 – 1:40)

1. Đăng nhập `0900000000` / `123456`.
2. Chỉ vào Dashboard:
   - Tổng số học viên, số đang tập.
   - Số buổi tập trong tuần, số bản ghi InBody.
   - Số khách đang chờ phản hồi Zalo.
   - Số yêu cầu đổi lịch đang chờ duyệt.
3. Chỉ vào danh sách **cảnh báo vắng** và nói:

> “Hệ thống chỉ tính khách `Đang tập` có số ngày từ lần tương tác cuối >= 7. Anh Lê Văn Cường vắng 7 ngày nên có trong danh sách; chị Dung vắng 10 ngày nhưng đang `Tạm nghỉ` nên không bị làm phiền. Đây là quy tắc cố định, không dùng AI.”

**Câu chốt:** “Một lần gọi API trả toàn bộ số liệu dashboard, không gọi rời từng thẻ.”

## 3. PT cấu hình lịch làm việc T2–CN và chặn một khung giờ (1:40 – 2:50)

1. Vào **Lịch & Buổi tập** → tab **Lịch làm việc**.
2. Chỉ 7 dòng **T2 → CN**, bật/tắt từng ngày, 7 khung giờ chuẩn:
   `06:30–07:30`, `07:45–08:45`, `09:00–10:00`, `14:00–15:00`, `16:00–17:00`, `18:00–19:00`, `19:30–20:30`.
3. Bật **T2–T7**, để **CN nghỉ**; bấm **Lưu thay đổi**, chờ nhãn `Đã lưu`.
4. Ở form **Chặn giờ**, chọn ngày **mai**, chọn khung `18:00 - 19:00`, nhập lý do “PT họp đột xuất”, bấm **Chặn giờ**.

**Lời nói:**

> “Lịch làm việc và các khung bị chặn là nguồn dữ liệu duy nhất. Học viên không tự thấy khung trống bằng cách đoán, mà hỏi đúng Availability Engine của backend.”

**Nếu UI đang ở tab Lịch tập:** bấm **Chặn giờ** trên thanh hành động trên cùng để mở form tương đương.

## 4. Chuyển sang Học viên — gói tập, InBody, khung trống, đổi lịch, Zalo OA (2:50 – 4:30)

Đăng xuất PT hoặc dùng cửa sổ ẩn danh thứ hai, đăng nhập `0901 234 567` / `123456`.

### 4.1. Tab Tổng quan (20 giây)

- Chỉ thẻ tiến độ gói: **8/24**, còn **16 buổi**, thanh tiến độ xanh.
- Chỉ buổi tập kế tiếp và trạng thái tin Zalo gần nhất.

**Lời nói:** “Học viên tự thấy số buổi còn lại, không phải nhắn hỏi PT.”

### 4.2. Tab InBody (20 giây)

- Chỉ lần đo mới nhất **74.2 kg – 22.8% mỡ** và badge chênh lệch so với lần trước **75.6 kg – 24.2% mỡ**:
  - Cân nặng **-1.4 kg**
  - Tỷ lệ mỡ **-1.4%**
- Nói: “Chỉ đọc; học viên không sửa được số đo.”

### 4.3. Tab Lịch tập — kiểm tra khung giờ (40 giây)

1. Mở **Xin đổi lịch**.
2. Chọn **Ngày mai** trên dải 7 ngày.
3. Chỉ trạng thái các khung:
   - Khung `18:00 - 19:00` hiện **PT đã chặn giờ** (vừa chặn ở bước 3).
   - Khung đã có người đặt chỉ hiện **Đã có lịch**, **không hiện tên** học viên khác.
   - Khung trống hiện **Ca trống**.
4. Chọn một khung trống (ví dụ `09:00 - 10:00`), nhập lý do “Em bận lịch học”, bấm gửi yêu cầu.
5. Chỉ thẻ yêu cầu mới ở trạng thái **PENDING**.

**Lời nói:**

> “Đây là cách ly dữ liệu: học viên chỉ thấy trạng thái khung, không thấy danh tính người khác. Yêu cầu gửi lên server và server kiểm tra lại một lần nữa trước khi ghi.”

### 4.4. Gửi tin Zalo OA mô phỏng (30 giây)

1. Bấm nút tròn **Nhắn tin** nhô lên ở **giữa thanh điều hướng dưới cùng**.
2. Chọn gợi ý hoặc nhập: “PT ơi mai em bận, PT xem giúp em lịch mới nhé”.
3. Bấm **Gửi tới PT**; chỉ banner xanh và trạng thái **Đang chờ PT tiếp nhận**.

**Lời nói:**

> “Đây là luồng Zalo OA **mô phỏng một chiều**: tin nhắn được ghi thẳng vào CRM của PT, bật cờ chưa đọc và tạo lịch sử tương tác. Đồ án không gửi qua hạ tầng Zalo thật vì Zalo OA chính thức yêu cầu doanh nghiệp đã xác thực, mã số thuế, tên miền và phí xác thực — nằm ngoài phạm vi sinh viên.”

## 5. Quay lại PT — duyệt đổi lịch trong transaction, xem Zalo và lịch sử (4:30 – 5:50)

1. Đăng nhập lại PT `0900000000` / `123456`.
2. Dashboard hiện banner **“Có 1 yêu cầu đổi lịch mới”** và số khách chờ Zalo tăng.
3. Vào **Lịch & Buổi tập** → thẻ yêu cầu PENDING:
   - Tên học viên, khung hiện tại → khung mong muốn, lý do.
4. Bấm **Duyệt đổi lịch**.
5. Chỉ kết quả:
   - Buổi tập đã chuyển sang ngày/giờ mới, trạng thái `Sắp tới`.
   - Yêu cầu chuyển `APPROVED`.
   - Cờ Zalo của học viên tắt, tin cuối “PT đã duyệt đổi lịch…”.
   - Một dòng mới trong **lịch sử tương tác**.
6. Mở **Quản lý học viên → Nguyễn Văn An** để chỉ timeline tương tác và trạng thái Zalo.

**Lời nói:**

> “Duyệt chạy trong một transaction: kiểm tra lại khung giờ, dời buổi, chốt yêu cầu, đồng bộ Zalo và ghi InteractionLog. Nếu khung vừa bị người khác đặt, server trả 409 và yêu cầu vẫn PENDING — không có chuyện đặt trùng.”

**Phương án trình diễn 409 (nếu còn thời gian):**

- Trước khi duyệt, PT chặn đúng khung mà Học viên xin → bấm Duyệt → hiện lỗi 409.
- Mở lại khung → Duyệt lại thành công.
- Chỉ đây là kiểm tra phía server, không chỉ ẩn nút trên giao diện.

## 6. Kết luận và số liệu (5:50 – 6:30)

**Lời nói:**

> “Hệ thống đã chạy end-to-end hai vai trò, có phân quyền JWT và cách ly dữ liệu. Bộ test tự động hiện có **71 test, 71 đạt**, chạy trên mã backend đã build; build backend và frontend đều qua. Bảng số G2 và minh chứng nằm trong `experiments/results/` và `evidence/week-11/logs/`. Hạn chế đã nêu rõ: Zalo OA mô phỏng một chiều, chưa có push real-time, `sessionDate` chưa cập nhật khi duyệt đổi lịch tuy giao diện đã nhóm theo `dateLabel`.”

## 7. Phương án dự phòng khi mạng/tunnel lỗi

| Tình huống | Xử lý trong 30 giây | Câu nói |
|---|---|---|
| Tunnel Cloudflare chết | Đổi `VITE_API_URL` trong `src/my-app/.env` sang `http://localhost:4000/api`, chạy lại `npm run start`; backend local vẫn sống | “Em chuyển sang backend local, dữ liệu và luồng không đổi.” |
| Backend/Neon mất kết nối | Mở video demo dự phòng đã quay sẵn, tua đến đúng 5 cảnh | “Em phát bản ghi để không mất thời gian của hội đồng.” |
| Zalo Simulator lỗi | Mở bản web ở `localhost:3000`, iframe 390px | “Giao diện và API giống hệt bản trong Zalo.” |
| Mất điện/treo máy | Dùng ảnh chụp 4 màn hình: Dashboard PT, Lịch làm việc, Cổng Học viên, Duyệt yêu cầu | “Em trình bày bằng ảnh chụp và log test đã lưu.” |
| Hết giờ | Bỏ bước 4.2 InBody và phương án 409; giữ đúng vòng PT → Học viên → PT | “Em xin phép tóm tắt phần còn lại bằng bảng số.” |

**Checklist bản dự phòng cần có trong thư mục `defense/` (thủ công):**

- [ ] Video demo 5–7 phút, quay đúng 5 cảnh ở mục 2–5.
- [ ] Ảnh chụp: Dashboard PT có cảnh báo vắng, tab Lịch làm việc, Cổng Học viên (khung bị chặn + “Đã có lịch”), màn hình duyệt yêu cầu.
- [ ] Một ảnh chụp log `evidence/week-11/logs/test-run.log` hoặc bảng `experiments/results/metrics_summary.md`.

## 8. Câu hỏi hội đồng có thể hỏi nhanh

| Câu hỏi | Trả lời ngắn |
|---|---|
| Vì sao không có Zalo OA thật? | Cần pháp nhân doanh nghiệp, xác thực OA, tên miền, phí và duyệt mẫu tin; đồ án mô phỏng 1 chiều và ghi rõ trong `docs/proposal-compliance.md`. |
| Làm sao chắc học viên không xem dữ liệu người khác? | `clientId` lấy từ JWT, mọi truy vấn lọc theo `clientId`; yêu cầu đổi lịch của người khác trả 404; khung đã đặt che tên. |
| Hai PT đặt cùng giờ thì sao? | Backend kiểm tra lại bằng `assertSlotBookable` trong transaction; xung đột trả 409, không ghi đè. |
| Sao biết test thật? | Log TAP `evidence/week-11/logs/test-run.log`, chạy `node --test` trên `src/backend/dist`; bảng số sinh lại bằng `python scripts/reproduce_results.py`. |
| Điểm mạnh so với quản lý bằng Zalo? | Một nguồn dữ liệu tập trung; học viên tự thấy gói/khung trống/InBody; PT thấy cảnh báo vắng và lịch sử tương tác; đổi lịch có kiểm tra trùng. |
