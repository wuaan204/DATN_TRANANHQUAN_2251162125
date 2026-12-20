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
- Video demo: `defense/demo_video.mp4`, khai báo E-W13-041 với `type: demo_video`.

## 2. Video demo

- **File:** `defense/demo_video.mp4` (local, untracked; **không commit/push** theo xác nhận của sinh viên).
- **Metadata (ffprobe):** MP4, video H.264 1310×716 @ 60fps, audio AAC; thời lượng **400,831979 giây (6:41)**; dung lượng **497.391.801 bytes (~474 MiB)**.
- **Sử dụng:** làm minh chứng end-to-end và video dự phòng theo xác nhận của sinh viên.
- **Khai báo manifest:** đã thêm E-W13-041 `type: demo_video`, `path: defense/demo_video.mp4` (theo schema manifest hiện có; không cần tải lên dịch vụ ngoài nếu hệ thống kiểm tra chấp nhận file local).
- **Giới hạn cần lưu ý:** file chưa được commit và nằm trên máy local; nếu hệ thống chấm tiến độ từ xa không truy cập được file local, sinh viên cần quyết định phương án lưu trữ ngoài (Drive/YouTube không công khai) và khai báo `url` thay/bổ sung. Ngày quay và commit tại thời điểm quay chưa được sinh viên xác nhận; không tự suy diễn.
- **Kịch bản demo:** header ghi mục tiêu 3:25, mốc cảnh đến 08:25, trong khi video thực tế 6:41; cần sinh viên rà soát/đối chiếu nếu dùng kịch bản để thuyết minh. Đã bổ sung mục “Thông tin kỹ thuật cốt lõi cần nêu” và ghi chú tuần 13 trong `defense/demo-script.md` để validator kiểm tra được nội dung kỹ thuật.
- **Ghi chú nội dung video:** lời thuyết minh cảnh 11 nêu 316/316, khớp với kết quả tái lập tuần 13 hiện tại (316/316) sau khi đồng bộ 2 kiểm tra tĩnh frontend; cần sinh viên xác nhận video đã quay với phiên bản/log này.

## 3. Trạng thái và hạng mục còn thiếu

- **Đã có:** khai báo trung thực kiểm thử nghiệm thu nội bộ (phương pháp, người thực hiện, phạm vi, giới hạn); phân loại 26 ảnh là minh họa giao diện không phải UAT; khai báo video local vào manifest; checklist 8 Use Case chính.
- **Còn thiếu/chờ xác nhận:** (1) kết quả từng ca trong checklist 8 Use Case (do sinh viên tự điền); (2) ngày thực hiện kiểm thử nếu muốn ghi; (3) đánh giá độc lập của PT/học viên thực tế (không có trong phạm vi hiện tại); (4) xác nhận ngày quay/commit video; (5) quyết định lưu trữ ngoài nếu chấm từ xa không truy cập được file local; (6) duyệt cập nhật file Word quyển đồ án.
