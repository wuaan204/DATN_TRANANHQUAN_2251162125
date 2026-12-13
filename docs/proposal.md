# Đề cương Đồ án tốt nghiệp

**Tên đề tài:** Xây dựng Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện

| Hạng mục | Thông tin |
|---|---|
| Sinh viên thực hiện | Trần Anh Quân |
| Lớp | 64HTTT3 |
| Mã sinh viên | 2251162125 |
| Số điện thoại | 0364209160 |
| Email | 2251162125@e.tlu.edu.vn |
| Giáo viên hướng dẫn | Kiều Tuấn Dũng — dungkt@tlu.edu.vn |

## TÓM TẮT ĐỀ TÀI

Trong hoạt động của ngành fitness, Personal Trainer (PT) không chỉ hướng dẫn tập luyện mà còn phải quản lý lịch tập, theo dõi tiến độ và duy trì trao đổi với nhiều khách hàng. Việc theo dõi đầy đủ thông tin của từng khách hàng vì vậy là một phần quan trọng trong quá trình làm việc của PT. Báo cáo Fitness Industry Benchmarking Report 2025 của Health & Fitness Association (HFA) cho thấy tỷ lệ duy trì hội viên trung bình của các phòng tập được khảo sát chỉ đạt khoảng 66,4% mỗi năm. Tại Việt Nam, Báo cáo thị trường ngành hàng Fitness Việt Nam 2024 của Cốc Cốc ghi nhận thời gian, không gian và chi phí là những rào cản chính khiến người tập rời bỏ phòng gym. Đây là bối cảnh cho thấy việc theo dõi và duy trì quan hệ với khách hàng là một vấn đề đáng quan tâm trong hoạt động fitness.

Tuy nhiên, qua phỏng vấn ban đầu với một PT đang quản lý khoảng 20 khách hàng, việc theo dõi lịch tập, tiến độ và trao đổi với khách hàng chủ yếu được thực hiện qua Zalo, hình ảnh và kết quả InBody. Thông tin chưa được quản lý tập trung và PT chưa có công cụ hỗ trợ nhận biết sớm những khách hàng đang giảm tần suất tập hoặc tương tác. Ở chiều ngược lại, khách hàng cũng chưa có kênh tra cứu minh bạch để tự xem số buổi còn lại trong gói, khung giờ PT còn trống hay tiến độ InBody của mình, mà thường phải nhắn hỏi PT. Điều này vừa gây khó khăn cho PT trong việc theo dõi toàn bộ khách hàng và xác định những trường hợp cần chủ động liên hệ, vừa khiến khách hàng khó chủ động sắp xếp lịch tập và dễ bỏ buổi khi thông tin không rõ ràng.

Từ vấn đề trên, đề tài hướng đến xây dựng một Zalo Mini App hỗ trợ PT quản lý tập trung thông tin khách hàng, lịch tập, tiến độ và lịch sử tương tác; đồng thời mở một Cổng Học viên để chính khách hàng tra cứu thông tin của mình và tương tác lịch với PT, ví dụ gửi yêu cầu đổi lịch để PT duyệt hoặc từ chối. Cả hai vai trò cùng sử dụng một Zalo Mini App duy nhất và được phân tách bằng cơ chế phân quyền theo vai trò (Role-Based Access Control — RBAC): PT là vai trò quản trị, khách hàng là vai trò tự phục vụ với dữ liệu giới hạn trong hồ sơ của chính mình. Hệ thống có thể đưa ra cảnh báo dựa trên các quy tắc đơn giản khi khách hàng lâu ngày không có buổi tập hoặc tương tác, từ đó hỗ trợ PT chủ động theo dõi và liên hệ khách hàng qua Zalo. Đề tài tập trung đánh giá tính khả thi và mức độ hữu ích ban đầu của giải pháp thông qua thử nghiệm thực tế với PT và một số khách hàng mẫu, không đặt mục tiêu khẳng định hệ thống có thể trực tiếp làm tăng tỷ lệ giữ chân khách hàng.

## CÁC MỤC TIÊU CHÍNH

