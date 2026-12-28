# Đặc tả chi tiết 8 Use Case chính — PT Manager CRM

> **Trạng thái:** Bản đề xuất sau đối chiếu mã nguồn tại Code Freeze (`f1e84bd`, sau Phase 6B và UAT), trình stakeholder xem xét/phê duyệt. Đã cập nhật quy tắc hoàn thành buổi tập ngày 26/12/2026: PT chỉ được xác nhận khi thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc dự kiến (UTC+7).
> **Phạm vi:** 8 Use Case chính, giữ nguyên mã, tên và thứ tự: UC-01, UC-02, UC-03, UC-04, UC-05, UC-06, UC-07, UC-11. Bốn Use Case hỗ trợ (UC-08, UC-09, UC-10, UC-12) không nằm trong phạm vi bản đặc tả chi tiết này.  
> **Ghi chú nguồn:** Đối chiếu theo file `usecase_da_chinh_sua.docx` mới nhất hiện có (bản rút gọn 8 UC chính); file tên `usecase_da_chinh_sua(4).docx` không tìm thấy trên máy tại thời điểm thực hiện. Chi tiết sai lệch và bằng chứng mã nguồn nằm trong `docs/final/usecase-review.md`.  
> **Chưa vẽ UML** trong bước này.

---

## Quy ước thuật ngữ và quy tắc nghiệp vụ dùng chung

### 1. Thời gian và ngày nghiệp vụ

- Mọi ngày giờ nghiệp vụ dùng múi giờ Việt Nam (UTC+7).
- Các nhãn tương đối `Hôm nay`, `Ngày mai` được quy đổi ngay tại thời điểm thao tác thành ngày tuyệt đối; hệ thống lưu ngày tuyệt đối, không lưu nhãn tương đối làm nguồn nghiệp vụ.
- Một khung giờ chuẩn có thời điểm bắt đầu và kết thúc xác định trên ngày tập; mọi kiểm tra "đã qua", "chưa bắt đầu", "đã kết thúc" đều so với thời điểm hiện tại theo giờ Việt Nam.

### 2. Bảy khung giờ chuẩn

`06:30 - 07:30`, `07:45 - 08:45`, `09:00 - 10:00`, `14:00 - 15:00`, `16:00 - 17:00`, `18:00 - 19:00`, `19:30 - 20:30`.

Mỗi buổi tập phải thuộc đúng một trong bảy khung giờ trên. Ngày/khung không thuộc danh mục chuẩn bị từ chối.

### 3. Lịch làm việc và quy tắc khả dụng khung giờ dùng chung

- Lịch làm việc gồm đúng 7 ngày trong tuần T2 → CN, mỗi ngày xuất hiện đúng một lần; mỗi ngày làm việc có các khung giờ được bật là tập con của 7 khung chuẩn (không trùng). Mặc định T2–T7 làm việc đủ 7 khung, CN nghỉ.
- Mỗi ngày và khung giờ chỉ có tối đa **một** buổi tập chiếm khung. Buổi `Sắp tới` và `Đã hoàn thành` vẫn chiếm khung giờ; chỉ buổi `Đã hủy` hoặc `Vắng mặt` không chiếm khung.
- Thứ tự xác định trạng thái một khung giờ: (1) đã qua thời điểm bắt đầu → `Thời gian đã qua`; (2) ngày PT nghỉ hoặc chưa cấu hình ngày đó → `PT nghỉ ngày này`; (3) ngoài khung giờ làm việc → `Ngoài giờ làm việc`; (4) PT chặn cả ngày hoặc đúng khung → lý do chặn; (5) đã có buổi chiếm khung (`Sắp tới` hoặc `Đã hoàn thành`) → `Đã có lịch`; (6) còn trống.
- Học viên chỉ được thấy trạng thái an toàn (`Thời gian đã qua`, `PT nghỉ ngày này`, `Ngoài giờ làm việc`, `PT đã chặn giờ`, `Đã có lịch`), không thấy tên/ID học viên khác, ID bản ghi chặn hoặc lý do chặn nội bộ của PT.
- Quy tắc khả dụng này được dùng thống nhất cho mọi thao tác xem khung, tạo buổi, đổi lịch trực tiếp, gửi yêu cầu đổi lịch và duyệt yêu cầu đổi lịch.

### 4. Gói tập và số buổi có thể đặt

- Mỗi học viên có tổng số buổi (`packageTotal`), số buổi đã dùng (`packageUsed`), với `packageTotal >= 1` và `0 <= packageUsed <= packageTotal`.
- Số buổi còn lại = `packageTotal - packageUsed`.
- Số buổi đang giữ chỗ = toàn bộ buổi tập của học viên đang ở trạng thái `Sắp tới` (bao gồm cả buổi đã quá thời điểm kết thúc nhưng chưa được ghi nhận kết quả).
- Số buổi có thể đặt = số buổi còn lại − số buổi đang giữ chỗ. Chỉ được tạo buổi mới/đặt lịch khi số buổi có thể đặt **lớn hơn 0**.
- Hoàn thành buổi tập tăng `packageUsed` đúng 1; hủy hoặc ghi nhận vắng mặt không trừ gói; gia hạn cộng thêm vào `packageTotal` (lũy kế), không thay đổi `packageUsed`; tổng số buổi không bao giờ nhỏ hơn số đã dùng.

### 5. Trạng thái buổi tập, trạng thái nhắc lịch và ngày tập gần nhất

- **Trạng thái buổi tập:** `Sắp tới`, `Đã hoàn thành`, `Đã hủy`, `Vắng mặt`.
- **Trạng thái nhắc lịch:** `Chưa nhắc`, `Đã nhắc`. Đây là thuộc tính độc lập với trạng thái buổi tập; xác nhận đã nhắc lịch không làm thay đổi trạng thái buổi tập.
- Giá trị cũ `Cần nhắc lịch` chỉ được đọc tương thích với dữ liệu cũ, không ghi mới.
- Đổi lịch trực tiếp hoặc duyệt yêu cầu đổi lịch đặt lại trạng thái nhắc lịch về `Chưa nhắc`.
- **Ngày tập gần nhất** của học viên là ngày của buổi tập `Đã hoàn thành` muộn nhất; hoàn thành muộn một buổi cũ không làm lùi ngày này. Nếu học viên chưa từng hoàn thành buổi nào, số ngày chưa tập được tính từ ngày tạo hồ sơ; không tính theo ngày ghi chú hoặc ngày liên hệ gần nhất.
- **Cảnh báo học viên lâu ngày chưa tập:** chỉ tính học viên chưa lưu trữ, đang ở trạng thái `Đang tập` và có số ngày chưa tập theo quy tắc trên đạt ngưỡng 7 ngày trở lên. Ngưỡng 7 ngày là quy tắc nghiệp vụ được lựa chọn trong phạm vi MVP, không phải tiêu chuẩn chung của ngành; không dùng `lastInteractionAt` và không nhầm với nghiệp vụ `Vắng mặt` của một buổi tập.
- **Buổi quá giờ chưa xử lý:** buổi `Sắp tới` đã quá thời điểm kết thúc nhưng PT chưa ghi nhận kết quả vẫn giữ trạng thái `Sắp tới`, không tự động chuyển `Vắng mặt`, vẫn chiếm khung và vẫn tính vào số buổi đang giữ chỗ; giao diện hiển thị cảnh báo quá giờ chưa ghi nhận kết quả; buổi vẫn nằm trong lịch sử/lịch tập nhưng không được hiển thị là buổi tập kế tiếp trên trang tổng quan của học viên.

