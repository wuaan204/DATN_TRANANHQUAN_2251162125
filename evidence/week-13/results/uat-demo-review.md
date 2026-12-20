# Rà soát kiểm thử nghiệm thu nội bộ và video demo — Tuần 13

## 1. Kiểm thử nghiệm thu nội bộ

Sinh viên Trần Anh Quân xác nhận (ngày xác nhận thông tin: 20/12/2026; **không ghi nhận ngày thực hiện kiểm thử vì chưa được xác nhận**):

| Nội dung | Giá trị |
|---|---|
| Người thực hiện | Trần Anh Quân — sinh viên thực hiện đồ án |
| Phương pháp | Kiểm thử thủ công, trực tiếp sử dụng hệ thống với cả hai vai trò PT và học viên |
| Phạm vi | Các chức năng MVP và các Use Case nghiệp vụ chính |
| Tính chất | Kiểm thử nghiệm thu nội bộ do sinh viên tự thực hiện |
| Người dùng độc lập tham gia | **Chưa có** PT hoặc học viên thực tế tham gia đánh giá độc lập |
| 26 ảnh chụp giao diện 19/12/2026 | Chỉ phục vụ minh họa giao diện trong quyển đồ án, **không phải minh chứng UAT** |
| Kết quả từng ca / ngày kiểm thử | Chưa được cung cấp/xác nhận; không tự tạo — đã lập checklist 8 Use Case để sinh viên tự điền |

Chi tiết: `internal-acceptance-note.md` và `internal-acceptance-checklist.md`. Checklist giữ cột kết quả từng ca ở trạng thái trống/chưa xác nhận cho đến khi sinh viên tự kiểm tra và xác nhận. Trong repository không có báo cáo UAT độc lập với người dùng thực tế, không có danh sách người tham gia và không có kết quả từng ca UAT.

**Phân loại minh chứng:**
- Kiểm thử tự động: `evidence/week-13/logs/test-run.log` (316/316), bảng `experiments/results/`.
- Kiểm thử nghiệm thu nội bộ: `internal-acceptance-note.md` (ghi nhận phương pháp/phạm vi/giới hạn) + checklist chờ sinh viên xác nhận kết quả.
- Ảnh chụp giao diện: 26 ảnh ngày 19/12/2026 trong `evidence/week-11/screenshots/`, khai báo manifest E-W13-013…038 với `type: screenshot`, chỉ minh họa quyển đồ án, không gắn nhãn UAT.
- Video demo: `evidence/week-12/demo/demo_video.mp4` (bản nén đã commit), khai báo E-W13-041 với `type: demo_video`.

## 2. Video demo

- **File commit:** `evidence/week-12/demo/demo_video.mp4` (bản nén đã đưa vào repository; bản local `defense/demo_video.mp4` được ignore và giữ nguyên trên máy).
- **Metadata (ffprobe):** MP4, video H.264 1244×680 @ 60fps, **không có luồng audio**; thời lượng **156,171267 giây (2:36)**; dung lượng **65.825.543 bytes (~62,8 MiB)**.
- **Sử dụng:** làm minh chứng end-to-end và video dự phòng theo xác nhận của sinh viên.
- **Khai báo manifest:** E-W13-041 `type: demo_video`, `path: evidence/week-12/demo/demo_video.mp4`; file đã commit nên có thể truy cập khi clone repository từ xa (dung lượng dưới giới hạn 100 MB/file của GitHub).
- **Giới hạn cần lưu ý:** video nén **không có luồng audio**; thời lượng thực tế 2:36 lệch so với header kịch bản (3:25) và mốc cảnh (đến 08:25); ngày quay/commit video chưa được sinh viên xác nhận (không tự suy diễn).
- **Ghi chú nội dung video:** lời thuyết minh cảnh 11 nêu 316/316, khớp với kết quả tái lập tuần 13 hiện tại (316/316) sau khi đồng bộ 2 kiểm tra tĩnh frontend; cần sinh viên xác nhận video đã quay với phiên bản/log này nếu dùng lời thuyết minh đó.

## 3. Trạng thái và hạng mục còn thiếu

- **Đã có:** khai báo trung thực kiểm thử nghiệm thu nội bộ (phương pháp, người thực hiện, phạm vi, giới hạn); phân loại 26 ảnh là minh họa giao diện không phải UAT; video nén đã commit và khai báo manifest; checklist 8 Use Case chính.
- **Còn thiếu/chờ xác nhận:** (1) kết quả từng ca trong checklist 8 Use Case (do sinh viên tự điền); (2) ngày thực hiện kiểm thử nếu muốn ghi; (3) đánh giá độc lập của PT/học viên thực tế (không có trong phạm vi hiện tại); (4) xác nhận ngày quay/commit video và rà soát kịch bản lệch thời lượng/không audio; (5) duyệt cập nhật file Word quyển đồ án.