- Xác định và làm rõ những khó khăn thực tế của PT trong việc quản lý khách hàng, theo dõi tiến độ tập luyện và duy trì tương tác, đồng thời làm rõ nhu cầu của khách hàng về một kênh tra cứu minh bạch số buổi còn lại, khung giờ trống và tiến độ của bản thân, thông qua khảo sát và phỏng vấn.
- Phân tích quy trình quản lý khách hàng hiện tại của PT, xác định những thông tin cần được quản lý tập trung, những điểm còn thiếu trong việc theo dõi lịch tập, tiến độ và tương tác, cũng như khoảng trống thông tin khiến khách hàng phải hỏi lại PT nhiều lần.
- Phân tích, thiết kế và xây dựng phiên bản MVP của Zalo Mini App trên một ứng dụng duy nhất, hiện thực mô hình hai vai trò: PT (quản trị viên) và khách hàng/học viên (người dùng tự phục vụ) với phân quyền theo vai trò, cách ly dữ liệu chặt chẽ giữa các học viên và tương tác lịch hai chiều giữa học viên và PT.
- Kiểm thử và đánh giá tính khả thi, mức độ hữu ích ban đầu của hệ thống với PT và một số khách hàng mẫu trong tuần 12 (cửa G2), trước khi hoàn thiện quyển và nộp sản phẩm cuối, thông qua quan sát quá trình sử dụng, mức độ hoàn thành tác vụ và phản hồi của người dùng so với cách quản lý hiện tại.
- Hoàn thiện tài liệu phân tích, thiết kế, kiểm thử và triển khai, qua đó thể hiện quy trình thực hiện một đề tài Hệ thống Thông tin từ khảo sát vấn đề, phân tích yêu cầu đến xây dựng và thử nghiệm giải pháp.

## NỘI DUNG CHÍNH

### 1. Giải pháp đề xuất

Giải pháp đề xuất là xây dựng một Zalo Mini App duy nhất phục vụ cả PT và khách hàng của PT, nhằm giải quyết đồng thời hai vấn đề: thông tin quản lý của PT chưa được tập trung, và khách hàng chưa có kênh tự tra cứu minh bạch. Thay vì hai sản phẩm riêng biệt, hệ thống dùng chung một Mini App nhưng phân tách giao diện và quyền truy cập theo vai trò.

Các nhóm chức năng chính được tổ chức theo hai vai trò như sau:

#### 1.1. Phân quyền 2 vai trò (PT & Học viên)

- Xác thực bằng số điện thoại và mật khẩu: mật khẩu được băm bằng bcrypt, phiên làm việc dùng JWT có thời hạn 7 ngày; mọi API nghiệp vụ đều đi qua JwtAuthGuard và RolesGuard với decorator @Roles('PT' | 'CLIENT') để giới hạn quyền theo vai trò.
- Tài khoản học viên do PT cấp tự động ngay khi tạo hồ sơ khách hàng, trong cùng một transaction; số điện thoại là tên đăng nhập và mật khẩu mặc định là 123456. Hệ thống không có đăng ký công khai, do đó mọi tài khoản học viên đều gắn với một hồ sơ do PT quản lý.
- Khi hồ sơ khách hàng bị lưu trữ (xóa mềm), tài khoản tương ứng bị khóa và trả về lỗi 403 khi đăng nhập; lịch sử dữ liệu vẫn được giữ lại.
- Mã định danh học viên (clientId) luôn được lấy từ JWT ở phía máy chủ, không nhận từ body hay query, nên mỗi học viên chỉ truy cập được dữ liệu của chính mình; dữ liệu của học viên khác bị từ chối hoặc che thông tin.
- Giao diện được chia nhánh ngay sau khi đăng nhập: PT vào khu vực quản trị, học viên vào Cổng Học viên gồm bốn tab Tổng quan, Lịch tập, InBody và Hồ sơ.

#### 1.2. Vai trò PT (Quản trị & Vận hành)

