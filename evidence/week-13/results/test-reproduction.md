# Tái lập kết quả build và kiểm thử — Tuần 13

**Phiên bản kiểm thử:** commit `1cf04b0d553d204844030d6c40f7a16917a49164` (`1cf04b0`) + cập nhật 2 kiểm tra tĩnh frontend đã được phê duyệt trong working tree (không commit)
**Thời điểm chạy:** 2026-12-20 (giờ Việt Nam, UTC+7)
**Môi trường:** Windows 11 Pro, Node.js v24.22.1, npm 11.19.1, PostgreSQL 19 local cluster tạm `127.0.0.1:55432`, database `pt_manager_test` (cô lập hoàn toàn; không dùng `.env`, `.env.audit` hay `.env.test` Neon).

## 1. Chuẩn bị database kiểm thử

- Khởi tạo cluster PostgreSQL 19 tạm tại thư mục temp với xác thực `trust` chỉ trên `127.0.0.1:55432`.
- Tạo database `pt_manager_test`.
- Chạy `npx prisma migrate deploy` với `DATABASE_URL` trỏ database test local; áp đủ 3 migration:
  - `20261217000000_baseline_schema`
  - `20261217000100_phase1b_additive`
  - `20261217000200_phase1d_constraints`
- Log: `evidence/week-13/logs/prisma-migrate-deploy.log`.

## 2. Build

| Hạng mục | Lệnh | Kết quả | Thời gian đo | Log |
|---|---|---|---:|---|
| Backend | `npm run build` (`nest build`) | Thành công, exit 0 | 13.459 ms | `evidence/week-13/logs/backend-build.log` |
| Frontend | `npm run build` (`vite build .`) | Thành công, exit 0 | 14.617 ms (Vite 12,64 s) | `evidence/week-13/logs/frontend-build.log` |

Frontend build ghi nhận **543 module**, JS bundle **538,31 kB** (vẫn có cảnh báo >500 kB), CSS **155,79 kB**.

## 3. Kiểm thử tự động — kết quả cuối

Lệnh chạy tuần tự:

```bash
node --test --test-concurrency=1 --test-reporter=tap <28 tệp tests/**/*.test.cjs>
```

| Chỉ số | Giá trị |
|---|---:|
| Tổng số tệp | 28 (11 unit + 17 integration) |
| Tổng số ca | 316 |
| Đạt | 316 |
| Không đạt | 0 |
| Bỏ qua / hủy | 0 / 0 |
| Tỷ lệ đạt | 100% |
| Thời gian TAP | 48.204,56 ms |
| Wall clock | 48,352 s |
| Mã thoát | 0 |
| Log | `evidence/week-13/logs/test-run.log` |

**Phân tầng:** toàn bộ 17 tệp integration (234 ca, gồm PostgreSQL test thật + HTTP NestJS thật) đạt 234/234; toàn bộ 11 tệp unit (82 ca) đạt 82/82.

## 4. Lần chạy đầu và xử lý 2 kiểm tra tĩnh frontend lỗi thời

Lần chạy đầu trên HEAD `1cf04b0` đạt **314/316**; 2 ca không đạt đều là kiểm tra tĩnh frontend đọc trực tiếp file cũ, không phải lỗi nghiệp vụ backend/API (234/234 integration đạt):

1. **Ca #305 — `tests/unit/phase5-frontend.test.cjs:91`:** commit `1cf04b0` tách nhãn gói tập (`Buổi còn lại`, `Đã đặt chưa kết thúc`, `Có thể đặt thêm`, `Đã sử dụng`) sang component dùng chung `src/my-app/src/components/client/package-summary.jsx`; `home.jsx`/`profile.jsx` chỉ truyền props. Test cũ vẫn tìm chuỗi trực tiếp trong hai file trang.
2. **Ca #309 — `tests/unit/phase6b-frontend.test.cjs:42`:** commit `1cf04b0` đổi câu chữ UI thành `Hỗ trợ tính BMI, không lưu lịch sử.` và `Chiều cao chỉ dùng để tính BMI tạm thời, không được lưu vào lịch sử.`; test cũ vẫn tìm cụm `Chiều cao hỗ trợ tính BMI` và `Không lưu vào lịch sử`.

**Xử lý đã được sinh viên phê duyệt:** đồng bộ 2 kiểm tra tĩnh, không nới lỏng assertion nghiệp vụ và không bỏ qua test:

- `phase5-frontend.test.cjs`: kiểm tra `home.jsx`/`profile.jsx` truyền `scheduledSessions={scheduledSessions}`, `availableToBook={availableToBook}` vào `PackageSummaryCard`; kiểm tra nhãn tách biệt nằm trong `components/client/package-summary.jsx`.
- `phase6b-frontend.test.cjs`: kiểm tra câu chữ tương đương hiện tại (`Chiều cao chỉ dùng để tính BMI` và `không (?:được )?lưu (?:vào )?lịch sử`).
- Chạy lại toàn bộ 28 tệp/316 ca trên DB test cô lập: **316/316 đạt, exit 0**. Không sửa mã nguồn ứng dụng, schema, API hay giao diện.
