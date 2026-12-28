# DATN-K64-SV107 — PT Manager CRM (Zalo Mini App + NestJS + Prisma + Neon)

Đồ án tốt nghiệp: **Zalo Mini App hỗ trợ Personal Trainer quản lý khách hàng và theo dõi tiến độ tập luyện**.

- Ứng dụng: React 18 + Vite 5 + Tailwind CSS + `zmp-ui`, chạy trong Zalo Mini App.
- API: NestJS 11 (Controller → Service → Prisma), JWT + phân quyền `PT` / `CLIENT`.
- Dữ liệu: PostgreSQL trên Neon qua Prisma 6.19.3.
- Loại đồ án theo GPRS: `web_application`.

## Tài khoản demo

| Vai trò | SĐT | Mật khẩu |
|---|---|---|
| PT (quản trị) | `0900000000` | `123456` |
| Học viên | `0901 234 567` | `123456` |

> Đây là tài khoản seed cho demo/bảo vệ. Phải đổi mật khẩu và `JWT_SECRET` trước khi triển khai thật.

## Cấu trúc repository

```
.
├── src/
│   ├── backend/              # NestJS API + Prisma
│   │   ├── prisma/
│   │   │   ├── schema.prisma # 8 model
│   │   │   └── seed.ts       # seed PT, học viên, lịch làm việc
│   │   └── src/
│   │       ├── auth/         # đăng nhập, JWT, RolesGuard
│   │       ├── clients/      # hồ sơ học viên, Zalo CRM
│   │       ├── sessions/     # buổi tập, khung giờ, Availability Engine
│   │       ├── inbody/       # chỉ số InBody
│   │       ├── interactions/ # ghi chú tương tác
│   │       ├── dashboard/    # số liệu tổng hợp
│   │       ├── reschedule-requests/
│   │       ├── client-portal/
│   │       ├── work-schedule/
│   │       └── prisma/
│   └── my-app/               # Zalo Mini App
│       ├── src/
│       │   ├── pages/        # màn hình PT
│       │   ├── pages/client/ # Cổng Học viên
│       │   ├── components/
│       │   ├── context/      # AppContext
│       │   └── services/     # api.js
│       ├── app-config.json
│       └── zmp-cli.json
├── docs/                     # tài liệu phân tích, thiết kế, kiểm thử
├── reports/                  # báo cáo tuần (GPRS)
├── evidence/                 # minh chứng tuần
├── ai-logs/                  # khai báo sử dụng AI
├── schemas/                  # JSON Schema cho report/manifest/ai-log
├── scripts/                  # validate_submission.py, validate_g2.py, reproduce_results.py
├── tests/                    # test tự động backend (node:test)
└── project.yaml
```

## Yêu cầu môi trường

- Node.js LTS + npm.
- Một database PostgreSQL (khuyến nghị Neon) hoặc PostgreSQL chạy local.
- Python 3.10+ nếu muốn chạy script kiểm tra báo cáo.
- Bash nếu muốn dùng `src/my-app/init.sh` trên macOS/Linux/WSL.

## 1. Chạy backend

```bash
cd src/backend
npm install

# Tạo file môi trường
cp .env.example .env          # macOS/Linux/WSL
# PowerShell: Copy-Item .env.example .env
```

Sửa `src/backend/.env`:

| Biến | Ý nghĩa | Ví dụ |
|---|---|---|
| `PORT` | Cổng API | `4000` |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL | `postgresql://user:pass@host/db?sslmode=require` |
| `JWT_SECRET` | Khóa ký JWT | chuỗi ngẫu nhiên dài |
| `FRONTEND_URL` | Origin deploy thật (tùy chọn) | `https://your-app.example` |

Khởi tạo CSDL và chạy:

```bash
npm run prisma:generate     # sinh Prisma Client
npm run prisma:push         # đồng bộ schema lên database
npm run prisma:seed         # PT + 5 học viên + 7 lịch làm việc
npm run start:dev           # chế độ watch, http://localhost:4000/api
```

Kiểm tra nhanh:

```bash
curl http://localhost:4000/api/health
# {"status":"ok","database":"connected"}
```

Build production:

```bash
npm run build
npm run start:prod
```

> `npm run prisma:migrate` có sẵn nếu muốn dùng migration thay vì `db push`.
> `npm run prisma:studio` mở giao diện xem dữ liệu.

## 2. Chạy Zalo Mini App

