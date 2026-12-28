# Kịch bản demo sản phẩm — PT Manager CRM (DATN-K64-SV107)

**Mục đích:** Minh chứng hệ thống chạy end-to-end, bao quát 8 Use Case chính, đồng thời làm video dự phòng khi bảo vệ đồ án.

**Thời lượng mục tiêu:** 3 phút 25 giây.

**Thiết bị:** Laptop dành cho PT, điện thoại thật dành cho học viên, cùng kết nối tới một backend và cơ sở dữ liệu. Quay màn hình bằng OBS hoặc công cụ tương đương.

**Nguyên tắc:** Trình diễn giá trị nghiệp vụ và kết quả thực tế, không đọc mã nguồn; tập trung vào quy trình đặt lịch và đổi lịch xuyên suốt giữa hai vai trò.

## 0. Chuẩn bị trước khi quay

### Môi trường

- Khởi động backend và frontend theo hướng dẫn trong README của repository.
- Kiểm tra API health, kết nối PostgreSQL và URL API mà hai thiết bị đang sử dụng.
- Kiểm tra Cloudflare Tunnel (nếu sử dụng) và khả năng truy cập Mini App trên điện thoại.
- Đăng nhập thử hai tài khoản demo PT và học viên; sử dụng thông tin tài khoản seed trong README nếu phù hợp.
- Chuẩn bị phương án dự phòng bằng trình duyệt có hai phiên đăng nhập độc lập (có thể dùng một cửa sổ ẩn danh) nếu thiết bị thật không truy cập được. Ghi rõ môi trường thực tế khi quay, không giới thiệu bản web giả lập là Mini App đang chạy trên Zalo.
- Sử dụng dữ liệu giả lập, không hiển thị thông tin cá nhân thật, mật khẩu, token, chuỗi kết nối DB hoặc khóa bí mật.
- Chạy thử toàn bộ luồng và phục hồi dữ liệu demo trước lần quay chính thức. Chỉ seed trên môi trường demo/kiểm thử phù hợp, không seed hoặc reset dữ liệu đang sử dụng nếu chưa sao lưu.

### Dữ liệu cần chuẩn bị

| Dữ liệu | Mục đích |
| --- | --- |
| Nguyễn Văn An | Học viên chính xuyên suốt video, có tài khoản học viên liên kết |
| Trần Minh Đức | Học viên mẫu được tạo mới để demo thêm, sửa, lưu trữ, khôi phục |
| Lê Văn Cường | Học viên thuộc danh sách cảnh báo học viên lâu ngày chưa tập (nếu dữ liệu phù hợp) |
| Một buổi tập đã kết thúc của An, chưa hoàn thành | Demo đánh dấu hoàn thành |
| Một buổi tập sắp tới của An | Demo đổi lịch; ưu tiên dùng buổi vừa tạo ở cảnh 4 |
| Một khung giờ đã đặt | Demo kiểm soát trùng lịch |
| Một khung giờ bị chặn | Demo quản lý thời gian làm việc |
| Một khung giờ còn trống | Demo đặt và đổi lịch |
| Hai bản ghi InBody của An | Demo theo dõi thay đổi chỉ số |
| Tài khoản PT và học viên | Demo đăng nhập và phân quyền |

Chọn ngày và khung giờ theo thời điểm quay thực tế, bảo đảm buổi tập sắp tới còn hiệu lực khi gửi và duyệt đổi lịch. Kiểm tra tên nút, trạng thái và dữ liệu mẫu theo phiên bản hiện tại.

### Thiết lập ghi hình