### 6. Yêu cầu đổi lịch và điều kiện vô hiệu hóa

- Trạng thái yêu cầu đổi lịch: `Chờ PT duyệt` (PENDING), `Đã duyệt` (APPROVED), `Từ chối` (REJECTED), `Không còn hiệu lực` (INVALIDATED).
- Mỗi buổi tập chỉ được có tối đa một yêu cầu `Chờ PT duyệt`. Gửi yêu cầu không thay đổi lịch gốc và không giữ chỗ khung giờ mới.
- Khi gửi yêu cầu, hệ thống lưu ảnh chụp (snapshot) ngày/giờ buổi gốc tại thời điểm gửi, ngày/giờ mong muốn, lý do (tùy chọn) và trạng thái `Chờ PT duyệt`.
- Yêu cầu `Chờ PT duyệt` được chuyển sang `Không còn hiệu lực` (lưu thời điểm và lý do, không xóa) khi thuộc một trong các trường hợp:
  1. Học viên bị lưu trữ hoặc không còn tồn tại;
  2. Buổi tập gốc không còn tồn tại, không còn thuộc học viên hoặc không còn ở trạng thái `Sắp tới`;
  3. Ngày hoặc giờ hiện tại của buổi gốc khác với snapshot tại thời điểm gửi yêu cầu;
  4. Thời điểm hiện tại đã đến hoặc qua thời điểm bắt đầu buổi gốc;
  5. Ngày/giờ mong muốn không hợp lệ hoặc đã qua thời điểm bắt đầu.
- Việc kiểm tra hiệu lực được thực hiện khi xem danh sách, khi PT duyệt/từ chối và ở các màn hình tổng hợp liên quan. Yêu cầu `Không còn hiệu lực` không tính vào số yêu cầu đang chờ và không thể duyệt/từ chối.

### 7. Tài khoản, mật khẩu và quyền truy cập

- Không có đăng ký công khai; PT cấp tài khoản cho học viên khi tạo hồ sơ.
- Mật khẩu học viên mới do hệ thống sinh ngẫu nhiên và chỉ hiển thị một lần cho PT; hệ thống chỉ lưu mật khẩu đã băm. Tài khoản mẫu/demo của dữ liệu seed dùng mật khẩu demo cố định riêng, có tài liệu phân biệt.
- Học viên đã lưu trữ bị khóa đăng nhập và truy cập Cổng Học viên; Học viên `Tạm nghỉ`/`Hết hạn` vẫn đăng nhập và xem dữ liệu của mình nhưng không được tạo lịch mới.

### 8. Ghi chú buổi tập

- Ghi chú buổi tập hiện chỉ hiển thị nội dung đã lưu (chỉ đọc); không có chức năng thêm/sửa/xóa ghi chú buổi tập trong phạm vi đồ án.

---

## 2.3.1. UC Đăng nhập hệ thống

**Bảng 2.3. Bảng đặc tả UC Đăng nhập hệ thống**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-01 |
| Tên Use Case | Đăng nhập hệ thống |
| Mô tả | Xác thực người dùng bằng số điện thoại và mật khẩu; cấp phiên 7 ngày và mở đúng phân hệ theo vai trò PT hoặc Học viên. |
| Tác nhân | PT, Học viên |
| Điều kiện tiên quyết | Người dùng truy cập được màn hình đăng nhập; tài khoản đã được cấp (không có đăng ký công khai). PT có tài khoản quản trị; Học viên có tài khoản gắn hồ sơ hợp lệ. |
| Kích hoạt | Người dùng chọn Đăng nhập. |
| Đảm bảo thành công | Hệ thống cấp phiên hợp lệ thời hạn 7 ngày, gắn với đúng định danh và vai trò; PT vào phân hệ quản trị, Học viên vào Cổng Học viên. |
| Đảm bảo tối thiểu | Không cấp phiên khi xác thực hoặc kiểm tra quyền truy cập thất bại; không tiết lộ thông tin tài khoản trái phép. |
| Luồng sự kiện chính | 1. Người dùng nhập số điện thoại và mật khẩu. 2. Hệ thống kiểm tra dữ liệu bắt buộc, chuẩn hóa số điện thoại di động Việt Nam, tìm tài khoản và xác thực mật khẩu. 3. Hệ thống kiểm tra quyền truy cập: vai trò hợp lệ; PT không gắn hồ sơ học viên; với Học viên, tài khoản phải liên kết hồ sơ hợp lệ và hồ sơ chưa lưu trữ. 4. Hệ thống cấp phiên có thời hạn 7 ngày gắn với định danh tài khoản và vai trò. 5. Hệ thống chuyển PT vào phân hệ quản trị. |
| Luồng thay thế | 5a. Nếu người dùng là Học viên, hệ thống mở Cổng Học viên thay cho phân hệ quản trị. |
| Luồng ngoại lệ | 2a. Thiếu hoặc để trống số điện thoại/mật khẩu: thông báo lỗi trường bắt buộc. 2b. Số điện thoại sai định dạng, không tìm thấy tài khoản hoặc sai mật khẩu: cùng một thông báo xác thực thất bại chung, không tiết lộ tài khoản có tồn tại hay không. 3a. Vai trò không hợp lệ, tài khoản không liên kết hồ sơ hợp lệ hoặc hồ sơ đã lưu trữ: từ chối truy cập (Học viên đã lưu trữ nhận thông báo tài khoản bị tạm khóa). 4a. Không cấp được phiên: thông báo lỗi, không đăng nhập. |
| Quy tắc nghiệp vụ | Số điện thoại được chuẩn hóa về dạng `0xxxxxxxxx` (chấp nhận `+84`, khoảng trắng, dấu chấm, gạch nối) trước khi xác thực. Phiên có thời hạn 7 ngày; mỗi yêu cầu sau đăng nhập kiểm tra lại tài khoản và hồ sơ còn hợp lệ — hồ sơ bị lưu trữ làm phiên cũ mất hiệu lực ngay. Học viên `Tạm nghỉ`/`Hết hạn` vẫn đăng nhập được nhưng chỉ được xem dữ liệu; chỉ hồ sơ đã lưu trữ bị khóa. Đăng xuất xóa phiên/token và toàn bộ trạng thái trong bộ nhớ. Sai thông tin đăng nhập luôn dùng chung một thông báo. |

---

## 2.3.2. UC Quản lý hồ sơ và tài khoản học viên

