# Hướng dẫn kiểm thử chấp nhận nội bộ và thu thập minh chứng — Final Verification

> **P1-02 — Đã xử lý.** Báo cáo Word dẫn TC06/TC06b về [log ngày 26/12/2026](../p1-02-uc04-completion-time/logs/test-run.log) và thống nhất hai mốc 316/316 (tuần 12) và 346/346 (cục bộ ngày 26/12). Bản Word rút gọn đã được kiểm tra bố cục, trở về 116 trang.
>
> **P1-06 — Đã chạy đợt ưu tiên ngày 28/12/2026.** Có 12 `PASS`, 0 `FAIL`, 0 `BLOCKED` và 6 `NOT RUN`. Kết quả, ảnh và giới hạn từng ca được ghi trong [tổng hợp đợt FV-20261228-83653db](runs/2026-12-28_83653db/summary.md).
>
> Checklist: [`evidence/week-13/results/internal-acceptance-checklist.md`](../week-13/results/internal-acceptance-checklist.md).

## 1. Mục đích và ranh giới

Đợt Final Verification sử dụng checklist 8 Use Case chính để sinh viên tự kiểm chứng các luồng nghiệp vụ qua giao diện trên cả hai vai trò PT và Học viên. Đây là **kiểm thử chấp nhận nội bộ**, không phải đánh giá người dùng độc lập (UAT).

Ba loại minh chứng phải được phân biệt:

| Loại | Ai thực hiện | Minh chứng | Ghi chú |
|---|---|---|---|
| Kiểm thử tự động | Mã kiểm thử `tests/` | Mã test + log thực tế | Không tính ảnh chụp/thao tác thủ công vào số ca tự động |
| Kiểm thử chấp nhận nội bộ | Sinh viên, qua giao diện 2 vai trò | Checklist + kết quả từng ca + ảnh/video được liên kết | Không phải UAT độc lập; chỉ ghi kết quả khi thực hiện thật |
| Đánh giá người dùng thực tế | PT/học viên bên ngoài | Biên bản, người tham gia, phản hồi | **Chưa có đủ minh chứng xác nhận đã thực hiện** |

- 26 ảnh giao diện ngày 19/12/2026 (`evidence/week-11/screenshots/`) và 10 ảnh InBody ngày 23/12/2026 (`evidence/inbody-ui/`) là **hình minh họa kết quả triển khai**, không phải UAT, không phải minh chứng kiểm thử tự động. Chỉ xem là minh chứng của một ca nếu checklist ghi rõ đường dẫn và liên kết trực tiếp đến bước/kết quả của ca đó.
- Một số tài liệu lịch sử có thể dùng cách gọi chưa chuẩn (ví dụ “Ảnh nghiệm thu mới” trong `evidence/final-audit/results/final-audit-report.md`). Cách phân loại chính thức theo tài liệu này là **ảnh minh họa giao diện (`screenshot`)**; không sửa lại báo cáo lịch sử.

## 2. Trước khi thực hiện kiểm thử

1. **Chốt phiên bản mã nguồn:** ghi commit hash đầy đủ (hoặc tối thiểu 7 ký tự) và xác nhận working tree không có thay đổi ngoài phạm vi cần kiểm thử.
2. **Chuẩn bị môi trường:** backend, frontend và Zalo Dev Simulator/Chrome headless hoạt động; ghi rõ phiên bản Node/npm, trình duyệt/thiết bị, phiên bản backend/frontend.
3. **Chuẩn bị CSDL kiểm thử cô lập:** dùng database test riêng, đã áp dụng migration; xác nhận không trỏ production/audit. Ghi tên database/port vào checklist (không ghi mật khẩu/connection string vào ảnh/minh chứng).
4. **Chuẩn bị dữ liệu mẫu:** tạo học viên, buổi tập, yêu cầu đổi lịch, ghi chú và tài khoản test cần thiết; ưu tiên dữ liệu test, không dùng dữ liệu cá nhân thật.
5. **Ghi thông tin chung** vào mục 1 của checklist trước khi bắt đầu; chưa đánh dấu `PASS` cho bất kỳ ca nào.

## 3. Thực hiện checklist

- Ưu tiên 12 ca trong bảng dưới đây để kiểm tra luồng demo và các điều kiện chặn dễ gặp. Chạy tiếp 6 ca còn lại để hoàn tất nghiệm thu nội bộ.
- Với mỗi ca: thực hiện đủ các bước, ghi **kết quả thực tế ngay sau khi thực hiện**, cập nhật trạng thái và đường dẫn minh chứng.
- Trạng thái:
  - `PASS`: kết quả thực tế khớp kết quả mong đợi và có minh chứng.
  - `FAIL`: kết quả không khớp; ghi rõ hiện tượng, bước tái hiện và minh chứng.
  - `BLOCKED`: không thực hiện được vì môi trường/dữ liệu/điều kiện trước; ghi lý do.
  - `NOT RUN`: chưa thực hiện.
