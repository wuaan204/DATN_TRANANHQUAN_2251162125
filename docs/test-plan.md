# Kế hoạch và biên bản kiểm thử — DATN-K64-SV107

> Kế hoạch kiểm thử được dựng lại từ các lần kiểm chứng thật ghi trong
> `src/my-app/feature_list.json` và `src/my-app/progress.md`.
> Các test case dưới đây là **kiểm thử thủ công có kịch bản**; từ tuần 11 repo có thêm bộ test tự động backend (`tests/`, `node:test`) cho ngày giờ, availability, RBAC, transaction và hợp đồng schema/API.

## 1. Mục tiêu

- Xác nhận 6 chức năng lõi + phân quyền 2 vai trò hoạt động end-to-end với API thật và PostgreSQL (Neon).
- Xác nhận các quy tắc nghiệp vụ khó: chống trùng khung giờ, trừ gói trong transaction, đổi lịch qua PT, lịch làm việc.
- Xác nhận giao diện dùng được trên khung hình điện thoại trong WebView Zalo.
- Xác nhận báo cáo tuần hợp lệ trước khi nộp.

## 2. Môi trường

| Thành phần | Giá trị |
|---|---|
| Backend | `http://localhost:4000/api` (`npm run start:dev`) |
| Frontend | `http://localhost:3000`, iframe Zalo Simulator `http://localhost:2999` |
| CSDL | PostgreSQL trên Neon, kết nối qua `DATABASE_URL` |
| Trình duyệt | Chrome/Edge + Zalo Dev Simulator; iframe thu nhỏ 375/390/440px |
| Node | Node.js LTS + npm |
| Python (CI) | Python 3.12 + `pyyaml`, `jsonschema` |

## 3. Tài khoản và dữ liệu

| Vai trò | Tài khoản | Mật khẩu | Ghi chú |
|---|---|---|---|
| PT | `0900000000` | `123456` | Tài khoản seed |
| Học viên | `0901 234 567` | `123456` | Một trong 5 học viên gốc |

- Seed chuẩn: **5 học viên, 5 buổi tập, 17 bản ghi InBody, 10 ghi chú** (feat-012/feat-013).
- Nút `Seed 500` tạo thêm 500 học viên mẫu; `Reset demo` khôi phục 5 học viên gốc.
- Khi test phá dữ liệu, chạy `npm run prisma:seed` hoặc `POST /api/clients/demo/reset`.

## 4. Kiểm thử tự động hiện có

| Hạng mục | Lệnh | Trạng thái |
|---|---|---|
| Cấu trúc repo + schema `project.yaml` | `python scripts/validate_submission.py --structure` | Có trong CI |
| Schema báo cáo, manifest, ai-log | `python scripts/validate_submission.py --reports` | Có trong CI |
| Build backend | `cd src/backend && npm run build` | Đã chạy, 0 lỗi (theo feature_list) |
| Build frontend | `cd src/my-app && npm run build` (`vite build .`) | Final audit 23/12/2026: thành công, 548 module, JS 559,55 kB, CSS 157,79 kB (`evidence/final-audit/logs/frontend-build.log`); tuần 13 lịch sử: 543 module, JS 538,31 kB |
| Unit/integration test | `node --test --test-concurrency=1 --test-reporter=tap <30 tệp>` | Có 30 tệp/333 ca; final audit 23/12/2026: 333/333 đạt (99 unit + 234 integration), 0 lỗi, 0 bỏ qua trên PostgreSQL 19 local cô lập (`evidence/final-audit/logs/test-run.log`); tuần 13 lịch sử: 28 tệp/316 ca (`evidence/week-13/logs/test-run.log`); `tests/e2e` vẫn thủ công |

## 5. Test case thủ công

Ký hiệu: **P** = tiền điều kiện, **S** = bước, **E** = kết quả mong đợi.

### 5.1 Xác thực và phân quyền

