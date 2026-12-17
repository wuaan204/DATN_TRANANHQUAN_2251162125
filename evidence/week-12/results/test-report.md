# Báo cáo kiểm thử toàn hệ thống PT Manager CRM

Ngày thực hiện: 2026-12-17 (giờ Việt Nam, UTC+7)

## 1. Commit và mã nguồn được kiểm thử

- Commit HEAD: `a5ebc7b100b3394d84a8967664549a7f4a0cdd00` (`a5ebc7b`)
- Nhánh: `main`
- Thông điệp commit: `feat: allow anytime session completion and keep completed slots occupied`
- Thời điểm commit: `2026-12-17 18:21:12 +0700`
- Trạng thái working tree khi build/test: có các thay đổi chưa commit sau đây và **đều được đưa vào lần kiểm thử này**:
  - `.github/workflows/run-tests.yml` — bổ sung `--test-concurrency=1` khi chạy bộ test (sửa trong quá trình khắc phục).
  - `src/my-app/package-lock.json` — sinh lại để đồng bộ với npm 10 trên Node 22 của GitHub Actions (sửa trong quá trình khắc phục).
  - `src/backend/src/common/seed-data.ts` — thay đổi có sẵn trong working tree trước khi bắt đầu kiểm thử (không do quá trình kiểm thử tạo ra, không bị sửa/xóa).

## 2. Môi trường kiểm thử

| Thành phần | Giá trị thực tế |
|---|---|
| Hệ điều hành | Microsoft Windows 11 Pro, phiên bản 10.0.22621, 64-bit |
| Múi giờ | SE Asia Standard Time (UTC+7) |
| Node.js | v24.22.1 |
| npm | 11.19.1 |
| npm dùng tái hiện CI | npm 10.9.2 (tương ứng `actions/setup-node` Node 22 trong GitHub Actions) |
| PostgreSQL | PostgreSQL 17.6 chạy cục bộ, riêng biệt cho kiểm thử |
| Địa chỉ test DB | `127.0.0.1:55432`, database `pt_manager_test`, user `pt_test`, schema `public` |
| Migration đã áp dụng | `20261217000000_baseline_schema`, `20261217000100_phase1b_additive`, `20261217000200_phase1d_constraints` |
| Biến môi trường test | `TEST_DATABASE_URL`, `TEST_DATABASE_NAME=pt_manager_test`, `TEST_DB_CONFIRM=PT_MANAGER_TEST`, `DATABASE_URL` trỏ của test DB cục bộ |

**Nguyên tắc an toàn dữ liệu:** Database production trong `src/backend/.env` và database audit trong `src/backend/.env.audit` (Neon) **không được sử dụng**. Các lệnh Prisma và bộ test đều chạy với biến môi trường trỏ tới PostgreSQL cục bộ `127.0.0.1:55432/pt_manager_test`; log migration ghi rõ datasource là database `pt_manager_test` tại `127.0.0.1:55432`. Bộ test cũng có cơ chế fail-closed trong `tests/helpers/test-db.cjs` để từ chối chạy nếu trùng production/audit.

## 3. Kiểm tra và khắc phục lỗi GitHub Actions

### 3.1. Kết quả CI hiện tại

- Workflow run thất bại gần nhất: `50041076331` tại commit `a5ebc7b`.
- Các bước `Install backend dependencies`, `Generate Prisma Client`, `Apply migrations`, `Build backend` đều thành công.
- Bước **`Install frontend dependencies` thất bại**; các bước `Build frontend` và `Run full automated tests` bị bỏ qua.

### 3.2. Nguyên nhân

Tái hiện bằng npm 10.9.2 trên chính `package.json` và `package-lock.json` của commit HEAD:

```text
npm error code EUSAGE
npm error `npm ci` can only install packages when your package.json and package-lock.json or npm-shrinkwrap.json are in sync.
npm error Missing: yaml@2.9.1 from lock file
```

`package-lock.json` của frontend được tạo bởi npm 11 (Node 24) và thiếu gói phụ thuộc bắc cầu `yaml@2.9.1`. npm 10 đi kèm Node 22 trên runner `ubuntu-latest` kiểm tra chặt chẽ và từ chối cài đặt với mã `EUSAGE`.

### 3.3. Hướng xử lý và minh chứng