- Định dạng MP4, độ phân giải 1920 × 1080.
- Cảnh PT: hiển thị laptop toàn màn hình.
- Cảnh học viên: hiển thị màn hình điện thoại ở giữa, đủ lớn để đọc chữ.
- Cảnh tương tác: laptop khoảng 75% chiều ngang, điện thoại khoảng 25%; phóng to khi nội dung khó đọc.
- Tắt thông báo cá nhân, kiểm tra âm thanh, không cần webcam hay hiệu ứng chuyển cảnh phức tạp.
- Khi chuyển giữa hai thiết bị, dữ liệu thuộc phạm vi hỗ trợ tự cập nhật bằng Polling 2.000 ms khi ứng dụng đang hoạt động hoặc khi quay lại ứng dụng; không cần F5 và không tuyên bố đồng bộ tức thời.

## 1. Giới thiệu hệ thống

**00:00–00:25 | Hai thiết bị**

**Thao tác**

1. Hiển thị giao diện đăng nhập trên laptop và điện thoại.
2. Giới thiệu tên đề tài và hai vai trò.

**Lời thuyết minh**

> Xin chào thầy cô. Sau đây, em xin trình bày sản phẩm PT Manager CRM, hệ thống hỗ trợ huấn luyện viên cá nhân quản lý học viên, lịch tập, tương tác và theo dõi tiến độ tập luyện.
>
> Hệ thống phục vụ hai vai trò là PT và học viên. Trong video này, giao diện PT được sử dụng trên máy tính, còn học viên sử dụng ứng dụng trên điện thoại.

## 2. Đăng nhập và tổng quan hệ thống

**00:25–01:00 | Hai thiết bị | UC-01, UC-08 (hỗ trợ)**

**Thao tác**

1. Đăng nhập tài khoản PT trên laptop.
2. Đăng nhập tài khoản học viên trên điện thoại.
3. Hiển thị sự khác nhau giữa hai giao diện.
4. Quay lại Dashboard của PT, chỉ các số liệu tổng quan và cảnh báo.

**Lời thuyết minh**

> Sau khi đăng nhập, hệ thống xác định vai trò và cung cấp giao diện tương ứng cho từng người dùng.
>
> PT có thể theo dõi tổng quan tình trạng học viên, lịch tập, các yêu cầu đổi lịch và những học viên cần được chăm sóc. Trong khi đó, học viên chỉ có quyền truy cập thông tin cá nhân của mình.

**Kết quả cần thể hiện:** Đăng nhập thành công, hiển thị đúng giao diện tương ứng với từng vai trò.

## 3. Quản lý học viên

**01:00–01:50 | Laptop | UC-02**

**Thao tác**

1. Truy cập mục Học viên, tìm kiếm Nguyễn Văn An và mở hồ sơ chi tiết.
2. Thêm học viên mới Trần Minh Đức bằng dữ liệu giả lập.
3. Chỉnh sửa một thông tin của học viên vừa tạo và lưu.
4. Lưu trữ học viên, mở danh sách lưu trữ và khôi phục hồ sơ.

**Lời thuyết minh**

> PT có thể quản lý tập trung hồ sơ học viên, bao gồm thông tin cá nhân, trạng thái tập luyện và tiến độ sử dụng gói tập.
>
> Hệ thống hỗ trợ thêm mới, chỉnh sửa, tìm kiếm, lưu trữ và khôi phục hồ sơ. Cơ chế lưu trữ giúp PT ngừng quản lý một học viên mà vẫn bảo toàn dữ liệu lịch sử khi cần tra cứu lại.

**Kết quả cần thể hiện:** Hồ sơ vừa tạo xuất hiện; thông tin đã sửa được lưu; hồ sơ được lưu trữ và khôi phục đúng.

## 4. Quản lý lịch làm việc và đặt lịch tập

**01:50–02:50 | Laptop | UC-03, UC-11**

**Thao tác**

1. Truy cập Lịch tập và mở cấu hình lịch làm việc.
2. Hiển thị ngày và khung giờ làm việc của PT.
3. Chặn một khung giờ với lý do bận việc cá nhân.
4. Quay lại lịch tập, chỉ các khung giờ trống, đã đặt và bị chặn.
5. Chọn một khung giờ trống và đặt buổi tập cho Nguyễn Văn An.
6. Kiểm tra buổi tập vừa tạo trên lịch.

