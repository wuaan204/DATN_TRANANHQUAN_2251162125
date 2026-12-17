// ============================================================
// Test thật cho RBAC và cách ly dữ liệu 2 vai trò
// - RolesGuard: chặn 401/403 theo @Roles
// - RescheduleRequestsService: clientId lấy từ JWT, buổi người khác -> 404
// - ClientPortalService: không lộ ghi chú nội bộ, không nhận clientId từ body
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadBackend,
  statusOf,
  ALL_SLOTS,
} = require("../helpers/backend.cjs");

const { RolesGuard } = loadBackend("auth/roles.guard.js");
const { RescheduleRequestsController } = loadBackend(
  "reschedule-requests/reschedule-requests.controller.js"
);
const { RescheduleRequestsService } = loadBackend(
  "reschedule-requests/reschedule-requests.service.js"
);
const { ClientPortalService } = loadBackend("client-portal/client-portal.service.js");

// ------------------------------------------------------------
// RolesGuard
// ------------------------------------------------------------
function makeGuard(requiredRoles) {
  const reflector = {
    getAllAndOverride: () => requiredRoles,
  };
  const context = (user) => ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  });
  return { guard: new RolesGuard(reflector), context };
}

function userWith(role, clientId = null) {
  return { userId: 1, phone: "0900000000", role, clientId, name: "Test" };
}

test("Route không khai báo @Roles chỉ cần đăng nhập", () => {
  const { guard, context } = makeGuard(undefined);
  assert.equal(guard.canActivate(context(undefined)), true);
});

test("@Roles('PT') cho PT đi qua", () => {
  const { guard, context } = makeGuard(["PT"]);
  assert.equal(guard.canActivate(context(userWith("PT"))), true);
});

test("@Roles('PT') chặn CLIENT bằng 403", () => {
  const { guard, context } = makeGuard(["PT"]);
  assert.throws(
    () => guard.canActivate(context(userWith("CLIENT", 1))),
    (error) =>
      statusOf(error) === 403 &&
      /không có quyền truy cập/.test(error.message)
  );
});

test("@Roles('CLIENT') chặn PT bằng 403", () => {
  const { guard, context } = makeGuard(["CLIENT"]);
  assert.throws(
    () => guard.canActivate(context(userWith("PT"))),
    (error) => statusOf(error) === 403
  );
});

test("Thiếu request.user (chưa đăng nhập) trả 401", () => {
  const { guard, context } = makeGuard(["PT"]);
  assert.throws(
    () => guard.canActivate(context(undefined)),
    (error) =>
      statusOf(error) === 401 && /cần đăng nhập/.test(error.message)
  );
});

test("Route cho cả PT và CLIENT chấp nhận cả hai vai trò", () => {
  const { guard, context } = makeGuard(["PT", "CLIENT"]);
  assert.equal(guard.canActivate(context(userWith("PT"))), true);
  assert.equal(guard.canActivate(context(userWith("CLIENT", 1))), true);
});

test("Controller reschedule-requests khai báo đúng @Roles cho từng route", () => {
  const roles = (method) =>
    Reflect.getMetadata("roles", method) ||
    Reflect.getMetadata("roles", RescheduleRequestsController.prototype, method);
  // @Roles gắn trên descriptor.value của method
  assert.deepEqual(
    Reflect.getMetadata("roles", RescheduleRequestsController.prototype.create),
    ["CLIENT"]
  );
  assert.equal(
    Reflect.getMetadata("roles", RescheduleRequestsController.prototype.findAll),
    undefined
  );
  assert.deepEqual(
    Reflect.getMetadata("roles", RescheduleRequestsController.prototype.approve),
    ["PT"]
  );
  assert.deepEqual(
    Reflect.getMetadata("roles", RescheduleRequestsController.prototype.reject),
    ["PT"]
  );
  assert.equal(typeof roles, "function");
});