1. Sinh lại `src/my-app/package-lock.json` bằng `npx npm@10.9.2 install --package-lock-only` (bổ sung `yaml@2.9.1` và các optional dependency theo nền tảng còn thiếu).
2. Bổ sung `--test-concurrency=1` trong `.github/workflows/run-tests.yml` để các file test dùng chung một test DB chạy tuần tự, tránh tranh chấp dữ liệu (chi tiết ở mục 5.3).
3. Minh chứng:
   - Trước khi sửa: `evidence/week-12/logs/ci-frontend-install-before-fix.log` — `npm ci --dry-run` với npm 10.9.2 trả mã `1`, lỗi `Missing: yaml@2.9.1 from lock file`.
   - Sau khi sửa: `evidence/week-12/logs/ci-frontend-install-after-fix.log` — `npm ci --dry-run` với npm 10.9.2 trả mã `0`.
   - Cài đặt thực tế trong `src/my-app`: `evidence/week-12/logs/frontend-npm-ci.log` — `npm ci` thành công, mã thoát `0`, thời gian ~61,11 giây.

## 4. Kết quả build frontend và backend

| Hạng mục | Lệnh | Kết quả | Thời gian | Log |
|---|---|---|---|---|
| Backend dependencies | `npm ci` (trong `src/backend`) | Thành công, exit 0 | 304,70 s | `evidence/week-12/logs/backend-npm-ci.log` |
| Prisma Client | `npx prisma generate` | Thành công, exit 0 | 36,76 s | `evidence/week-12/logs/prisma-generate.log` |
| Migration test DB | `npx prisma migrate deploy` | Thành công, áp dụng 3 migration, exit 0 | 5,06 s | `evidence/week-12/logs/prisma-migrate-deploy.log` |
| **Build backend** | `npm run build` (NestJS `nest build`) | **Thành công, exit 0**; sinh 204 file trong `src/backend/dist`, có `dist/main.js` | 20,00 s | `evidence/week-12/logs/backend-build.log` |
| Frontend dependencies | `npm ci` (trong `src/my-app`) | Thành công, exit 0 | 84,55 s | `evidence/week-12/logs/frontend-npm-ci.log` |
| **Build frontend** | `npm run build` (`vite build .`, chạy không có `.env` để mô phỏng CI) | **Thành công, exit 0**; `www/index.html` + assets (JS 568,50 kB, CSS 151,67 kB), 5 file | 9,61 s (Vite 7,84 s) | `evidence/week-12/logs/frontend-build.log` |

Ghi chú: build chỉ có cảnh báo không chặn build (Prisma báo `package.json#prisma` deprecated; Vite/Tailwind/Sass cảnh báo deprecated và chunk JS > 500 kB). Không có lỗi biên dịch.

## 5. Kết quả kiểm thử tự động

### 5.1. Tổng hợp chung (lần chạy chính thức — chạy tuần tự)

| Chỉ số | Giá trị |
|---|---:|
| Tổng số file test | 28 (17 integration + 11 unit) |
| Tổng số ca kiểm thử | **316** |
| Số ca đạt | **316** |
| Số ca không đạt | **0** |
| Số ca bị bỏ qua | **0** |
| Số ca hủy | **0** |
| Tỷ lệ đạt | **100% (316/316)** |
| Thời gian theo TAP (`duration_ms`) | **33.007,84 ms (~33,01 s)** |
| Thời gian chạy thực tế (wall clock) | **33,124 s** |
| Mã thoát | **0** |
| Log TAP đầy đủ | `evidence/week-12/logs/test-run.log` |
| Log từng file | `evidence/week-12/logs/per-file-<tên>.log` (28 file) |

Lệnh chạy chính thức:

```bash
node --test --test-concurrency=1 --test-reporter=tap \
  tests/integration/phase1c-db.test.cjs \
  ... (đủ 28 file tests/**/*.test.cjs)
```

Tất cả integration test chạy trên PostgreSQL test riêng (đã migrate đủ 3 migration từ database mới tạo lại) và HTTP test khởi động NestJS thật trên cổng ngẫu nhiên.

### 5.2. Kết quả theo nhóm nghiệp vụ

