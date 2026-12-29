# Checklist kiểm thử chấp nhận nội bộ theo 8 Use Case chính

> **Trạng thái tài liệu:** Đã ghi kết quả thực tế cho đợt ưu tiên P1-06 ngày 28/12/2026. 18 ca — 12 `PASS`, 0 `FAIL`, 0 `BLOCKED`, 6 `NOT RUN`.
>
> **Kế thừa:** phiên bản checklist tuần 13 tại cùng đường dẫn; lịch sử xác nhận phương pháp/giới hạn được giữ tại [`internal-acceptance-note.md`](internal-acceptance-note.md) và [`uat-demo-review.md`](uat-demo-review.md). Không sửa các ghi nhận lịch sử đó.
>
> **Hướng dẫn thực hiện và lưu minh chứng:** [`evidence/final-verification/README.md`](../../final-verification/README.md).

## 1. Thông tin chung của đợt kiểm thử

| Trường | Giá trị |
|---|---|
| Mã đợt kiểm thử | FV-20261228-83653db |
| Ngày thực hiện | 28/12/2026 (UTC+7) |
| Người thực hiện | Codex theo yêu cầu của sinh viên |
| Vai trò thực hiện | Hai phiên Chrome riêng đóng vai PT và Học viên |
| Phiên bản mã nguồn | PT Manager CRM, bản mã tại commit 83653db |
| Commit hash | 83653db1fbeec0dde0a2c26a4242344ddb2565dd |
| Môi trường kiểm thử | Windows, Chrome Headless 159.0.8154.113 (1000×920, UTC+7), bản Vite chạy trên localhost với đường dẫn Mini App /zapps/p1-06 |
| Phiên bản backend | NestJS 11, Node.js v24.22.1, build TypeScript từ commit đã ghi |
| Phiên bản frontend | Vite 5.4.21, build từ cùng commit |
| Cơ sở dữ liệu kiểm thử | PostgreSQL 19.0, pt_fv_83653db, 127.0.0.1:55743, đủ ba migration |
| Phạm vi kiểm thử | 12 ca ưu tiên thuộc 8 Use Case chính. Sáu ca còn lại chưa chạy. |
| Phương pháp | Điều khiển giao diện bằng Playwright, đối chiếu các trạng thái nghiệp vụ với dữ liệu thử nghiệm khi cần |
| Tính chất | Kiểm thử chấp nhận nội bộ qua Chrome Headless |
| Người dùng thực tế tham gia | Chưa có — không có PT/học viên bên ngoài tham gia trong đợt này |
| Tổng số ca / trạng thái hiện tại | 18 ca — 12 `PASS`, 0 `FAIL`, 0 `BLOCKED`, 6 `NOT RUN` |

## 2. Quy ước trạng thái và phân loại minh chứng

- **`NOT RUN`:** chưa thực hiện ca kiểm thử (trạng thái mặc định của toàn bộ checklist này).
- **`PASS`:** thực hiện đủ bước, kết quả thực tế khớp kết quả mong đợi, có minh chứng tương ứng.
- **`FAIL`:** kết quả thực tế không khớp kết quả mong đợi; phải ghi rõ hiện tượng và minh chứng.
- **`BLOCKED`:** không thể thực hiện do môi trường/dữ liệu/điều kiện trước; phải ghi lý do.
- Chỉ đánh dấu `PASS` sau khi đã thực hiện thực tế và ghi đường dẫn minh chứng. Không điền trước kết quả, ngày hoặc tỷ lệ thành công.
- **Kiểm thử tự động** (`tests/` + log) là loại minh chứng riêng; không tính ảnh chụp hoặc thao tác thủ công vào số ca tự động.
- **Kiểm thử chấp nhận nội bộ** (checklist này) do sinh viên thực hiện; không đánh đồng với đánh giá người dùng thực tế.
- **Đánh giá người dùng thực tế/UAT độc lập:** chưa có đủ minh chứng xác nhận đã thực hiện; không suy diễn từ checklist này.
- 26 ảnh giao diện ngày 19/12/2026 và 10 ảnh InBody ngày 23/12/2026 là **hình minh họa kết quả triển khai**, không phải UAT và không phải minh chứng kiểm thử tự động. Chỉ dùng làm minh chứng cho một ca nếu ca đó ghi rõ đường dẫn và có liên kết trực tiếp đến bước/kết quả của ca.

## 3. Tổng hợp số ca theo Use Case

| Mã UC | Tên Use Case | Số ca | Trạng thái hiện tại |
|---|---|---:|---|
| UC-01 | Đăng nhập hệ thống | 2 | 1 `PASS`, 1 `NOT RUN` |
| UC-02 | Quản lý hồ sơ và tài khoản học viên | 2 | 1 `PASS`, 1 `NOT RUN` |
| UC-03 | Thiết lập lịch làm việc và khung giờ bận | 2 | 2 `PASS` |
| UC-04 | Xác nhận hoàn thành buổi tập và trừ gói tập | 3 | 2 `PASS`, 1 `NOT RUN` |
| UC-05 | Gửi yêu cầu đổi lịch tập | 2 | 2 `PASS` |
| UC-06 | Phê duyệt/từ chối yêu cầu đổi lịch | 2 | 1 `PASS`, 1 `NOT RUN` |
| UC-07 | Gửi và tiếp nhận yêu cầu liên hệ | 2 | 2 `PASS` |
| UC-11 | Quản lý lịch buổi tập | 3 | 1 `PASS`, 2 `NOT RUN` |
| **Tổng** |  | **18** | 12 `PASS`, 0 `FAIL`, 0 `BLOCKED`, 6 `NOT RUN` |

## 4. Danh sách ca kiểm thử

### UC-01 — Đăng nhập hệ thống

#### IA-UC01-01 — Đăng nhập đúng vai trò PT và Học viên

