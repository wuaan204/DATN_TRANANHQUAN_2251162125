# Phạm vi MVP — DATN-K64-SV107

> Chốt tại cửa **G0** và được giữ nguyên trong 10 tuần triển khai.
> Nguồn đối chiếu: `src/my-app/feature_list.json`, `src/my-app/progress.md`, mã nguồn trong `src/`.

## 1. Mục tiêu

Xây dựng **Zalo Mini App** giúp một Personal Trainer (PT) quản lý học viên, lịch dạy và tiến độ tập luyện trên điện thoại, thay cho sổ tay/Excel/Zalo cá nhân.

- Một PT duy nhất (global), nhiều học viên.
- Học viên dùng Cổng Học viên để xem lịch, chỉ số và gửi yêu cầu đổi lịch.
- Dữ liệu tập trung trên PostgreSQL (Neon), truy cập qua REST API NestJS.

## 2. Sáu chức năng lõi

| ID | Chức năng | Mô tả | Tiêu chí đạt (đo được) | Mã tham chiếu |
|---|---|---|---|---|
| F1 | **Client CRUD** | Thêm, xem, sửa, lưu trữ (xóa mềm) học viên; hồ sơ gồm tên, SĐT, mục tiêu, gói tập, trạng thái, ghi chú | Tạo mới thành công; SĐT trùng trả 409; sửa đồng bộ tài khoản đăng nhập; lưu trữ ẩn khỏi danh sách nhưng giữ lịch sử | `src/backend/src/clients/`, `src/my-app/src/pages/clients.jsx` |
| F2 | **Workouts / Sessions** | Xếp buổi tập theo 7 khung giờ chuẩn; đổi lịch; hủy/vắng; hoàn thành buổi và trừ gói | Không cho trùng khung giờ (409); hoàn thành trong transaction; `progressText` đúng `Buổi X/Y` | `src/backend/src/sessions/`, `src/my-app/src/pages/workouts.jsx` |
| F3 | **InBody** | Nhập và xem lịch sử cân nặng, mỡ cơ thể, khối cơ, BMI; hiển thị chênh lệch so với lần trước | Tạo/sửa/xóa bản ghi; validate chỉ số; học viên chỉ đọc dữ liệu của mình | `src/backend/src/inbody/`, `src/my-app/src/pages/progress.jsx` |
| F4 | **Interactions** | Ghi chú tương tác, việc cần làm tiếp theo, đánh dấu đã xử lý; lịch sử theo học viên | Thêm/sửa trạng thái/xóa ghi chú; ghi chú mới nhất lên đầu | `src/backend/src/interactions/`, `src/my-app/src/pages/clients.jsx` |
| F5 | **Dashboard** | Một lần gọi trả về: tổng học viên, đang tập, buổi trong tuần, số bản ghi InBody, khách chờ Zalo, buổi hôm nay, yêu cầu đổi lịch chờ duyệt | Số liệu khớp CSDL; buổi hôm nay có tên/SĐT; có banner yêu cầu chờ | `src/backend/src/dashboard/`, `src/my-app/src/pages/dashboard.jsx` |
| F6 | **Cảnh báo vắng ≥ 7 ngày** | Tính `inactiveDays` động từ `lastInteractionAt`; đưa khách vắng ≥ 7 ngày lên dashboard, sắp xếp lâu nhất trước | Khách 7 ngày xuất hiện; khách 6 ngày không xuất hiện; danh sách giảm dần theo số ngày | `src/backend/src/common/inactive-days.ts`, `dashboard.service.ts` |

## 3. Hai vai trò và phân quyền

| Quyền | PT | Học viên (Client) |
|---|---|---|
| Đăng nhập | `POST /api/auth/login` | `POST /api/auth/login` |
| Hồ sơ bản thân | `GET /api/auth/me` | `GET /api/auth/me` |
| Quản lý học viên | Toàn quyền (`/api/clients`) | Không |
| Buổi tập | Toàn quyền (`/api/sessions`) | Chỉ đọc qua `/api/client-portal/sessions` |
| InBody | Toàn quyền (`/api/inbody`) | Chỉ đọc qua `/api/client-portal/inbody` |
| Ghi chú tương tác | Toàn quyền (`/api/interactions`) | Không |
| Dashboard | `GET /api/dashboard` | Không |
| Đổi lịch | Duyệt/từ chối (`PATCH /api/reschedule-requests/:id/...`) | Tạo yêu cầu cho buổi của mình |
| Lịch làm việc | Đọc + sửa (`/api/work-schedule`) | Chỉ đọc để biết giờ trống |
| Nhắn Zalo OA (mô phỏng) | Đánh dấu đã liên hệ | Gửi tin qua `/api/client-portal/zalo-message` |