**Lời thuyết minh**

> PT có thể thiết lập lịch làm việc và chủ động chặn những khung giờ không thể nhận học viên.
>
> Dựa trên lịch làm việc, các buổi tập đã được đặt và những khung giờ bị chặn, hệ thống xác định các khung giờ còn khả dụng.
>
> Khi tạo buổi tập, PT lựa chọn học viên và khung giờ phù hợp. Hệ thống kiểm tra tính hợp lệ của lịch trước khi lưu, hạn chế xảy ra tình trạng đặt trùng lịch.

**Kết quả cần thể hiện:** Buổi tập được tạo thành công; khung giờ vừa đặt không còn khả dụng.

## 5. Học viên tra cứu lịch tập

**02:50–03:20 | Điện thoại | UC-12 (hỗ trợ)**

**Thao tác**

1. Mở cổng học viên Nguyễn Văn An; chờ đồng bộ tự động hoặc quay lại ứng dụng để làm mới nếu cần.
2. Hiển thị tiến độ gói tập.
3. Truy cập lịch tập cá nhân.
4. Chỉ vào buổi tập vừa được PT tạo ở cảnh 4.

**Lời thuyết minh**

> Sau khi PT đặt lịch, học viên có thể truy cập ứng dụng để kiểm tra lịch tập cá nhân, thời gian buổi tập tiếp theo và số buổi còn lại trong gói tập.
>
> Nhờ đó, học viên có thể chủ động tra cứu thông tin mà không cần thường xuyên nhắn tin hỏi PT.

**Kết quả cần thể hiện:** Buổi tập được tạo trên laptop xuất hiện đúng trong lịch cá nhân trên điện thoại.

## 6. Học viên gửi yêu cầu đổi lịch

**03:20–04:10 | Điện thoại | UC-05 (phần gửi yêu cầu đổi lịch)**

**Thao tác**

1. Chọn buổi tập sắp tới, mở chức năng yêu cầu đổi lịch.
2. Chọn ngày tập mới, chỉ các trạng thái khung giờ trống, đã có lịch và bị PT chặn.
3. Chọn một khung giờ khả dụng.
4. Nhập lý do: "Em có lịch học đột xuất nên muốn đổi sang khung giờ mới."
5. Gửi yêu cầu, hiển thị trạng thái Chờ PT duyệt.

**Lời thuyết minh**

> Khi không thể tham gia buổi tập theo lịch đã đặt, học viên có thể gửi yêu cầu đổi lịch ngay trong ứng dụng.
>
> Hệ thống cung cấp các khung giờ dựa trên lịch làm việc thực tế của PT, giúp học viên lựa chọn thời gian phù hợp ngay từ đầu.
>
> Học viên chỉ nhìn thấy trạng thái khả dụng của khung giờ mà không được xem thông tin cá nhân của các học viên khác.
>
> Sau khi gửi, yêu cầu được chuyển sang trạng thái chờ PT duyệt.

**Kết quả cần thể hiện:** Yêu cầu được gửi thành công, lịch cũ chưa thay đổi khi yêu cầu còn chờ duyệt.

## 7. PT tiếp nhận và duyệt yêu cầu đổi lịch

**04:10–05:05 | Hai thiết bị | UC-06 (phần duyệt/từ chối yêu cầu)**

**Thao tác**

1. Quay lại giao diện PT; chờ đồng bộ tự động hoặc focus lại ứng dụng.
2. Hiển thị cảnh báo yêu cầu đổi lịch mới và mở chi tiết.
3. Chỉ lịch cũ, lịch đề xuất và lý do đổi lịch.
4. Nhập ghi chú phản hồi và duyệt yêu cầu.
5. Kiểm tra buổi tập chuyển sang khung giờ mới, khung giờ cũ được giải phóng.
6. Chuyển sang điện thoại, chờ đồng bộ tự động rồi kiểm tra lịch tập mới cùng kết quả yêu cầu.
7. Xem lịch sử xử lý yêu cầu.