**Bảng 2.4. Bảng đặc tả UC Quản lý hồ sơ và tài khoản học viên**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-02 |
| Tên Use Case | Quản lý hồ sơ và tài khoản học viên |
| Mô tả | Thêm, xem, sửa, gia hạn số buổi và lưu trữ hồ sơ học viên; đồng bộ tài khoản đăng nhập và giữ lịch sử. |
| Tác nhân | PT |
| Điều kiện tiên quyết | PT đã đăng nhập và có quyền quản lý hồ sơ học viên. |
| Kích hoạt | PT mở danh sách học viên và chọn chức năng. |
| Đảm bảo thành công | Hồ sơ và tài khoản đăng nhập nhất quán; khi lưu trữ, lịch sử được giữ lại và quyền truy cập bị vô hiệu hóa. |
| Đảm bảo tối thiểu | Không lưu hồ sơ/tài khoản dở dang hoặc dữ liệu cập nhật một phần khi thao tác thất bại. |
| Luồng sự kiện chính | 1. PT chọn Thêm học viên. 2. PT nhập họ tên, số điện thoại, mục tiêu và tổng số buổi ban đầu (mặc định 24), có thể nhập ghi chú. 3. Hệ thống kiểm tra dữ liệu bắt buộc, số điện thoại hợp lệ/duy nhất và tổng số buổi là số nguyên dương. 4. Trong cùng giao dịch, hệ thống tạo hồ sơ với số buổi đã dùng bằng 0, trạng thái `Đang tập`, chưa lưu trữ và tạo tài khoản Học viên gắn hồ sơ với mật khẩu khởi tạo do hệ thống sinh ngẫu nhiên; mật khẩu khởi tạo chỉ hiển thị một lần cho PT. 5. Hệ thống hiển thị kết quả và làm mới danh sách. |
| Luồng thay thế | 1a. Xem: PT chọn hồ sơ để xem thông tin, gói tập, ngày tập gần nhất, buổi tập, chỉ số hình thể và lịch sử tương tác; PT vẫn xem được lịch sử hồ sơ đã lưu trữ ở chế độ chỉ đọc. 1b. Sửa: PT cập nhật họ tên, số điện thoại, mục tiêu, trạng thái (`Đang tập`/`Tạm nghỉ`/`Hết hạn`) hoặc ghi chú; hệ thống kiểm tra dữ liệu, kiểm tra trùng số điện thoại khi đổi và đồng bộ tên/số điện thoại sang tài khoản liên kết; không cho sửa trực tiếp tổng số buổi, số buổi đã dùng, trạng thái lưu trữ, vai trò hay mật khẩu; không cho chuyển sang `Đang tập` khi gói đã dùng hết buổi. 1c. Gia hạn: PT nhập số buổi mua thêm là số nguyên dương; hệ thống cộng lũy kế vào tổng số buổi, giữ nguyên số buổi đã dùng và lịch sử; nếu học viên đang `Hết hạn` và sau gia hạn còn buổi thì chuyển sang `Đang tập`; học viên `Tạm nghỉ` giữ nguyên `Tạm nghỉ`. 1d. Lưu trữ: PT xác nhận lưu trữ; hệ thống kiểm tra điều kiện lưu trữ, hủy các buổi `Sắp tới` chưa diễn ra, giải phóng khung giờ, chuyển các yêu cầu đổi lịch đang chờ của học viên sang `Không còn hiệu lực`, đánh dấu hồ sơ đã lưu trữ, khóa truy cập và giữ lịch sử. |
| Luồng ngoại lệ | 3a. Dữ liệu bắt buộc thiếu/rỗng, số điện thoại sai định dạng hoặc trùng (trên hồ sơ học viên hoặc tài khoản, kể cả tài khoản PT/hồ sơ đã lưu trữ), tổng số buổi không phải số nguyên dương: từ chối và thông báo. 4a. Lỗi tạo hồ sơ hoặc tài khoản: hoàn tác toàn bộ, không để hồ sơ mồ côi. 1b–1d. Hồ sơ không tồn tại hoặc đã lưu trữ (đối với sửa/gia hạn/lưu trữ lại): từ chối; đổi số điện thoại trùng: từ chối; trạng thái không hợp lệ hoặc chuyển sang `Đang tập` khi gói đã hết buổi: từ chối. 1c. Số buổi mua thêm không phải số nguyên dương: từ chối. 1d. Còn buổi `Sắp tới` đang diễn ra hoặc đã quá giờ kết thúc nhưng chưa ghi nhận kết quả: từ chối lưu trữ và trả danh sách buổi cần xử lý; lỗi trong quá trình lưu trữ: hoàn tác toàn bộ, không lưu trữ dở dang. |
| Quy tắc nghiệp vụ | **Mật khẩu học viên mới:** hệ thống sinh ngẫu nhiên, chỉ hiển thị một lần cho PT sau khi tạo, không lưu/không trả lại lần sau; chỉ lưu dạng đã băm; không dùng chung mật khẩu mặc định cho học viên mới (tài khoản seed/demo có mật khẩu demo cố định riêng, có tài liệu phân biệt). **Số điện thoại:** phải là số di động Việt Nam hợp lệ, được chuẩn hóa về `0xxxxxxxxx` (chấp nhận `+84`, khoảng trắng, dấu chấm, gạch nối), duy nhất trên cả hồ sơ học viên và tài khoản. **Gia hạn:** chỉ cộng thêm vào tổng số buổi, không đổi số đã dùng/lịch sử; chỉ `Hết hạn` mới có thể chuyển sang `Đang tập` khi còn buổi; `Tạm nghỉ` giữ nguyên; hồ sơ đã lưu trữ không được gia hạn. **Lưu trữ:** là lưu trữ mềm, giữ lịch sử và gói tập; **không cho lưu trữ** nếu còn buổi `Sắp tới` đang diễn ra hoặc đã quá giờ kết thúc nhưng chưa ghi nhận kết quả; khi hợp lệ mới hủy các buổi `Sắp tới` chưa diễn ra, giải phóng khung, chuyển yêu cầu đổi lịch đang chờ sang `Không còn hiệu lực`, khóa truy cập và giữ lịch sử. Học viên đã lưu trữ không đăng nhập/truy cập Cổng Học viên; PT chỉ xem được lịch sử ở chế độ chỉ đọc. **Xem chi tiết:** hiển thị số ngày chưa tập theo ngày tập thực tế gần nhất (buổi hoàn thành muộn nhất), nếu chưa từng hoàn thành thì từ ngày tạo hồ sơ; không tính theo ngày ghi chú/liên hệ gần nhất. **Đồng bộ tài khoản:** đổi tên/số điện thoại cập nhật sang tài khoản liên kết nếu có; không tự tạo tài khoản mới cho hồ sơ cũ đang thiếu liên kết. |

---

## 2.3.3. UC Thiết lập lịch làm việc và khung giờ bận