| Nhóm nghiệp vụ | File test | Tổng | Đạt | Không đạt | Bỏ qua |
|---|---|---:|---:|---:|---:|
| CSDL nền tảng, canonical date, ràng buộc, đồng thời & hợp đồng schema/API | `phase1c-db`, `phase1d-constraints`, `phase1d-concurrency`, `schema-api-contract` | 40 | 40 | 0 | 0 |
| Buổi tập, lịch làm việc, Availability & quy tắc nghiệp vụ/ngày giờ | `phase2-business`, `unit/availability`, `unit/business-rules`, `unit/date-timezone`, `unit/phase1c-date`, `unit/phase1c-status-crm` | 92 | 92 | 0 | 0 |
| Đổi lịch tập (gửi/duyệt/từ chối/hết hiệu lực, đồng thời, tương thích frontend) | `phase3-reschedule`, `phase3-concurrency`, `phase3-frontend` | 33 | 33 | 0 | 0 |
| Quản lý học viên, gói tập, gia hạn, lưu trữ, HTTP auth/CRUD & đồng thời | `phase4-business`, `phase4-concurrency`, `phase4-http`, `phase4-frontend` | 47 | 47 | 0 | 0 |
| CRM/Zalo, Dashboard, InBody, lịch sử tương tác, Client Portal & đồng thời/HTTP | `phase5-business`, `phase5-concurrency`, `phase5-http`, `phase5-frontend` | 54 | 54 | 0 | 0 |
| Phase 6B — regression nghiệp vụ/HTTP, seed fixture & contract frontend | `phase6b-business`, `phase6b-http`, `phase6b-seed`, `phase6b-frontend` | 19 | 19 | 0 | 0 |
| Phân quyền RBAC & cô lập dữ liệu 2 vai trò | `rbac-isolation` | 25 | 25 | 0 | 0 |
| Tiện ích dùng chung & tương thích frontend | `phone`, `frontend-compat` | 6 | 6 | 0 | 0 |
| **Tổng cộng** | **28 file** | **316** | **316** | **0** | **0** |

Theo tầng kiểm thử:

| Tầng | Số file | Tổng ca | Đạt | Không đạt | Bỏ qua |
|---|---:|---:|---:|---:|---:|
| Unit Test | 11 | 82 | 82 | 0 | 0 |
| Integration Test (PostgreSQL + HTTP thật) | 17 | 234 | 234 | 0 | 0 |

### 5.3. Các ca không đạt ghi nhận trong lần chạy song song đầu tiên và hướng xử lý

Lần chạy đầu tiên bằng lệnh mặc định `node --test` (chạy song song nhiều file theo mặc định của Node 24) cho kết quả **314/316 đạt, 2 không đạt, 0 bỏ qua** (log: `evidence/week-12/logs/test-run-parallel-failed.log`). Hai ca không đạt đều thuộc `tests/integration/phase4-http.test.cjs`:

1. **A7 — CLIENT không được đọc dữ liệu học viên khác**: lỗi `Foreign key constraint violated on the constraint: User_clientId_fkey` khi tạo `User` sau `Client`.
2. **C-HTTP — Gia hạn gói qua HTTP**: lỗi `Unique constraint failed on the fields: (phone)` khi tạo client test.

**Nguyên nhân:** lỗi do tranh chấp dữ liệu giữa các file test chạy song song trên cùng một test DB, không phải lỗi logic nghiệp vụ:

- `phase4-business.test.cjs` dọn dữ liệu với điều kiện `name startsWith 'Phase 4 '`; điều kiện này khớp cả client do `phase4-http.test.cjs` tạo (`Phase 4 HTTP ...`) nên client bị xóa giữa chừng, dẫn tới vi phạm khóa ngoại `User_clientId_fkey` khi file HTTP tạo `User`.
- Hàm `makeUniquePhone()` dùng `Date.now()` + 1 chữ số ngẫu nhiên; khi 28 file chạy song song, nhiều tiến trình tạo số điện thoại trùng nhau dẫn tới vi phạm unique `phone`.

**Hướng xử lý:** không sửa/xóa/bỏ qua test nào. Chạy bộ test tuần tự bằng cờ chính thức của Node `--test-concurrency=1` và cập nhật lệnh này vào workflow GitHub Actions. Kết quả chạy tuần tự lại toàn bộ 28 file: **316/316 đạt, exit 0**. Chạy riêng từng file cũng cho 28/28 file đạt (xem `per-file-summary.csv` và log từng file).