// ------------------------------------------------------------
// RescheduleRequestsService (fake Prisma + clock cố định)
// ------------------------------------------------------------
const FIXED_NOW = new Date("2026-12-15T03:00:00.000Z"); // 10:00 15/12/2026 giờ VN
const ORIGINAL_YMD = new Date(Date.UTC(2026, 11, 20));
const REQUESTED_YMD = new Date(Date.UTC(2026, 11, 25));
const SLOT_0630 = "06:30 - 07:30";
const SLOT_0900 = "09:00 - 10:00";

function makeReschedulePrisma({
  session: sessionOverrides,
  client: clientOverrides,
  request: requestInitial,
  sessionsOnDate = [],
  existingRequests = [],
  existingPendingForSession = false,
} = {}) {
  const defaultClient = {
    id: 1,
    name: "Học viên A",
    phone: "0901000001",
    status: "Đang tập",
    isArchived: false,
    packageTotal: 10,
    packageUsed: 2,
    hasUnreadZalo: true,
    lastZaloMessage: "Tin chưa xử lý",
    zaloRevision: 3,
    user: { id: 2, role: "CLIENT", clientId: 1 },
  };
  const defaultSession = {
    id: 10,
    clientId: 1,
    status: "Sắp tới",
    dateLabel: "20/12/2026",
    sessionDate: ORIGINAL_YMD,
    sessionDateCanonical: ORIGINAL_YMD,
    reminderStatus: "Đã nhắc",
    time: SLOT_0630,
    workoutType: "Upper",
  };
  const sessionData = { ...defaultSession, ...(sessionOverrides || {}) };
  const clientData = { ...defaultClient, ...(clientOverrides || {}) };
  const requestData = requestInitial ? { ...requestInitial } : null;

  const state = {
    created: null,
    sessionUpdate: null,
    requestUpdate: null,
    clientUpdate: null,
    logs: [],
    requestFindManyWhere: null,
    sessionData,
    clientData,
    requestData,
  };

  function lockResult(sql, id) {
    if (sql.includes("pg_advisory_xact_lock")) return [{ lock_result: "ok" }];
    if (sql.includes('FROM "Client"')) {
      return clientData ? [{ id: id ?? clientData.id }] : [];
    }
    if (sql.includes('FROM "Session"')) {
      return sessionData ? [{ id: id ?? sessionData.id }] : [];
    }
    if (sql.includes('FROM "RescheduleRequest"')) {
      return requestData ? [{ id: id ?? requestData.id }] : [];
    }
    return [];
  }

  const workSchedule = {
    findUnique: async () => ({
      id: 1,
      dayOfWeek: 5,
      dayLabel: "T6",
      isWorking: true,
      activeSlots: [...ALL_SLOTS],
    }),
  };
  const blockedSlot = { findMany: async () => [] };

  const sessionTable = {
    findUnique: async () => sessionData,
    findMany: async (args = {}) => {
      if (args.where?.id?.in) {
        const ids = new Set(args.where.id.in);
        const found = new Map();
        for (const request of existingRequests) {
          if (
            ids.has(request.sessionId) &&
            request.session &&
            !found.has(request.sessionId)
          ) {
            found.set(request.sessionId, { ...request.session });
          }
        }
        if (ids.has(sessionData.id) && !found.has(sessionData.id)) {
          found.set(sessionData.id, { ...sessionData });
        }
        return [...found.values()];
      }
      return sessionsOnDate;
    },
    update: async (args) => {
      state.sessionUpdate = args;
      return { id: args.where.id, ...args.data };
    },
    updateMany: async (args) => {
      const matchesId = !args.where.id || args.where.id === sessionData.id;
      const matchesStatus =
        !args.where.status || args.where.status === sessionData.status;
      if (!matchesId || !matchesStatus) return { count: 0 };
      state.sessionUpdate = args;
      Object.assign(sessionData, args.data);
      return { count: 1 };
    },
  };

  const requestTable = {
    findUnique: async () => requestData,
    findFirst: async (args) => {
      if (
        existingPendingForSession &&
        args.where.sessionId === sessionData.id &&
        args.where.status === "PENDING"
      ) {
        return { id: 50, sessionId: sessionData.id, status: "PENDING" };
      }
      if (
        requestData &&
        requestData.sessionId === args.where.sessionId &&
        requestData.status === args.where.status
      ) {
        return requestData;
      }
      return null;
    },
    findMany: async (args) => {
      state.requestFindManyWhere = args.where;
      return existingRequests;
    },
    create: async (args) => {
      state.created = args;
      return {
        id: 99,
        ...args.data,
        session: {
          id: sessionData.id,
          dateLabel: sessionData.dateLabel,
          sessionDateCanonical: sessionData.sessionDateCanonical,
          time: sessionData.time,
          workoutType: sessionData.workoutType,
          status: sessionData.status,
          reminderStatus: sessionData.reminderStatus,
        },
      };
    },
    update: async (args) => {
      state.requestUpdate = args;
      if (requestData) Object.assign(requestData, args.data);
      return { id: args.where.id, ...args.data };
    },
    updateMany: async (args) => {
      const target = requestData;
      if (!target) return { count: 0 };
      const matchesId = !args.where.id || args.where.id === target.id;
      const matchesSession =
        !args.where.sessionId || args.where.sessionId === target.sessionId;
      const matchesStatus =
        !args.where.status || args.where.status === target.status;
      if (!matchesId || !matchesSession || !matchesStatus) {
        return { count: 0 };
      }
      state.requestUpdate = args;
      Object.assign(target, args.data);
      return { count: 1 };
    },
  };

  const tx = {
    $queryRawUnsafe: async (sql, id) => lockResult(sql, id),
    workSchedule,
    blockedSlot,
    session: sessionTable,
    rescheduleRequest: requestTable,
    client: {
      findUnique: async () => clientData,
      findMany: async (args = {}) => {
        if (Array.isArray(args.where?.id?.in)) {
          const ids = new Set(args.where.id.in);
          const found = new Map();
          if (ids.has(clientData.id)) {
            found.set(clientData.id, {
              id: clientData.id,
              name: clientData.name,
              phone: clientData.phone,
              status: clientData.status,
              isArchived: clientData.isArchived,
            });
          }
          for (const request of existingRequests) {
            if (request.client && ids.has(request.client.id)) {
              found.set(request.client.id, {
                id: request.client.id,
                name: request.client.name,
                phone: request.client.phone,
                status: request.client.status,
                isArchived: request.client.isArchived,
              });
            }
          }
          return [...found.values()];
        }
        return [];
      },
      update: async (args) => {
        state.clientUpdate = args;
        Object.assign(clientData, args.data);
        return { id: args.where.id, ...args.data };
      },
    },
    interactionLog: {
      create: async (args) => {
        state.logs.push(args.data);
        return { id: 1, ...args.data };
      },
    },
  };

  return {
    state,
    prisma: {
      ...tx,
      $transaction: async (callback) => callback(tx),
    },
  };
}