| ID | P | S | E |
|---|---|---|---|
| TC-A01 | Chưa đăng nhập | Mở ứng dụng | Hiện màn hình đăng nhập, không gọi API dữ liệu |
| TC-A02 | — | Đăng nhập PT `0900000000/123456` | Vào Dashboard, menu PT hiển thị |
| TC-A03 | — | Đăng nhập sai mật khẩu | 401, thông báo chung, không lộ tài khoản tồn tại |
| TC-A04 | PT | Đăng nhập học viên | Vào `/client/home`, không thấy menu PT |
| TC-A05 | Học viên | Gọi `GET /api/clients` hoặc `/api/dashboard` bằng token CLIENT | 403 |
| TC-A06 | PT | Gọi `GET /api/client-portal/profile` | 403 |
| TC-A07 | Học viên | Gọi `GET /api/client-portal/profile` với token của mình | Chỉ dữ liệu của mình; không có `Client.note` |
| TC-A08 | Đã đăng nhập | Đăng xuất | Token bị xóa, state rỗng, về màn hình đăng nhập |
| TC-A09 | Học viên bị lưu trữ | Đăng nhập | 403 `Tài khoản học viên đã bị tạm khóa` |
| TC-A10 | Token sai/hết hạn | Gọi API bất kỳ | 401, ứng dụng tự đăng xuất |

### 5.2 Học viên (Client CRUD)

| ID | P | S | E |
|---|---|---|---|
| TC-C01 | PT | Tạo học viên mới đủ trường | Xuất hiện trong danh sách; tài khoản CLIENT được tạo |
| TC-C02 | Đã có SĐT | Tạo trùng SĐT | 409, lỗi hiển thị ngay dưới ô nhập |
| TC-C03 | Học viên mới | Đăng nhập bằng SĐT + `123456` | Đăng nhập được ngay |
| TC-C04 | PT | Sửa tên/mục tiêu/gói/trạng thái | Lưu thành công, danh sách cập nhật |
| TC-C05 | PT | Đổi SĐT học viên | `User.phone` đổi theo; SĐT cũ không đăng nhập được, SĐT mới đăng nhập được |
| TC-C06 | PT | Lưu trữ học viên | Biến khỏi danh sách/dashboard; lịch sử vẫn còn trong CSDL |
| TC-C07 | PT | Mở chi tiết học viên | Thấy buổi tập, InBody, ghi chú; `inactiveDays` đúng |
| TC-C08 | PT | Lọc `Chờ phản hồi Zalo`, `Vắng >= 7 ngày`, `Sắp hết gói` | Danh sách lọc đúng, badge số lượng đúng |

### 5.3 Buổi tập và khung giờ

| ID | P | S | E |
|---|---|---|---|
| TC-S01 | PT | Xem lịch trống một ngày | Đủ 7 khung giờ, đúng trạng thái trống/bận |
| TC-S02 | Khung giờ đã có buổi | Tạo buổi trùng | 409 `Khung giờ này đã có học viên đặt` |
| TC-S03 | PT | Tạo buổi cho học viên mới | `progressText = Buổi 0/Y` |
| TC-S04 | PT | Hoàn thành buổi | `packageUsed + 1`, buổi `Đã hoàn thành`, `progressText` đổi |
| TC-S05 | Vừa hoàn thành | Hoàn thành lại | 400, không trừ thêm |
| TC-S06 | Học viên có 2 buổi | Hoàn thành 1 buổi | Buổi còn lại cũng cập nhật `progressText` |
| TC-S07 | Gói đã dùng hết | Hoàn thành | Giao diện cảnh báo, không trừ vượt gói |
| TC-S08 | PT | Hủy buổi / đánh dấu vắng | Khung giờ trở lại trống ngay |
| TC-S09 | Buổi đã hoàn thành | Hủy hoặc đổi lịch | 400, không cho thao tác |
| TC-S10 | PT | Đổi lịch sang khung trống | Buổi chuyển ngày/giờ, trả tin nhắn xác nhận |
| TC-S11 | PT | Đổi lịch sang khung đã có người | 409, buổi giữ nguyên |
| TC-S12 | PT | Nhắc lịch buổi `Cần nhắc lịch` | Chuyển `Sắp tới`, `lastInteractionAt` cập nhật |
| TC-S13 | PT | Sắp xếp danh sách buổi | `Cần nhắc lịch` → `Sắp tới` → `Đã hoàn thành`, cùng trạng thái theo giờ |

### 5.4 InBody

