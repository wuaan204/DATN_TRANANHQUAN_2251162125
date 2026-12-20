# Báo cáo tuần 13 · 21/12–27/12/2026

**Giai đoạn:** NGHIỆM THU & VIẾT QUYỂN

**Trọng tâm tuần:** Viết quyển: chương kết quả, đánh giá, hạn chế; số liệu khớp bảng tái lập.

**Sản phẩm:** `thesis/`, `experiments/results/`, `evidence/week-13/`

## Đã làm (kèm số liệu)

- Rà soát read-only toàn bộ repository ở baseline commit `1cf04b0` (nhánh `main`), bảo toàn các thay đổi chưa commit của người dùng (file Word `docs/TRANANHQUAN_64HTTT3-BC_18-12-2026.docx`, `defense/demo_video.mp4`, 26 ảnh chụp 19/12/2026); đã khôi phục 23 ảnh minh chứng cũ từ git theo phê duyệt.
- Khởi tạo PostgreSQL 19 test cô lập local tại `127.0.0.1:55432/pt_manager_test`, áp đủ 3 migration; **không sử dụng production/audit/Neon**.
- Build lại trên HEAD `1cf04b0`:
  - Backend NestJS: thành công, exit 0, **13.459 ms**.
  - Frontend Vite (`vite build .`): thành công, exit 0, **14.617 ms** (Vite 12,64 s), **543 module**, JS **538,31 kB**, CSS **155,79 kB**.
- Chạy lại toàn bộ **28 tệp / 316 ca** kiểm thử tuần tự trên DB test cô lập:
  - **316/316 đạt (100%)**, 0 lỗi, 0 bỏ qua, 0 hủy, thời gian TAP 48,20 s, exit 0.
  - Toàn bộ **234/234 ca integration** đạt.
  - Lần chạy đầu trên HEAD đạt 314/316 do 2 kiểm tra tĩnh frontend lỗi thời sau refactor UI `1cf04b0` (`#305` phase5-frontend.test.cjs:91; `#309` phase6b-frontend.test.cjs:42); sau phê duyệt đã đồng bộ 2 kiểm tra tĩnh theo component `PackageSummaryCard` và câu chữ BMI/chiều cao tương đương, giữ nguyên assertion nghiệp vụ, không bỏ qua test; chi tiết tại `evidence/week-13/results/test-reproduction.md`.
- Cập nhật `scripts/reproduce_results.py` và `scripts/validate_g2.py` đọc log tuần 13; sinh lại `experiments/results/metrics_summary.csv/.md`: 10/10 tính năng theo đề cương (1 điều chỉnh Zalo OA), 8/8 model, 33/33 endpoint, build passed, test 316/316.
- Lập các báo cáo kết quả trong `evidence/week-13/results/`:
  - `requirement-traceability.md` — đối chiếu mục tiêu/yêu cầu/Use Case với chức năng, minh chứng, kết quả và hạn chế.
  - `thesis-review.md` — bảng đề xuất chỉnh sửa quyển đồ án (read-only) cho Chương 3, mục 4.1–4.3 và tài liệu nguồn.
  - `uat-demo-review.md` — rà soát kiểm thử nghiệm thu nội bộ và video demo.
  - `internal-acceptance-note.md` — ghi nhận trung thực kiểm thử nghiệm thu nội bộ do sinh viên Trần Anh Quân tự thực hiện thủ công trên cả hai vai trò PT/Học viên, phạm vi MVP/Use Case chính; chưa có PT/học viên thực tế tham gia đánh giá độc lập; 26 ảnh 19/12/2026 chỉ minh họa giao diện, không phải UAT.
  - `internal-acceptance-checklist.md` — checklist 8 Use Case chính (UC-01…UC-07, UC-11), cột kết quả từng ca để trống chờ sinh viên tự kiểm tra và xác nhận.
  - `test-reproduction.md` — log tái lập và xử lý 2 kiểm tra tĩnh frontend.
