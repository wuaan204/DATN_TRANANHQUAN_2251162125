# Checklist kiểm thử nghiệm thu nội bộ theo 8 Use Case chính

**Người thực hiện dự kiến:** Trần Anh Quân — sinh viên thực hiện đồ án  
**Phương pháp:** kiểm thử thủ công, trực tiếp sử dụng hệ thống với cả hai vai trò PT và học viên  
**Phạm vi:** 8 Use Case chính theo `docs/final/usecase-final.md` / `docs/final/usecase-review.md`  
**Bộ Use Case chính thức đã phê duyệt:** `UC-01, UC-02, UC-03, UC-04, UC-05, UC-06, UC-07, UC-11`. Trong đó **UC-11 là “Quản lý lịch buổi tập”** (Use Case chính); **UC-08 là “Xem thống kê tổng quan và cảnh báo chăm sóc”** (Use Case hỗ trợ, không nằm trong checklist này), cùng với UC-09, UC-10, UC-12 là các Use Case hỗ trợ. Tên các Use Case dưới đây đã chuẩn hóa theo đặc tả chính thức (`UC-07` = “Gửi và tiếp nhận yêu cầu liên hệ”).  
**Lưu ý:** Bảng dưới đây **để trống kết quả từng ca**; sinh viên tự kiểm tra và đánh dấu. Không tự tạo ngày kiểm thử, người tham gia hay kết quả chưa được xác nhận. Đây là kiểm thử nghiệm thu nội bộ, không phải UAT có người dùng thực tế.

| Mã UC | Tên Use Case | Nội dung kiểm tra chính | Minh chứng tham chiếu (tự động/ảnh) | Kết quả sinh viên xác nhận | Ghi chú |
|---|---|---|---|---|---|
| UC-01 | Đăng nhập hệ thống | Đăng nhập đúng vai trò PT/Học viên; sai thông tin bị từ chối; phân quyền và cách ly dữ liệu theo JWT | `tests/integration/rbac-isolation.test.cjs`, `phase4-http.test.cjs`, `phase6b-http.test.cjs`; ảnh `dang_nhap.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-02 | Quản lý hồ sơ và tài khoản học viên | Thêm/xem/sửa/gia hạn/lưu trữ hồ sơ; tạo tài khoản học viên; đồng bộ tên/SĐT; chặn trùng SĐT; giữ lịch sử | `phase4-business.test.cjs`, `phase4-concurrency.test.cjs`, `phase4-http.test.cjs`; ảnh `them_hocvien.jpg`, `chitiet_hocvien.jpg`, `dsach_hocvien.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-03 | Thiết lập lịch làm việc và khung giờ bận | Cấu hình 7 ngày T2–CN; bật/tắt khung giờ; chặn ngày/khung; khung bận hiển thị an toàn cho Học viên | `phase2-business.test.cjs`, `unit/availability.test.cjs`, `phase6b-http.test.cjs`; ảnh `lichlamviec.jpg`, `chankhunggio.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-04 | Xác nhận hoàn thành buổi tập và trừ gói tập | Hoàn thành buổi còn `Sắp tới`; trừ đúng 1 buổi; đồng bộ tiến độ các buổi còn lại; chuyển `Hết hạn` khi đủ gói; vô hiệu hóa yêu cầu đổi lịch chờ | `phase1c-db.test.cjs`, `phase2-business.test.cjs`, `phase2-concurrency.test.cjs`, `unit/business-rules.test.cjs`; ảnh `truochoanthanh.jpg`, `sau_hoanthanh.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-05 | Gửi yêu cầu đổi lịch tập | Học viên chọn buổi của mình, xem khung khả dụng ẩn danh, gửi yêu cầu `Chờ PT duyệt`; lý do tùy chọn; chặn trùng yêu cầu chờ | `phase3-reschedule.test.cjs`, `phase3-concurrency.test.cjs`, `rbac-isolation.test.cjs`; ảnh `chon_lichmoi.jpg`, `cho_pt_duyet.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-06 | Phê duyệt/từ chối yêu cầu đổi lịch | PT kiểm tra lại khung, duyệt/từ chối; xung đột khung trả 409; buổi đổi ngày/giờ; giữ trạng thái Zalo; trạng thái `INVALIDATED` khi hết hiệu lực | `phase3-reschedule.test.cjs`, `phase3-concurrency.test.cjs`, `phase6b-http.test.cjs`; ảnh `pt_duyet_doilich.jpg`, `ketqua_doilich.jpg`, `lichsu_doilich.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-07 | Gửi và tiếp nhận yêu cầu liên hệ | Học viên gửi nội dung vào CRM mô phỏng; bật cờ chờ liên hệ; PT mở Zalo và xác nhận theo `zaloRevision`; không phải chat 2 chiều/OA thật | `phase5-business.test.cjs`, `phase5-concurrency.test.cjs`, `phase5-http.test.cjs`, `phase6b-http.test.cjs`; ảnh `chat_zalo_pt.jpg`, `lienhe_pt.jpg`, `lichsu_tuongtac.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |
| UC-11 | Quản lý lịch buổi tập | Tạo/xem/đổi trực tiếp/hủy/vắng/nhắc lịch; chống trùng khung; kiểm tra số buổi có thể đặt; buổi quá giờ cảnh báo và không hiện là buổi kế tiếp | `phase2-business.test.cjs`, `phase3-reschedule.test.cjs`, `phase4-concurrency.test.cjs`, `unit/business-rules.test.cjs`; ảnh `lich_tap.jpg`, `taobuoitap_1.jpg`, `tao_buoitap2.jpg` | ☐ Đạt ☐ Không đạt ☐ Chưa kiểm tra | |

## Xác nhận của sinh viên

- **Ngày kiểm thử (nếu ghi):** ........................................
- **Kết quả tổng hợp:** ................................................................
- **Ca không đạt / ghi chú xử lý:** ................................................................
- **Xác nhận của sinh viên:** ........................................