| ID | P | S | E |
|---|---|---|---|
| TC-I01 | PT | Thêm bản ghi InBody hợp lệ | Lưu, hiển thị ở đầu lịch sử |
| TC-I02 | Có ≥ 2 bản ghi | Xem chênh lệch | Delta đúng dấu và đơn vị so với lần trước |
| TC-I03 | PT | Sửa bản ghi mới nhất | Giá trị và delta cập nhật |
| TC-I04 | PT | Xóa bản ghi | Danh sách giảm, có xác nhận trước khi xóa |
| TC-I05 | PT | Nhập `bodyFat = 150` | 400, không lưu |
| TC-I06 | Học viên | Xem InBody của mình | Chỉ đọc, không có nút sửa/xóa |
| TC-I07 | PT/Học viên | Mở tab InBody có nhiều lần đo | 4 thẻ chỉ số (giá trị mới nhất + chênh lệch lần trước), biểu đồ đường tương tác, mặc định cân nặng/3 tháng, lịch sử dưới biểu đồ |
| TC-I08 | PT/Học viên | Chọn thẻ Tỷ lệ mỡ và bộ lọc 1 tháng không có dữ liệu | Đơn vị `%` cho giá trị, `điểm %` cho chênh lệch; empty state rõ ràng và vẫn chọn được khoảng khác |
| TC-I09 | Học viên | Có 1 lần đo hoặc thiếu chỉ số | Chỉ 1 điểm/không vẽ đường nếu 1 lần đo; hiển thị “Chưa đủ dữ liệu”/`--`, không tạo 0/NaN/điểm giả |
| TC-I10 | PT/Học viên | Bấm/chạm vào điểm đo | Tooltip hiển thị ngày đo, giá trị + đơn vị, chênh lệch so với điểm trước |
| TC-SYNC01 | PT + Học viên ở 2 phiên | Học viên gửi yêu cầu liên hệ, chuyển sang tab PT | PT tự thấy cảnh báo/danh sách chờ/nội dung mới trong ~1 chu kỳ polling 2s hoặc ngay khi focus, không F5 |
| TC-SYNC02 | PT thêm/xóa bản ghi InBody khi học viên đang mở tab InBody | Học viên tự cập nhật giá trị mới trong ~1 chu kỳ polling, không reset chỉ số/bộ lọc đang chọn |

### 5.5 Ghi chú tương tác

| ID | P | S | E |
|---|---|---|---|
| TC-T01 | PT | Thêm ghi chú + việc tiếp theo | Ghi chú mới nhất lên đầu, có thời gian |
| TC-T02 | Có ghi chú | Bấm đánh dấu xong | Nhãn `Đã xong`, gạch ngang; bấm lại bỏ đánh dấu |
| TC-T03 | Có ghi chú | Xóa | Danh sách cập nhật, có xác nhận |
| TC-T04 | Học viên | Gọi `/api/interactions` | 403 |

### 5.6 Dashboard và cảnh báo vắng

| ID | P | S | E |
|---|---|---|---|
| TC-D01 | Seed chuẩn | Mở Dashboard | Số liệu khớp CSDL (5 học viên, 3 đang tập, 17 InBody…) |
| TC-D02 | Khách vắng đúng 7 ngày | Mở Dashboard | Xuất hiện trong cảnh báo |
| TC-D03 | Khách vắng 6 ngày | Mở Dashboard | Không xuất hiện |
| TC-D04 | Nhiều khách vắng | Xem danh sách cảnh báo | Sắp xếp số ngày giảm dần |
| TC-D05 | Có buổi hôm nay | Xem thẻ `Lịch tập hôm nay` | Hiện tên, SĐT, giờ, trạng thái |
| TC-D06 | Có yêu cầu chờ | Mở Dashboard | Banner `Có X yêu cầu đổi lịch mới` |

### 5.7 Đổi lịch (học viên → PT)

| ID | P | S | E |
|---|---|---|---|
| TC-R01 | Học viên | Mở `Xin đổi lịch` | Dải 7 ngày thật + date picker; khung bận chỉ ghi `Đã có lịch` |
| TC-R02 | Học viên | Gửi yêu cầu khung trống | Tạo `PENDING`, hiện `Chờ PT duyệt` |
| TC-R03 | Học viên | Gửi yêu cầu cho buổi người khác | 404 |
| TC-R04 | Buổi đã hủy/hoàn thành | Gửi yêu cầu | 400 |
| TC-R05 | PT | Duyệt yêu cầu | Buổi đổi ngày/giờ, yêu cầu `APPROVED`, khung cũ trống |
| TC-R06 | PT | Duyệt khi khung vừa bị chiếm | 409, yêu cầu vẫn `PENDING` |
| TC-R07 | PT | Từ chối + nhập lý do | `REJECTED`, học viên thấy `PT phản hồi` |
| TC-R08 | Đã xử lý | Duyệt/từ chối lại | 400 |