**Lời thuyết minh**

> PT tiếp nhận yêu cầu đổi lịch và có thể xem đầy đủ thông tin về buổi tập hiện tại, khung giờ đề xuất và lý do của học viên.
>
> Khi PT phê duyệt, hệ thống kiểm tra lại tính khả dụng của khung giờ mới trước khi cập nhật lịch tập. Nếu hợp lệ, buổi tập được chuyển sang khung giờ mới, khung giờ cũ được giải phóng và lịch sử xử lý yêu cầu được lưu lại.
>
> Học viên có thể truy cập ứng dụng để kiểm tra kết quả và lịch tập đã được cập nhật.

**Kết quả cần thể hiện:** Yêu cầu được duyệt, lịch hai bên khớp nhau, không tồn tại hai buổi tập do thao tác đổi lịch.

**Tình huống bổ sung (nếu còn thời gian):** Sau khi học viên gửi yêu cầu, PT chặn khung giờ đề xuất trước khi duyệt. Thử duyệt để hiển thị thông báo xung đột; kiểm tra lịch cũ không bị thay đổi. Mở lại khung giờ và duyệt thành công nếu yêu cầu vẫn còn hiệu lực. Chỉ diễn tình huống này sau khi chạy thử đúng quy tắc nghiệp vụ của phiên bản hiện tại.

## 8. Hoàn thành buổi tập

**05:05–05:40 | Hai thiết bị | UC-04**

**Thao tác**

1. PT mở một buổi tập đã kết thúc nhưng chưa hoàn thành.
2. Chọn Hoàn thành buổi tập và xác nhận nếu có hộp thoại.
3. Kiểm tra trạng thái buổi tập và tiến độ gói tập trong hồ sơ.
4. Kiểm tra thông tin tương ứng trên điện thoại sau khi đồng bộ tự động.

**Lời thuyết minh**

> Sau khi buổi tập kết thúc, PT có thể xác nhận hoàn thành buổi tập.
>
> Hệ thống cập nhật trạng thái buổi tập và tiến độ sử dụng gói tập của học viên. Học viên có thể theo dõi số buổi đã hoàn thành và số buổi còn lại ngay trên ứng dụng.

**Kết quả cần thể hiện:** Trạng thái buổi tập và tiến độ gói tập được cập nhật đúng.

## 9. Quản lý liên hệ với học viên

**05:40–06:30 | Hai thiết bị | UC-07**

**Thao tác**

1. Học viên mở chức năng liên hệ.
2. Chọn mẫu có sẵn hoặc nhập: "PT ơi, em muốn trao đổi thêm về kế hoạch tập luyện tuần tới."
3. Gửi yêu cầu, chỉ trạng thái Đang chờ PT tiếp nhận.
4. Chuyển sang laptop, hiển thị cảnh báo và danh sách học viên đang chờ liên hệ.
5. Mở chi tiết và thực hiện thao tác tiếp nhận theo giao diện hiện tại.
6. Kiểm tra lịch sử tương tác.

**Lời thuyết minh**

> Ngoài việc quản lý lịch tập, hệ thống hỗ trợ PT quản lý các yêu cầu liên hệ từ học viên.
>
> Khi học viên gửi yêu cầu, hệ thống ghi nhận nội dung, cập nhật trạng thái chờ tiếp nhận và hiển thị cảnh báo cho PT.
>
> PT có thể theo dõi tập trung những học viên cần phản hồi, hạn chế bỏ sót yêu cầu trong quá trình quản lý nhiều học viên.
>
> Trong phạm vi đồ án hiện tại, luồng tiếp nhận yêu cầu liên hệ được xử lý trong hệ thống CRM và chưa tích hợp gửi tin nhắn qua hạ tầng Zalo OA chính thức.