- Không chuyển `FAIL`/`BLOCKED` thành `PASS` nếu chưa chạy lại và có minh chứng mới. Không sửa kết quả lịch sử.
- Nếu một ca không đủ dữ liệu để kiểm tra một nhánh ngoại lệ, ghi rõ phần chưa kiểm tra trong “Ghi chú”; không tự tạo kết quả.

### 3.1. Thứ tự chạy và minh chứng cho từng ca

Chuẩn bị hai phiên đăng nhập độc lập, một buổi tương lai để đổi lịch, một buổi sắp đến giờ kết thúc để quan sát nút Hoàn thành và một buổi đã kết thúc dự phòng. Dùng hồ sơ test riêng cho các thao tác lưu trữ, hủy và vắng mặt. Nếu buổi ở `IA-UC04-01` sắp đến mốc kết thúc, ghi minh chứng khóa nút ngay khi đã vào phiên PT, rồi quay lại đúng buổi đó ở `IA-UC04-02`. Ghi giờ quan sát theo UTC+7 và ngày/khung giờ của buổi.

| Thứ tự | Ca | Minh chứng cần ghi |
|---:|---|---|
| 1 | `IA-UC01-01` | Ảnh trang Tổng quan của PT, màn hình đăng nhập sau khi đăng xuất và Cổng Học viên với đủ bốn tab. Ghi nhận dữ liệu của phiên trước đã biến mất. |
| 2 | `IA-UC02-01` | Ảnh hồ sơ mới với trạng thái Đang tập và gói ban đầu, ảnh đăng nhập được bằng tài khoản vừa tạo, ảnh từ chối số điện thoại trùng và danh sách vẫn chỉ có một hồ sơ. Ghi bằng chữ việc phát mật khẩu một lần, che mật khẩu và số điện thoại trong hình. |
| 3 | `IA-UC03-01` | Ảnh hoặc video cấu hình bảy ngày và bảy khung giờ chuẩn. Ghi ngày nghỉ, khung đã tắt và trạng thái sau tải lại. Kiểm tra lại cấu hình đã khôi phục trước khi đặt lịch demo. |
| 4 | `IA-UC03-02` | Ảnh PT đã chặn một khung, thao tác chặn trùng bị từ chối và ngày chặn cả ngày. Ảnh Học viên thấy khung không khả dụng với lý do an toàn. Ảnh khung trở lại khả dụng sau khi PT mở lại. Dùng ngày riêng để thử chặn. |
| 5 | `IA-UC11-01` | Ảnh khung trống trước khi đặt, buổi mới ở trạng thái Sắp tới và Chưa nhắc, tiến độ gói và số buổi có thể đặt trước/sau. Ghi giao diện chặn đặt trùng, danh sách chỉ có một buổi ở khung đó và kết quả nhánh hết số buổi có thể đặt nếu đã chuẩn bị dữ liệu. |
| 6 | `IA-UC05-01` | Video hai phiên từ lúc Học viên chọn khung đến lúc PT nhận yêu cầu. Thấy rõ khung đã có lịch được che danh tính, lịch gốc giữ nguyên, yêu cầu Chờ PT duyệt và khung đề nghị vẫn khả dụng khi PT kiểm tra. |
| 7 | `IA-UC05-02` | Trước khi duyệt ca 6, ghi ảnh nút bị khóa hoặc thông báo khi gửi lại, kèm danh sách vẫn chỉ có một yêu cầu chờ và lịch gốc không đổi. Ghi riêng các nhánh buổi đã đóng hoặc khung/ngày không hợp lệ đã thực hiện. |
| 8 | `IA-UC06-01` | Video PT duyệt và Học viên thấy lịch mới cùng trạng thái Đã duyệt. Ghi khung cũ đã trống, buổi vẫn Sắp tới, nhắc lịch về Chưa nhắc, gói và ngày tập gần nhất giữ nguyên. Nếu đã tạo cờ chờ liên hệ, ghi cờ còn nguyên sau khi duyệt. |
| 9 | `IA-UC04-01` | Ảnh giờ quan sát UTC+7, giờ kết thúc, nút Hoàn thành bị khóa và dòng hướng dẫn. Ghi đối chiếu trước/sau về trạng thái buổi, số buổi đã dùng và lịch sử; ghi trạng thái yêu cầu đổi lịch nếu có. |
| 10 | `IA-UC04-02` | Video hoặc ảnh trước/sau có giờ quan sát, nút khả dụng, trạng thái Đã hoàn thành, số đã dùng tăng đúng 1 và lịch sử ghi một sự kiện. Ghi số còn lại trên Cổng Học viên, tiến độ các buổi còn lại và trạng thái yêu cầu chờ/Hết hạn nếu có dữ liệu cho từng nhánh. |
| 11 | `IA-UC07-01` | Ảnh ô rỗng bị chặn. Video hai phiên ghi cùng một nội dung mẫu ở trạng thái Học viên đang chờ, cờ chờ phía PT và bản ghi lịch sử trong CRM. |
| 12 | `IA-UC07-02` | Video hai phiên khi PT đang xem yêu cầu cũ và Học viên gửi nội dung mới. Ghi phiên bản đang xem, phản hồi khi xác nhận cũ, cờ chờ còn nguyên và kết quả sau xác nhận đúng phiên bản. Ghi việc mở Zalo không đổi trạng thái, Học viên thấy PT đã tiếp nhận và xác nhận lặp không thêm lịch sử nếu thao tác quan sát được. |
| 13 | `IA-UC01-02` | Ảnh hai lần đăng nhập sai cho cùng thông báo, tài khoản lưu trữ bị khóa và Học viên bị chặn hoặc chuyển hướng khi mở màn hình PT. Ghi phiên PT vẫn vào được và chỉ ghi mã HTTP nếu quan sát thực tế. |
| 14 | `IA-UC02-02` | Ảnh hồ sơ/gói trước và sau khi sửa/gia hạn, đăng nhập được bằng số mới và thông báo từ chối số trùng. Ghi cảnh báo chặn lưu trữ, kết quả sau khi xử lý buổi đang vướng, khóa tài khoản và lịch sử chỉ đọc phía PT. |
| 15 | `IA-UC04-03` | Ảnh hoặc video các trạng thái đã chuẩn bị: đã hoàn thành, đã hủy/vắng, hết gói, lưu trữ. Cho thấy nút Hoàn thành bị ẩn hoặc vô hiệu hóa, hoặc ghi thông báo từ chối, kèm số buổi và số bản ghi lịch sử trước/sau. Ghi rõ từng nhánh chưa chạy. |
| 16 | `IA-UC06-02` | Ảnh từ chối thiếu lý do; video hoặc ảnh hai phiên cho thấy lý do từ chối và lịch cũ giữ nguyên. Ghi riêng yêu cầu còn chờ khi khung mới vừa bị chiếm và yêu cầu Không còn hiệu lực kèm lý do, không thao tác lại được. Dùng yêu cầu độc lập cho từng nhánh. |
| 17 | `IA-UC11-02` | Ảnh hoặc video từng thao tác đổi trực tiếp, nhắc hai lần, hủy và vắng. Ghi lịch cũ/mới, nhắc được đặt lại khi đổi, yêu cầu chờ hết hiệu lực, chỉ một bản ghi nhắc và số buổi không bị trừ khi hủy/vắng. Ghi thêm nhánh giao diện chặn thao tác sai thời điểm. |
| 18 | `IA-UC11-03` | Ảnh PT thấy buổi quá giờ vẫn Sắp tới, số buổi giữ chỗ và thông báo chặn lưu trữ. Ảnh Cổng Học viên phân biệt buổi kế tiếp và lịch sử, cùng kết quả lần thử vào màn hình quản lý PT. Ghi kết quả lưu trữ sau khi xử lý buổi quá giờ. |

