# Final audit sau nâng cấp Polling + InBody

**Ngày:** 23/12/2026
**Phạm vi:** rà soát hồi quy mã nguồn frontend (không thay đổi backend/API/schema/phân quyền), cập nhật tài liệu, kết quả kiểm thử và minh chứng.

## 1. Kết quả kiểm thử và build

| Hạng mục | Kết quả | Nguồn |
|---|---|---|
| Toàn bộ test tự động | **333/333 đạt (100%)**, 0 lỗi, 0 bỏ qua, exit 0 | `evidence/final-audit/logs/test-run.log` |
| Thành phần test | 30 tệp: 13 unit (99 ca) + 17 integration (234 ca) | `tests/**/*.test.cjs` |
| Test mới cho đồng bộ | 8 ca scheduler/lifecycle/race/backoff/cleanup | `tests/unit/auto-sync.test.cjs` |
| Test mới cho InBody | 9 ca dữ liệu thiếu/0, format đơn vị, lọc tháng, trục thời gian | `tests/unit/inbody-analytics.test.cjs` |
| Build backend | Thành công, 15.029 ms | `evidence/final-audit/logs/backend-build.log` |
| Build frontend | Thành công, 15.618 ms; 548 module; JS 559,55 kB; CSS 157,79 kB | `evidence/final-audit/logs/frontend-build.log` |
| DB test | PostgreSQL 19 local cô lập `127.0.0.1:55433`, đủ 3 migration | `evidence/final-audit/logs/prisma-migrate-deploy.log` |
| `validate_submission.py` | OK, 0 lỗi schema | `evidence/final-audit/logs/validate_submission.log` |
| `validate_g2.py` | 6/6 kiểm tra tự động PASS | `evidence/final-audit/logs/validate_g2.log` |

## 2. Rà soát hồi quy

- Polling/tự cập nhật dùng scheduler tập trung (`src/my-app/src/utils/syncScheduler.mjs`), một timer duy nhất, chỉ poll nguồn cần thiết theo vai trò/màn hình; không reset state UI cục bộ của trang InBody (chỉ số đang chọn, bộ lọc thời gian) vì component giữ state nội bộ và không có effect reset khi `records` thay đổi.
- PT thêm/sửa/xóa InBody giữ nguyên API/Context/handler hiện có; `HistoryCard` dùng formatter an toàn; test backend CRUD InBody vẫn đạt 333/333.
- Học viên tự cập nhật dữ liệu không F5: kiểm tra thực tế bằng headless Chrome + backend local; PT thêm bản ghi mới, UI học viên cập nhật trong chu kỳ polling; PT xóa bản ghi, UI trở về giá trị cũ (`evidence/inbody-ui/client-after-polling.png`).
- Đổi học viên PT: `InBodyAnalytics` được gắn `key={selectedClient.id}` để reset lựa chọn chỉ số/bộ lọc về mặc định cho học viên mới, không lỗi khi dữ liệu đổi.
- Không có `NaN`, `Infinity` hoặc giá trị 0 giả: `parseMetricNumber()` kiểm tra null/undefined/chuỗi rỗng/không hữu hạn trước khi dùng; giá trị 0 hợp lệ được giữ, dữ liệu thiếu hiển thị `--`/“Chưa đủ dữ liệu”. `normalizeInBodyRecord` trong AppContext không còn ép `|| 0`.
- `ResizeObserver`/event listener: effect trả cleanup `observer.disconnect()` hoặc `removeEventListener`; scheduler/lifecycle có cleanup khi logout/unmount. Test lifecycle và cleanup trong `auto-sync.test.cjs` đạt.
- Không sửa test hiện có để che lỗi; toàn bộ test cũ vẫn giữ assertion.

## 3. Minh chứng giao diện

Ảnh nghiệm thu mới khai báo trong `evidence/week-13/manifest.yaml` (E-W13-055..064):

- `evidence/inbody-ui/pt-desktop.png`
- `evidence/inbody-ui/pt-mobile.png`
- `evidence/inbody-ui/client-desktop.png`
- `evidence/inbody-ui/client-mobile.png`
- `evidence/inbody-ui/client-bodyfat.png`
- `evidence/inbody-ui/client-empty-range.png`
- `evidence/inbody-ui/client-tooltip.png`
- `evidence/inbody-ui/client-empty-state.png`
- `evidence/inbody-ui/client-one-record.png`
- `evidence/inbody-ui/client-after-polling.png`

Đây là kiểm tra giao diện trên Chrome headless với DB test cô lập, **không phải kiểm thử trên thiết bị Zalo thật và không phải UAT độc lập**.

## 4. Tài liệu và minh chứng đã cập nhật

- `experiments/results/metrics_summary.md` và `.csv`: sinh lại từ log final-audit (333/333, build mới).
- `scripts/reproduce_results.py`, `scripts/validate_g2.py`: ưu tiên log `evidence/final-audit/logs/` nếu có, fallback log tuần 13/tuần 11; giữ nguyên minh chứng lịch sử.
- `README.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/proposal-compliance.md`, `docs/requirements.md`, `docs/test-plan.md`, `docs/mvp-scope.md`, `defense/demo-script.md`, `thesis/outline.md`: cập nhật trạng thái Polling, biểu đồ InBody, số test 333/333 và số liệu build.
- `evidence/week-13/results/metrics_summary-316.md/.csv`: bản lưu lịch sử của bảng số tuần 13 (316/316) trước khi cập nhật.
- Không sửa file Word `docs/TRANANHQUAN_64HTTT3-BC_18-12-2026.docx`; bảng đề xuất cập nhật Word tại `evidence/final-audit/results/word-update-proposals.md`.

## 5. Rủi ro còn tồn tại

- Chưa kiểm thử trên Zalo Mini App WebView/điện thoại thật; mới kiểm tra Chrome headless desktop/mobile emulation.
- Polling không phải push tức thời; độ trễ tối đa xấp xỉ một chu kỳ 2 giây + thời gian phản hồi API; khi tab ẩn/app nền polling tạm dừng và refresh khi quay lại.
- Bundle frontend vẫn >500 kB (559,55 kB), chưa code-split.
- File Word đồ án chưa được chỉnh sửa; các nội dung đề xuất cần người dùng phê duyệt trước khi cập nhật.
- Không có CI run mới cho working tree này; số liệu 333/333 là kiểm thử cục bộ trên PostgreSQL 19 cô lập.