function makeRequest(overrides = {}) {
  return {
    id: 5,
    sessionId: 10,
    clientId: 1,
    status: "PENDING",
    requestedDate: REQUESTED_YMD,
    requestedDateLabel: "25/12/2026",
    requestedTime: SLOT_0900,
    originalSessionDate: ORIGINAL_YMD,
    originalTime: SLOT_0630,
    reason: "Bận việc",
    ptNote: "",
    invalidatedAt: null,
    invalidatedReason: null,
    ...overrides,
  };
}

test("CLIENT không gắn hồ sơ bị chặn 403", async () => {
  const { prisma } = makeReschedulePrisma();
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.create(
      userWith("CLIENT", null),
      {
        sessionId: 10,
        requestedDateLabel: "25/12/2026",
        requestedTime: SLOT_0900,
      },
      FIXED_NOW
    ),
    (error) => statusOf(error) === 403
  );
});

test("CLIENT xin đổi buổi của người khác nhận 404 (không lộ dữ liệu)", async () => {
  const { prisma, state } = makeReschedulePrisma({
    session: { clientId: 2 },
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.create(
      userWith("CLIENT", 1),
      {
        sessionId: 10,
        requestedDateLabel: "25/12/2026",
        requestedTime: SLOT_0900,
      },
      FIXED_NOW
    ),
    (error) =>
      statusOf(error) === 404 && /Không tìm thấy buổi tập/.test(error.message)
  );

  assert.equal(state.created, null);
});

test("Không xin đổi buổi đã hoàn thành/đã hủy/vắng mặt", async () => {
  for (const status of ["Đã hoàn thành", "Đã hủy", "Vắng mặt"]) {
    const { prisma, state } = makeReschedulePrisma({
      session: { status },
    });
    const service = new RescheduleRequestsService(prisma);

    await assert.rejects(
      service.create(
        userWith("CLIENT", 1),
        {
          sessionId: 10,
          requestedDateLabel: "25/12/2026",
          requestedTime: SLOT_0900,
        },
        FIXED_NOW
      ),
      (error) => statusOf(error) === 400
    );
    assert.equal(state.created, null);
  }
});

test("Không xin đổi buổi đã bắt đầu hoặc khung mong muốn quá khứ / trùng lịch gốc", async () => {
  const started = makeReschedulePrisma({
    session: {
      sessionDateCanonical: new Date(Date.UTC(2026, 11, 15)),
      dateLabel: "15/12/2026",
      sessionDate: new Date(Date.UTC(2026, 11, 15)),
      time: SLOT_0630,
    },
  });
  const serviceStarted = new RescheduleRequestsService(started.prisma);
  await assert.rejects(
    serviceStarted.create(
      userWith("CLIENT", 1),
      {
        sessionId: 10,
        requestedDateLabel: "25/12/2026",
        requestedTime: SLOT_0900,
      },
      FIXED_NOW
    ),
    (error) => statusOf(error) === 400
  );

  const { prisma } = makeReschedulePrisma();
  const service = new RescheduleRequestsService(prisma);
  await assert.rejects(
    service.create(
      userWith("CLIENT", 1),
      {
        sessionId: 10,
        requestedDateLabel: "01/12/2026",
        requestedTime: SLOT_0900,
      },
      FIXED_NOW
    ),
    (error) => statusOf(error) === 400
  );
  await assert.rejects(
    service.create(
      userWith("CLIENT", 1),
      {
        sessionId: 10,
        requestedDateLabel: "20/12/2026",
        requestedTime: SLOT_0630,
      },
      FIXED_NOW
    ),
    (error) => statusOf(error) === 400
  );
});

test("Tạo yêu cầu đổi lịch dùng clientId từ JWT, lưu snapshot, trim lý do và PENDING", async () => {
  const { prisma, state } = makeReschedulePrisma();
  const service = new RescheduleRequestsService(prisma);

  const result = await service.create(
    userWith("CLIENT", 1),
    {
      sessionId: 10,
      requestedDateLabel: "25/12/2026",
      requestedTime: SLOT_0900,
      reason: "  Bận việc  ",
    },
    FIXED_NOW
  );

  assert.equal(result.status, "PENDING");
  assert.equal(state.created.data.clientId, 1);
  assert.equal(state.created.data.sessionId, 10);
  assert.equal(state.created.data.reason, "Bận việc");
  assert.equal(state.created.data.requestedDateLabel, "25/12/2026");
  assert.equal(
    state.created.data.requestedDate.getTime(),
    Date.UTC(2026, 11, 25)
  );
  assert.equal(state.created.data.originalTime, SLOT_0630);
  assert.equal(
    state.created.data.originalSessionDate.getTime(),
    Date.UTC(2026, 11, 20)
  );
  assert.equal(state.created.data.status, "PENDING");
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.clientUpdate, null);
});

