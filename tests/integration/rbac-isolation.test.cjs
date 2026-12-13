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

// ------------------------------------------------------------
// RescheduleRequestsService
// ------------------------------------------------------------
function makeReschedulePrisma({ session, sessionsOnDate = [], existingRequests = [] } = {}) {
  const state = { created: null, sessionUpdate: null, requestUpdate: null, clientUpdate: null, logs: [] };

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
    findUnique: async () => session,
    findMany: async () => sessionsOnDate,
    update: async (args) => {
      state.sessionUpdate = args;
      return { id: args.where.id, ...args.data };
    },
  };

  const tx = {
    workSchedule,
    blockedSlot,
    session: sessionTable,
    rescheduleRequest: {
      findUnique: async () => session?.request ?? session ?? null,
      update: async (args) => {
        state.requestUpdate = args;
        return { id: args.where.id, ...args.data };
      },
    },
    client: {
      update: async (args) => {
        state.clientUpdate = args;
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
      rescheduleRequest: {
        ...tx.rescheduleRequest,
        create: async (args) => {
          state.created = args;
          return { id: 99, ...args.data };
        },
        findMany: async (args) => {
          state.findManyWhere = args.where;
          return existingRequests;
        },
      },
      $transaction: async (callback) => callback(tx),
    },
  };
}

const ownSession = {
  id: 10,
  clientId: 1,
  status: "Sắp tới",
  dateLabel: "Hôm nay",
  time: "06:30 - 07:30",
  workoutType: "Upper",
};

test("CLIENT không gắn hồ sơ bị chặn 403", async () => {
  const { prisma } = makeReschedulePrisma({ session: ownSession });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.create(userWith("CLIENT", null), {
      sessionId: 10,
      requestedDateLabel: "25/12/2026",
      requestedTime: "06:30 - 07:30",
    }),
    (error) => statusOf(error) === 403
  );
});