**Kết quả cần thể hiện:** Yêu cầu của học viên xuất hiện trong danh sách chờ của PT, có lịch sử tương tác tương ứng.

## 10. Theo dõi tiến độ tập luyện và InBody

**06:30–07:20 | Hai thiết bị | UC-09 (hỗ trợ) và chức năng InBody**

**Thao tác**

1. PT mở mục InBody và chọn Nguyễn Văn An.
2. Hiển thị lịch sử các lần đo.
3. Thêm bản ghi InBody mới bằng dữ liệu giả lập hợp lệ.
4. Hiển thị sự thay đổi chỉ số giữa các lần đo.
5. Chuyển sang điện thoại, mở mục theo dõi tiến độ và kiểm tra bản ghi vừa được cập nhật.

**Lời thuyết minh**

> Hệ thống hỗ trợ PT lưu trữ và tra cứu các chỉ số InBody qua từng lần đo, giúp theo dõi sự thay đổi về thể trạng của học viên trong quá trình tập luyện.
>
> Sau khi PT cập nhật kết quả đo mới, học viên có thể chủ động theo dõi tiến độ của mình trên ứng dụng.

**Kết quả cần thể hiện:** Bản ghi vừa thêm xuất hiện trong lịch sử InBody của đúng học viên.

## 11. Tổng quan và minh chứng kiểm thử

**07:20–08:00 | Laptop | UC-08, UC-10 (hỗ trợ)**

**Thao tác**

1. Quay lại Dashboard PT, hiển thị các số liệu và cảnh báo sau khi thực hiện các nghiệp vụ.
2. Mở lịch sử tương tác của Nguyễn Văn An.
3. Hiển thị ngắn gọn log kiểm thử và kết quả tuần 12 trong `evidence/week-12/`.

**Lời thuyết minh**

> Sau khi thực hiện các nghiệp vụ, thông tin học viên, lịch tập, tiến độ và lịch sử tương tác được quản lý tập trung trong hệ thống.
>
> Sản phẩm sử dụng React cho giao diện, NestJS cho backend và PostgreSQL để lưu trữ dữ liệu.
>
> Theo kết quả final audit ngày 23/12/2026, hệ thống đã thực hiện 333 trường hợp kiểm thử tự động và cả 333 trường hợp đều đạt.

**Lưu ý:** Số liệu 333/333 gồm 99 ca unit + 234 ca integration trên working tree sau nâng cấp Polling + InBody (PostgreSQL 19 local cô lập) — xem `evidence/final-audit/logs/test-run.log` và `evidence/final-audit/results/final-audit-report.md`. Log lịch sử 316/316 trên HEAD `1cf04b0` vẫn giữ tại `evidence/week-13/logs/test-run.log`. Kiểm tra log và phiên bản mã nguồn đang quay trước khi sử dụng câu thuyết minh. Ảnh `evidence/inbody-ui/` chỉ là minh họa giao diện bằng Chrome headless, không phải UAT/thiết bị thật. Video minh chứng các luồng nghiệp vụ đã trình diễn, không thay thế toàn bộ bằng chứng kiểm thử hoặc chứng minh hệ thống không còn lỗi.

## 12. Kết luận

**08:00–08:25 | Hai thiết bị**

**Lời thuyết minh**

> Qua phần demo, hệ thống đã thể hiện quy trình quản lý học viên, quản lý lịch tập, xử lý yêu cầu đổi lịch, quản lý tương tác và theo dõi tiến độ tập luyện giữa hai vai trò PT và học viên.
>
> Giải pháp hướng tới việc giảm các thao tác quản lý thủ công, tập trung dữ liệu và hỗ trợ PT quản lý nhiều học viên hiệu quả hơn.
>
> Em xin kết thúc phần trình diễn sản phẩm.

## 12.1. Thông tin kỹ thuật cốt lõi cần nêu khi demo