test("Không tạo thêm yêu cầu khi buổi tập đã có PENDING", async () => {
  const { prisma, state } = makeReschedulePrisma({
    existingPendingForSession: true,
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.create(
      userWith("CLIENT", 1),
      {
        sessionId: 10,
        requestedDateLabel: "25/12/2026",
        requestedTime: SLOT_0900,
      },
      FIXED_NOW
    ),
    (error) => statusOf(error) === 409
  );
  assert.equal(state.created, null);
});

test("Danh sách yêu cầu: CLIENT chỉ truy vấn dữ liệu của mình, PT xem tất cả", async () => {
  const baseSession = {
    id: 10,
    clientId: 1,
    status: "Sắp tới",
    sessionDateCanonical: ORIGINAL_YMD,
    time: SLOT_0630,
  };
  const baseClient = {
    id: 1,
    name: "Học viên A",
    phone: "0901000001",
    status: "Đang tập",
    isArchived: false,
    user: { id: 2, role: "CLIENT", clientId: 1 },
  };
  const existingRequests = [
    {
      id: 1,
      sessionId: 10,
      clientId: 1,
      status: "APPROVED",
      createdAt: new Date("2026-12-01"),
      session: baseSession,
      client: baseClient,
    },
    {
      id: 2,
      sessionId: 10,
      clientId: 1,
      status: "PENDING",
      requestedDate: REQUESTED_YMD,
      requestedTime: SLOT_0900,
      originalSessionDate: ORIGINAL_YMD,
      originalTime: SLOT_0630,
      createdAt: new Date("2026-12-02"),
      session: baseSession,
      client: baseClient,
    },
    {
      id: 3,
      sessionId: 10,
      clientId: 1,
      status: "REJECTED",
      createdAt: new Date("2026-12-03"),
      session: baseSession,
      client: baseClient,
    },
  ];
  const { prisma, state } = makeReschedulePrisma({ existingRequests });
  const service = new RescheduleRequestsService(prisma);

  const clientList = await service.findAll(userWith("CLIENT", 1), FIXED_NOW);
  assert.deepEqual(state.requestFindManyWhere, { clientId: 1 });
  assert.equal(clientList[0].status, "PENDING", "PENDING phải lên đầu");

  const ptList = await service.findAll(userWith("PT"), FIXED_NOW);
  assert.deepEqual(state.requestFindManyWhere, {});
  assert.equal(ptList.length, 3);
  assert.equal(clientList[0].client.name, "Học viên A");
});

test("PT duyệt yêu cầu: cập nhật buổi, yêu cầu, giữ Zalo/gói và ghi InteractionLog", async () => {
  const request = makeRequest();
  const { prisma, state } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  const result = await service.approve(5, { ptNote: "  OK em  " }, FIXED_NOW);

  assert.equal(result.request.status, "APPROVED");
  assert.equal(result.request.ptNote, "OK em");
  assert.equal(state.sessionUpdate.data.dateLabel, "25/12/2026");
  assert.equal(
    state.sessionUpdate.data.sessionDateCanonical.getTime(),
    Date.UTC(2026, 11, 25)
  );
  assert.equal(
    state.sessionUpdate.data.sessionDate.getTime(),
    Date.UTC(2026, 11, 25)
  );
  assert.equal(state.sessionUpdate.data.time, SLOT_0900);
  assert.equal(state.sessionUpdate.data.status, "Sắp tới");
  assert.equal(state.sessionUpdate.data.reminderStatus, "Chưa nhắc");
  assert.equal(state.requestUpdate.data.status, "APPROVED");
  assert.equal(state.requestUpdate.data.ptNote, "OK em");
  // Phase 3: duyệt không xóa cờ chờ liên hệ / không đổi gói
  assert.equal(state.clientUpdate, null);
  assert.equal(state.clientData.hasUnreadZalo, true);
  assert.equal(state.clientData.zaloRevision, 3);
  assert.equal(state.clientData.packageUsed, 2);
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].clientId, 1);
  assert.equal(state.logs[0].kind, "SESSION_EVENT");
  assert.equal(state.logs[0].eventType, "RESCHEDULE_APPROVED");
});