**Bảng 2.5. Bảng đặc tả UC Thiết lập lịch làm việc và khung giờ bận**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-03 |
| Tên Use Case | Thiết lập lịch làm việc và khung giờ bận |
| Mô tả | Cấu hình lịch làm việc theo 7 ngày trong tuần và 7 khung giờ chuẩn; chặn và mở lại ngày hoặc khung giờ đột xuất. |
| Tác nhân | PT |
| Điều kiện tiên quyết | PT đã đăng nhập và có quyền thiết lập lịch. |
| Kích hoạt | PT mở Lịch làm việc. |
| Đảm bảo thành công | Lịch làm việc và khung giờ bận được lưu đầy đủ; không tạo xung đột với buổi tập đang giữ chỗ; trạng thái khả dụng được cập nhật. |
| Đảm bảo tối thiểu | Cấu hình và buổi tập hiện có không bị thay đổi một phần khi thao tác thất bại. |
| Luồng sự kiện chính | 1. Hệ thống hiển thị lịch làm việc 7 ngày T2–CN và danh sách ngày/khung giờ đã chặn. 2. PT chọn ngày làm việc và các khung giờ áp dụng, sau đó lưu. 3. Hệ thống kiểm tra đủ 7 ngày không trùng, khung giờ thuộc 7 khung chuẩn (không trùng trong ngày) và kiểm tra các buổi tập `Sắp tới` chưa diễn ra có bị ảnh hưởng không. 4. Hệ thống lưu toàn bộ cấu hình hợp lệ trong cùng giao dịch và hiển thị kết quả. |
| Luồng thay thế | 2a. Chặn: PT chọn ngày, chọn cả ngày (`ALL`) hoặc một khung giờ chuẩn, nhập lý do (tùy chọn; mặc định `PT bận / Nghỉ`); hệ thống kiểm tra ngày hợp lệ, trùng lặp, xung đột giữa chặn cả ngày và chặn khung riêng, kiểm tra buổi `Sắp tới` chưa diễn ra trong phạm vi chặn; lưu nếu hợp lệ. 2b. Mở lại: PT chọn bản ghi chặn, xác nhận; hệ thống bỏ chặn và tính lại khả năng đặt lịch. |
| Luồng ngoại lệ | 3a. Thiếu, thừa hoặc trùng ngày; khung giờ không thuộc 7 khung chuẩn hoặc trùng trong cùng ngày: từ chối. 3b. Thay đổi lịch làm việc làm ảnh hưởng buổi `Sắp tới` chưa bắt đầu: từ chối, trả danh sách buổi bị ảnh hưởng để PT xử lý trước. 2a. Ngày không hợp lệ; chặn trùng cùng ngày và thời gian (kể cả hai yêu cầu đồng thời); đang chặn cả ngày mà chặn khung riêng hoặc ngược lại; ngày/khung đang có buổi `Sắp tới` chưa diễn ra: từ chối, không ghi dở dang. 2b. Bản ghi chặn không tồn tại: thông báo không tìm thấy. |
| Quy tắc nghiệp vụ | Lịch làm việc gồm đúng 7 ngày T2–CN, mỗi ngày xuất hiện đúng một lần; khung hoạt động là tập con không trùng của 7 khung chuẩn; mặc định T2–T7 làm việc đủ 7 khung, CN nghỉ. Khi cập nhật lịch hoặc chặn ngày/khung: chỉ buổi `Sắp tới` chưa bắt đầu mới bị coi là xung đột; nếu có xung đột từ chối và không lưu một phần. Mỗi ngày chỉ được chặn cả ngày hoặc chặn các khung riêng, không trộn lẫn hai hình thức; chặn cả ngày làm toàn bộ 7 khung không khả dụng; chặn trùng bị từ chối kể cả khi đồng thời. Chỉ PT được xem/quản lý cấu hình lịch làm việc đầy đủ (gồm lý do nội bộ). Học viên không truy cập cấu hình lịch làm việc; Học viên chỉ thấy trạng thái khung theo quy tắc khả dụng dùng chung với lý do an toàn, không thấy tên/ID học viên khác hoặc lý do chặn nội bộ. Mọi thay đổi lịch làm việc/khung chặn có hiệu lực ngay cho mọi thao tác xem khả dụng, tạo buổi, đổi lịch, gửi và duyệt yêu cầu đổi lịch. |

---

## 2.3.4. UC Xác nhận hoàn thành buổi tập và trừ gói tập

**Bảng 2.6. Bảng đặc tả UC Xác nhận hoàn thành buổi tập và trừ gói tập**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-04 |
| Tên Use Case | Xác nhận hoàn thành buổi tập và trừ gói tập |
| Mô tả | Ghi nhận buổi tập đã dạy, trừ đúng một buổi trong gói và cập nhật tiến độ, ngày tập gần nhất, tình trạng gói cùng yêu cầu đổi lịch liên quan. |
| Tác nhân | PT |
| Điều kiện tiên quyết | PT đã đăng nhập và có quyền xử lý buổi tập; buổi tập tồn tại ở trạng thái `Sắp tới`; thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc dự kiến của buổi tập theo múi giờ UTC+7; học viên chưa lưu trữ; gói còn ít nhất 1 buổi chưa dùng. Trước thời điểm kết thúc, hệ thống từ chối hoàn thành. |
| Kích hoạt | PT chọn buổi tập và chọn Xác nhận hoàn thành. |
| Đảm bảo thành công | Buổi tập chuyển `Đã hoàn thành`; số buổi đã dùng tăng đúng 1; ngày tập gần nhất, tiến độ và tình trạng gói được cập nhật; yêu cầu đổi lịch đang chờ của buổi được chuyển sang `Không còn hiệu lực`; lịch sử được ghi nhận. |
| Đảm bảo tối thiểu | Không trừ buổi khi xác nhận thất bại; không trừ quá gói, không trừ hai lần, không lưu thay đổi một phần. |
| Luồng sự kiện chính | 1. PT chọn buổi tập `Sắp tới`, kiểm tra thông tin và xác nhận. 2. Hệ thống kiểm tra buổi tập tồn tại, đang `Sắp tới`, thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc dự kiến (UTC+7), học viên chưa lưu trữ và gói còn buổi (`packageUsed < packageTotal`). 3. Hệ thống chuyển buổi sang `Đã hoàn thành` và tăng số buổi đã dùng đúng 1 lần có kiểm soát đồng thời. 4. Hệ thống cập nhật ngày tập gần nhất theo ngày của buổi hoàn thành muộn nhất (không lùi ngày nếu hoàn thành muộn buổi cũ); nếu số buổi đã dùng đạt tổng số buổi thì chuyển học viên sang `Hết hạn`, nếu chưa hết giữ nguyên trạng thái học viên hiện tại; cập nhật tiến độ hiển thị `Buổi X/Y` cho buổi vừa hoàn thành và tất cả buổi `Sắp tới` còn lại của học viên; cập nhật thời điểm tương tác gần nhất; chuyển yêu cầu đổi lịch đang chờ của buổi sang `Không còn hiệu lực`; ghi lịch sử sự kiện hoàn thành buổi. 5. Hệ thống lưu tất cả thay đổi trong cùng giao dịch và hiển thị kết quả. |
| Luồng thay thế | 1a. PT hủy thao tác xác nhận: không thay đổi dữ liệu. |
| Luồng ngoại lệ | 2a. Buổi tập không tồn tại hoặc đã đóng (`Đã hoàn thành`/`Đã hủy`/`Vắng mặt`): từ chối; hoàn thành lần hai báo buổi tập đã được hoàn thành trước đó. 2b. Chưa đến thời điểm kết thúc dự kiến; gói đã hết buổi hoặc học viên đã lưu trữ: từ chối tại hệ thống xử lý (không chỉ ẩn nút trên giao diện), không thay đổi dữ liệu. 3a. Hai yêu cầu xác nhận đồng thời cho cùng buổi: chỉ một yêu cầu thành công, yêu cầu còn lại bị từ chối, không trừ hai lần/không ghi hai lịch sử. 5a. Lỗi cập nhật hoặc lỗi ghi lịch sử: hoàn tác toàn bộ thay đổi buổi, gói, yêu cầu chờ và lịch sử. |
| Quy tắc nghiệp vụ | Chỉ buổi ở trạng thái `Sắp tới` và có thời điểm hiện tại **đã đến hoặc qua thời điểm kết thúc dự kiến theo UTC+7** mới được xác nhận hoàn thành; trước thời điểm kết thúc bị từ chối tại máy chủ (kể cả khi gọi API trực tiếp), không thay đổi dữ liệu. Giao diện khóa nút Hoàn thành trước thời điểm kết thúc và tự cập nhật khi đến giờ; backend là nơi kiểm tra cuối cùng. Hoàn thành không thể hoàn tác trong phạm vi đồ án và khóa các thao tác hủy, vắng mặt, đổi lịch, hoàn thành lại. Mỗi lần hoàn thành trừ đúng 1 buổi (`packageUsed + 1`), không vượt `packageTotal`; khi `packageUsed >= packageTotal` học viên tự chuyển `Hết hạn`. Tiến độ `Buổi packageUsed/packageTotal` được đồng bộ cho mọi buổi `Sắp tới` còn lại của học viên. Ngày tập gần nhất lấy theo ngày của buổi hoàn thành muộn nhất, không theo thời điểm bấm xác nhận. Yêu cầu đổi lịch đang chờ của buổi được chuyển sang `Không còn hiệu lực` (lưu thời điểm và lý do `Buổi tập đã hoàn thành`), không xóa. Thao tác có ghi lịch sử tương tác sự kiện hoàn thành buổi và phải hoàn tất trọn vẹn hoặc hoàn tác toàn bộ. |

