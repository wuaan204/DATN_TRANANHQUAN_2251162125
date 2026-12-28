# Ghi chú khảo sát: quản lý học viên của PT và nền tảng Zalo Mini App

> Tài liệu tổng hợp phục vụ chương 1–2 của đồ án **DATN-K64-SV107**.
> Nội dung được biên tập lại từ mã nguồn và ghi chép thực tế trong repo
> (`src/my-app/progress.md`, `src/my-app/feature_list.json`), không phải khảo sát định lượng có bảng hỏi.

## 1. Bài toán quản lý học viên của Personal Trainer

### 1.1 Hiện trạng công cụ

| Công cụ đang dùng | Điểm mạnh | Hạn chế gặp phải |
|---|---|---|
| Sổ tay / giấy | Nhanh, không cần thiết bị | Không tra cứu chéo được; mất hoặc không mang theo khi đi dạy |
| Excel / Google Sheets | Tính toán gói tập, lọc cơ bản | Khó dùng trên điện thoại; dễ sai công thức; không có nhắc việc |
| Zalo cá nhân | Kênh liên lạc chính của học viên | Tin nhắn lẫn với bạn bè/gia đình; trôi tin; không gắn với hồ sơ học viên |
| Trí nhớ của PT | Linh hoạt | Không mở rộng được khi số học viên tăng |

### 1.2 Các điểm đau chính

1. **Hồ sơ phân tán**: tên, số điện thoại, mục tiêu, gói tập nằm ở nhiều nơi; không có một hồ sơ duy nhất.
2. **Không theo dõi học viên lâu ngày chưa tập**: không có cơ chế đếm số ngày kể từ buổi tập hoàn thành gần nhất (hoặc từ ngày tạo hồ sơ nếu chưa từng tập), nên học viên gián đoạn tập luyện mà PT không biết.
3. **Trùng khung giờ**: PT dạy theo 7 khung giờ cố định trong ngày; khi đặt lịch thủ công dễ hẹn hai học viên cùng giờ.
4. **Không rõ số buổi còn lại**: gói tập (ví dụ 24 buổi) bị trừ bằng tay, dễ lệch giữa sổ và thực tế.
5. **Chỉ số InBody rời rạc**: mỗi lần đo ghi ở một nơi, không so sánh được với lần trước.
6. **Mất lịch sử trao đổi**: không biết đã tư vấn gì, việc gì cần làm tiếp theo.
7. **Đổi lịch qua chat**: học viên nhắn Zalo, PT phải tự kiểm tra lịch trống rồi trả lời, dễ sót.
8. **Không có cảnh báo chủ động**: PT only biết khi tự mở sổ hoặc tự nhớ.

### 1.3 Hệ quả cho thiết kế

- Cần **một hồ sơ học viên duy nhất** làm trung tâm (`Client`).
- Cần **trạng thái buổi tập** và **một khung giờ chỉ một buổi** để chống trùng.
- Cần **`lastWorkoutDate`** (hoặc `createdAt` nếu chưa từng hoàn thành buổi tập) để tính cảnh báo học viên lâu ngày chưa tập; không dùng `lastInteractionAt` cho nghiệp vụ này.
- Cần **lịch sử** cho InBody và ghi chú, không chỉ giá trị mới nhất.
- Cần **luồng đổi lịch có kiểm tra lịch trống** thay vì trao đổi tự do qua chat.

## 2. Hệ sinh thái Zalo Mini App

### 2.1 Thành phần

| Thành phần | Vai trò trong đồ án |
|---|---|
| Zalo Mini App runtime | Chạy ứng dụng trong WebView của Zalo trên Android/iOS |
| `zmp-cli` | Khởi tạo, chạy simulator và build gói `www/` (`npm start`, `npm run build`) |
| `zmp-vite-plugin` + Vite 5 | Đóng gói React, xử lý `root: ./src`, `base: ""` |
| `zmp-ui` (ZaUI) | Thành phần giao diện gốc Zalo: `Page`, `Header`, `App`, `ZMPRouter`, `AnimationRoutes`… |
| `zmp-sdk` | API thiết bị của Zalo (dự án mới dùng một phần, chưa dùng `nativeStorage`) |
| `app-config.json` | Cấu hình tiêu đề, màu header, status bar, ẩn action bar |

### 2.2 Ràng buộc kỹ thuật đã gặp