test("CLIENT xin đổi buổi của người khác nhận 404 (không lộ dữ liệu)", async () => {
  const { prisma, state } = makeReschedulePrisma({
    session: { ...ownSession, clientId: 2 },
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.create(userWith("CLIENT", 1), {
      sessionId: 10,
      requestedDateLabel: "25/12/2026",
      requestedTime: "06:30 - 07:30",
    }),
    (error) =>
      statusOf(error) === 404 && /Không tìm thấy buổi tập/.test(error.message)
  );

  assert.equal(state.created, null);
});

test("Không xin đổi buổi đã hoàn thành/đã hủy", async () => {
  for (const status of ["Đã hoàn thành", "Đã hủy"]) {
    const { prisma } = makeReschedulePrisma({ session: { ...ownSession, status } });
    const service = new RescheduleRequestsService(prisma);

    await assert.rejects(
      service.create(userWith("CLIENT", 1), {
        sessionId: 10,
        requestedDateLabel: "25/12/2026",
        requestedTime: "06:30 - 07:30",
      }),
      (error) => statusOf(error) === 400
    );
  }
});

test("Tạo yêu cầu đổi lịch dùng clientId từ JWT và trạng thái PENDING", async () => {
  const { prisma, state } = makeReschedulePrisma({ session: ownSession });
  const service = new RescheduleRequestsService(prisma);

  const result = await service.create(userWith("CLIENT", 1), {
    sessionId: 10,
    requestedDateLabel: "25/12/2026",
    requestedTime: "09:00 - 10:00",
    reason: "Bận việc",
  });

  assert.equal(result.status, "PENDING");
  assert.equal(state.created.data.clientId, 1);
  assert.equal(state.created.data.sessionId, 10);
  assert.equal(state.created.data.reason, "Bận việc");
});

test("Danh sách yêu cầu: CLIENT chỉ truy vấn dữ liệu của mình, PT xem tất cả", async () => {
  const { prisma, state } = makeReschedulePrisma({
    session: ownSession,
    existingRequests: [
      { id: 1, clientId: 1, status: "APPROVED", createdAt: new Date("2026-12-01") },
      { id: 2, clientId: 1, status: "PENDING", createdAt: new Date("2026-12-02") },
      { id: 3, clientId: 1, status: "REJECTED", createdAt: new Date("2026-12-03") },
    ],
  });
  const service = new RescheduleRequestsService(prisma);

  const clientList = await service.findAll(userWith("CLIENT", 1));
  assert.deepEqual(state.findManyWhere, { clientId: 1 });
  assert.equal(clientList[0].status, "PENDING", "PENDING phải lên đầu");

  const ptList = await service.findAll(userWith("PT"));
  assert.deepEqual(state.findManyWhere, {});
  assert.equal(ptList.length, 3);
});

test("PT duyệt yêu cầu: transaction cập nhật buổi, yêu cầu, Zalo và ghi InteractionLog", async () => {
  const request = {
    id: 5,
    sessionId: 10,
    clientId: 1,
    status: "PENDING",
    requestedDateLabel: "25/12/2026",
    requestedTime: "09:00 - 10:00",
    session: ownSession,
  };
  const { prisma, state } = makeReschedulePrisma({
    session: { ...ownSession, request },
  });
  const service = new RescheduleRequestsService(prisma);

  const result = await service.approve(5, { ptNote: "OK em" });

  assert.equal(result.request.status, "APPROVED");
  assert.equal(state.sessionUpdate.data.dateLabel, "25/12/2026");
  assert.equal(state.sessionUpdate.data.time, "09:00 - 10:00");
  assert.equal(state.sessionUpdate.data.status, "Sắp tới");
  assert.equal(state.requestUpdate.data.status, "APPROVED");
  assert.equal(state.requestUpdate.data.ptNote, "OK em");
  assert.equal(state.clientUpdate.data.hasUnreadZalo, false);
  assert.equal(state.clientUpdate.data.lastZaloTime, "Đã duyệt đổi lịch");
  assert.equal(state.logs.length, 1);
  assert.equal(state.logs[0].clientId, 1);
});

test("PT duyệt lại yêu cầu đã xử lý bị chặn 400", async () => {
  const request = {
    id: 5,
    sessionId: 10,
    clientId: 1,
    status: "APPROVED",
    requestedDateLabel: "25/12/2026",
    requestedTime: "09:00 - 10:00",
    session: ownSession,
  };
  const { prisma, state } = makeReschedulePrisma({
    session: { ...ownSession, request },
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.approve(5, {}),
    (error) =>
      statusOf(error) === 400 && /đã được xử lý trước đó/.test(error.message)
  );
  assert.equal(state.sessionUpdate, null);
});

test("PT duyệt nhưng khung giờ vừa bị chiếm: 409, yêu cầu vẫn PENDING", async () => {
  const request = {
    id: 5,
    sessionId: 10,
    clientId: 1,
    status: "PENDING",
    requestedDateLabel: "25/12/2026",
    requestedTime: "09:00 - 10:00",
    session: ownSession,
  };
  const { prisma, state } = makeReschedulePrisma({
    session: { ...ownSession, request },
    sessionsOnDate: [
      { id: 77, time: "09:00 - 10:00", client: { name: "Học viên khác" } },
    ],
  });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.approve(5, {}),
    (error) => statusOf(error) === 409
  );
  assert.equal(state.sessionUpdate, null);
  assert.equal(state.requestUpdate, null);
});

test("PT từ chối yêu cầu đã xử lý bị chặn 400", async () => {
  const request = {
    id: 5,
    status: "REJECTED",
    requestedDateLabel: "25/12/2026",
    requestedTime: "09:00 - 10:00",
  };
  const { prisma } = makeReschedulePrisma({ session: request });
  const service = new RescheduleRequestsService(prisma);

  await assert.rejects(
    service.reject(5, { ptNote: "Không trống" }),
    (error) => statusOf(error) === 400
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
          client: {
            update: async (args) => {
              state.clientUpdate = args;
              return { id: args.where.id, ...args.data };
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
  assert.equal(state.profileArgs.where.id, 5);
  assert.equal("note" in state.profileArgs.select, false);
  assert.ok(!JSON.stringify(profile).includes("GHI CHÚ NỘI BỘ"));
  assert.equal(state.sessionsWhere.clientId, 5);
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