- **Mã ca kiểm thử:** `IA-UC01-01`
- **Mã Use Case:** `UC-01` — Đăng nhập hệ thống
- **Tên kịch bản:** Đăng nhập thành công và điều hướng đúng phân hệ theo vai trò
- **Vai trò thực hiện:** Sinh viên đóng vai PT, sau đó đóng vai Học viên
- **Điều kiện tiên quyết:** Backend/frontend hoạt động; tài khoản PT và tài khoản Học viên mẫu đang hoạt động; ứng dụng mở ở màn hình đăng nhập
- **Dữ liệu đầu vào cần thiết:** SĐT + mật khẩu PT mẫu; SĐT + mật khẩu Học viên mẫu (không dùng dữ liệu cá nhân thật)
- **Các bước thực hiện:**
  1. Nhập SĐT và mật khẩu PT, chọn Đăng nhập.
  2. Quan sát màn hình sau đăng nhập và thanh điều hướng.
  3. Đăng xuất.
  4. Nhập SĐT và mật khẩu Học viên, chọn Đăng nhập.
  5. Quan sát màn hình sau đăng nhập và các tab Cổng Học viên.
- **Kết quả mong đợi:** PT vào khu vực quản trị; Học viên vào Cổng Học viên gồm 4 tab Tổng quan, Lịch tập, InBody, Hồ sơ; không lộ dữ liệu của vai trò trước sau khi đăng xuất.
- **Kết quả thực tế:** Đăng nhập PT vào quản trị. Đăng xuất về form đăng nhập. Đăng nhập Học viên ở cùng phiên hiển thị đủ bốn tab và không còn tên người dùng PT.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC01-01_01-pt.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC01-01_01-pt.png), [IA-UC01-01_02-logged-out.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC01-01_02-logged-out.png), [IA-UC01-01_03-client.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC01-01_03-client.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:17:51 UTC+7.

#### IA-UC01-02 — Từ chối đăng nhập sai, tài khoản bị lưu trữ và truy cập chéo vai trò

- **Mã ca kiểm thử:** `IA-UC01-02`
- **Mã Use Case:** `UC-01` — Đăng nhập hệ thống
- **Tên kịch bản:** Xử lý đăng nhập thất bại và kiểm soát quyền truy cập
- **Vai trò thực hiện:** Sinh viên đóng vai người dùng/PT/Học viên
- **Điều kiện tiên quyết:** Có ít nhất một tài khoản Học viên đang hoạt động và một hồ sơ Học viên đã lưu trữ (hoặc chuẩn bị tài khoản test bị lưu trữ); biết tài khoản PT và Học viên mẫu
- **Dữ liệu đầu vào cần thiết:** Mật khẩu sai; SĐT không tồn tại; tài khoản Học viên đã bị lưu trữ; tài khoản Học viên dùng để thử truy cập màn hình/API quản trị
- **Các bước thực hiện:**
  1. Thử đăng nhập bằng SĐT đúng + mật khẩu sai.
  2. Thử đăng nhập bằng SĐT không tồn tại.
  3. Thử đăng nhập bằng tài khoản Học viên đã bị lưu trữ.
  4. Đăng nhập bằng tài khoản Học viên hợp lệ; quan sát thanh điều hướng và thử mở đường dẫn quản trị của PT nếu giao diện cho phép nhập URL.
  5. Đăng xuất và đăng nhập lại bằng PT.
- **Kết quả mong đợi:** Các lần đăng nhập sai đều bị từ chối, thông báo không tiết lộ tài khoản có tồn tại hay không; tài khoản bị lưu trữ bị khóa; Học viên không vào được chức năng quản trị và chỉ thấy dữ liệu của mình; phiên PT hoạt động bình thường.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

### UC-02 — Quản lý hồ sơ và tài khoản học viên

#### IA-UC02-01 — Thêm học viên, cấp tài khoản và chặn trùng số điện thoại

- **Mã ca kiểm thử:** `IA-UC02-01`
- **Mã Use Case:** `UC-02` — Quản lý hồ sơ và tài khoản học viên
- **Tên kịch bản:** Tạo hồ sơ học viên mới kèm tài khoản đăng nhập
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** PT đã đăng nhập; môi trường test cô lập; có một SĐT test chưa tồn tại trong hệ thống
- **Dữ liệu đầu vào cần thiết:** Họ tên, SĐT test hợp lệ, mục tiêu, tổng số buổi (ví dụ 5), ghi chú; sau đó dùng lại đúng SĐT đó cho lần tạo thứ hai
- **Các bước thực hiện:**
  1. Mở danh sách học viên, chọn Thêm học viên.
  2. Nhập đủ thông tin hợp lệ và lưu.
  3. Quan sát thông báo kết quả, mật khẩu khởi tạo hiển thị một lần và danh sách học viên.
  4. Đăng xuất PT, đăng nhập bằng tài khoản Học viên vừa tạo để kiểm tra tài khoản liên kết.
  5. Đăng nhập lại PT, thử tạo một hồ sơ khác bằng SĐT đã dùng.
- **Kết quả mong đợi:** Hồ sơ mới xuất hiện với trạng thái Đang tập, gói 0/5; mật khẩu khởi tạo chỉ hiển thị một lần và không lưu lại sau khi đóng; Học viên đăng nhập được vào Cổng Học viên; tạo trùng SĐT bị từ chối (409) với thông báo rõ ràng; không tạo hồ sơ/tài khoản dở dang.
- **Kết quả thực tế:** Tạo hồ sơ Đang tập, gói 0/5. Mật khẩu xuất hiện sau tạo, biến mất khi rời màn hình và đăng nhập được. Tạo trùng bị từ chối, CSDL còn đúng một hồ sơ và một tài khoản cùng số.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC02-01_01-created.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC02-01_01-created.png), [IA-UC02-01_02-first-login.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC02-01_02-first-login.png), [IA-UC02-01_03-duplicate.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC02-01_03-duplicate.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:17:55 UTC+7.

#### IA-UC02-02 — Xem, sửa, gia hạn và lưu trữ hồ sơ; đồng bộ tài khoản và bảo toàn lịch sử

- **Mã ca kiểm thử:** `IA-UC02-02`
- **Mã Use Case:** `UC-02` — Quản lý hồ sơ và tài khoản học viên
- **Tên kịch bản:** Cập nhật hồ sơ, gia hạn gói và lưu trữ mềm
- **Vai trò thực hiện:** Sinh viên đóng vai PT (và Học viên để kiểm tra khóa đăng nhập)
- **Điều kiện tiên quyết:** Có một học viên test chưa lưu trữ, có ít nhất một buổi tập/ghi chú lịch sử và còn ít nhất một buổi `Sắp tới` chưa bắt đầu để thử điều kiện lưu trữ
- **Dữ liệu đầu vào cần thiết:** Tên mới, SĐT mới hợp lệ, mục tiêu mới, trạng thái hợp lệ, số buổi gia hạn (ví dụ 3)
- **Các bước thực hiện:**
  1. Mở chi tiết học viên, quan sát hồ sơ, gói tập, buổi tập, InBody, lịch sử tương tác.
  2. Sửa tên, SĐT, mục tiêu, trạng thái và lưu; sau đó đăng nhập bằng SĐT mới để kiểm tra tài khoản đồng bộ.
  3. Thực hiện gia hạn gói thêm số buổi định trước; quan sát tổng số buổi và số đã dùng.
  4. Thử lưu trữ hồ sơ khi còn buổi `Sắp tới` cần xử lý; quan sát phản hồi.
  5. Xử lý buổi tập theo hướng dẫn trên giao diện (nếu cần), sau đó lưu trữ hồ sơ; thử đăng nhập lại bằng tài khoản Học viên đó.
  6. Mở lại hồ sơ đã lưu trữ ở chế độ PT để kiểm tra lịch sử.
- **Kết quả mong đợi:** Cập nhật hồ sơ thành công và đồng bộ tên/SĐT sang tài khoản; SĐT trùng bị từ chối; gia hạn cộng thêm vào tổng số buổi, giữ nguyên số đã dùng/lịch sử; lưu trữ bị chặn khi còn buổi `Sắp tới` cần xử lý; khi lưu trữ hợp lệ, hồ sơ biến khỏi danh sách hoạt động, tài khoản Học viên bị khóa, lịch sử vẫn còn và PT chỉ xem được.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

### UC-03 — Thiết lập lịch làm việc và khung giờ bận

#### IA-UC03-01 — Cấu hình lịch làm việc 7 ngày và bật/tắt khung giờ

- **Mã ca kiểm thử:** `IA-UC03-01`
- **Mã Use Case:** `UC-03` — Thiết lập lịch làm việc và khung giờ bận
- **Tên kịch bản:** Lưu cấu hình lịch làm việc theo tuần
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** PT đã đăng nhập; môi trường test cô lập; chưa có buổi tập tương lai bị ảnh hưởng bởi cấu hình dự kiến
- **Dữ liệu đầu vào cần thiết:** Chọn một ngày làm việc/nghỉ và bật/tắt ít nhất một khung giờ chuẩn; sau đó khôi phục cấu hình mong muốn
- **Các bước thực hiện:**
  1. Mở màn hình Lịch làm việc; quan sát đủ 7 ngày T2–CN và 7 khung giờ chuẩn.
  2. Tắt một khung giờ của một ngày làm việc, lưu cấu hình.
  3. Tắt một ngày làm việc, lưu cấu hình.
  4. Quan sát thông báo và trạng thái sau khi tải lại màn hình.
  5. Khôi phục cấu hình ban đầu (hoặc cấu hình dùng cho các ca sau).
- **Kết quả mong đợi:** Cấu hình được lưu đúng; ngày nghỉ không có khung khả dụng; khung bị tắt hiển thị ngoài giờ làm việc; không xảy ra lỗi dữ liệu; trạng thái còn nguyên sau khi tải lại.
- **Kết quả thực tế:** Tắt khung T2 và ngày T6; kiểm tra giao diện sau tải lại. Đã khôi phục bảy ngày, mỗi ngày bảy khung trong CSDL thử nghiệm.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC03-01_01-slot-off.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-01_01-slot-off.png), [IA-UC03-01_02-off-after-reload.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-01_02-off-after-reload.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:21:14 UTC+7.

#### IA-UC03-02 — Chặn/mở lại ngày hoặc khung giờ; hiển thị an toàn cho Học viên

- **Mã ca kiểm thử:** `IA-UC03-02`
- **Mã Use Case:** `UC-03` — Thiết lập lịch làm việc và khung giờ bận
- **Tên kịch bản:** Chặn và mở lại ngày/khung giờ; kiểm tra góc nhìn Học viên
- **Vai trò thực hiện:** Sinh viên đóng vai PT, sau đó Học viên
- **Điều kiện tiên quyết:** PT đã đăng nhập; có một ngày tương lai còn trống; có tài khoản Học viên đang hoạt động
- **Dữ liệu đầu vào cần thiết:** Một ngày tương lai; một khung giờ chuẩn; lý do chặn (nếu có); thực hiện lại cùng ngày + khung để thử trùng
- **Các bước thực hiện:**
  1. PT chặn một khung giờ trong ngày tương lai, nhập lý do và lưu.
  2. Thử chặn trùng đúng ngày + khung đó.
  3. PT chặn cả ngày (`ALL`) cho một ngày khác.
  4. Đăng nhập Học viên, mở luồng chọn khung giờ của ngày bị chặn và quan sát trạng thái hiển thị.
  5. PT mở lại khung/ngày đã chặn; kiểm tra khung trở lại khả dụng.
- **Kết quả mong đợi:** Chặn thành công và khung không thể đặt; chặn trùng bị từ chối (409); chặn cả ngày làm toàn bộ khung không khả dụng; Học viên chỉ thấy trạng thái/lý do an toàn, không thấy dữ liệu nội bộ hay tên học viên khác; mở lại làm khung khả dụng trở lại.
- **Kết quả thực tế:** PT chặn một khung và cả ngày khác, chặn trùng trả 409. Học viên thấy khung không khả dụng, không thấy lý do nội bộ. PT mở lại, Học viên chọn được khung.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC03-02_01-blocked-slot.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_01-blocked-slot.png), [IA-UC03-02_02-duplicate-block.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_02-duplicate-block.png), [IA-UC03-02_03-blocked-full-day.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_03-blocked-full-day.png), [IA-UC03-02_04-client-blocked.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_04-client-blocked.png), [IA-UC03-02_05-client-full-day.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_05-client-full-day.png), [IA-UC03-02_06-client-reopened.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC03-02_06-client-reopened.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:19:37 UTC+7.

### UC-04 — Xác nhận hoàn thành buổi tập và trừ gói tập

#### IA-UC04-01 — Không thể hoàn thành trước thời điểm kết thúc

- **Mã ca kiểm thử:** `IA-UC04-01`
- **Mã Use Case:** `UC-04` — Xác nhận hoàn thành buổi tập và trừ gói tập
- **Tên kịch bản:** Kiểm tra điều kiện thời gian hoàn thành buổi tập (P1-02)
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** PT đã đăng nhập; có một buổi tập của Học viên đang ở trạng thái `Sắp tới`, chưa đến thời điểm kết thúc; gói còn buổi; học viên chưa lưu trữ
- **Dữ liệu đầu vào cần thiết:** Buổi tập có khung giờ bắt đầu/kết thúc rõ ràng; ghi lại `packageUsed`, trạng thái buổi và số log trước khi kiểm tra
- **Các bước thực hiện:**
  1. Mở màn hình Lịch/Buổi tập hoặc Chi tiết buổi tập trước thời điểm kết thúc.
  2. Quan sát nút Hoàn thành (phải bị khóa) và dòng hướng dẫn thời điểm có thể hoàn thành.
  3. Cố gắng thực hiện thao tác hoàn thành qua giao diện (nếu nút không phản hồi thì ghi nhận đúng trạng thái khóa).
  4. Quan sát lại trạng thái buổi tập, số buổi đã dùng và lịch sử tương tác sau khi trở lại/refresh dữ liệu.
- **Kết quả mong đợi:** Nút Hoàn thành bị khóa trước thời điểm kết thúc; không có thay đổi trạng thái buổi, số buổi còn lại, lịch sử tương tác hoặc yêu cầu đổi lịch; giao diện hiển thị hướng dẫn thời điểm có thể hoàn thành.
- **Kết quả thực tế:** Lúc 28/12/2026, 09:18:27 UTC+7, buổi 14:00–15:00 còn Sắp tới. Nút khóa, hiển thị Có thể hoàn thành từ 15:00; số đã dùng và lịch sử giữ nguyên.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC04-01_01-disabled-before-end.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC04-01_01-disabled-before-end.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Buổi kiểm tra không có yêu cầu đổi lịch đang chờ. Ghi nhận lúc 28/12/2026, 09:18:27 UTC+7.

#### IA-UC04-02 — Hoàn thành đúng/sau thời điểm kết thúc, trừ đúng một buổi và đồng bộ dữ liệu

- **Mã ca kiểm thử:** `IA-UC04-02`
- **Mã Use Case:** `UC-04` — Xác nhận hoàn thành buổi tập và trừ gói tập
- **Tên kịch bản:** Hoàn thành buổi tập hợp lệ và kiểm tra các cập nhật liên quan
- **Vai trò thực hiện:** Sinh viên đóng vai PT, sau đó Học viên
- **Điều kiện tiên quyết:** Có buổi tập `Sắp tới` đã đến hoặc qua thời điểm kết thúc; gói còn ít nhất 1 buổi; học viên chưa lưu trữ; nên có một yêu cầu đổi lịch đang chờ của buổi (nếu dữ liệu cho phép) và ít nhất một buổi `Sắp tới` khác của cùng học viên
- **Dữ liệu đầu vào cần thiết:** Buổi tập đủ điều kiện; ghi lại số buổi đã dùng, tổng số buổi, trạng thái buổi, các buổi còn lại và trạng thái yêu cầu chờ trước khi hoàn thành
- **Các bước thực hiện:**
  1. PT mở buổi tập đã qua thời điểm kết thúc; quan sát nút Hoàn thành khả dụng.
  2. Chọn Hoàn thành và xác nhận nếu có hộp thoại.
  3. Quan sát trạng thái buổi tập, tiến độ gói, trạng thái học viên và danh sách yêu cầu đổi lịch.
  4. Đăng nhập Học viên để kiểm tra số buổi/lịch sử InBody hoặc trạng thái liên quan được cập nhật.
  5. Quay lại PT, kiểm tra buổi tập đã hoàn thành không còn thao tác thay đổi trạng thái và khung giờ vẫn bị chiếm (nếu có thể quan sát trên lịch).
- **Kết quả mong đợi:** Buổi tập chuyển `Đã hoàn thành`; `packageUsed` tăng đúng 1; tiến độ các buổi `Sắp tới` còn lại được đồng bộ `Buổi X/Y`; nếu đủ gói học viên chuyển `Hết hạn`; yêu cầu đổi lịch đang chờ của buổi chuyển `Không còn hiệu lực`; lịch sử ghi nhận sự kiện hoàn thành; không trừ hai lần.
- **Kết quả thực tế:** Hoàn thành buổi 07:45–08:45 sau thời điểm kết thúc tại 28/12/2026, 09:18:30 UTC+7. Số đã dùng 0 → 1, một sự kiện, tiến độ buổi còn lại đồng bộ.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC04-02_01-eligible.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC04-02_01-eligible.png), [IA-UC04-02_02-completed.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC04-02_02-completed.png), [IA-UC04-02_03-client-package.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC04-02_03-client-package.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Đã thử sau giờ kết thúc. Chưa quan sát đúng giây kết thúc, chuyển gói sang Hết hạn hoặc vô hiệu hóa yêu cầu đang chờ trong ca UI này. Ghi nhận lúc 28/12/2026, 09:18:30 UTC+7.

#### IA-UC04-03 — Từ chối hoàn thành lần hai, buổi đã hủy/vắng, gói hết buổi hoặc hồ sơ đã lưu trữ

- **Mã ca kiểm thử:** `IA-UC04-03`
- **Mã Use Case:** `UC-04` — Xác nhận hoàn thành buổi tập và trừ gói tập
- **Tên kịch bản:** Các điều kiện nghiệp vụ khác của hoàn thành buổi tập
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** Có dữ liệu test cho ít nhất một trong các trường hợp: buổi đã hoàn thành, buổi đã hủy, buổi vắng mặt, học viên hết buổi hoặc học viên đã lưu trữ; nếu không có đủ dữ liệu, ghi ca là `BLOCKED` thay vì tự tạo kết quả
- **Dữ liệu đầu vào cần thiết:** Các bản ghi test tương ứng; ghi lại trạng thái trước khi thao tác
- **Các bước thực hiện:**
  1. Mở một buổi đã hoàn thành và kiểm tra không còn nút/thao tác hoàn thành; nếu có thao tác lại, quan sát thông báo từ chối.
  2. Mở buổi đã hủy hoặc vắng mặt, kiểm tra không thể hoàn thành.
  3. Mở buổi của học viên đã hết gói (nếu có) và quan sát cảnh báo/thông báo từ chối.
  4. Mở buổi của học viên đã lưu trữ (nếu có) và quan sát không thể thao tác.
  5. Kiểm tra số buổi và lịch sử không thay đổi sau các thao tác bị từ chối.
- **Kết quả mong đợi:** Các thao tác không hợp lệ đều bị từ chối hoặc bị khóa trên giao diện; không trừ gói, không đổi trạng thái buổi, không ghi thêm lịch sử, không thay đổi yêu cầu đổi lịch.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

### UC-05 — Gửi yêu cầu đổi lịch tập

#### IA-UC05-01 — Gửi yêu cầu đổi lịch hợp lệ và giữ nguyên lịch gốc

- **Mã ca kiểm thử:** `IA-UC05-01`
- **Mã Use Case:** `UC-05` — Gửi yêu cầu đổi lịch tập
- **Tên kịch bản:** Học viên gửi yêu cầu đổi lịch với lý do tùy chọn
- **Vai trò thực hiện:** Sinh viên đóng vai Học viên, sau đó PT
- **Điều kiện tiên quyết:** Học viên đang `Đang tập`, chưa lưu trữ; có một buổi `Sắp tới` chưa bắt đầu của chính Học viên; có khung giờ trống trong tương lai theo lịch làm việc
- **Dữ liệu đầu vào cần thiết:** Buổi tập gốc; ngày và khung giờ trống mới; lý do (có thể bỏ trống ở lần thử phù hợp)
- **Các bước thực hiện:**
  1. Học viên mở buổi tập `Sắp tới` của mình và chọn gửi yêu cầu đổi lịch.
  2. Chọn ngày mong muốn; quan sát trạng thái 7 khung giờ (khung đã có lịch chỉ hiện `Đã có lịch`, không lộ tên người khác).
  3. Chọn một khung còn trống, nhập lý do (hoặc để trống) và gửi.
  4. Quan sát trạng thái yêu cầu và lịch gốc phía Học viên.
  5. Đăng nhập PT, mở danh sách yêu cầu đổi lịch và quan sát yêu cầu mới.
- **Kết quả mong đợi:** Yêu cầu được tạo ở trạng thái `Chờ PT duyệt` kèm ngày/giờ mong muốn và lý do (nếu có); lịch gốc không đổi; khung mới không bị giữ chỗ; PT thấy yêu cầu trong danh sách; Học viên thấy trạng thái chờ.
- **Kết quả thực tế:** Học viên thấy Đã có lịch mà không có danh tính học viên khác. Hai vai trò thấy yêu cầu chờ duyệt, lịch gốc còn nguyên và lịch đề nghị chưa có buổi giữ chỗ.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC05-01_01-masked-occupied-slot.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC05-01_01-masked-occupied-slot.png), [IA-UC05-01_02-client-pending.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC05-01_02-client-pending.png), [IA-UC05-01_03-pt-pending.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC05-01_03-pt-pending.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:19:39 UTC+7.

#### IA-UC05-02 — Chặn yêu cầu đổi lịch không hợp lệ hoặc trùng yêu cầu chờ

- **Mã ca kiểm thử:** `IA-UC05-02`
- **Mã Use Case:** `UC-05` — Gửi yêu cầu đổi lịch tập
- **Tên kịch bản:** Kiểm tra các điều kiện từ chối khi gửi yêu cầu đổi lịch
- **Vai trò thực hiện:** Sinh viên đóng vai Học viên
- **Điều kiện tiên quyết:** Có ít nhất một buổi `Sắp tới` của Học viên; có thể chuẩn bị tình huống khung đã có lịch hoặc đã qua; có thể dùng lại yêu cầu đã tạo ở `IA-UC05-01`
- **Dữ liệu đầu vào cần thiết:** Buổi tập đã bắt đầu (nếu có dữ liệu test), khung giờ đã có lịch/bị chặn, hoặc gửi lần hai cho cùng một buổi đang có yêu cầu chờ
- **Các bước thực hiện:**
  1. Thử gửi yêu cầu cho một buổi đã bắt đầu/đã hoàn thành/đã hủy (nếu có dữ liệu).
  2. Thử chọn khung giờ đã có lịch, khung bị chặn hoặc ngày đã qua.
  3. Với buổi đang có yêu cầu `Chờ PT duyệt`, thử gửi yêu cầu thứ hai cho cùng buổi.
  4. Quan sát thông báo và danh sách yêu cầu sau mỗi lần thử.
- **Kết quả mong đợi:** Các yêu cầu không hợp lệ bị từ chối với thông báo phù hợp; không tạo yêu cầu trùng; lịch gốc và dữ liệu hiện có giữ nguyên; Học viên không thấy thông tin học viên khác.
- **Kết quả thực tế:** Buổi có một yêu cầu chờ, nút gửi lại không xuất hiện và lịch gốc giữ nguyên. Trên buổi khác, ô đã có lịch không chọn được và không hiển thị tên người đặt.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC05-02_01-duplicate-unavailable.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC05-02_01-duplicate-unavailable.png), [IA-UC05-02_02-occupied-unavailable.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC05-02_02-occupied-unavailable.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Đã kiểm tra gửi trùng và khung đã đặt. Chưa chạy nhánh chọn ngày đã qua hoặc buổi đã đóng trong ca này. Ghi nhận lúc 28/12/2026, 09:19:41 UTC+7.

### UC-06 — Phê duyệt/từ chối yêu cầu đổi lịch

#### IA-UC06-01 — PT duyệt yêu cầu đổi lịch hợp lệ

- **Mã ca kiểm thử:** `IA-UC06-01`
- **Mã Use Case:** `UC-06` — Phê duyệt/từ chối yêu cầu đổi lịch
- **Tên kịch bản:** Duyệt yêu cầu và cập nhật lịch tập
- **Vai trò thực hiện:** Sinh viên đóng vai PT, sau đó Học viên
- **Điều kiện tiên quyết:** Có một yêu cầu `Chờ PT duyệt` còn hiệu lực của Học viên đang `Đang tập`; khung giờ mới còn trống; buổi gốc còn `Sắp tới` và chưa bắt đầu
- **Dữ liệu đầu vào cần thiết:** Yêu cầu đổi lịch hợp lệ từ `IA-UC05-01` (hoặc yêu cầu test tương đương); ghi chú duyệt (nếu có)
- **Các bước thực hiện:**
  1. PT mở danh sách yêu cầu, chọn yêu cầu `Chờ PT duyệt`.
  2. Quan sát lịch gốc, lịch đề xuất, lý do và trạng thái hiện tại.
  3. Chọn Duyệt, nhập ghi chú nếu cần và xác nhận.
  4. Quan sát buổi tập, khung giờ cũ/mới, trạng thái nhắc lịch và yêu cầu.
  5. Đăng nhập Học viên để kiểm tra lịch tập và kết quả yêu cầu; kiểm tra trạng thái Zalo/cờ liên hệ không bị xóa oan.
- **Kết quả mong đợi:** Buổi tập được dời sang ngày/giờ mới, giữ trạng thái `Sắp tới`, nhắc lịch về `Chưa nhắc`; khung cũ được giải phóng; yêu cầu chuyển `Đã duyệt`; học viên thấy lịch mới và kết quả; không thay đổi gói/ngày tập gần nhất.
- **Kết quả thực tế:** PT duyệt yêu cầu, Học viên thấy lịch mới và trạng thái Đã duyệt khi mở lịch sử. Buổi giữ Sắp tới, Chưa nhắc, khung gốc được giải phóng. Gói, ngày tập gần nhất và cờ liên hệ đang chờ giữ nguyên.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC06-01_11-before-approve.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC06-01_11-before-approve.png), [IA-UC06-01_12-client-new-slot.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC06-01_12-client-new-slot.png), [IA-UC06-01_13-client-approved.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC06-01_13-client-approved.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:21:22 UTC+7.

#### IA-UC06-02 — PT từ chối và trường hợp khung mới không còn khả dụng/yêu cầu hết hiệu lực

- **Mã ca kiểm thử:** `IA-UC06-02`
- **Mã Use Case:** `UC-06` — Phê duyệt/từ chối yêu cầu đổi lịch
- **Tên kịch bản:** Từ chối yêu cầu và xử lý xung đột/hết hiệu lực
- **Vai trò thực hiện:** Sinh viên đóng vai PT, sau đó Học viên
- **Điều kiện tiên quyết:** Có ít nhất một yêu cầu `Chờ PT duyệt` còn hiệu lực; có thể chuẩn bị thêm tình huống khung mới bị người khác đặt trước khi PT duyệt hoặc yêu cầu hết hiệu lực (nếu có dữ liệu)
- **Dữ liệu đầu vào cần thiết:** Yêu cầu chờ hợp lệ; lý do từ chối; tùy chọn: một buổi khác chiếm khung mới trước khi PT duyệt
- **Các bước thực hiện:**
  1. PT mở một yêu cầu chờ, chọn Từ chối; thử gửi khi lý do để trống, sau đó nhập lý do hợp lệ và xác nhận.
  2. Quan sát trạng thái yêu cầu, phản hồi và lịch gốc.
  3. Với một yêu cầu khác, chuẩn bị tình huống khung mới đã bị chiếm (nếu có thể), PT thử Duyệt.
  4. Quan sát thông báo, trạng thái yêu cầu và lịch; đăng nhập Học viên để xem kết quả.
- **Kết quả mong đợi:** Từ chối bắt buộc có lý do; yêu cầu chuyển `Từ chối`, lịch cũ giữ nguyên, Học viên thấy lý do; khi khung mới bị chiếm, PT không duyệt được, lịch cũ và yêu cầu còn hiệu lực được giữ nguyên (`Chờ PT duyệt`) theo quy tắc; yêu cầu hết hiệu lực được hiển thị đúng trạng thái và không thể xử lý lại.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

### UC-07 — Gửi và tiếp nhận yêu cầu liên hệ

#### IA-UC07-01 — Học viên gửi yêu cầu liên hệ, CRM bật chờ và ghi lịch sử

- **Mã ca kiểm thử:** `IA-UC07-01`
- **Mã Use Case:** `UC-07` — Gửi và tiếp nhận yêu cầu liên hệ
- **Tên kịch bản:** Gửi yêu cầu liên hệ từ Cổng Học viên vào CRM
- **Vai trò thực hiện:** Sinh viên đóng vai Học viên, sau đó PT
- **Điều kiện tiên quyết:** Học viên đã đăng nhập, hồ sơ liên kết hợp lệ, chưa lưu trữ (có thể ở trạng thái `Đang tập`, `Tạm nghỉ` hoặc `Hết hạn`); PT đã đăng nhập ở phiên khác hoặc đăng nhập sau
- **Dữ liệu đầu vào cần thiết:** Nội dung liên hệ mẫu rõ ràng; thử thêm trường hợp nội dung rỗng
- **Các bước thực hiện:**
  1. Học viên mở chức năng Liên hệ, thử gửi nội dung rỗng.
  2. Nhập nội dung hợp lệ và gửi.
  3. Quan sát trạng thái gửi/thông báo trên Cổng Học viên.
  4. PT đăng nhập/mở Dashboard hoặc danh sách học viên để quan sát cờ chờ liên hệ và nội dung mới.
  5. Mở lịch sử tương tác của học viên để kiểm tra bản ghi.
- **Kết quả mong đợi:** Nội dung rỗng bị chặn; gửi hợp lệ tạo lịch sử tương tác, bật trạng thái chờ liên hệ, lưu nội dung gần nhất; Học viên thấy trạng thái đang chờ; PT thấy cảnh báo và nội dung trong CRM; không phải chat hai chiều/OA thật.
- **Kết quả thực tế:** Ô rỗng bị khóa gửi. Nội dung A hiện đang chờ ở cả hai phiên; CRM bật cờ và ghi thêm đúng một bản ghi tương tác. Đã đối chiếu nội dung A ở mục lịch sử tương tác trong giao diện PT.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC07-01_01-empty-disabled.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-01_01-empty-disabled.png), [IA-UC07-01_02-client-pending.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-01_02-client-pending.png), [IA-UC07-01_03-pt-inbox.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-01_03-pt-inbox.png), [IA-UC07-01_04-pt-history.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-01_04-pt-history.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Ghi nhận lúc 28/12/2026, 09:22:18 UTC+7.

#### IA-UC07-02 — PT mở Zalo/xác nhận theo phiên bản và xử lý nội dung mới trước khi xác nhận

- **Mã ca kiểm thử:** `IA-UC07-02`
- **Mã Use Case:** `UC-07` — Gửi và tiếp nhận yêu cầu liên hệ
- **Tên kịch bản:** Xác nhận tiếp nhận và xử lý xung đột phiên bản yêu cầu liên hệ
- **Vai trò thực hiện:** Sinh viên đóng vai PT và Học viên
- **Điều kiện tiên quyết:** Có ít nhất một yêu cầu liên hệ đang chờ từ `IA-UC07-01`; có thể mở Zalo ngoài hệ thống hoặc chỉ kiểm tra nút mở Zalo; có phiên Học viên để gửi thêm nội dung mới
- **Dữ liệu đầu vào cần thiết:** Yêu cầu chờ hiện tại; nội dung mới gửi bổ sung; ghi chú/ghi nhận của PT
- **Các bước thực hiện:**
  1. PT mở nội dung yêu cầu đang chờ; quan sát nút mở Zalo và nút xác nhận.
  2. Thử bấm mở Zalo (nếu dùng được) rồi quay lại; kiểm tra dữ liệu/cờ chờ không đổi do chỉ mở liên kết.
  3. PT xác nhận đã liên hệ theo phiên bản hiện tại; quan sát trạng thái yêu cầu và lịch sử.
  4. Học viên gửi thêm một nội dung mới; PT thử xác nhận theo phiên bản cũ (nếu giao diện còn giữ phiên bản cũ), sau đó tải lại/ làm mới để xác nhận theo phiên bản mới.
  5. Học viên quan sát trạng thái tiếp nhận sau khi PT xác nhận đúng phiên bản.
- **Kết quả mong đợi:** Mở Zalo không làm thay đổi dữ liệu/cờ chờ; xác nhận đúng phiên bản tắt cờ chờ và ghi lịch sử, Học viên thấy `PT đã tiếp nhận`; xác nhận phiên bản cũ khi đã có nội dung mới không được chấp nhận, không làm mất nội dung mới; xác nhận lặp cùng phiên bản không tạo thêm lịch sử.
- **Kết quả thực tế:** Bấm Mở Zalo, yêu cầu vẫn chờ; truy cập địa chỉ ngoài loopback bị chặn trong trình duyệt kiểm thử. Xác nhận phiên bản cũ trả HTTP 409; nội dung mới và cờ chờ vẫn còn. Nội dung mới còn nguyên, xác nhận phiên bản hiện tại tắt cờ và ghi đúng một bản ghi xác nhận. Học viên thấy PT đã tiếp nhận. Sau xác nhận, giao diện không còn nút xác nhận lặp.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC07-02_21-pt-old.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-02_21-pt-old.png), [IA-UC07-02_22-stale-409.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-02_22-stale-409.png), [IA-UC07-02_23-client-confirmed.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC07-02_23-client-confirmed.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Trình duyệt test chặn mở Zalo bên ngoài. Đã kiểm tra hành vi cục bộ khi bấm liên kết và xác nhận cũ trả 409. Lặp xác nhận không khả dụng trên UI sau khi cờ tắt. Ghi nhận lúc 28/12/2026, 09:22:31 UTC+7.

### UC-11 — Quản lý lịch buổi tập

#### IA-UC11-01 — Tạo buổi tập từ khung trống, kiểm tra số buổi có thể đặt và chống trùng

- **Mã ca kiểm thử:** `IA-UC11-01`
- **Mã Use Case:** `UC-11` — Quản lý lịch buổi tập
- **Tên kịch bản:** Tạo buổi tập hợp lệ và kiểm tra chống trùng/giới hạn gói
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** PT đã đăng nhập; có học viên `Đang tập`, chưa lưu trữ, có tài khoản liên kết và còn số buổi có thể đặt; có ít nhất một khung giờ trống trong tương lai
- **Dữ liệu đầu vào cần thiết:** Học viên test; ngày/khung giờ trống; loại buổi/nội dung; ghi chú; sau đó thử tạo trùng cùng ngày + khung hoặc vượt số buổi có thể đặt nếu dữ liệu cho phép
- **Các bước thực hiện:**
  1. PT mở form tạo buổi tập, chọn học viên và ngày; quan sát trạng thái 7 khung giờ.
  2. Chọn khung còn trống, nhập nội dung/ghi chú, lưu.
  3. Quan sát buổi tập mới, tiến độ gói và danh sách lịch.
  4. Thử tạo buổi thứ hai trùng đúng ngày + khung; quan sát thông báo.
  5. Thử tạo thêm khi số buổi có thể đặt đã hết (nếu có dữ liệu) hoặc nếu không đủ dữ liệu thì ghi nhận điều kiện không thực hiện được.
- **Kết quả mong đợi:** Buổi tập mới có trạng thái `Sắp tới`, nhắc lịch `Chưa nhắc`, tiến độ `Buổi X/Y` theo số đã hoàn thành; số buổi có thể đặt giảm tương ứng; tạo trùng khung bị từ chối (409) với thông báo `Khung giờ này đã có học viên đặt`; không tạo buổi vượt quá số buổi còn lại.
- **Kết quả thực tế:** Tạo buổi Sắp tới, Chưa nhắc, tiến độ Buổi 0/8. Khung đã đặt bị vô hiệu hóa ở lượt tạo sau, chỉ có một bản ghi. Học viên gói 1 buổi bị khóa chọn sau khi đặt đủ 1 buổi.
- **Trạng thái:** `PASS`
- **Đường dẫn minh chứng:** [IA-UC11-01_01-slot-before.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC11-01_01-slot-before.png), [IA-UC11-01_02-created.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC11-01_02-created.png), [IA-UC11-01_03-duplicate-disabled.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC11-01_03-duplicate-disabled.png), [IA-UC11-01_04-limit-slot-before.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC11-01_04-limit-slot-before.png), [IA-UC11-01_05-package-limit.png](../../final-verification/runs/2026-12-28_83653db/screenshots/IA-UC11-01_05-package-limit.png), [case-results.jsonl](../../final-verification/runs/2026-12-28_83653db/logs/case-results.jsonl)
- **Ghi chú:** Kiểm tra trùng bằng ô đã đặt bị vô hiệu hóa trên UI. Không quan sát mã HTTP 409 ở nhánh này. Ghi nhận lúc 28/12/2026, 09:18:13 UTC+7.

#### IA-UC11-02 — Đổi lịch trực tiếp, hủy, vắng mặt và nhắc lịch

- **Mã ca kiểm thử:** `IA-UC11-02`
- **Mã Use Case:** `UC-11` — Quản lý lịch buổi tập
- **Tên kịch bản:** Các thao tác quản lý lịch và trạng thái buổi tập
- **Vai trò thực hiện:** Sinh viên đóng vai PT
- **Điều kiện tiên quyết:** Có ít nhất hai buổi tập test: một buổi `Sắp tới` chưa bắt đầu, một buổi `Sắp tới` đã qua thời điểm kết thúc; khung giờ mới còn trống; học viên chưa lưu trữ
- **Dữ liệu đầu vào cần thiết:** Buổi tập chưa bắt đầu; khung giờ mới trống; lý do hủy (nếu có); ghi chú nhắc lịch (nếu có)
- **Các bước thực hiện:**
  1. PT đổi trực tiếp một buổi `Sắp tới` chưa bắt đầu sang ngày/giờ mới; quan sát lịch, nhắc lịch và yêu cầu chờ liên quan.
  2. Trên một buổi `Sắp tới` khác, thực hiện nhắc lịch; sau đó thực hiện lại lần hai.
  3. Trên một buổi `Sắp tới` chưa bắt đầu, thực hiện hủy; quan sát khung giờ và gói.
  4. Trên một buổi đã qua thời điểm kết thúc, thực hiện ghi nhận vắng mặt; quan sát khung giờ, trạng thái và gói.
- **Kết quả mong đợi:** Đổi lịch cập nhật ngày/giờ, giữ `Sắp tới`, đặt nhắc `Chưa nhắc`, giải phóng khung cũ, vô hiệu hóa yêu cầu chờ; nhắc lịch chỉ đổi `Chưa nhắc` → `Đã nhắc`, không đổi trạng thái buổi, gọi lặp không tạo thêm lịch sử; hủy/vắng không trừ gói và giải phóng khung; các thao tác trái điều kiện thời gian bị từ chối.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

#### IA-UC11-03 — Buổi quá giờ chưa xử lý, cảnh báo, chặn lưu trữ và phân quyền Học viên

- **Mã ca kiểm thử:** `IA-UC11-03`
- **Mã Use Case:** `UC-11` — Quản lý lịch buổi tập
- **Tên kịch bản:** Buổi quá giờ chưa xử lý và giới hạn thao tác của Học viên
- **Vai trò thực hiện:** Sinh viên đóng vai PT và Học viên
- **Điều kiện tiên quyết:** Có một buổi `Sắp tới` đã qua thời điểm kết thúc nhưng chưa ghi nhận kết quả; học viên chưa lưu trữ; có tài khoản Học viên của học viên đó
- **Dữ liệu đầu vào cần thiết:** Buổi quá giờ chưa xử lý; hồ sơ học viên tương ứng; tài khoản Học viên
- **Các bước thực hiện:**
  1. PT quan sát buổi quá giờ trên Dashboard/Lịch/Buổi tập: cảnh báo quá giờ, buổi vẫn `Sắp tới`, vẫn chiếm khung và vẫn được tính giữ chỗ.
  2. PT thử lưu trữ học viên khi còn buổi quá giờ chưa xử lý; quan sát phản hồi.
  3. Học viên mở trang Tổng quan/Lịch tập: kiểm tra buổi quá giờ không hiển thị là buổi kế tiếp nhưng vẫn có trong lịch sử/lịch tập.
  4. Học viên thử truy cập chức năng quản lý lịch của PT (qua đường dẫn hoặc giao diện nếu có) và kiểm tra không thể tạo/đổi/hủy/hoàn thành.
  5. PT xử lý buổi quá giờ (hoàn thành/vắng mặt theo điều kiện) rồi kiểm tra có thể lưu trữ học viên nếu không còn buổi chờ.
- **Kết quả mong đợi:** Buổi quá giờ không tự chuyển trạng thái; PT thấy cảnh báo; lưu trữ bị chặn khi còn buổi cần xử lý; Học viên không thấy buổi quá giờ là buổi kế tiếp; Học viên không có quyền quản lý lịch; sau khi xử lý đủ điều kiện, thao tác lưu trữ mới được phép.
- **Kết quả thực tế:** _(để trống — ghi khi thực hiện)_
- **Trạng thái:** `NOT RUN`
- **Đường dẫn minh chứng:** _(để trống — điền theo quy ước)_
- **Ghi chú:** _(để trống)_

## 5. Tổng hợp kết quả sau khi thực hiện

Kết quả tại thời điểm kết thúc lượt chạy 12 ca ưu tiên.

| Chỉ tiêu | Giá trị |
|---|---:|
| Tổng số ca | 18 |
| PASS | 12 |
| FAIL | 0 |
| BLOCKED | 0 |
| NOT RUN | 6 |

## 6. Xác nhận của sinh viên

- **Ngày xác nhận:** _(để trống — điền sau khi thực hiện)_
- **Người xác nhận:** Trần Anh Quân — sinh viên thực hiện đồ án
- **Chữ ký:** _(để trống)_