- **WebView, không phải trình duyệt tự do**: cần kiểm tra trên Zalo Dev Simulator (`localhost:2999`) và iframe 390px, không chỉ trên desktop.
- **CORS**: backend chỉ cho phép `https://h5.zdn.vn`, `zbrowser://h5.zdn.vn`, `http://localhost:3000`, `http://localhost:2999` và `FRONTEND_URL` (xem `src/backend/src/main.ts`).
- **Vùng an toàn và capsule**: tai thỏ/capsule của Zalo chiếm góc trên phải; header phải chừa `pr-24` ở hàng tiêu đề và dùng `env(safe-area-inset-bottom)` cho thanh dưới.
- **Một vùng cuộn**: các trang dùng một scroll container để tránh giật khi cuộn trong WebView.
- **Kích thước bundle**: build hiện ~537 module, còn cảnh báo chunk >500 kB (`feature_list.json` feat-025); chưa code-split.
- **Thư viện UI hạn chế**: `zmp-ui` không có `Card`, `Row`, `Col`, `Badge`, `Tag`, `Divider`; các thành phần này phải dựng bằng HTML + Tailwind (quy ước trong `src/my-app/AGENTS.md`).
- **Lưu trữ**: đồ án dùng `localStorage` cho JWT (`api.js`); `nativeStorage` của Zalo phù hợp production hơn nhưng chưa dùng.

### 2.3 Vì sao chọn Zalo Mini App

- Học viên **đã có Zalo**, không phải cài thêm ứng dụng.
- PT và học viên dùng **cùng một kênh liên lạc** vốn đã quen thuộc.
- Mini App đóng gói được React/Vite hiện có, không cần hai codebase native.
- Đổi lại: phụ thuộc WebView, giới hạn thành phần UI và cần kiểm thử trên simulator.

## 3. Zalo OA và giới hạn trong phạm vi đồ án

- Zalo OA (Official Account) là kênh chính thức để doanh nghiệp/PT gửi thông báo cho người theo dõi; muốn dùng thật cần **tài khoản OA, xác thực và đăng ký webhook**.
- Đồ án **không đăng ký OA thật**. Luồng được mô phỏng một chiều:
  - Học viên gửi nội dung từ Cổng Học viên → backend ghi vào CRM của PT (`POST /api/client-portal/zalo-message`).
  - Phía PT có endpoint mô phỏng webhook đến (`POST /api/clients/:id/zalo-webhook`) và endpoint đánh dấu đã liên hệ (`POST /api/clients/:id/zalo-contact`).
- **Không có chat 2 chiều, không có socket, không có luồng hội thoại**: chỉ có trạng thái "đang chờ PT tiếp nhận" / "PT đã tiếp nhận" và tin nhắn gần nhất.
- Hệ quả dữ liệu: `Client.hasUnreadZalo`, `lastZaloMessage`, `lastZaloTime` và một `InteractionLog` cho mỗi lần gửi.
- Giới hạn này phải được nêu rõ khi bảo vệ: đây là **mô phỏng tích hợp**, không phải tích hợp OA production.

## 4. So sánh phương án

| Tiêu chí | Sổ/Excel | Web app riêng | Ứng dụng native | Zalo Mini App |
|---|---|---|---|---|
| Học viên đã có sẵn | Không | Không | Không | Có |
| Cài đặt | Không | Không | Có | Không |
| Dùng trên điện thoại | Kém | Trung bình | Tốt | Tốt |
| Tích hợp liên lạc | Không | Không | Không | Có (Zalo) |
| Chi phí phát triển | Thấp | Trung bình | Cao | Trung bình |
| Kiểm soát nền tảng | Cao | Cao | Cao | Phụ thuộc Zalo |

Kết luận: với một PT đơn lẻ và học viên đã dùng Zalo, Mini App là điểm cân bằng tốt nhất giữa chi phí, khả năng tiếp cận và trải nghiệm di động.

## 5. Kết luận và truy vết

- Bài toán đủ nhỏ để làm MVP 6 chức năng nhưng đủ nhiều trạng thái để cần CSDL quan hệ.
- Quyết định nền tảng được phản ánh trong `project.yaml` (loại `web_application`) và stack thực tế ở `src/my-app/package.json`, `src/backend/package.json`.
- Phạm vi chốt tại [mvp-scope.md](mvp-scope.md); yêu cầu chi tiết tại [requirements.md](requirements.md); luồng nghiệp vụ tại [use-cases.md](use-cases.md).
- Kiến trúc và CSDL hiện tại: [architecture.md](architecture.md), [database-design.md](database-design.md).