1. Quản lý khách hàng: thêm, xem, sửa và lưu trữ mềm hồ sơ; gia hạn gói tập; quản lý trạng thái Đang tập, Tạm nghỉ, Hết hạn; lưu trữ giữ nguyên lịch sử buổi tập, InBody và ghi chú.
2. Lịch làm việc và buổi tập: cấu hình lịch làm việc theo tuần từ thứ Hai đến Chủ nhật trên bảy khung giờ chuẩn; chặn đột xuất theo ngày hoặc theo khung giờ kèm lý do; xếp lịch, đổi lịch nhanh, hủy hoặc đánh dấu vắng; hoàn thành buổi tập trong một transaction để trừ đúng một buổi của gói và đồng bộ tiến độ các buổi còn lại; duyệt hoặc từ chối yêu cầu đổi lịch của học viên sau khi kiểm tra lại khung giờ.
3. Theo dõi InBody: nhập, sửa, xóa các chỉ số cân nặng, tỷ lệ mỡ, khối lượng cơ và BMI; hệ thống tự động tính chênh lệch so với lần đo gần nhất để PT thấy xu hướng thay đổi.
4. Lịch sử tương tác và việc cần làm tiếp theo: ghi lại nội dung trao đổi, tình trạng khách hàng, việc cần xử lý tiếp theo, đánh dấu đã xử lý và theo dõi trạng thái tin nhắn Zalo của khách.
5. Cảnh báo cần theo dõi: dùng quy tắc đơn giản, ví dụ khách hàng không có buổi tập hoặc tương tác từ 7 ngày trở lên, để đưa ra danh sách cần chủ động liên hệ; hệ thống không sử dụng AI hoặc mô hình học máy trong phạm vi MVP.
6. Dashboard tổng hợp: một lần gọi API trả về tổng số khách hàng, số đang tập, số buổi trong tuần, số bản ghi InBody, số khách đang chờ phản hồi Zalo, danh sách buổi tập hôm nay và số yêu cầu đổi lịch đang chờ duyệt.

#### 1.3. Vai trò Học viên (Client Portal)

1. Hồ sơ và gói tập: xem thông tin cá nhân, mục tiêu, trạng thái và số buổi còn lại của gói một cách minh bạch; học viên không thấy ghi chú nội bộ của PT.
2. Lịch tập và tương tác lịch: xem các buổi tập của mình; xem khung giờ PT còn trống theo lịch làm việc thực tế và các khung đã bị chặn; khung đã có người đặt chỉ hiển thị trạng thái “Đã có lịch” mà không lộ danh tính học viên khác; gửi yêu cầu đổi lịch kèm lý do và theo dõi trạng thái chờ duyệt, đã duyệt hoặc từ chối cùng phản hồi của PT.
3. Tiến độ InBody: xem lịch sử đo và chênh lệch so với lần đo trước ở chế độ chỉ đọc, không có quyền sửa hay xóa.
4. Nhắn tin Zalo OA (mô phỏng): gửi nhanh một nội dung tới PT; hệ thống ghi nhận vào CRM của PT, bật cờ chưa đọc và tạo một bản ghi lịch sử tương tác, đồng thời hiển thị trạng thái đang chờ tiếp nhận hoặc đã tiếp nhận.

Zalo Mini App được lựa chọn vì PT và khách hàng đều đang dùng Zalo là kênh trao đổi chính, nên cả hai vai trò có thể dùng cùng một ứng dụng mà không cần cài thêm. Việc liên hệ và nhắc lịch vẫn diễn ra trên Zalo như thói quen hiện tại. Do ràng buộc xác thực doanh nghiệp khi đăng ký Zalo OA chính thức, đồ án mô phỏng luồng Zalo OA một chiều để minh họa: tin nhắn của học viên được ghi trực tiếp vào CRM của PT và hiển thị trong lịch sử tương tác, không gửi qua hạ tầng Zalo thật.

### 2. Đối tượng và phạm vi nghiên cứu