## 6. Danh sách minh chứng trong `evidence/week-12/`

| File | Nội dung |
|---|---|
| `results/test-report.md` | Báo cáo tổng hợp này |
| `logs/environment.log` | Commit, môi trường, cấu hình test DB, kết quả tổng hợp |
| `logs/ci-frontend-install-before-fix.log` | Tái hiện lỗi npm 10 thiếu `yaml@2.9.1` trước khi sửa |
| `logs/ci-frontend-install-after-fix.log` | Kiểm tra npm 10 sau khi sinh lại lockfile (exit 0) |
| `logs/ci-run-50088729608-job.log` | Log job GitHub Actions cho thấy lỗi `zmp build` yêu cầu đăng nhập |
| `logs/ci-run-50090009067-success.log` | Log job GitHub Actions lần chạy thành công cuối cùng trên commit `5da8fdf` |
| `logs/backend-npm-ci.log` | Cài dependency backend |
| `logs/prisma-generate.log` | Sinh Prisma Client |
| `logs/prisma-migrate-deploy.log`, `logs/prisma-migrate-deploy-fresh.log` | Áp dụng 3 migration lên PostgreSQL test cục bộ |
| `logs/backend-build.log` | Build backend thành công |
| `logs/frontend-npm-ci.log` | Cài dependency frontend thành công |
| `logs/frontend-build.log` | Build frontend thành công |
| `logs/test-run.log` | Log TAP đầy đủ lần chạy chính thức 316/316 |
| `logs/test-run-parallel-failed.log` | Log lần chạy song song 314/316 (2 ca không đạt do tranh chấp test DB) |
| `logs/per-file-*.log` | 28 log TAP chạy riêng từng file |
| `logs/per-file-summary.csv`, `logs/per-file-summary.json` | Bảng tổng hợp số ca và thời gian từng file |

## 7. Bổ sung sau khi push CI (commit `dd61a52` và `0d3b2b4`)

Sau khi push commit `dd61a52`, workflow `Run tests` (run `50086928922`) đã qua bước `Install frontend dependencies`, nhưng bước `Build frontend` thất bại. Log job CI (`evidence/week-12/logs/ci-run-50088729608-job.log` cho lần chạy kế tiếp) cho thấy nguyên nhân thực tế:

```text
> zmp build
? Error building project
Error: Permission denied. Please login again. (Tips: Run 'zmp login')
```

Nguyên nhân: lệnh `zmp build` của Zalo Mini App CLI gọi API `app/get-info` / `getLatestVersion` và yêu cầu `APP_ID` + `ZMP_TOKEN` (nằm trong `.env` bị gitignore, không có trên runner CI). Bản thân `zmp-vite-plugin` không cần xác thực khi build.

Đã khắc phục cuối cùng bằng cách:

- Đổi script `build` trong `src/my-app/package.json` từ `zmp build` sang `vite build .` (dùng `vite` + `zmp-vite-plugin` đã có sẵn, vẫn xuất `www/` và `app-config.json` như cũ, không cần token).
- Bỏ thử nghiệm `zmp-cli` khỏi `devDependencies` để tránh kéo thêm hơn 1.000 gói không cần thiết; cập nhật `src/my-app/package-lock.json` bằng npm 10.9.2.
- Kiểm tra lại: `npm ci` exit 0; `npm run build` chạy khi tạm ẩn `.env` (mô phỏng đúng môi trường CI không có token) exit 0; `npx npm@10.9.2 ci --dry-run` exit 0.
- Kết quả test 316/316 giữ nguyên vì thay đổi chỉ ở pipeline build frontend, không sửa mã nghiệp vụ hay test.

Sau khi push commit `5da8fdf`, workflow `Run tests` trên GitHub Actions (run `50090009067`) đã **thành công toàn bộ**: `Install frontend dependencies`, `Build frontend`, `Run full automated tests (real PostgreSQL + HTTP)` đều `success`; log test trên CI ghi nhận `# tests 316`, `# pass 316`, `# fail 0`, `# skipped 0` (log: `evidence/week-12/logs/ci-run-50090009067-success.log`).
