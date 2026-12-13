// ============================================================
// Helper nạp mã backend đã biên dịch (src/backend/dist).
// Test chạy trên chính mã TypeScript đã build, không chép lại logic.
// Yêu cầu: chạy `npm run build` trong src/backend trước khi test.
// ============================================================
const path = require("node:path");
const fs = require("node:fs");

const ROOT = path.resolve(__dirname, "..", "..");
const DIST = path.join(ROOT, "src", "backend", "dist");

function loadBackend(relativePath) {
  const target = path.join(DIST, relativePath);
  if (!fs.existsSync(target)) {
    throw new Error(
      `Không tìm thấy ${path.relative(ROOT, target)}. ` +
        "Hãy chạy `npm run build` trong src/backend trước khi chạy test."
    );
  }
  // require tuyệt đối để Node tự resolve @nestjs/common từ src/backend/node_modules
  return require(target);
}

// Lấy HTTP status của lỗi NestJS mà không phụ thuộc instanceof
function statusOf(error) {
  return typeof error?.getStatus === "function" ? error.getStatus() : undefined;
}

// Tạo ngày cách hiện tại `days` ngày (cộng thêm 1 giây để floor ổn định)
function daysAgo(days) {
  return new Date(Date.now() - days * 86_400_000 - 1_000);
}

// 7 khung giờ chuẩn dùng lại trong nhiều test
const ALL_SLOTS = [
  "06:30 - 07:30",
  "07:45 - 08:45",
  "09:00 - 10:00",
  "14:00 - 15:00",
  "16:00 - 17:00",
  "18:00 - 19:00",
  "19:30 - 20:30",
];

module.exports = { ROOT, DIST, loadBackend, statusOf, daysAgo, ALL_SLOTS };