test("PT duyệt lại yêu cầu đã xử lý bị chặn 400", async () => {
  const request = makeRequest({ status: "APPROVED" });
  const { prisma, state } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.approve(5, {}, FIXED_NOW),
    (error) =>
      statusOf(error) === 400 && /đã được xử lý trước đó/.test(error.message)
  );
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.requestUpdate, null);
  assert.equal(state.logs.length, 0);
});

test("PT duyệt nhưng khung giờ vừa bị chiếm: 409, yêu cầu vẫn PENDING", async () => {
  const request = makeRequest();
  const { prisma, state } = makeReschedulePrisma({
    request,
    sessionsOnDate: [
      { id: 77, time: SLOT_0900, client: { name: "Học viên khác" } },
    ],
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.approve(5, {}, FIXED_NOW),
    (error) => statusOf(error) === 409
  );
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.requestUpdate, null);
  assert.equal(state.requestData.status, "PENDING");
  assert.equal(state.requestData.invalidatedAt, null);
  assert.equal(state.logs.length, 0);
});

test("PT duyệt yêu cầu đã hết hiệu lực: lưu INVALIDATED bền vững rồi trả 409", async () => {
  const request = makeRequest({
    originalTime: "07:45 - 08:45", // snapshot không khớp session gốc
  });
  const { prisma, state } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.approve(5, {}, FIXED_NOW),
    (error) => statusOf(error) === 409
  );
  assert.equal(state.requestData.status, "INVALIDATED");
  assert.ok(state.requestData.invalidatedAt);
  assert.match(state.requestData.invalidatedReason, /thay đổi/);
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.logs.length, 0);
});