### 3.2. Điểm cần làm rõ khi chạy checklist

- **IA-UC02-02:** Chuẩn bị cả buổi đang diễn ra hoặc đã quá giờ chưa xử lý để kiểm tra nhánh chặn lưu trữ, và buổi tương lai để kiểm tra việc hủy, giải phóng khung khi lưu trữ hợp lệ. Kiểm tra trùng số khi sửa trên hồ sơ test trước khi lưu trữ.
- **IA-UC03-02:** Dùng một lý do chặn mẫu dễ nhận biết phía PT để kiểm tra nó không xuất hiện trong giao diện Học viên. Ghi trạng thái hiển thị thực tế ở mỗi vai trò.
- **IA-UC04-02:** Đối chiếu số buổi và lịch tập trên Cổng Học viên. Nếu chỉ thao tác sau giờ kết thúc, ghi là đã kiểm tra nhánh sau giờ. Dùng hồ sơ riêng nếu cần thử hoàn thành buổi cuối của gói để kiểm tra chuyển Hết hạn. Ghi yêu cầu đổi lịch trước thao tác nếu dùng nhánh vô hiệu hóa.
- **IA-UC06-02:** Chuẩn bị riêng ba tình huống từ chối, khung đề nghị vừa bị chiếm và buổi gốc đã đổi/hủy hoặc bắt đầu. Với tình huống hết hiệu lực, ghi trạng thái và lý do trên cả hai phiên khi giao diện hiển thị được.
- **IA-UC07-02:** Để tạo tình huống lệch phiên bản, mở yêu cầu A ở PT, gửi B từ Học viên khi A chưa được xác nhận rồi thử xác nhận A. Nếu polling đã cập nhật B trước khi có thể thao tác trên A, ghi nhánh xác nhận cũ chưa quan sát được trên giao diện.
- **IA-UC11-02/03:** Chuẩn bị các buổi riêng cho đổi trực tiếp, nhắc/hủy, vắng mặt và kiểm tra chặn lưu trữ. Dùng một buổi có yêu cầu đổi lịch chờ để kiểm tra vô hiệu hóa khi PT đổi trực tiếp.

