# Hướng dẫn kiểm thử chấp nhận nội bộ và thu thập minh chứng — Final Verification

> **Trạng thái hiện tại:** tài liệu chuẩn bị cho P1-06. **Chưa thực hiện kiểm thử lại, chưa ghi nhận kết quả mới.** Checklist 18 ca đang ở trạng thái `NOT RUN`.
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

- Thực hiện đúng thứ tự gợi ý để tái sử dụng dữ liệu: **UC-01 → UC-03 → UC-02 → UC-11 → UC-04 → UC-05 → UC-06 → UC-07**. Có thể đổi thứ tự nếu vẫn bảo đảm điều kiện tiên quyết.
- Với mỗi ca: thực hiện đủ các bước, ghi **kết quả thực tế ngay sau khi thực hiện**, cập nhật trạng thái và đường dẫn minh chứng.
- Trạng thái:
  - `PASS`: kết quả thực tế khớp kết quả mong đợi và có minh chứng.
  - `FAIL`: kết quả không khớp; ghi rõ hiện tượng, bước tái hiện và minh chứng.
  - `BLOCKED`: không thực hiện được vì môi trường/dữ liệu/điều kiện trước; ghi lý do.
  - `NOT RUN`: chưa thực hiện.
- Không chuyển `FAIL`/`BLOCKED` thành `PASS` nếu chưa chạy lại và có minh chứng mới. Không sửa kết quả lịch sử.
- Nếu một ca không đủ dữ liệu để kiểm tra một nhánh ngoại lệ, ghi rõ phần chưa kiểm tra trong “Ghi chú”; không tự tạo kết quả.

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