---

## 2.3.5. UC Gửi yêu cầu đổi lịch tập

**Bảng 2.7. Bảng đặc tả UC Gửi yêu cầu đổi lịch tập**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-05 |
| Tên Use Case | Gửi yêu cầu đổi lịch tập |
| Mô tả | Học viên đề xuất ngày/giờ mới cho buổi tập `Sắp tới` của mình và theo dõi kết quả; yêu cầu không giữ chỗ khung giờ mới và không thay đổi lịch gốc cho đến khi được PT duyệt. |
| Tác nhân | Học viên |
| Điều kiện tiên quyết | Học viên đã đăng nhập đúng vai trò, có tài khoản liên kết hồ sơ hợp lệ, hồ sơ chưa lưu trữ và đang ở trạng thái `Đang tập`; buổi tập cần đổi thuộc về học viên, đang `Sắp tới` và chưa bắt đầu. |
| Kích hoạt | Học viên chọn Gửi yêu cầu đổi lịch tại buổi tập của mình. |
| Đảm bảo thành công | Yêu cầu `Chờ PT duyệt` được lưu kèm snapshot ngày/giờ buổi gốc, ngày/giờ mong muốn và lý do (nếu có); lịch cũ giữ nguyên; PT thấy yêu cầu trong danh sách chờ; học viên thấy và theo dõi được yêu cầu của mình. |
| Đảm bảo tối thiểu | Chưa được PT duyệt thì không thay đổi lịch gốc và không giữ chỗ khung giờ mới; lỗi không tạo yêu cầu dở dang hoặc trùng yêu cầu chờ. |
| Luồng sự kiện chính | 1. Học viên chọn buổi tập `Sắp tới` của mình. 2. Học viên chọn ngày mong muốn; hệ thống hiển thị trạng thái 7 khung giờ theo quy tắc khả dụng dùng chung, không tiết lộ danh tính người khác (khung đã có lịch chỉ hiển thị `Đã có lịch`; khung bị chặn hiển thị lý do an toàn). 3. Học viên chọn khung còn trống, nhập lý do (tùy chọn) và gửi. 4. Hệ thống kiểm tra quyền sở hữu buổi tập, trạng thái `Sắp tới`, buổi chưa bắt đầu và không có yêu cầu `Chờ PT duyệt` khác của cùng buổi. 5. Hệ thống kiểm tra ngày/giờ mong muốn hợp lệ, ở tương lai, khác ngày/giờ buổi gốc và còn khả dụng tại thời điểm gửi (bỏ qua chính buổi đang đổi). 6. Hệ thống lưu yêu cầu ở trạng thái `Chờ PT duyệt` (kèm snapshot ngày/giờ gốc, ngày/giờ mong muốn, lý do), không giữ chỗ khung mới; hiển thị kết quả cho học viên và đưa yêu cầu vào danh sách chờ của PT. |
| Luồng thay thế | 2a. Học viên đổi ngày để xem lại các khung giờ khác hoặc dừng thao tác. 3a. Học viên không nhập lý do (hoặc chỉ nhập khoảng trắng) vẫn gửi được yêu cầu; nếu có lý do, hệ thống bỏ khoảng trắng đầu/cuối. 6a. Học viên xem danh sách yêu cầu của chính mình (mới nhất trước) với trạng thái `Chờ PT duyệt`/`Đã duyệt`/`Từ chối`/`Không còn hiệu lực` và phản hồi/lý do tương ứng. |
| Luồng ngoại lệ | 3a. Thiếu dữ liệu bắt buộc (buổi tập, ngày mong muốn hoặc khung giờ), ngày/giờ sai định dạng hoặc khung không thuộc 7 khung chuẩn: từ chối. 4a. Buổi tập không tồn tại hoặc không thuộc học viên: từ chối và không tiết lộ thông tin tồn tại; tài khoản/hồ sơ không hợp lệ, không `Đang tập` hoặc đã lưu trữ: từ chối. 4b. Buổi tập không còn `Sắp tới` (đã hoàn thành/đã hủy/vắng mặt), đã bắt đầu hoặc đã có yêu cầu `Chờ PT duyệt` khác: từ chối. 5a. Ngày/giờ mong muốn trùng lịch cũ, đã qua, không thuộc khung chuẩn hoặc không khả dụng: từ chối, không tạo yêu cầu. 6a. Lỗi lưu hoặc hai yêu cầu đồng thời cho cùng buổi: chỉ tối đa một yêu cầu `Chờ PT duyệt` được tạo, các yêu cầu còn lại bị từ chối; lịch cũ và dữ liệu cũ giữ nguyên. |
| Quy tắc nghiệp vụ | **Lý do gửi yêu cầu đổi lịch là tùy chọn** (bỏ trống được chấp nhận; nếu có sẽ bỏ khoảng trắng đầu/cuối). Mỗi buổi tập chỉ có tối đa một yêu cầu `Chờ PT duyệt`; gửi yêu cầu không thay đổi ngày/giờ buổi gốc, không giữ chỗ khung giờ mới, không thay đổi gói tập hay Zalo. Ngày/giờ mong muốn phải ở tương lai, thuộc 7 khung chuẩn, khác ngày/giờ cũ và còn khả dụng theo quy tắc khả dụng dùng chung; quyền sở hữu lấy từ phiên đăng nhập, không nhận mã học viên từ yêu cầu. Học viên chỉ xem được yêu cầu của mình; PT xem tất cả và ưu tiên yêu cầu `Chờ PT duyệt`. Yêu cầu `Chờ PT duyệt` tự động chuyển sang `Không còn hiệu lực` (lưu thời điểm/lý do) theo các điều kiện vô hiệu hóa dùng chung ở mục Quy ước; yêu cầu hết hiệu lực không tính vào số yêu cầu chờ và không thể duyệt/từ chối. |