```bash
cd src/my-app
npm install

cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```

`src/my-app/.env`:

```dotenv
VITE_API_URL=http://localhost:4000/api
```

Chạy simulator:

```bash
npm start
```

- Ứng dụng mở ở `http://localhost:3000`, iframe Zalo Simulator ở `http://localhost:2999`.
- Nếu backend chạy ở địa chỉ khác, đổi `VITE_API_URL` tương ứng (ví dụ URL tunnel khi test trên máy thật).

Build gói Mini App:

```bash
npm run build     # kết quả trong src/my-app/www/
```

Kiểm tra môi trường tự động (macOS/Linux/WSL):

```bash
./init.sh         # npm install + build
```

Trên Windows PowerShell, dùng trực tiếp `npm install` và `npm run build`.

Đăng nhập/deploy bằng Zalo CLI (cần tài khoản Zalo và app đã đăng ký):

```bash
npm run login
npm run deploy
```

## 3. Thứ tự chạy

1. Backend: `prisma:generate` → `prisma:push` → `prisma:seed` → `start:dev`.
2. Mini App: `npm start`.
3. Đăng nhập bằng tài khoản PT hoặc học viên ở trên.

Nếu backend đổi địa chỉ, cập nhật `VITE_API_URL` rồi khởi động lại `npm start`.

## 4. Kiểm thử và kiểm tra

```bash
# Kiểm tra cấu trúc repo + project.yaml
python scripts/validate_submission.py --structure

# Kiểm tra schema báo cáo tuần, manifest minh chứng, ai-log
python scripts/validate_submission.py --reports

# Chạy cả hai (mặc định)
python scripts/validate_submission.py

# Kiểm tra gói MVP 6 hạng mục của cửa G2
python scripts/validate_g2.py

# Sinh lại bảng số G2 từ log đo thật (không cần Internet/database)
python scripts/reproduce_results.py
```

Chạy test tự động (backend phải build trước để test dùng đúng mã đã biên dịch):

```bash
cd src/backend && npm run build && cd ../..
node --test --test-concurrency=1 --test-reporter=tap "tests/**/*.test.cjs"
```

Cài phụ thuộc Python nếu thiếu:

```bash
python -m pip install pyyaml jsonschema
```

CI trong `.github/workflows/` chạy đúng các lệnh trên khi push/pull request.

Build phải qua trước khi coi là hoàn thành thay đổi:

```bash
cd src/backend && npm run build
cd src/my-app && npm run build
```

> Bộ test tự động nằm trong `tests/unit` và `tests/integration` (31 tệp, 346 ca `node:test`, chạy trên `src/backend/dist`). Lần chạy P1-02 ngày 26/12/2026 đạt **346/346 (100%)** (110 ca unit + 236 ca integration) trên PostgreSQL 19 local cô lập; log tại `evidence/p1-02-uc04-completion-time/logs/test-run.log`. Lịch sử final audit ngày 23/12/2026 đạt 333/333 (30 tệp) tại `evidence/final-audit/logs/test-run.log`; lịch sử tuần 13 (316/316 trên HEAD `1cf04b0`) giữ tại `evidence/week-13/logs/test-run.log`. `tests/e2e` vẫn là kịch bản thủ công theo [docs/test-plan.md](docs/test-plan.md).

## 5. API tóm tắt

Tất cả route có tiền tố `/api`.

| Nhóm | Route | Quyền |
|---|---|---|
| Health | `GET /health` | Công khai |
| Auth | `POST /auth/login`, `GET /auth/me` | Công khai / đã đăng nhập |
| Học viên | `GET/POST /clients`, `GET/PATCH/DELETE /clients/:id` | PT |
| Zalo CRM | `POST /clients/:id/zalo-webhook`, `POST /clients/:id/zalo-contact` | PT |
| Demo | `POST /clients/demo/bulk-seed`, `POST /clients/demo/reset` | PT |
| Buổi tập | `GET/POST /sessions`, `PATCH /sessions/:id/complete|cancel|remind|reschedule` | PT |
| Khung giờ | `GET /sessions/availability` | PT + CLIENT |
| InBody | `GET/POST /inbody`, `PATCH/DELETE /inbody/:id` | PT |
| Ghi chú | `GET/POST /interactions`, `PATCH /interactions/:id/toggle`, `DELETE /interactions/:id` | PT |
| Dashboard | `GET /dashboard` | PT |
| Đổi lịch | `POST /reschedule-requests`, `GET /reschedule-requests`, `PATCH /reschedule-requests/:id/approve|reject` | CLIENT tạo, PT xử lý |
| Cổng Học viên | `GET /client-portal/profile|sessions|inbody`, `POST /client-portal/zalo-message` | CLIENT |
| Lịch làm việc | `GET /work-schedule`, `PUT /work-schedule`, `POST/DELETE /work-schedule/blocked-slots` | Đọc: cả hai; ghi: PT |