- Đối tượng nghiên cứu: Personal Trainer làm việc tại phòng gym hoặc PT tự do, cùng quy trình quản lý khách hàng, lịch dạy và tiến độ tập luyện của họ.
- Đối tượng sử dụng trực tiếp: PT với vai trò quản trị, và khách hàng/học viên của PT với vai trò tự phục vụ; cả hai cùng sử dụng một Zalo Mini App và được phân quyền theo vai trò.
- Đối tượng được quản lý: hồ sơ khách hàng, gói tập, buổi tập, chỉ số InBody và lịch sử tương tác giữa PT và từng khách hàng.
- Đối tượng liên quan: chủ hoặc quản lý các phòng gym quy mô vừa và nhỏ, được xem xét khi có điều kiện tiếp cận để bổ sung thông tin về quy trình quản lý PT và khách hàng.
- Phạm vi nghiệp vụ: quản lý khách hàng, gói tập, lịch làm việc, lịch tập, buổi tập, chỉ số cơ thể, tiến độ tập luyện, ghi chú, tương tác và luồng đổi lịch hai chiều giữa học viên và PT.
- Phạm vi kỹ thuật: xây dựng Zalo Mini App (React, ZaUI, Tailwind CSS) kết hợp backend NestJS, Prisma và PostgreSQL (Neon); xác thực bằng JWT và phân quyền theo vai trò; triển khai ở phạm vi thử nghiệm.
- Các nội dung không thuộc phạm vi: gửi thông báo chủ động qua Zalo OA/ZNS chính thức (đồ án chỉ mô phỏng luồng OA một chiều do chưa đáp ứng điều kiện xác thực doanh nghiệp của Zalo OA); thanh toán và hóa đơn; gợi ý bằng AI hoặc học máy; ứng dụng di động native riêng; tích hợp thiết bị IoT hoặc wearable; ảnh tiến độ, video và tệp đính kèm.
- Phạm vi khảo sát và thử nghiệm: tối thiểu một PT có thể tiếp cận trực tiếp, quản lý khoảng 3–5 khách hàng trên hệ thống; việc đánh giá người dùng được thực hiện trong tuần 12 với PT và một số khách hàng mẫu, trước khi nộp sản phẩm cuối. Đề tài không thực hiện khảo sát diện rộng toàn thị trường.

### 3. Phương pháp thực hiện

- Nghiên cứu tài liệu: tìm hiểu các báo cáo và tài liệu liên quan đến ngành fitness, hoạt động của PT và quản lý khách hàng để xác định bối cảnh và vấn đề nghiên cứu.
- Phỏng vấn PT và khách hàng: tìm hiểu cách PT đang quản lý khách hàng, quy trình theo dõi lịch tập và tiến độ; đồng thời ghi nhận nhu cầu của khách hàng về việc tự tra cứu số buổi còn lại, khung giờ trống và tiến độ của bản thân.
- Phân tích nghiệp vụ: từ kết quả khảo sát và phỏng vấn, xác định vấn đề, yêu cầu hệ thống, các tác nhân, use case, quy trình sử dụng và ma trận phân quyền cho hai vai trò.
- Kiểm tra tính khả thi kỹ thuật: thử nghiệm khả năng xây dựng Zalo Mini App, sử dụng ZaUI, xác thực JWT và triển khai backend trước khi thiết kế chi tiết hệ thống.
- Phân tích và thiết kế hệ thống: thiết kế kiến trúc, cơ sở dữ liệu, API, cơ chế phân quyền và cách ly dữ liệu, giao diện cho từng vai trò.
- Phát triển MVP: xây dựng Zalo Mini App và backend theo phạm vi chức năng đã xác định, gồm khu vực quản trị của PT và Cổng Học viên trên cùng một ứng dụng.
- Kiểm thử: kiểm thử chức năng và luồng end-to-end; kiểm thử bảo mật phân quyền và cách ly dữ liệu (học viên không đọc được dữ liệu người khác, khung giờ đã đặt bị che danh tính, tài khoản bị lưu trữ không đăng nhập được, clientId luôn lấy từ JWT); kiểm chứng luồng hai chiều Học viên → PT → Học viên khi gửi, duyệt và theo dõi yêu cầu đổi lịch.
- Đánh giá người dùng: cho PT và một số khách hàng mẫu sử dụng hệ thống trong tuần 12, quan sát mức độ hoàn thành tác vụ, phỏng vấn sau thử nghiệm và so sánh với cách quản lý hiện tại.