---

## 2.3.6. UC Phê duyệt/từ chối yêu cầu đổi lịch

**Bảng 2.8. Bảng đặc tả UC Phê duyệt/từ chối yêu cầu đổi lịch**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-06 |
| Tên Use Case | Phê duyệt/từ chối yêu cầu đổi lịch |
| Mô tả | PT xem các yêu cầu đổi lịch đang chờ và quyết định duyệt hoặc từ chối; nếu duyệt, buổi tập được dời sang khung mới sau khi kiểm tra lại; nếu từ chối, lịch cũ giữ nguyên kèm lý do. |
| Tác nhân | PT |
| Điều kiện tiên quyết | PT đã đăng nhập và có quyền xử lý yêu cầu đổi lịch; yêu cầu đổi lịch tồn tại. |
| Kích hoạt | PT chọn một yêu cầu đổi lịch trong danh sách. |
| Đảm bảo thành công | Yêu cầu được ghi nhận kết quả (`Đã duyệt`/`Từ chối`); nếu duyệt, lịch mới được xác nhận, khung cũ được giải phóng, nhắc lịch về `Chưa nhắc`; nếu từ chối, lịch cũ giữ nguyên kèm lý do bắt buộc; học viên xem được kết quả. |
| Đảm bảo tối thiểu | Không dời lịch khi duyệt thất bại; không phát sinh lịch trùng hoặc trạng thái `Đã duyệt` nhưng buổi tập chưa được dời; không duyệt/từ chối yêu cầu đã xử lý hoặc không còn hiệu lực; không thay đổi dở dang khi lỗi. |
| Luồng sự kiện chính | 1. PT xem danh sách yêu cầu `Chờ PT duyệt` và chọn yêu cầu. 2. PT chọn Duyệt (có thể nhập ghi chú phản hồi, không bắt buộc). 3. Hệ thống kiểm tra yêu cầu còn `Chờ PT duyệt`; học viên tồn tại, chưa lưu trữ, đang ở trạng thái `Đang tập` và tài khoản liên kết hợp lệ; buổi tập gốc tồn tại, thuộc đúng học viên, còn `Sắp tới`, chưa bắt đầu và ngày/giờ hiện tại khớp snapshot lúc gửi; ngày/giờ mong muốn hợp lệ và chưa qua thời điểm bắt đầu. 4. Hệ thống kiểm tra lại khung giờ mới còn khả dụng theo quy tắc khả dụng dùng chung (bỏ qua chính buổi tập gốc). 5. Trong cùng giao dịch, hệ thống dời buổi tập sang ngày/giờ mới (giữ trạng thái `Sắp tới`, đặt nhắc lịch `Chưa nhắc`), giải phóng khung cũ, ghi lịch sử tương tác duyệt và cập nhật yêu cầu thành `Đã duyệt` kèm ghi chú PT (nếu có); **không xóa cờ chờ liên hệ/Zalo** và không thay đổi nội dung/thời điểm liên hệ gần nhất, gói tập, số buổi đã dùng hay ngày tập gần nhất. 6. PT và Học viên thấy kết quả; buổi tập ở lịch mới xuất hiện trong các màn hình tra cứu. |
| Luồng thay thế | 2a. PT chọn Từ chối, nhập lý do bắt buộc; hệ thống kiểm tra yêu cầu còn `Chờ PT duyệt` và còn hiệu lực, lưu trạng thái `Từ chối` kèm lý do (đã bỏ khoảng trắng), giữ nguyên lịch cũ, ghi lịch sử tương tác từ chối; không cần kiểm tra khung giờ mới còn trống hay không. Không thay đổi gói tập, Zalo hay ngày tập gần nhất. Học viên thấy trạng thái `Từ chối` và lý do phản hồi. |
| Luồng ngoại lệ | 3a. Yêu cầu không tồn tại: báo không tìm thấy; yêu cầu đã `Đã duyệt`/`Từ chối`: báo đã được xử lý trước đó; yêu cầu `Không còn hiệu lực`: báo đã hết hiệu lực. 3b. Yêu cầu còn `Chờ PT duyệt` nhưng không còn hiệu lực (học viên lưu trữ/không tồn tại; buổi gốc không tồn tại/không còn `Sắp tới`/đã bắt đầu/bị đổi ngày giờ khác snapshot; ngày/giờ mong muốn đã qua hoặc không hợp lệ): chuyển yêu cầu sang `Không còn hiệu lực` (lưu thời điểm và lý do bền vững) rồi thông báo lỗi, không dời lịch — áp dụng cho cả duyệt và từ chối. 4a. Khung giờ mới không còn khả dụng (đã có buổi khác, PT nghỉ, ngoài giờ làm việc, bị chặn hoặc đã qua): không duyệt, không đổi buổi, không ghi lịch sử; yêu cầu vẫn `Chờ PT duyệt` nếu còn hiệu lực và PT nhận thông báo xung đột. 5a. Xung đột đồng thời hoặc lỗi lưu: hoàn tác toàn bộ, thông báo kết quả; chỉ một thao tác duyệt/từ chối thành công nếu xảy ra đồng thời. 2a (Từ chối). Lý do từ chối thiếu hoặc rỗng sau khi bỏ khoảng trắng: từ chối thao tác, yêu cầu vẫn `Chờ PT duyệt`. |
| Quy tắc nghiệp vụ | **Lý do từ chối là bắt buộc** (phải còn nội dung sau khi bỏ khoảng trắng); ghi chú khi duyệt là tùy chọn. Chỉ xử lý được yêu cầu đang `Chờ PT duyệt` và còn hiệu lực; yêu cầu hết hiệu lực phải được ghi nhận `Không còn hiệu lực` kèm lý do/thời điểm, không tự xóa và không thể duyệt/từ chối. Duyệt yêu cầu phải kiểm tra lại toàn bộ điều kiện của buổi gốc, học viên và khung giờ mới trước khi dời lịch; nếu khung mới bận thì yêu cầu vẫn `Chờ PT duyệt` và buổi không đổi. Khi duyệt: buổi tập giữ `Sắp tới`, nhắc lịch về `Chưa nhắc`, khung cũ được giải phóng, có ghi lịch sử duyệt; **không xóa cờ chờ liên hệ/Zalo** vì duyệt đổi lịch; không thay đổi gói tập/ngày tập gần nhất. Khi từ chối: lưu `Từ chối` + lý do, buổi tập/giữ nguyên lịch cũ, ghi lịch sử từ chối; không cần kiểm tra khung mới. Thao tác nguyên tử, có kiểm soát đồng thời; lỗi hoàn tác toàn bộ. Học viên thấy trạng thái `Đã duyệt`/`Từ chối`/`Không còn hiệu lực` cùng ghi chú/lý do tương ứng. |

---

## 2.3.7. UC Gửi và tiếp nhận yêu cầu liên hệ

