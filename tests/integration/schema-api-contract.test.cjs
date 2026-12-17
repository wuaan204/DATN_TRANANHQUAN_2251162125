// ============================================================
// Test hợp đồng API + schema CSDL (không cần database)
// - Quét controller thật để kiểm tra route/role
// - Đọc prisma/schema.prisma để kiểm tra model/ràng buộc
// - Kiểm tra hợp đồng GET /api/health qua AppService
// - Kiểm tra 7 khung giờ backend và frontend khớp nhau
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, loadBackend, statusOf, ALL_SLOTS } = require("../helpers/backend.cjs");

const BACKEND_SRC = path.join(ROOT, "src", "backend", "src");
const CONTROLLERS = [
  "app.controller.ts",
  "auth/auth.controller.ts",
  "clients/clients.controller.ts",
  "sessions/sessions.controller.ts",
  "inbody/inbody.controller.ts",
  "interactions/interactions.controller.ts",
  "dashboard/dashboard.controller.ts",
  "work-schedule/work-schedule.controller.ts",
  "reschedule-requests/reschedule-requests.controller.ts",
  "client-portal/client-portal.controller.ts",
];

function readController(relativePath) {
  return fs.readFileSync(path.join(BACKEND_SRC, relativePath), "utf8");
}

function parseRoutes() {
  const routes = [];
  for (const file of CONTROLLERS) {
    const source = readController(file);
    const controllerMatch = /@Controller\(([^)]*)\)/.exec(source);
    assert.ok(controllerMatch, `${file} phải có @Controller`);
    const controllerPath = controllerMatch[1].replace(/['"]/g, "").trim();

    const methodRegex = /@(Get|Post|Patch|Put|Delete)\(\s*(?:['"]([^'"]*)['"])?\s*\)/g;
    let match;
    while ((match = methodRegex.exec(source)) !== null) {
      const method = match[1].toUpperCase();
      const subPath = (match[2] || "").replace(/^\/+/, "");
      const full = `/api/${[controllerPath, subPath].filter(Boolean).join("/")}`;
      routes.push(`${method} ${full}`);
    }
  }
  return routes;
}

const ROUTES = parseRoutes();

test("Đủ các endpoint cốt lõi của hợp đồng API", () => {
  const required = [
    "GET /api/health",
    "POST /api/auth/login",
    "GET /api/auth/me",
    "GET /api/clients",
    "POST /api/clients",
    "PATCH /api/clients/:id",
    "DELETE /api/clients/:id",
    "GET /api/sessions",
    "GET /api/sessions/availability",
    "POST /api/sessions",
    "PATCH /api/sessions/:id/complete",
    "PATCH /api/sessions/:id/cancel",
    "PATCH /api/sessions/:id/remind",
    "PATCH /api/sessions/:id/reschedule",
    "GET /api/inbody",
    "POST /api/inbody",
    "PATCH /api/inbody/:id",
    "DELETE /api/inbody/:id",
    "GET /api/interactions",
    "POST /api/interactions",
    "GET /api/dashboard",
    "GET /api/work-schedule",
    "PUT /api/work-schedule",
    "POST /api/work-schedule/blocked-slots",
    "DELETE /api/work-schedule/blocked-slots/:id",
    "POST /api/reschedule-requests",
    "GET /api/reschedule-requests",
    "PATCH /api/reschedule-requests/:id/approve",
    "PATCH /api/reschedule-requests/:id/reject",
    "GET /api/client-portal/profile",
    "GET /api/client-portal/sessions",
    "GET /api/client-portal/inbody",
    "POST /api/client-portal/zalo-message",
  ];

  for (const route of required) {
    assert.ok(ROUTES.includes(route), `Thiếu endpoint ${route}`);
  }
  assert.equal(new Set(ROUTES).size, ROUTES.length, "Không được trùng route");
});

test("Phân quyền ở mức controller/route đúng cho 2 vai trò", () => {
  const ptOnly = [
    "clients/clients.controller.ts",
    "inbody/inbody.controller.ts",
    "interactions/interactions.controller.ts",
    "dashboard/dashboard.controller.ts",
  ];
  for (const file of ptOnly) {
    const source = readController(file);
    assert.match(
      source,
      /@Roles\('PT'\)\s*@Controller/,
      `${file} phải khóa toàn controller cho PT`
    );
  }

  assert.match(
    readController("client-portal/client-portal.controller.ts"),
    /@Roles\('CLIENT'\)\s*@Controller\('client-portal'\)/,
    "Cổng Học viên chỉ dành cho CLIENT"
  );

  const sessions = readController("sessions/sessions.controller.ts");
  assert.match(sessions, /@Roles\('PT'\)\s*@Controller\('sessions'\)/);
  assert.match(
    sessions,
    /@Roles\('PT', 'CLIENT'\)\s*@Get\('availability'\)/,
    "Xem khung giờ trống cho cả PT và CLIENT"
  );

  const reschedule = readController("reschedule-requests/reschedule-requests.controller.ts");
  assert.match(reschedule, /@Roles\('CLIENT'\)\s*@Post\(\)/);
  assert.match(reschedule, /@Roles\('PT'\)\s*@Patch\(':id\/approve'\)/);
  assert.match(reschedule, /@Roles\('PT'\)\s*@Patch\(':id\/reject'\)/);

  const workSchedule = readController("work-schedule/work-schedule.controller.ts");
  // GET work-schedule chỉ dành cho PT; CLIENT xem khả dụng qua /sessions/availability
  assert.match(workSchedule, /@Roles\('PT'\)\s*@Get\(\)/);
  assert.match(workSchedule, /@Roles\('PT'\)\s*@Put\(\)/);
  assert.match(workSchedule, /@Roles\('PT'\)\s*@Post\('blocked-slots'\)/);
  assert.match(workSchedule, /@Roles\('PT'\)\s*@Delete\('blocked-slots\/:id'\)/);
});

// ------------------------------------------------------------
// Prisma schema
// ------------------------------------------------------------
const SCHEMA = fs.readFileSync(
  path.join(ROOT, "src", "backend", "prisma", "schema.prisma"),
  "utf8"
);

function modelBlock(name) {
  const regex = new RegExp(`model ${name} \\{([\\s\\S]*?)\\n\\}`, "m");
  const match = regex.exec(SCHEMA);
  assert.ok(match, `Thiếu model ${name}`);
  return match[1];
}

test("Prisma dùng PostgreSQL và sinh Prisma Client", () => {
  assert.match(SCHEMA, /provider\s*=\s*"postgresql"/);
  assert.match(SCHEMA, /provider\s*=\s*"prisma-client-js"/);
  assert.match(SCHEMA, /url\s*=\s*env\("DATABASE_URL"\)/);
});

test("Đủ 8 model lõi của hệ thống 2 vai trò", () => {
  const models = [...SCHEMA.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
  assert.deepEqual(models.sort(), [
    "BlockedSlot",
    "Client",
    "InBodyRecord",
    "InteractionLog",
    "RescheduleRequest",
    "Session",
    "User",
    "WorkSchedule",
  ]);
});

test("Client có khóa tự nhiên phone unique, gói tập và cờ xóa mềm", () => {
  const client = modelBlock("Client");
  assert.match(client, /phone\s+String\s+@unique/);
  assert.match(client, /packageTotal\s+Int\s+@default\(24\)/);
  assert.match(client, /packageUsed\s+Int\s+@default\(0\)/);
  assert.match(client, /isArchived\s+Boolean\s+@default\(false\)/);
  assert.match(client, /lastWorkoutDate\s+DateTime\?/);
});

test("Session liên kết Client với onDelete Cascade và có dateLabel/time", () => {
  const session = modelBlock("Session");
  assert.match(session, /client\s+Client\s+@relation\([^)]*onDelete:\s*Cascade/);
  assert.match(session, /dateLabel\s+String/);
  assert.match(session, /time\s+String/);
  assert.match(session, /exercises\s+String\[\]\s+@default\(\[\]\)/);
});

test("InBodyRecord lưu đủ 4 chỉ số float", () => {
  const inbody = modelBlock("InBodyRecord");
  for (const field of ["weight", "bodyFat", "muscleMass", "bmi"]) {
    assert.match(inbody, new RegExp(`${field}\\s+Float`));
  }
});

test("InteractionLog có nội dung và việc cần làm tiếp theo", () => {
  const log = modelBlock("InteractionLog");
  assert.match(log, /content\s+String/);
  assert.match(log, /nextAction\s+String/);
  assert.match(log, /isActionDone\s+Boolean\s+@default\(false\)/);
});

test("User là bảng 2 vai trò: phone unique, passwordHash, clientId 1-1 nullable", () => {
  const user = modelBlock("User");
  assert.match(user, /phone\s+String\s+@unique/);
  assert.match(user, /passwordHash\s+String/);
  assert.match(user, /role\s+String\s+@default\("CLIENT"\)/);
  assert.match(user, /clientId\s+Int\?\s+@unique/);
  assert.match(user, /client\s+Client\?\s+@relation\([^)]*onDelete:\s*Cascade/);
});

test("RescheduleRequest có vòng đời PENDING mặc định + ptNote", () => {
  const request = modelBlock("RescheduleRequest");
  assert.match(request, /session\s+Session\s+@relation\([^)]*onDelete:\s*Cascade/);
  assert.match(request, /requestedDateLabel\s+String/);
  assert.match(request, /requestedTime\s+String/);
  assert.match(request, /status\s+String\s+@default\("PENDING"\)/);
  assert.match(request, /ptNote\s+String\s+@default\(""\)/);
});

test("WorkSchedule đúng 1 cấu hình mỗi thứ, BlockedSlot chống trùng ngày + giờ", () => {
  assert.match(modelBlock("WorkSchedule"), /dayOfWeek\s+Int\s+@unique/);
  assert.match(modelBlock("WorkSchedule"), /activeSlots\s+String\[\]/);
  const blocked = modelBlock("BlockedSlot");
  assert.match(blocked, /normalizedDate\s+String/);
  assert.match(blocked, /time\s+String/);
  assert.match(blocked, /@@unique\(\[normalizedDate, time\]\)/);
});

// ------------------------------------------------------------
// Health contract
// ------------------------------------------------------------
test("GET /api/health trả đúng hợp đồng khi database sống", async () => {
  const { AppService } = loadBackend("app.service.js");
  const service = new AppService({ $queryRaw: async () => [{ "?column?": 1 }] });

  const health = await service.checkHealth();

  assert.equal(health.status, "ok");
  assert.equal(health.database, "connected");
  assert.ok(!Number.isNaN(Date.parse(health.timestamp)));
});

test("GET /api/health trả 503 khi database không kết nối được", async () => {
  const { AppService } = loadBackend("app.service.js");
  const service = new AppService({
    $queryRaw: async () => {
      throw new Error("ECONNREFUSED");
    },
  });

  await assert.rejects(
    service.checkHealth(),
    (error) => statusOf(error) === 503
  );
});

// ------------------------------------------------------------
// Hợp đồng 7 khung giờ backend <-> frontend
// ------------------------------------------------------------
test("7 khung giờ backend và frontend giống hệt nhau", () => {
  const { STANDARD_TIME_SLOTS } = loadBackend("sessions/sessions.constants.js");
  assert.deepEqual([...STANDARD_TIME_SLOTS], ALL_SLOTS);

  const appContext = fs.readFileSync(
    path.join(ROOT, "src", "my-app", "src", "context", "AppContext.jsx"),
    "utf8"
  );
  const arrayMatch = /export const STANDARD_TIME_SLOTS = \[([\s\S]*?)\];/.exec(appContext);
  assert.ok(arrayMatch, "AppContext.jsx phải export STANDARD_TIME_SLOTS");

  const frontendSlots = [...arrayMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(frontendSlots, ALL_SLOTS);
});