- Tài khoản demo: PT `0900000000` / `123456`; Học viên `0901 234 567` / `123456` (tài khoản seed/demo; học viên mới do PT tạo có mật khẩu ngẫu nhiên hiển thị một lần).
- Lịch làm việc: đủ 7 ngày **T2–CN** trên 7 khung giờ chuẩn; mặc định T2–T7 làm việc, CN nghỉ; PT có thể chặn ngày/khung giờ.
- Xung đột khung giờ trả mã **409** (ví dụ tạo/duyệt lịch khi khung đã có người đặt); backend kiểm tra lại bằng Availability Engine.
- Hoàn thành buổi tập và duyệt yêu cầu đổi lịch chạy trong **transaction** để trừ gói/đổi lịch nhất quán; chỉ hoàn thành khi buổi còn “Sắp tới” và thời điểm hiện tại đã đến/quá thời điểm kết thúc (UTC+7); trước giờ kết thúc nút bị khóa và backend từ chối.
- Đồng bộ dữ liệu: **Polling 2.000 ms kết hợp refresh khi focus/visible/pageshow/online hoặc Zalo resume** theo vai trò/màn hình, tạm dừng khi tab ẩn/Zalo chạy nền, một chu kỳ tại một thời điểm, backoff khi lỗi API và chống race/response cũ; không có WebSocket/SSE/push nên không phải cập nhật tức thời. Khi demo, nếu ứng dụng đang hoạt động, thao tác trên thiết bị này sẽ tự hiện trên thiết bị kia sau chu kỳ Polling 2.000 ms và thời gian phản hồi API (có thể lâu hơn khi lỗi/backoff hoặc ứng dụng chạy nền), không cần F5.
- InBody: dùng chung `InBodyAnalytics` cho PT/học viên với 4 thẻ chỉ số tương tác, biểu đồ đường SVG, lọc 1/3/6 tháng/tất cả (mặc định cân nặng, 3 tháng), tooltip, đơn vị kg/%/điểm %/kg/m²; PT vẫn có thể thêm/sửa/xóa bản ghi.

## 13. Ma trận đối chiếu Use Case

| Use Case | Cảnh minh chứng |
| --- | --- |
| UC-01: Đăng nhập hệ thống | 2 |
| UC-02: Quản lý hồ sơ và tài khoản học viên | 3 |
| UC-03: Thiết lập lịch làm việc và khung giờ bận | 4 |
| UC-04: Xác nhận hoàn thành buổi tập và trừ gói tập | 8 |
| UC-05: Gửi yêu cầu đổi lịch tập | 6 |
| UC-06: Phê duyệt/từ chối yêu cầu đổi lịch | 7 |
| UC-07: Gửi và tiếp nhận yêu cầu liên hệ | 9 |
| UC-11: Quản lý lịch buổi tập (Use Case chính) | 4, 8 |
| UC-08: Xem thống kê tổng quan và cảnh báo chăm sóc (hỗ trợ) | 2, 11 |
| UC-09: Quản lý và tra cứu chỉ số hình thể InBody (hỗ trợ) | 10 |
| UC-10: Quản lý ghi chú lịch sử tương tác (hỗ trợ) | 11 |
| UC-12: Tra cứu lịch tập và thông tin gói tập (hỗ trợ) | 5 |

> **Chuẩn hóa mã Use Case:** 8 Use Case chính gồm UC-01…UC-07 và UC-11 theo `docs/final/usecase-final.md`; UC-08, UC-09, UC-10, UC-12 là Use Case hỗ trợ. UC-08 (dashboard/thống kê) không được dùng thay cho UC-11 (quản lý lịch buổi tập).

## 14. Checklist trước khi quay