**Bảng 2.9. Bảng đặc tả UC Gửi và tiếp nhận yêu cầu liên hệ**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-07 |
| Tên Use Case | Gửi và tiếp nhận yêu cầu liên hệ |
| Mô tả | Học viên gửi nội dung cần trao đổi vào CRM; PT theo dõi các yêu cầu đang chờ và xác nhận đã liên hệ trong CRM. Đây không phải chức năng chat hai chiều và không gửi tin qua Zalo OA/ZNS. |
| Tác nhân | Học viên (gửi), PT (tiếp nhận) |
| Điều kiện tiên quyết | Học viên đăng nhập đúng vai trò CLIENT, có hồ sơ liên kết hợp lệ và chưa lưu trữ (học viên `Tạm nghỉ`/`Hết hạn` vẫn được gửi); PT đăng nhập đúng vai trò PT. |
| Kích hoạt | Học viên mở chức năng liên hệ và gửi nội dung; hoặc PT mở yêu cầu liên hệ đang chờ. |
| Đảm bảo thành công | Nội dung được lưu vào lịch sử tương tác; trạng thái chờ liên hệ phản ánh đúng nội dung mới nhất chưa được PT xác nhận; học viên thấy trạng thái tiếp nhận; PT theo dõi và xác nhận được. |
| Đảm bảo tối thiểu | Không bật/tắt cờ chờ sai khi lưu thất bại; xác nhận cũ không xóa nội dung mới chưa xử lý; không để lịch sử và trạng thái chờ lệch nhau. |
| Luồng sự kiện chính | 1. Học viên mở chức năng liên hệ, nhập nội dung hoặc chọn tin nhắn mẫu nhanh. 2. Học viên chọn Gửi. 3. Hệ thống xác định học viên từ phiên đăng nhập, kiểm tra nội dung không rỗng sau khi bỏ khoảng trắng và hồ sơ hợp lệ, chưa lưu trữ. 4. Trong cùng giao dịch, hệ thống ghi lịch sử gửi (loại yêu cầu liên hệ, nội dung, việc tiếp theo phản hồi), cập nhật nội dung gần nhất, thời gian gửi, bật cờ chờ liên hệ, tăng phiên bản yêu cầu liên hệ và cập nhật thời điểm tương tác gần nhất. 5. Học viên thấy trạng thái `Đang chờ PT tiếp nhận`; PT thấy cảnh báo trên trang tổng quan và yêu cầu trong danh sách chờ. |
| Luồng thay thế | 1a. PT mở nội dung đang chờ; PT có thể mở liên kết Zalo để nhắn ngoài hệ thống — thao tác này **không** thay đổi dữ liệu, cờ chờ, nội dung hay phiên bản yêu cầu liên hệ. Sau khi xử lý, PT thực hiện xác nhận đã liên hệ theo đúng phiên bản yêu cầu liên hệ đang xem: nếu không có nội dung mới chưa xử lý, hệ thống ghi nhận thời điểm xác nhận, tắt cờ chờ, ghi lịch sử xác nhận và học viên thấy `PT đã tiếp nhận`; nếu có nội dung mới hơn phát sinh trước khi xác nhận, hệ thống từ chối xác nhận cũ, giữ cờ chờ/nội dung mới và yêu cầu PT xem lại. Xác nhận lặp lại cùng phiên bản sau khi đã xác nhận là idempotent, không tạo thêm lịch sử. Trạng thái xác nhận chỉ chứng minh thao tác xác nhận của PT, không chứng minh đã trao đổi ngoài hệ thống. |
| Luồng ngoại lệ | 3a. Nội dung rỗng/toàn khoảng trắng, phiên không hợp lệ, sai vai trò, hồ sơ không tồn tại/không liên kết/đã lưu trữ: từ chối. 4a. Lỗi lưu: hoàn tác toàn bộ, không thay đổi cờ chờ hoặc lịch sử riêng lẻ; các yêu cầu gửi đồng thời phải bảo toàn đủ lịch sử và phiên bản tăng tương ứng, không mất nội dung. 1a. PT xác nhận trên hồ sơ đã lưu trữ/không tồn tại: từ chối; phiên bản xác nhận lệch so với phiên bản hiện tại hoặc không có yêu cầu đang chờ: từ chối (không tắt cờ, không ghi lịch sử xác nhận); nếu phát sinh nội dung mới sau khi PT mở danh sách: giữ cờ chờ, yêu cầu PT tải lại/xem nội dung mới. |
| Quy tắc nghiệp vụ | Yêu cầu liên hệ là một chiều trong CRM, không phải chat hai chiều và không gửi tin qua Zalo OA/ZNS. Xác định học viên từ phiên đăng nhập, không nhận mã học viên từ yêu cầu. Nội dung được bỏ khoảng trắng đầu/cuối; rỗng bị từ chối. Mỗi lần gửi mới làm tăng phiên bản yêu cầu liên hệ; nội dung gần nhất và thời gian gửi được cập nhật để hiển thị, toàn bộ các lần gửi được giữ trong lịch sử tương tác cùng việc tiếp theo `Phản hồi tin nhắn Zalo của học viên`. Học viên `Tạm nghỉ`/`Hết hạn` vẫn gửi được yêu cầu liên hệ; hồ sơ đã lưu trữ/không hợp lệ bị từ chối. PT chỉ xác nhận được khi hồ sơ chưa lưu trữ và phiên bản xác nhận khớp phiên bản hiện tại; xác nhận mới tắt cờ chờ, cập nhật thời điểm tương tác gần nhất và ghi lịch sử xác nhận; không xóa nội dung/phiên bản mới. Học viên chỉ thấy dữ liệu của mình và trạng thái `Đang chờ PT tiếp nhận`/`PT đã tiếp nhận`; PT thấy số học viên đang chờ, ưu tiên các học viên này trong danh sách và sắp xếp yêu cầu liên hệ theo thời gian gửi mới nhất. |

---

## 2.3.8. UC Quản lý lịch buổi tập

**Bảng 2.10. Bảng đặc tả UC Quản lý lịch buổi tập**