test("PT từ chối hợp lệ: lưu lý do bắt buộc, giữ buổi/Zalo/gói và ghi log", async () => {
  const request = makeRequest();
  const { prisma, state } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  const rejected = await service.reject(
    5,
    { ptNote: "  Không trống  " },
    FIXED_NOW
  );
  assert.equal(rejected.status, "REJECTED");
  assert.equal(rejected.ptNote, "Không trống");
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.clientUpdate, null);
  assert.equal(state.clientData.hasUnreadZalo, true);
  assert.equal(state.clientData.packageUsed, 2);
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].kind, "SESSION_EVENT");
  assert.equal(state.logs[0].eventType, "RESCHEDULE_REJECTED");
});

test("PT từ chối với lý do rỗng bị chặn 400", async () => {
  const request = makeRequest();
  const { prisma, state } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  for (const dto of [{ ptNote: "" }, { ptNote: "   " }, {}]) {
    await assert.rejects(
      service.reject(5, dto, FIXED_NOW),
      (error) => statusOf(error) === 400
    );
  }
  assert.equal(state.requestData.status, "PENDING");
  assert.equal(state.logs.length, 0);
});

test("PT từ chối yêu cầu đã xử lý bị chặn 400", async () => {
  const request = makeRequest({ status: "REJECTED" });
  const { prisma } = makeReschedulePrisma({ request });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.reject(5, { ptNote: "Không trống" }, FIXED_NOW),
    (error) =>
      statusOf(error) === 400 && /đã được xử lý trước đó/.test(error.message)
  );
});

