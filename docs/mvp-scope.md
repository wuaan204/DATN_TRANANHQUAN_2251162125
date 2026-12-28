# Phạm vi MVP — DATN-K64-SV107

> Chốt tại cửa **G0** và được giữ nguyên trong 10 tuần triển khai (tuần 3–12 của kế hoạch 14 tuần).
> Nguồn đối chiếu: `src/my-app/feature_list.json`, `src/my-app/progress.md`, mã nguồn trong `src/`.

## 1. Mục tiêu

Xây dựng **Zalo Mini App** giúp một Personal Trainer (PT) quản lý học viên, lịch dạy và tiến độ tập luyện trên điện thoại, thay cho sổ tay/Excel/Zalo cá nhân; đồng thời mở Cổng Học viên để khách hàng tự tra cứu và tương tác lịch.

- Một PT duy nhất (global), nhiều học viên.
- **Hai vai trò trên cùng một Mini App**: PT (quản trị) và Học viên (tự phục vụ), phân tách bằng RBAC.
- Học viên dùng Cổng Học viên để xem gói tập còn lại, lịch, chỉ số, khung giờ trống và gửi yêu cầu đổi lịch.
- Không có đăng ký công khai: tài khoản học viên được PT cấp tự động khi tạo hồ sơ và bị khóa khi hồ sơ bị lưu trữ.
- Dữ liệu tập trung trên PostgreSQL (Neon), truy cập qua REST API NestJS.

## 2. Sáu chức năng lõi

| ID | Chức năng | Mô tả | Tiêu chí đạt (đo được) | Mã tham chiếu |
|---|---|---|---|---|
| F1 | **Client CRUD** | Thêm, xem, sửa, lưu trữ (xóa mềm) học viên; hồ sơ gồm tên, SĐT, mục tiêu, gói tập, trạng thái, ghi chú | Tạo mới thành công; SĐT trùng trả 409; sửa đồng bộ tài khoản đăng nhập; lưu trữ ẩn khỏi danh sách nhưng giữ lịch sử | `src/backend/src/clients/`, `src/my-app/src/pages/clients.jsx` |
| F2 | **Workouts / Sessions** | Xếp buổi tập theo 7 khung giờ chuẩn; đổi lịch; hủy/vắng; hoàn thành buổi và trừ gói | Không cho trùng khung giờ (409); chỉ hoàn thành khi đã đến/quá thời điểm kết thúc (UTC+7); hoàn thành trong transaction; `progressText` đúng `Buổi X/Y` | `src/backend/src/sessions/`, `src/my-app/src/pages/workouts.jsx` |
| F3 | **InBody** | Nhập và xem lịch sử cân nặng, mỡ cơ thể, khối cơ, BMI; 4 thẻ chỉ số + biểu đồ đường tương tác, lọc 1/3/6 tháng/tất cả, tooltip và lịch sử dưới biểu đồ (dùng chung PT/học viên) | Tạo/sửa/xóa bản ghi; validate chỉ số; học viên chỉ đọc dữ liệu của mình; dữ liệu thiếu hiển thị `--`, không tạo 0/NaN/điểm giả | `src/backend/src/inbody/`, `src/my-app/src/pages/progress.jsx`, `src/my-app/src/pages/client/inbody.jsx`, `src/my-app/src/components/inbody/InBodyAnalytics.jsx`, `src/my-app/src/utils/inbodyAnalytics.mjs` |
| F4 | **Interactions** | Ghi chú tương tác, việc cần làm tiếp theo, đánh dấu đã xử lý; lịch sử theo học viên | Thêm/sửa trạng thái/xóa ghi chú; ghi chú mới nhất lên đầu | `src/backend/src/interactions/`, `src/my-app/src/pages/clients.jsx` |
| F5 | **Dashboard** | Một lần gọi trả về: tổng học viên, đang tập, buổi trong tuần, số bản ghi InBody, khách chờ Zalo, buổi hôm nay, yêu cầu đổi lịch chờ duyệt | Số liệu khớp CSDL; buổi hôm nay có tên/SĐT; có banner yêu cầu chờ | `src/backend/src/dashboard/`, `src/my-app/src/pages/dashboard.jsx` |
| F6 | **Cảnh báo học viên lâu ngày chưa tập** | Tính `inactiveDays` động từ `lastWorkoutDate` (nếu chưa từng hoàn thành thì từ `createdAt`); chỉ lấy học viên chưa lưu trữ, `Đang tập`, từ 7 ngày trở lên; đưa lên dashboard, sắp xếp lâu nhất trước; không dùng `lastInteractionAt` | Học viên 7 ngày xuất hiện; 6 ngày không xuất hiện; chưa từng tập tính từ `createdAt`; đã lưu trữ hoặc không `Đang tập` không xuất hiện; danh sách giảm dần theo số ngày | `src/backend/src/common/inactive-days.ts`, `dashboard.service.ts` |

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