- Video demo đã nén và commit tại `evidence/week-12/demo/demo_video.mp4`, khai báo manifest `E-W13-041` (`type: demo_video`, `path: evidence/week-12/demo/demo_video.mp4`): 65.825.543 bytes (~62,8 MiB), 2:36 (156,17 s), 1244×680, H.264 (không có luồng audio). Bản `defense/demo_video.mp4` được ignore và giữ local.
- Rà soát read-only `docs/TRANANHQUAN_64HTTT3-BC_18-12-2026.docx` (Chương 3 và 4.1–4.3 đã có nội dung) và cập nhật bảng đề xuất tại `thesis-review.md` (gồm kiểm thử nội bộ vs UAT, ảnh minh họa không phải UAT, Polling, số liệu tuần 13, mã CI run, Word chưa sửa).
- Xác nhận **Polling chưa được triển khai**: không có `setInterval`/polling trong `src/my-app/src` hay `src/backend/src` (chỉ đồng hồ `clock.jsx`); đồng bộ hiện tại là request-time + tải lại sau thao tác, không WebSocket/SSE/push.

## Nhiệm vụ
- **W13-S01** (completed, 100%): Hoàn thiện báo cáo kết quả và đánh giá hệ thống PT Manager CRM.

## Minh chứng
- E-W13-001: `evidence/week-13/logs/test-run.log` — 316 ca, 316 đạt, 0 lỗi.
- E-W13-002/003: log build backend/frontend trên HEAD `1cf04b0`.
- E-W13-004/005: `experiments/results/metrics_summary.md` và `.csv` sinh từ log tuần 13.
- E-W13-006: `evidence/week-13/logs/environment.log`.
- E-W13-007: `evidence/week-13/results/test-reproduction.md`.
- E-W13-008: `evidence/week-13/results/requirement-traceability.md`.
- E-W13-009/010: `thesis-review.md` và bản Word quyển đồ án (chỉ đọc, chưa sửa).
- E-W13-011: `evidence/week-13/results/uat-demo-review.md`.
- E-W13-012: log áp dụng migration trên DB test cô lập.
- E-W13-013…038: 26 ảnh chụp giao diện ngày 19/12/2026 — chỉ minh họa quyển đồ án, **không phải UAT**.
- E-W13-039/040: log `validate_submission.py` và `validate_g2.py`.
- E-W13-041: video demo nén đã commit `evidence/week-12/demo/demo_video.mp4` (`type: demo_video`).
- E-W13-042/043: ghi nhận kiểm thử nghiệm thu nội bộ và checklist 8 Use Case chờ sinh viên xác nhận kết quả.

## Vướng mắc & hạng mục còn thiếu
- **Declaration trong `report.yaml` đang để `false/false` — chưa được sinh viên xác nhận; không tự xác nhận thay.**
- Checklist kiểm thử nghiệm thu nội bộ 8 Use Case chưa có kết quả từng ca và ngày kiểm thử (sinh viên tự điền); chưa có PT/học viên thực tế tham gia đánh giá độc lập.
- Video demo đã commit bản nén tại `evidence/week-12/demo/demo_video.mp4` (truy cập được từ xa); còn lưu ý kịch bản lệch thời lượng (3:25/8:25 so với 2:36), video nén không có luồng audio và ngày quay/commit video chưa xác nhận.
- File Word quyển đồ án chưa được chỉnh sửa theo bảng đề xuất (đúng yêu cầu không tự sửa Word); cần sinh viên phê duyệt.
- Validation: `validate_submission.py` OK; `validate_g2.py` 6/6 PASS (bao gồm G2-5 với video demo trong manifest).

## Kế hoạch tuần sau
- Sinh viên điền checklist 8 Use Case và xác nhận ngày kiểm thử nếu muốn ghi.
- Cập nhật quyển đồ án theo bảng đề xuất đã duyệt; rà soát kịch bản demo theo video nén (2:36, không audio) và xác nhận ngày quay/commit video.
- Chuẩn bị tuần 14: đóng băng sản phẩm (G3), slide bảo vệ và phương án dự phòng.