### 5.8 Cổng Học viên

| ID | P | S | E |
|---|---|---|---|
| TC-P01 | Học viên | Mở tab Tổng quan | Lời chào, gói `X/Y`, số còn lại, % đã dùng, buổi kế tiếp |
| TC-P02 | Học viên | Mở tab Lịch tập | Chỉ buổi của mình, sắp tới trước |
| TC-P03 | Học viên | Mở tab InBody | Chỉ số mới nhất + delta + lịch sử |
| TC-P04 | Học viên | Mở tab Hồ sơ | Thông tin cá nhân, liên hệ PT qua `https://zalo.me/...` |
| TC-P05 | Màn hình 390px | Kiểm tra thanh dưới | 5 ô: 4 tab + nút giữa nổi; không che nội dung |
| TC-P06 | Học viên | Đăng xuất từ Cổng | Về màn hình đăng nhập, state sạch |

### 5.9 Zalo OA mô phỏng

| ID | P | S | E |
|---|---|---|---|
| TC-Z01 | Học viên | Gửi tin rỗng | 400, nút gửi bị chặn |
| TC-Z02 | Học viên | Gửi tin hợp lệ | `hasUnreadZalo = true`, lưu tin, tạo `InteractionLog` |
| TC-Z03 | PT | Xem dashboard/danh sách | Số khách chờ tăng, khách được đưa lên đầu |
| TC-Z04 | PT | Bấm `Đã liên hệ` | Cờ chưa đọc tắt, `lastZaloTime = Vừa liên hệ` |
| TC-Z05 | PT | Gọi `POST /clients/:id/zalo-webhook` | Ghi log `Khách nhắn Zalo: ...` |

### 5.10 Lịch làm việc và chặn giờ

| ID | P | S | E |
|---|---|---|---|
| TC-W01 | PT | Mở tab `Lịch làm việc` | Đủ 7 ngày T2→CN; T2–T7 bật 7 ca, CN nghỉ |
| TC-W02 | PT | Tắt một ngày + lưu | Ngày đó mọi khung giờ `PT nghỉ ngày này` |
| TC-W03 | PT | Bỏ một khung giờ khỏi ngày làm việc | Khung đó `Ngoài giờ làm việc` |
| TC-W04 | PT | Chặn một khung giờ kèm lý do | Khung đó không đặt được; PT thấy lý do |
| TC-W05 | PT | Chặn trùng ngày + giờ | 409 |
| TC-W06 | PT | Chặn cả ngày (`ALL`) | Cả 7 khung giờ không đặt được |
| TC-W07 | PT | Mở lại khung đã chặn | Trở về trống, biến khỏi danh sách chặn |
| TC-W08 | Học viên | Xem lịch ngày PT nghỉ | Banner `PT không làm việc vào ngày này` |
| TC-W09 | Học viên | Sửa `PUT /work-schedule` | 403 |

### 5.11 Giao diện di động trong Zalo

| ID | P | S | E |
|---|---|---|---|
| TC-U01 | Iframe 390px | Mở từng trang | Không tràn ngang, không cắt nội dung |
| TC-U02 | Iframe 390px | Cuộn trang | Chỉ một vùng cuộn, header dính đúng |
| TC-U03 | Iframe 375/390/440px | Đo tab `Lịch tập / Lịch làm việc` | Full chiều rộng, hai tab bằng nhau, căn đều card |
| TC-U04 | Bất kỳ | Kiểm tra vùng an toàn | Header chừa capsule; bottom bar chừa safe-area |
| TC-U05 | Bất kỳ | Kiểm tra font | Quicksand (hoặc fallback), số dùng `tabular-nums` |
| TC-U06 | Bất kỳ | Mở console | Không có lỗi |

### 5.12 Báo cáo và CI