- [ ] Backend và cơ sở dữ liệu kết nối thành công.
- [ ] Cloudflare Tunnel/API từ điện thoại hoạt động (nếu sử dụng).
- [ ] Mini App trên điện thoại thật hoạt động hoặc đã chuẩn bị bản web dự phòng.
- [ ] Hai vai trò đăng nhập thành công và dùng chung backend.
- [ ] Dữ liệu giả lập, khung giờ và bản ghi InBody được chuẩn bị.
- [ ] Có một buổi đã kết thúc chưa hoàn thành và một buổi sắp tới có thể đổi lịch.
- [ ] Kiểm tra luồng đổi lịch, tiếp nhận liên hệ và đồng bộ dữ liệu tự động khi ứng dụng đang hoạt động hoặc sau khi quay lại ứng dụng.
- [ ] Kiểm tra log test thực tế, cập nhật số liệu thuyết minh nếu thay đổi.
- [ ] Tắt thông báo cá nhân, kiểm tra âm thanh và độ phân giải.
- [ ] Chạy thử kịch bản từ đầu đến cuối.

## 15. Minh chứng nộp tuần 12

Cấu trúc đề xuất:

```text
defense/
└── demo-script.md
evidence/
└── week-12/
    └── demo/
        ├── demo-video.mp4
        └── README.md
```

- README gốc hướng dẫn chạy lại hệ thống.
- README trong thư mục demo ghi phiên bản/commit thực tế, ngày quay, thiết bị/môi trường, thời lượng, danh sách cảnh và đường dẫn video nếu lưu bên ngoài.
- Nếu video dung lượng lớn, lưu ở Drive/YouTube không công khai và khai báo minh chứng `demo_video` theo đúng schema/manifest của hệ thống chấm tiến độ; kiểm tra giáo viên có quyền xem. Không đưa video lớn lên Git nếu không phù hợp.
- Dùng cùng video cho minh chứng end-to-end và video dự phòng nếu hệ thống kiểm tra chấp nhận.
- Kiểm tra lại công cụ validate báo cáo và minh chứng của repository trước khi nộp.
- **Ghi chú tuần 13:** video đã nén và commit tại `evidence/week-12/demo/demo_video.mp4` (65.825.543 bytes ~62,8 MiB; thời lượng 156,17 giây / 2:36; 1244×680; H.264; không có luồng audio), khai báo manifest tuần 13 `E-W13-041` (`type: demo_video`, `path: evidence/week-12/demo/demo_video.mp4`), dùng làm minh chứng end-to-end và video dự phòng. Bản `defense/demo_video.mp4` được ignore và giữ local. Kịch bản còn lệch thời lượng (header 3:25, mốc cảnh đến 08:25 so với video nén 2:36); cần sinh viên rà soát khi dùng kịch bản thuyết minh.

## 16. Phương án dự phòng khi bảo vệ

| Tình huống | Xử lý |
| --- | --- |
| Điện thoại hoặc Mini App không truy cập được | Chuyển sang hai phiên web độc lập, nói rõ đang dùng giao diện web dự phòng |
| Tunnel lỗi | Sử dụng bản web kết nối API local đã chuẩn bị, nếu backend và DB vẫn hoạt động |
| Backend hoặc cơ sở dữ liệu mất kết nối | Phát video đã quay sẵn trên máy, không phụ thuộc vào mạng |
| Hết thời gian thuyết trình | Ưu tiên cảnh 4–7: đặt lịch, học viên tra cứu, gửi yêu cầu, PT duyệt và học viên xem kết quả |
| Máy chiếu hoặc video gặp lỗi | Dùng ảnh chụp các trạng thái trước/sau và log kiểm thử đã lưu |

**Trọng tâm khi bảo vệ:** PT đặt lịch → học viên tra cứu → chọn khung giờ phù hợp → gửi yêu cầu đổi lịch → PT duyệt → hệ thống kiểm tra điều kiện nghiệp vụ → hai bên kiểm tra kết quả. Đây là luồng quan trọng nhất, cần trình diễn liền mạch và để người xem thấy rõ trạng thái trước và sau khi xử lý.