Tài khoản: PT được seed sẵn; tài khoản CLIENT do PT cấp tự động trong cùng transaction khi tạo hồ sơ với mật khẩu khởi tạo sinh ngẫu nhiên hiển thị một lần (tài khoản seed/demo dùng `123456`), không có đăng ký công khai, bị khóa (403) khi hồ sơ `isArchived = true`. Giao diện chia nhánh sau đăng nhập: PT vào khu quản trị, học viên vào Cổng Học viên 4 tab.

Tương tác lịch hai chiều: Học viên gửi `RescheduleRequest` → PT duyệt/từ chối (kiểm tra lại khung giờ, ghi `ptNote`) → Học viên thấy trạng thái mới. Mỗi bước đều đi qua kiểm tra quyền và cách ly dữ liệu.

## 4. Trong phạm vi nhưng ngoài 6 chức năng lõi

- Cổng Học viên 4 tab: Tổng quan, Lịch tập, InBody, Hồ sơ.
- Luồng học viên xin đổi lịch → PT duyệt/từ chối (`RescheduleRequest`).
- Lịch làm việc thực tế của PT theo 7 thứ + chặn ngày/khung giờ + Availability Engine dùng chung.
- Mô phỏng Zalo OA một chiều (gửi tin vào CRM, đánh dấu đã tiếp nhận).
- Tự động đồng bộ dữ liệu giữa các phiên PT/học viên bằng Polling 2.000 ms kết hợp refresh khi focus/visible/pageshow/online hoặc Zalo resume theo vai trò/màn hình; tạm dừng khi tab ẩn/Zalo `AppPaused`, backoff khi lỗi API (không dùng WebSocket/SSE/push). Đây là cập nhật gần thời gian thực, không phải tức thời; độ trễ phụ thuộc chu kỳ, thời gian phản hồi API, trạng thái ứng dụng và backoff; cần đánh giá hiệu năng khi mở rộng quy mô.
- Dữ liệu demo: 5 học viên gốc, seed 500 học viên để kiểm tra tải.

## 5. Ngoài phạm vi (không làm trong 10 tuần triển khai, tuần 3–12)

| Hạng mục | Lý do loại |
|---|---|
| **Thanh toán / billing / hóa đơn** | Cần tích hợp cổng thanh toán và đối soát; không cần để chứng minh bài toán quản lý |
| **Chat 2 chiều thời gian thực** | Cần socket, lưu hội thoại, chính sách OA thật; đồ án chỉ mô phỏng 1 chiều |
| **Thông báo đẩy/nhắc lịch tự động qua Zalo OA/ZNS chính thức** | Cần tài khoản doanh nghiệp và xác thực OA; đồ án chỉ mô phỏng liên hệ Zalo OA một chiều trong CRM, còn nhắc lịch chỉ ghi nhận trạng thái và lịch sử nội bộ |
| **Gợi ý bằng AI/ML** | Ngoài phạm vi MVP; cảnh báo học viên lâu ngày chưa tập chỉ dùng quy tắc ≥ 7 ngày theo `lastWorkoutDate`/`createdAt`, không huấn luyện mô hình |
| **Ảnh tiến độ, video, tệp đính kèm** | Không có nhu cầu bắt buộc và tốn hạ tầng lưu trữ; MVP chỉ lưu chỉ số InBody dạng số |
| **Tích hợp IoT / wearable** | Cần thiết bị và giao thức riêng; không cần để chứng minh luồng quản lý |
| Nhiều PT / nhiều chi nhánh | `WorkSchedule` và `BlockedSlot` đang là global; cần thêm `ptId` mới mở rộng được |
| Ứng dụng native iOS/Android | Trùng mục tiêu với Mini App, tăng chi phí |
| Push notification, email, SMS | Chưa có hạ tầng; trong phạm vi chỉ có trạng thái chờ trên dashboard |
| Đa ngôn ngữ | Giao diện tiếng Việt là yêu cầu của người dùng |
| Xuất báo cáo PDF/Excel | Không nằm trong 6 chức năng lõi |
| Quên mật khẩu / đổi mật khẩu tự phục vụ | Tài khoản học viên mới dùng mật khẩu ngẫu nhiên hiển thị một lần do PT cấp; seed/demo dùng `123456`; chưa có màn hình tự đổi mật khẩu |
| Đồng bộ hai chiều với Google Calendar | Ngoài phạm vi, cần OAuth và xử lý xung đột |