## 4. Thu thập minh chứng

### 4.1. Nguyên tắc chung

- Chụp ảnh đối với **trạng thái/kết quả quan trọng** (ví dụ nút Hoàn thành bị khóa trước giờ, thông báo từ chối, trạng thái sau khi hoàn thành, lịch được dời). Không cần chụp mọi bước.
- Quay video ngắn đối với các luồng nhiều bước hoặc liên quan hai vai trò: tạo yêu cầu đổi lịch → PT duyệt/từ chối; gửi liên hệ → PT xác nhận; tạo/hoàn thành buổi tập; đồng bộ giữa hai phiên.
- Ưu tiên dữ liệu test. Che/không chụp thông tin cá nhân thật, số điện thoại thật, mật khẩu, token, connection string hoặc thông tin đăng nhập.
- Mỗi minh chứng phải được ghi đường dẫn tương đối trong checklist tại đúng ca kiểm thử.
- Không sửa/xóa minh chứng lịch sử; nếu chạy lại, tạo thư mục đợt mới.

### 4.2. Cấu trúc thư mục đề xuất

```text
evidence/final-verification/
├── README.md
└── runs/
    └── YYYY-MM-DD_<commit7>/
        ├── checklist-filled.md       # bản sao checklist đã điền của đợt
        ├── summary.md                # tổng hợp PASS/FAIL/BLOCKED/NOT RUN và hạn chế
        ├── screenshots/
        ├── videos/
        └── logs/
```

- `YYYY-MM-DD` là ngày thực hiện; `<commit7>` là 7 ký tự đầu của commit hash.
- `logs/` dùng cho log kiểm thử tự động hoặc log môi trường của đợt nếu cần; không trộn log tự động vào kết quả checklist thủ công.
- Bản sao `checklist-filled.md` giúp cố định kết quả của đợt; checklist gốc tại `evidence/week-13/results/internal-acceptance-checklist.md` vẫn là nơi cập nhật kết quả.

### 4.3. Quy tắc đặt tên file

- Định dạng: `<MÃ-CA>_<STT>_<mô-tả-ngắn>.<phần mở rộng>`
- Dùng chữ thường, không dấu, nối bằng dấu gạch ngang, không khoảng trắng.
- Ví dụ:
  - `IA-UC04-01_01-button-disabled-before-end.png`
  - `IA-UC04-02_01-before-complete.png`
  - `IA-UC04-02_02-after-complete.png`
  - `IA-UC05-01_01-reschedule-flow.mp4`
  - `IA-UC07-02_01-stale-revision-rejected.png`
- Nhiều ảnh cho cùng một ca dùng `_01`, `_02`, … sau mã ca.

## 5. Sau khi thực hiện

1. Điền đầy đủ kết quả thực tế, trạng thái, đường dẫn minh chứng và ghi chú cho từng ca.
2. Điền bảng tổng hợp PASS/FAIL/BLOCKED/NOT RUN ở cuối checklist.
3. Ghi các hạn chế chưa giải quyết, ca chưa thực hiện được và lý do.
4. Tạo `summary.md` trong thư mục đợt, ghi ngày, commit, môi trường, số ca theo từng trạng thái và các hạn chế.
5. Chỉ sau khi có kết quả thực tế mới cập nhật báo cáo Word theo các nội dung đã chuẩn bị; không điền trước ngày, số ca PASS/FAIL hoặc tỷ lệ thành công.
6. Không kết luận “người dùng hài lòng” hoặc “hệ thống đáp ứng nhu cầu thực tế” từ kết quả kiểm thử nội bộ.

## 6. Ước tính thời gian

- Chuẩn bị môi trường/dữ liệu: khoảng 15–20 phút.
- Thực hiện 18 ca: khoảng 45–60 phút (tùy tốc độ thao tác và thời gian chờ điều kiện thời gian của UC-04/UC-11).
- Ghi kết quả, đối chiếu minh chứng và tổng hợp: khoảng 10–15 phút.
- **Tổng ước tính:** khoảng 70–95 phút cho một đợt hoàn chỉnh.