| Trường | Nội dung |
|---|---|
| Mã Use Case | UC-11 |
| Tên Use Case | Quản lý lịch buổi tập |
| Mô tả | PT tạo, xem, đổi trực tiếp, hủy, ghi nhận vắng mặt và ghi nhận nhắc lịch buổi tập; xác nhận hoàn thành theo UC-04; bảo đảm không trùng lịch, nhất quán với gói tập và yêu cầu đổi lịch. |
| Tác nhân | PT |
| Điều kiện tiên quyết | PT đã đăng nhập và có quyền quản lý lịch buổi tập. |
| Kích hoạt | PT mở Lịch và Buổi tập. |
| Đảm bảo thành công | Thao tác hợp lệ được lưu; lịch, trạng thái buổi tập, trạng thái nhắc lịch và yêu cầu đổi lịch liên quan được cập nhật nhất quán; tiến độ gói chính xác. |
| Đảm bảo tối thiểu | Không phát sinh buổi trùng khung giờ hoặc dữ liệu cập nhật dở dang; hủy/vắng mặt không trừ gói; buổi quá giờ không tự chuyển sang `Vắng mặt`. |
| Luồng sự kiện chính | 1. PT chọn Tạo buổi tập. 2. PT chọn học viên, ngày và khung giờ; hệ thống hiển thị trạng thái 7 khung giờ theo quy tắc khả dụng dùng chung. 3. Hệ thống kiểm tra học viên tồn tại, chưa lưu trữ, đang `Đang tập` và có tài khoản liên kết hợp lệ; số buổi còn lại lớn hơn số buổi đang giữ chỗ (các buổi `Sắp tới`, kể cả buổi quá giờ chưa ghi nhận kết quả); ngày/giờ hợp lệ ở tương lai và khung giờ còn trống. 4. Hệ thống tạo buổi tập ở trạng thái `Sắp tới`, nhắc lịch `Chưa nhắc`, tiến độ hiển thị `Buổi packageUsed/packageTotal` tại thời điểm tạo, có kiểm soát xung đột đồng thời. 5. Hệ thống hiển thị lịch và tiến độ gói tập. |
| Luồng thay thế | 1a. Xem: PT lọc danh sách theo ngày, học viên hoặc trạng thái và chọn buổi để xem chi tiết; danh sách hiển thị học viên, khung giờ, nội dung, tiến độ, ngày tập, trạng thái buổi tập, trạng thái nhắc lịch và ghi chú (ghi chú buổi tập chỉ đọc). 1b. Đổi trực tiếp: PT chọn buổi `Sắp tới` chưa bắt đầu của học viên chưa lưu trữ, chọn ngày/giờ mới; kiểm tra ngày/giờ mới hợp lệ, ở tương lai, khác lịch cũ và khả dụng (bỏ qua chính buổi đang đổi); dời lịch, giữ trạng thái `Sắp tới`, đặt nhắc lịch `Chưa nhắc`, giải phóng khung cũ, chuyển yêu cầu đổi lịch đang chờ của buổi sang `Không còn hiệu lực`, cập nhật thời điểm tương tác gần nhất; hiển thị thông tin xác nhận để PT thông báo học viên (không đồng nghĩa học viên đã nhận thông báo). 1c. Hủy: PT xác nhận hủy buổi `Sắp tới` chưa diễn ra; buổi chuyển `Đã hủy`, khung được giải phóng, yêu cầu đổi lịch đang chờ của buổi chuyển `Không còn hiệu lực`; không trừ gói. 1d. Vắng mặt: sau khi buổi `Sắp tới` đã đến/quá thời điểm kết thúc, PT xác nhận học viên vắng mặt; buổi chuyển `Vắng mặt`, không còn giữ khung, yêu cầu đổi lịch đang chờ của buổi chuyển `Không còn hiệu lực`; không trừ gói. 1e. Ghi nhận nhắc lịch: với buổi `Sắp tới` chưa bắt đầu của học viên chưa lưu trữ, PT xác nhận đã nhắc; hệ thống cập nhật trạng thái nhắc lịch sang `Đã nhắc`, ghi lịch sử tương tác và cập nhật thời điểm tương tác gần nhất; không đổi trạng thái buổi tập; gọi lặp không tạo thêm lịch sử; không đồng nghĩa học viên đã nhận thông báo; thao tác chỉ ghi nhận nội bộ trong CRM, không gửi thông báo tự động qua Zalo OA/ZNS. 1f. Hoàn thành: thực hiện theo UC-04. |
| Luồng ngoại lệ | 3a. Học viên không tồn tại/đã lưu trữ/không `Đang tập`/thiếu tài khoản liên kết, hoặc gói hết buổi/đã đặt vượt quá số buổi còn lại: từ chối. 3b. Ngày/giờ không hợp lệ hoặc đã qua, khung không thuộc 7 khung chuẩn, khung không khả dụng hoặc đã có buổi khác: từ chối; tạo buổi đồng thời vào cùng khung hoặc vượt số buổi thì chỉ một thao tác thành công, còn lại từ chối. 1b–1e. Buổi không tồn tại, không còn `Sắp tới` hoặc không thỏa điều kiện thời gian: từ chối. 1b. Ngày/giờ mới trùng lịch cũ hoặc không khả dụng: từ chối, buổi tập giữ nguyên. 1e. Học viên đã lưu trữ: từ chối. 4a. Lỗi lưu hoặc xung đột đồng thời: hoàn tác toàn bộ, không tạo buổi trùng/không ghi trạng thái dở dang, thông báo kết quả. |
| Quy tắc nghiệp vụ | **Tạo buổi:** chỉ cho học viên chưa lưu trữ, `Đang tập`, có tài khoản liên kết hợp lệ và còn số buổi có thể đặt lớn hơn 0 (công thức `packageTotal - packageUsed - số buổi Sắp tới > 0`, trong đó số buổi `Sắp tới` bao gồm cả buổi quá giờ chưa xử lý). Buổi mới có trạng thái `Sắp tới`, nhắc lịch `Chưa nhắc`, tiến độ `Buổi packageUsed/packageTotal`; mỗi ngày/khung tối đa một buổi chiếm khung (`Sắp tới` hoặc `Đã hoàn thành`). **Điều kiện thời gian:** tạo mới và đổi lịch trực tiếp yêu cầu thời điểm bắt đầu ở tương lai; hủy yêu cầu thời điểm hiện tại **trước** thời điểm bắt đầu; vắng mặt yêu cầu thời điểm hiện tại **đã đến hoặc qua** thời điểm kết thúc; nhắc lịch yêu cầu thời điểm hiện tại **trước** thời điểm bắt đầu; hoàn thành yêu cầu thời điểm hiện tại đã đến hoặc qua thời điểm kết thúc; trước thời điểm kết thúc bị từ chối. **Trạng thái và nhắc lịch:** trạng thái buổi tập (`Sắp tới`, `Đã hoàn thành`, `Đã hủy`, `Vắng mặt`) và trạng thái nhắc lịch (`Chưa nhắc`, `Đã nhắc`) độc lập; ghi nhận nhắc lịch không đổi trạng thái buổi tập và chỉ lưu trạng thái/lịch sử trong CRM, không gửi thông báo tự động qua Zalo OA/ZNS; đổi lịch trực tiếp/duyệt yêu cầu đặt lại `Chưa nhắc`; `Cần nhắc lịch` chỉ đọc dữ liệu cũ, không ghi mới. **Đóng yêu cầu chờ:** khi đổi lịch trực tiếp, hủy, ghi nhận vắng mặt, hoàn thành hoặc lưu trữ học viên, mọi yêu cầu đổi lịch đang chờ của buổi/học viên được chuyển sang `Không còn hiệu lực` kèm lý do/thời điểm, không xóa. **Buổi quá giờ:** buổi `Sắp tới` đã quá giờ kết thúc chưa xử lý vẫn giữ `Sắp tới`, không tự chuyển `Vắng mặt`, vẫn chiếm khung và tính giữ chỗ; hiển thị cảnh báo quá giờ; vẫn còn trong lịch sử/lịch tập nhưng không hiển thị là buổi tập kế tiếp trên trang tổng quan học viên; học viên còn buổi loại này bị chặn lưu trữ. **Ghi chú buổi tập:** chỉ hiển thị nội dung đã lưu (read-only), không có chức năng thêm/sửa/xóa. **Phân quyền:** chỉ PT được tạo/đổi/hủy/vắng/nhắc/hoàn thành buổi tập; Học viên chỉ xem buổi của mình và gửi yêu cầu đổi lịch theo UC-05. **Nguyên tử/đồng thời:** mọi thao tác nhiều bước được thực hiện trọn vẹn hoặc hoàn tác toàn bộ, có kiểm soát xung đột đồng thời. |