Chi tiết nghiệp vụ: [docs/requirements.md](docs/requirements.md) và [docs/use-cases.md](docs/use-cases.md).

## 6. Tài liệu

| Tài liệu | Nội dung |
|---|---|
| [docs/literature-notes.md](docs/literature-notes.md) | Khảo sát bài toán PT, hệ sinh thái Zalo Mini App, giới hạn Zalo OA |
| [docs/mvp-scope.md](docs/mvp-scope.md) | 6 chức năng lõi, 2 vai trò, danh sách ngoài phạm vi |
| [docs/requirements.md](docs/requirements.md) | Yêu cầu chức năng/phi chức năng, 7 khung giờ, quy tắc nghiệp vụ |
| [docs/use-cases.md](docs/use-cases.md) | 5 luồng nghiệp vụ chính + use case phụ |
| [docs/architecture.md](docs/architecture.md) | Kiến trúc, phân quyền, Availability Engine, quyết định thiết kế |
| [docs/database-design.md](docs/database-design.md) | 8 bảng, quan hệ, ràng buộc, dữ liệu seed |
| [docs/test-plan.md](docs/test-plan.md) | Kịch bản kiểm thử và kết quả đã ghi nhận |
| [docs/proposal-compliance.md](docs/proposal-compliance.md) | Đối chiếu đề cương 2 vai trò với mã nguồn (Đạt/Điều chỉnh/Chưa) |
| [defense/demo-script.md](defense/demo-script.md) | Kịch bản demo 6–7 phút và phương án dự phòng |
| [experiments/results/metrics_summary.md](experiments/results/metrics_summary.md) | Bảng số G2 sinh từ log đo thật |
| [src/backend/prisma/schema.prisma](src/backend/prisma/schema.prisma) | Nguồn CSDL gốc |
| [src/my-app/feature_list.json](src/my-app/feature_list.json) | Danh sách tính năng và minh chứng |
| [src/my-app/progress.md](src/my-app/progress.md) | Nhật ký tiến độ và rủi ro |

## 7. Quy ước nộp bài (GPRS v1.0)

- Mỗi tuần: `reports/week-XX/report.yaml` (bắt buộc), `evidence/week-XX/manifest.yaml`, `ai-logs/week-XX.yaml` (nếu dùng AI).
- Task ID lấy từ LMS; `.gpmas/tasks.yaml` chỉ là bản xuất tham khảo.
- Commit theo Conventional Commits kèm Task ID, ví dụ `feat(auth): implement login [W04-T01]`.
  Loại: `feat`, `fix`, `test`, `docs`, `refactor`, `experiment`, `research`, `report`, `evidence`, `chore`.
- Nhánh: `feature/W04-T01-login`, `fix/W04-T02-token`, `experiment/W08-T01-baseline`, `docs/W10-T01-thesis`.
- Nộp trên LMS bằng nút **Nộp phiên bản**; hệ thống lấy commit đầu nhánh mặc định, không cần tải tệp.
- Chạy `python scripts/validate_submission.py` trước khi nộp.
- Không commit token, mật khẩu, dữ liệu cá nhân hay dữ liệu không có giấy phép. `src/backend/.env` và `src/my-app/.env` phải nằm ngoài git.

## 8. Giới hạn đã biết