Cơ chế: JWT (7 ngày) + `JwtAuthGuard` + `RolesGuard` + decorator `@Roles('PT' | 'CLIENT')`. `clientId` của học viên **luôn lấy từ JWT**, không nhận từ body/query.

## 4. Trong phạm vi nhưng ngoài 6 chức năng lõi

- Cổng Học viên 4 tab: Tổng quan, Lịch tập, InBody, Hồ sơ.
- Luồng học viên xin đổi lịch → PT duyệt/từ chối (`RescheduleRequest`).
- Lịch làm việc thực tế của PT theo 7 thứ + chặn ngày/khung giờ + Availability Engine dùng chung.
- Mô phỏng Zalo OA một chiều (gửi tin vào CRM, đánh dấu đã tiếp nhận).
- Dữ liệu demo: 5 học viên gốc, seed 500 học viên để kiểm tra tải.

## 5. Ngoài phạm vi (không làm trong 10 tuần)

| Hạng mục | Lý do loại |
|---|---|
| **Thanh toán / billing / hóa đơn** | Cần tích hợp cổng thanh toán và đối soát; không cần để chứng minh bài toán quản lý |
| **Chat 2 chiều thời gian thực** | Cần socket, lưu hội thoại, chính sách OA thật; đồ án chỉ mô phỏng 1 chiều |
| Nhiều PT / nhiều chi nhánh | `WorkSchedule` và `BlockedSlot` đang là global; cần thêm `ptId` mới mở rộng được |
| Ứng dụng native iOS/Android | Trùng mục tiêu với Mini App, tăng chi phí |
| Zalo OA production + webhook thật | Cần tài khoản doanh nghiệp, xác thực và môi trường công khai |
| Push notification, email, SMS | Chưa có hạ tầng; trong phạm vi chỉ có trạng thái chờ trên dashboard |
| Đa ngôn ngữ | Giao diện tiếng Việt là yêu cầu của người dùng |
| Xuất báo cáo PDF/Excel | Không nằm trong 6 chức năng lõi |
| Quên mật khẩu / đổi mật khẩu tự phục vụ | Học viên dùng mật khẩu mặc định `123456` do PT cấp |
| Đồng bộ hai chiều với Google Calendar | Ngoài phạm vi, cần OAuth và xử lý xung đột |

## 6. Giả định và ràng buộc

- Một PT, tối đa vài trăm học viên; hiệu năng seed 500 học viên được kiểm tra dưới 2 giây (`feature_list.json` feat-018).
- Học viên có điện thoại dùng Zalo; không yêu cầu cài ứng dụng khác.
- Múi giờ cố định **UTC+7**, không có DST.
- Ngày nghiệp vụ dùng chuỗi `DD/MM/YYYY` (hoặc nhãn `Hôm nay` / `Ngày mai`) để khớp giao diện.
- Ảnh, video, tệp đính kèm không được lưu trong MVP.

## 7. Tiêu chí cửa

- **G0 — chốt phạm vi**: 6 chức năng + 2 vai trò được mô tả, mỗi chức năng có tiêu chí đạt và màn hình tương ứng (tài liệu này).
- **G1 — luồng chính chạy end-to-end**: PT đăng nhập, tạo học viên, xếp buổi, hoàn thành buổi, nhập InBody, ghi chú, đổi lịch; dữ liệu còn sau khi tải lại. Trạng thái: đã chạy với API thật, nhưng **chưa có log kiểm thử trên điện thoại thật** (xem [test-plan.md](test-plan.md)).

## 8. Truy vết

`feature_list.json` khai báo 25 tính năng, trong đó **19 tính năng đạt** (`passing`). Sáu mục đầu (feat-001…feat-006) vẫn ở trạng thái `not-started` trong tệp, nhưng chức năng tương ứng đã được triển khai và kiểm chứng qua các feat-007…feat-025. Sáu chức năng lõi ở trên ánh xạ vào các nhóm feat-002…feat-017; RBAC và Cổng Học viên ánh xạ feat-018…feat-021; lịch làm việc ánh xạ feat-022…feat-025.