## KẾT QUẢ DỰ KIẾN

- Xác định được những khó khăn thực tế của PT và nhu cầu tra cứu minh bạch của khách hàng dựa trên kết quả khảo sát và phỏng vấn.
- Xây dựng được Zalo Mini App phiên bản MVP phục vụ hai vai trò trên cùng một ứng dụng, trong đó khu vực quản trị của PT đáp ứng quản lý khách hàng, lịch làm việc, buổi tập, InBody, tương tác và cảnh báo.
- Xây dựng được Cổng Học viên cho phép khách hàng tự xem gói tập còn lại, lịch tập, khung giờ trống, tiến độ InBody, gửi yêu cầu đổi lịch và nhắn tin mô phỏng tới PT.
- Hiện thực được cơ chế phân quyền theo vai trò và cách ly dữ liệu, kèm bộ kịch bản kiểm thử chứng minh học viên chỉ truy cập được dữ liệu của mình và luồng đổi lịch hai chiều hoạt động đúng.
- Xây dựng được cơ chế cảnh báo dựa trên các quy tắc đơn giản để hỗ trợ PT nhận biết những khách hàng cần được chủ động theo dõi.
- Thu được phản hồi của PT và khách hàng mẫu về mức độ hữu ích, mức độ phù hợp với quy trình làm việc, cùng danh sách hạn chế và hướng phát triển của hệ thống.
- Hoàn thiện tài liệu phân tích, thiết kế, kiểm thử và xây dựng hệ thống, qua đó thể hiện quy trình thực hiện một đề tài Hệ thống Thông tin từ khảo sát vấn đề, phân tích yêu cầu đến xây dựng và thử nghiệm giải pháp.

## KẾ HOẠCH THỰC HIỆN

- Tuần 1–2 (28/09–11/10/2026): Hoàn thiện đề cương, chỉnh sửa theo nhận xét, xác định vấn đề và chốt phạm vi MVP với tiêu chí đo được, bao gồm mô hình hai vai trò (cửa G0).
- Tuần 3–5 (12/10–01/11/2026): Khảo sát, phỏng vấn PT và khách hàng; phân tích nghiệp vụ, xác định yêu cầu, use case, ma trận phân quyền; đóng băng đặc tả.
- Tuần 6–7 (02/11–15/11/2026): Thiết kế kiến trúc, cơ sở dữ liệu, API và cơ chế phân quyền; khởi tạo dự án Zalo Mini App và backend.
- Tuần 8–10 (16/11–06/12/2026): Triển khai MVP các chức năng lõi; ghép luồng chính chạy end-to-end (cửa G1 trong tuần 9); bổ sung phân quyền hai vai trò, lịch làm việc và Cổng Học viên.
- Tuần 11 (07/12–13/12/2026): Khóa tính năng, chạy toàn bộ kiểm thử chức năng, kiểm thử phân quyền và cách ly dữ liệu, sửa lỗi và gắn thẻ phiên bản.
- Tuần 12 (14/12–20/12/2026): Đóng gói MVP (cửa G2), kiểm thử với PT và một số khách hàng mẫu, thu thập phản hồi và đối chiếu với đề cương.
- Tuần 13 (21/12–27/12/2026): Viết quyển, hoàn thiện chương kết quả, đánh giá và hạn chế; bảo đảm số liệu khớp với minh chứng.
- Tuần 14 (28/12/2026–03/01/2027): Đóng băng sản phẩm (cửa G3), sửa theo góp ý, nộp quyển cuối, chuẩn bị slide, video demo dự phòng và bảo vệ.

## TÀI LIỆU THAM KHẢO

- Health & Fitness Association (HFA, tiền thân là IHRSA), Fitness Industry Benchmarking Report 2025.
- Cốc Cốc, Báo cáo thị trường ngành hàng Fitness Việt Nam, 2024.
- Các bài viết chuyên môn về vận hành phòng gym và nghề Personal Trainer tại Việt Nam và quốc tế.
- Tài liệu kỹ thuật Zalo Mini App (Zalo Platform), NestJS và Prisma.