- Zalo Mini App là nền tảng triển khai ứng dụng; hệ thống **chưa tích hợp Zalo OA/ZNS chính thức**. Luồng liên hệ chỉ mô phỏng một chiều trong CRM (không có chat hai chiều, không gửi tin thật); nhắc lịch chỉ ghi nhận trạng thái và lịch sử tương tác nội bộ, không gửi thông báo tự động cho học viên.
- `docs/api-specification.md` mới là khung tiêu đề; đặc tả API hiện nằm ở mục 5 của README và `docs/architecture.md`.
- Test tự động phủ **backend**, kiểm tra tĩnh frontend và test hành vi frontend cho scheduler/lifecycle/cleanup (`auto-sync.test.cjs`), phân tích InBody (`inbody-analytics.test.cjs`) và điều kiện thời gian hoàn thành UC-04 (`session-completion-eligibility.test.cjs`): **31 tệp, 346 ca, đạt 346/346** trên DB test cô lập ngày 26/12/2026; frontend vẫn chưa có test component render thực.
- Video demo đã nén và commit tại `evidence/week-12/demo/demo_video.mp4` (manifest tuần 13 E-W13-041, `type: demo_video`; 65.825.543 bytes ~62,8 MiB; 2:36; 1244×680; H.264; không có luồng audio); bản local `defense/demo_video.mp4` tiếp tục được ignore. Đã có kiểm thử nội bộ do sinh viên tự thực hiện thủ công trên 2 vai trò; **chưa có PT/học viên thực tế tham gia đánh giá độc lập**; checklist 8 Use Case chính đang ở trạng thái `NOT RUN`, chưa có kết quả từng ca. 26 ảnh giao diện ngày 19/12/2026 và 10 ảnh InBody ngày 23/12/2026 chỉ là hình minh họa giao diện, không phải UAT/kiểm thử thiết bị thật và không được tính vào kiểm thử tự động.
- JWT lưu trong `localStorage`; production nên dùng `nativeStorage` của Zalo.
- Chưa kiểm thử trên điện thoại Zalo thật; mới kiểm tra bằng Zalo Dev Simulator, iframe 390px và Chrome headless mobile emulation cho ảnh InBody.
- Không có WebSocket/SSE/push. Đã triển khai **Polling 2.000 ms** kết hợp refresh khi focus/visible/pageshow/online hoặc Zalo resume, theo vai trò + màn hình đang hoạt động. Polling tạm dừng khi tab ẩn/Zalo `AppPaused`, gộp trigger trùng, không chạy chồng chu kỳ, bỏ qua response cũ, tạm nhường khi mutation và backoff khi lỗi API (4 → 8 → 16 → 30 giây, thành công reset 2 giây). Dữ liệu thuộc các nguồn được hỗ trợ tự cập nhật mà không cần F5 khi ứng dụng đang hoạt động; đây **không phải cập nhật tức thời**. Độ trễ phụ thuộc chu kỳ Polling, thời gian phản hồi API, trạng thái hoạt động của ứng dụng và backoff; chưa đánh giá hiệu năng Polling khi mở rộng quy mô người dùng.
- Bundle frontend còn cảnh báo >500 kB (final audit 23/12/2026: JS 559,55 kB, CSS 157,79 kB, 548 module).
- Hệ thống thiết kế cho **một PT**; `WorkSchedule`/`BlockedSlot` chưa có `ptId`.
- Font Quicksand tải từ Google Fonts, có fallback nhưng phụ thuộc mạng.
- `src/backend/.env.test` hiện trỏ một database Neon riêng chưa được xác nhận cô lập; tuần 13 dùng PostgreSQL 19 local cluster tạm `127.0.0.1:55432`, final audit 23/12/2026 dùng cluster local `127.0.0.1:55433` cho test.

## 9. Xử lý sự cố nhanh

| Hiện tượng | Cách xử lý |
|---|---|
| `GET /health` trả 503 | Kiểm tra `DATABASE_URL`, mạng tới Neon, đã chạy `prisma:push` chưa |
| API trả lỗi CORS | Thêm origin đang dùng vào `allowedOrigins` trong `src/backend/src/main.ts` hoặc đặt `FRONTEND_URL` |
| Ứng dụng tự về màn hình đăng nhập | Token hết hạn hoặc sai `JWT_SECRET`; đăng nhập lại |
| Trình duyệt chặn gọi API | Kiểm tra `VITE_API_URL` và khởi động lại `npm start` sau khi đổi `.env` |
| `zmp` báo sai thư mục | `zmp-cli.json` còn đường dẫn máy tạo template; sửa `cwd` về thư mục `src/my-app` hiện tại |
| Học viên không đăng nhập được | Tài khoản có thể đã bị lưu trữ, hoặc học viên tạo trước giai đoạn phân quyền chưa có `User` |
| Số buổi bị lệch sau khi test | `POST /api/clients/demo/reset` hoặc chạy lại `npm run prisma:seed` |