## 6. Giả định và ràng buộc

- Một PT, tối đa vài trăm học viên; hiệu năng seed 500 học viên được kiểm tra dưới 2 giây (`feature_list.json` feat-018).
- Học viên có điện thoại dùng Zalo; không yêu cầu cài ứng dụng khác.
- Zalo OA ở chế độ **mô phỏng 1 chiều**: tin nhắn học viên ghi trực tiếp vào bảng CRM, không gửi qua hạ tầng Zalo thật (do chưa có OA doanh nghiệp được xác thực); nhắc lịch chỉ ghi nhận trạng thái/lịch sử nội bộ, không gửi thông báo tự động.
- Múi giờ cố định **UTC+7**, không có DST.
- Ngày nghiệp vụ dùng chuỗi `DD/MM/YYYY` (hoặc nhãn `Hôm nay` / `Ngày mai`) để khớp giao diện.
- Ảnh, video, tệp đính kèm không được lưu trong MVP.
- Kế hoạch ban đầu dự kiến đánh giá người dùng trong tuần 12 (cửa G2) với PT và một số khách hàng mẫu. Kết quả thực tế: chưa có đủ minh chứng xác nhận đã có PT/khách hàng thực tế tham gia đánh giá độc lập; repository chỉ ghi nhận kiểm thử nội bộ do sinh viên tự thực hiện thủ công trên hai vai trò, chưa có kết quả từng ca/ngày kiểm thử được xác nhận.

## 7. Tiêu chí cửa

- **G0 — chốt phạm vi**: 6 chức năng + 2 vai trò được mô tả, mỗi chức năng có tiêu chí đạt và màn hình tương ứng (tài liệu này).
- **G1 — luồng chính chạy end-to-end**: PT đăng nhập, tạo học viên, xếp buổi, hoàn thành buổi, nhập InBody, ghi chú, đổi lịch; dữ liệu còn sau khi tải lại. Trạng thái: đã chạy với API thật, nhưng **chưa có log kiểm thử trên điện thoại thật** (xem [test-plan.md](test-plan.md)).
- **G2 — đóng gói MVP và đánh giá người dùng (kế hoạch ban đầu)**: dự kiến kiểm thử với PT và một số khách hàng mẫu trong tuần 12, gồm kiểm thử RBAC/cách ly dữ liệu và luồng hai chiều Học viên → PT → Học viên. Trạng thái thực tế: đã đóng gói MVP và có kiểm thử nội bộ do sinh viên thực hiện; chưa có UAT độc lập với PT/khách hàng thực tế; checklist nội bộ 8 Use Case chính đang ở trạng thái `NOT RUN`.

## 8. Truy vết

`feature_list.json` khai báo 25 tính năng, trong đó **19 tính năng đạt** (`passing`). Sáu mục đầu (feat-001…feat-006) vẫn ở trạng thái `not-started` trong tệp, nhưng chức năng tương ứng đã được triển khai và kiểm chứng qua các feat-007…feat-025. Sáu chức năng lõi ở trên ánh xạ vào các nhóm feat-002…feat-017; RBAC và Cổng Học viên ánh xạ feat-018…feat-021; lịch làm việc ánh xạ feat-022…feat-025.