// ------------------------------------------------------------
// ClientPortalService
// ------------------------------------------------------------
function makePortalPrisma() {
  const state = {
    profileArgs: null,
    clientUpdate: null,
    logs: [],
    inbodyWhere: null,
    sessionsWhere: null,
  };

  // Giả lập Prisma: chỉ trả về đúng các trường nằm trong `select`
  const fullClient = {
    id: 5,
    name: "Học viên A",
    phone: "0901000005",
    goal: "Giảm mỡ",
    status: "Đang tập",
    packageUsed: 20,
    packageTotal: 24,
    lastWorkoutDate: new Date(),
    hasUnreadZalo: false,
    lastZaloMessage: "",
    lastZaloTime: "",
    zaloRevision: 0,
    isArchived: false,
    note: "GHI CHÚ NỘI BỘ KHÔNG ĐƯỢC TRẢ",
  };

  function selectFields(select) {
    return Object.fromEntries(
      Object.keys(select).map((key) => [key, fullClient[key]])
    );
  }

  return {
    state,
    prisma: {
      client: {
        findUnique: async (args) => {
          state.profileArgs = args;
          return selectFields(args.select);
        },
        update: async (args) => {
          state.clientUpdate = args;
          return { id: args.where.id, ...args.data };
        },
      },
      session: {
        findMany: async (args) => {
          state.sessionsWhere = args.where;
          return [];
        },
        count: async (args) => {
          state.scheduledWhere = args.where;
          return 1;
        },
      },
      inBodyRecord: {
        findMany: async (args) => {
          state.inbodyWhere = args.where;
          return [];
        },
      },
      rescheduleRequest: { findMany: async () => [] },
      interactionLog: {
        create: async (args) => {
          state.logs.push(args.data);
          return { id: 1, ...args.data };
        },
      },
      $transaction: async (callback) =>
        callback({
          $queryRawUnsafe: async () => [{ id: 5 }],
          client: {
            findUnique: async () => ({ ...fullClient }),
            update: async (args) => {
              state.clientUpdate = args;
              return {
                id: args.where.id,
                ...fullClient,
                ...args.data,
                zaloRevision:
                  typeof args.data.zaloRevision === "object"
                    ? fullClient.zaloRevision +
                      (args.data.zaloRevision.increment || 0)
                    : fullClient.zaloRevision,
              };
            },
          },
          interactionLog: {
            create: async (args) => {
              state.logs.push(args.data);
              return { id: 1, ...args.data };
            },
          },
        }),
    },
  };
}

test("Hồ sơ Cổng Học viên không trả ghi chú nội bộ và tính đúng số buổi còn lại", async () => {
  const { prisma, state } = makePortalPrisma();
  const service = new ClientPortalService(prisma);

  const profile = await service.getProfile(userWith("CLIENT", 5));

  assert.equal(profile.remainingSessions, 4);
  assert.equal(profile.scheduledSessions, 1);
  assert.equal(profile.availableToBook, 3);
  assert.equal(state.profileArgs.where.id, 5);
  assert.equal("note" in state.profileArgs.select, false);
  assert.ok(!JSON.stringify(profile).includes("GHI CHÚ NỘI BỘ"));
  assert.equal(state.sessionsWhere.clientId, 5);
  assert.equal(state.scheduledWhere.clientId, 5);
  assert.equal(state.scheduledWhere.status, "Sắp tới");
});

test("Số buổi còn lại không âm khi gói đã vượt tổng", async () => {
  const { prisma } = makePortalPrisma();
  const original = prisma.client.findUnique;
  prisma.client.findUnique = async (args) => ({
    ...(await original(args)),
    packageUsed: 30,
    packageTotal: 24,
  });
  const service = new ClientPortalService(prisma);

  const profile = await service.getProfile(userWith("CLIENT", 5));
  assert.equal(profile.remainingSessions, 0);
});

test("InBody Cổng Học viên chỉ truy vấn đúng clientId trong JWT", async () => {
  const { prisma, state } = makePortalPrisma();
  const service = new ClientPortalService(prisma);

  await service.getInbody(userWith("CLIENT", 5));
  assert.equal(state.inbodyWhere.clientId, 5);
});

test("Gửi Zalo OA dùng clientId từ JWT, bỏ qua clientId trong body", async () => {
  const { prisma, state } = makePortalPrisma();
  const service = new ClientPortalService(prisma);

  const result = await service.sendZaloMessage(userWith("CLIENT", 5), {
    messageText: "PT ơi mai em bận",
    clientId: 999,
  });

  assert.equal(result.success, true);
  assert.equal(state.clientUpdate.where.id, 5);
  assert.equal(state.clientUpdate.data.hasUnreadZalo, true);
  assert.equal(state.clientUpdate.data.lastZaloMessage, "PT ơi mai em bận");
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].clientId, 5);
  assert.match(state.logs[0].content, /^\[Zalo OA - Học viên nhắn\]: PT ơi mai em bận$/);
  assert.equal(state.logs[0].nextAction, "Phản hồi tin nhắn Zalo của học viên");
});