| ID | P | S | E |
|---|---|---|---|
| TC-V01 | Đã cài `pyyaml`, `jsonschema` | `python scripts/validate_submission.py --reports` | In `OK`, mã thoát 0 |
| TC-V02 | — | `python scripts/validate_submission.py --structure` | In `OK`, mã thoát 0 |
| TC-V03 | Sửa sai một trường bắt buộc | Chạy lại `--reports` | In lỗi và mã thoát 1 |
| TC-V04 | — | Mở `.github/workflows/validate-report.yml` | Lệnh khớp TC-V01 |

## 6. Ánh xạ feature_list → nhóm kiểm thử

| Feature | Nội dung | Nhóm test |
|---|---|---|
| feat-002…feat-006 | Dashboard, client CRUD, lịch, InBody, ghi chú | TC-C, TC-S, TC-I, TC-T, TC-D |
| feat-007…feat-011 | Đổi lịch nhanh, thêm buổi từ ca trống, date picker, điều hướng | TC-S, TC-U |
| feat-012…feat-013 | Scaffold backend, schema, seed, REST API | TC-A, TC-C, TC-S, TC-I, TC-T, TC-D |
| feat-014…feat-017 | Nối API, sửa số buổi, CRUD còn lại | TC-C, TC-S, TC-I, TC-T |
| feat-018…feat-021 | RBAC, Cổng Học viên, Zalo OA, bottom bar | TC-A, TC-P, TC-Z, TC-U |
| feat-022…feat-025 | Lịch làm việc backend/frontend, tab, font | TC-W, TC-U |
| feat-001 | Baseline cài đặt/verify | TC-V, build |

## 7. Kết quả đã ghi nhận

| Hạng mục | Kết quả | Nguồn |
|---|---|---|
| API E2E backend (clients/sessions/inbody/interactions/dashboard) | 50/50 đạt | feat-013 |
| Phân quyền 2 vai trò + đổi lịch | 37/37 đạt | feat-018 |
| Lịch làm việc + chặn giờ | 35/35 đạt | feat-022 |
| Build frontend | Final audit 23/12/2026: 548 module, JS 559,55 kB, CSS 157,79 kB (`evidence/final-audit/logs/frontend-build.log`); lịch sử feat-025 tuần 13: 543 module | feat-025, final audit |
| Build backend | Final audit 23/12/2026: thành công, 15.029 ms (`evidence/final-audit/logs/backend-build.log`) | feat-013, feat-022, final audit |
| Giao diện 375/390/440px | Đạt | feat-024, feat-025 |
| Kiểm thử trên điện thoại/Zalo thật | **Chưa có log**; chỉ Chrome headless desktop/mobile + Zalo Dev Simulator; không phải UAT | — |
| Polling/InBody cuối | 333/333 test đạt; 333 ca gồm 8 auto-sync + 9 InBody analytics; ảnh `evidence/inbody-ui/` | final audit 23/12/2026 |

## 8. Khoảng trống và việc cần làm

1. Đồng bộ 2 kiểm tra tĩnh frontend (`tests/unit/phase5-frontend.test.cjs:91`, `tests/unit/phase6b-frontend.test.cjs:42`) sau refactor UI `1cf04b0` và chạy lại toàn bộ test.
2. Ghi log/ảnh kiểm thử trên ít nhất một điện thoại Android thật (cửa G1/G2) và bổ sung báo cáo UAT độc lập.
3. Đã có kiểm tra hồi quy `sessionDate` khi duyệt đổi lịch trong bộ test tích hợp; tiếp tục mở rộng test component frontend thực.
4. Đo thời gian phản hồi API thay vì chỉ cảm nhận.
5. Thêm kiểm tra bundle size vào CI (hiện chỉ cảnh báo >500 kB; final audit 23/12/2026 JS 559,55 kB).
6. Kiểm thử trên Zalo Mini App/điện thoại thật và UAT độc lập vẫn cần bổ sung; ảnh `evidence/inbody-ui/` chỉ là minh họa Chrome headless, không thay thế UAT.

## 9. Cách chạy lại

```bash
# 1. Khởi động backend
cd src/backend
npm install
npm run prisma:generate
npm run prisma:push
npm run prisma:seed
npm run start:dev

# 2. Khởi động Mini App (terminal khác)
cd src/my-app
npm install
npm start

# 3. Kiểm tra báo cáo trước khi nộp
python -m pip install pyyaml jsonschema
python scripts/validate_submission.py --reports
python scripts/validate_submission.py --structure
```
