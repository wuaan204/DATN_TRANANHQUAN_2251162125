// ============================================================
// Test thật cho quy tắc nghiệp vụ
// - Hoàn thành buổi: transaction, trừ đúng 1 buổi, không hoàn thành 2 lần
// - Hủy/đổi lịch buổi đã hoàn thành bị chặn
// - Ngưỡng cảnh báo vắng >= 7 ngày
// - Lịch làm việc đúng 7 thứ, chặn trùng ngày + giờ
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadBackend,
  statusOf,
  daysAgo,
  ALL_SLOTS,
} = require("../helpers/backend.cjs");

const { SessionsService } = loadBackend("sessions/sessions.service.js");
const { DashboardService } = loadBackend("dashboard/dashboard.service.js");
const { WorkScheduleService } = loadBackend("work-schedule/work-schedule.service.js");
const { calcInactiveDays } = loadBackend("common/inactive-days.js");

// ------------------------------------------------------------
// Fake Prisma cho SessionsService.complete()
// ------------------------------------------------------------
function makeCompletionPrisma({ session, failNotFound = false } = {}) {
  const state = { sessionUpdate: null, updateMany: null, clientUpdate: null, txCalls: 0 };

  const tx = {
    session: {
      findUnique: async () => (failNotFound ? null : session),
      update: async (args) => {
        state.sessionUpdate = args;
        return { ...session, ...args.data };
      },
      updateMany: async (args) => {
        state.updateMany = args;
        return { count: 2 };
      },
    },
    client: {
      update: async (args) => {
        state.clientUpdate = args;
        return { ...session.client, ...args.data };
      },
    },
  };

  return {
    state,
    prisma: {
      $transaction: async (callback) => {
        state.txCalls += 1;
        return callback(tx);
      },
    },
  };
}

function sessionFixture(overrides = {}) {
  return {
    id: 10,
    clientId: 1,
    status: "Sắp tới",
    progressText: "Buổi 2/24",
    client: {
      id: 1,
      name: "Học viên A",
      packageUsed: 2,
      packageTotal: 24,
      status: "Đang tập",
    },
    ...overrides,
  };
}

test("calcInactiveDays làm tròn xuống và không trả số âm", () => {
  assert.equal(calcInactiveDays(daysAgo(7)), 7);
  assert.equal(calcInactiveDays(daysAgo(10)), 10);
  assert.equal(calcInactiveDays(new Date(Date.now() + 86_400_000)), 0);
  assert.equal(calcInactiveDays(new Date().toISOString()), 0);
});

test("Hoàn thành buổi trừ đúng 1 buổi và đồng bộ tiến độ các buổi còn lại", async () => {
  const { prisma, state } = makeCompletionPrisma({ session: sessionFixture() });
  const service = new SessionsService(prisma);

  const result = await service.complete(10);

  assert.equal(state.txCalls, 1, "phải chạy trong đúng 1 transaction");
  assert.equal(state.sessionUpdate.data.status, "Đã hoàn thành");
  assert.equal(state.sessionUpdate.data.progressText, "Buổi 3/24");
  assert.equal(state.clientUpdate.data.packageUsed, 3);
  assert.equal(result.client.packageUsed, 3);

  // Chỉ đồng bộ các buổi chưa hoàn thành của cùng học viên, trừ buổi vừa xong
  assert.equal(state.updateMany.where.clientId, 1);
  assert.equal(state.updateMany.where.id.not, 10);
  assert.deepEqual(state.updateMany.where.status.in, ["Sắp tới", "Cần nhắc lịch"]);
  assert.equal(state.updateMany.data.progressText, "Buổi 3/24");
});

test("Hoàn thành buổi lần 2 bị chặn 400 và không ghi dữ liệu", async () => {
  const { prisma, state } = makeCompletionPrisma({
    session: sessionFixture({ status: "Đã hoàn thành" }),
  });
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.complete(10),
    (error) =>
      statusOf(error) === 400 &&
      /đã được hoàn thành trước đó/.test(error.message)
  );

  assert.equal(state.sessionUpdate, null);
  assert.equal(state.clientUpdate, null);
});

test("Hoàn thành buổi không tồn tại trả 404", async () => {
  const { prisma } = makeCompletionPrisma({ failNotFound: true });
  const service = new SessionsService(prisma);

  await assert.rejects(service.complete(999), (error) => statusOf(error) === 404);
});

test("Dùng hết gói thì trạng thái học viên tự chuyển 'Hết hạn'", async () => {
  const { prisma, state } = makeCompletionPrisma({
    session: sessionFixture({
      client: {
        id: 1,
        name: "Học viên A",
        packageUsed: 23,
        packageTotal: 24,
        status: "Đang tập",
      },
    }),
  });
  const service = new SessionsService(prisma);

  await service.complete(10);

  assert.equal(state.clientUpdate.data.packageUsed, 24);
  assert.equal(state.clientUpdate.data.status, "Hết hạn");
  assert.ok(state.clientUpdate.data.lastWorkoutDate instanceof Date);
});

test("Không thể hủy buổi tập đã hoàn thành", async () => {
  const prisma = {
    session: {
      findUnique: async () => sessionFixture({ status: "Đã hoàn thành" }),
      update: async () => {
        throw new Error("không được cập nhật");
      },
    },
  };
  const service = new SessionsService(prisma);

  await assert.rejects(
    service.cancel(10, { status: "Đã hủy" }),
    (error) =>
      statusOf(error) === 400 && /Không thể hủy buổi tập đã hoàn thành/.test(error.message)
  );
});

test("Hủy buổi tập đang hoạt động chuyển sang 'Đã hủy'", async () => {
  let updated = null;
  const prisma = {
    session: {
      findUnique: async () => sessionFixture(),
      update: async (args) => {
        updated = args;
        return { ...sessionFixture(), ...args.data };
      },
    },
  };
  const service = new SessionsService(prisma);

  await service.cancel(10, { status: "Vắng mặt" });
  assert.equal(updated.data.status, "Vắng mặt");
});

// ------------------------------------------------------------
// Dashboard: cảnh báo vắng >= 7 ngày
// ------------------------------------------------------------
function makeDashboardPrisma(clients) {
  return {
    client: {
      count: async ({ where }) => (where.status ? 2 : 5),
      findMany: async ({ where }) => {
        assert.equal(where.isArchived, false);
        assert.equal(where.status, "Đang tập");
        return clients;
      },
    },
    session: {
      count: async () => 6,
      findMany: async () => [
        {
          id: 1,
          dateLabel: "Hôm nay",
          time: "06:30 - 07:30",
          client: { name: "Học viên A", phone: "0901000001" },
        },
      ],
    },
    inBodyRecord: { count: async () => 17 },
    rescheduleRequest: { count: async () => 3 },
  };
}

test("Dashboard chỉ cảnh báo khách 'Đang tập' vắng từ 7 ngày, sắp xếp lâu nhất trước", async () => {
  const clients = [
    { id: 1, name: "Vắng 8 ngày", status: "Đang tập", lastInteractionAt: daysAgo(8) },
    { id: 2, name: "Vắng 7 ngày", status: "Đang tập", lastInteractionAt: daysAgo(7) },
    { id: 3, name: "Mới tương tác 6 ngày", status: "Đang tập", lastInteractionAt: daysAgo(6) },
    { id: 4, name: "Vừa tương tác", status: "Đang tập", lastInteractionAt: new Date() },
  ];
  const service = new DashboardService(makeDashboardPrisma(clients));

  const summary = await service.getSummary();

  assert.deepEqual(
    summary.inactiveClients.map((client) => client.name),
    ["Vắng 8 ngày", "Vắng 7 ngày"]
  );
  assert.deepEqual(
    summary.inactiveClients.map((client) => client.inactiveDays),
    [8, 7]
  );
  assert.equal(summary.pendingRescheduleCount, 3);
  assert.equal(summary.totalClients, 5);
  assert.equal(summary.activeClients, 2);
  assert.equal(summary.sessionsThisWeek, 6);
  assert.equal(summary.todaySessions[0].clientName, "Học viên A");
});

// ------------------------------------------------------------
// Work schedule: đúng 7 thứ + chống chặn trùng
// ------------------------------------------------------------
function fullWeek(overrides = {}) {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isWorking: dayOfWeek !== 0,
    activeSlots: dayOfWeek === 0 ? [] : [...ALL_SLOTS],
    ...overrides,
  }));
}

test("Cập nhật lịch làm việc đòi đúng 7 thứ, ném 400 nếu thiếu/trùng", async () => {
  const service = new WorkScheduleService({
    $transaction: async () => {
      throw new Error("không được ghi khi dữ liệu sai");
    },
  });

  await assert.rejects(
    service.update({ schedules: fullWeek().slice(0, 6) }),
    (error) =>
      statusOf(error) === 400 &&
      /Mỗi thứ từ T2 đến CN phải xuất hiện đúng 1 lần/.test(error.message)
  );

  const duplicate = fullWeek();
  duplicate[6].dayOfWeek = 1;
  await assert.rejects(
    service.update({ schedules: duplicate }),
    (error) => statusOf(error) === 400
  );
});

test("Cập nhật hợp lệ upsert đủ 7 dòng trong một transaction", async () => {
  let upserts = 0;
  const rows = fullWeek().map((row) => ({ id: row.dayOfWeek + 1, ...row }));
  const prisma = {
    $transaction: async (operations) => {
      upserts = operations.length;
      return Promise.all(operations);
    },
    workSchedule: {
      upsert: async (args) => {
        assert.ok(["T2", "T3", "T4", "T5", "T6", "T7", "CN"].includes(args.create.dayLabel));
        return { id: args.where.dayOfWeek + 1, ...args.create };
      },
      findMany: async () => rows,
    },
  };
  const service = new WorkScheduleService(prisma);

  const result = await service.update({ schedules: fullWeek() });

  assert.equal(upserts, 7);
  assert.deepEqual(
    result.map((row) => row.dayOfWeek),
    [1, 2, 3, 4, 5, 6, 0],
    "kết quả phải sắp T2 -> CN"
  );
});

test("Chặn trùng ngày + giờ trả 409 với thông báo quen thuộc", async () => {
  const service = new WorkScheduleService({
    blockedSlot: {
      findFirst: async () => ({
        id: 1,
        normalizedDate: "25/12/2026",
        time: "ALL",
      }),
      create: async () => {
        throw new Error("không được tạo bản ghi trùng");
      },
    },
  });

  await assert.rejects(
    service.createBlockedSlot({ dateLabel: "25/12/2026", time: "ALL", reason: "" }),
    (error) =>
      statusOf(error) === 409 &&
      error.message === "Ngày hoặc khung giờ này đã được chặn trước đó"
  );
});

test("Chặn ngày dùng lý do mặc định khi lý do rỗng", async () => {
  const service = new WorkScheduleService({
    blockedSlot: {
      findFirst: async () => null,
      create: async (args) => ({ id: 5, ...args.data }),
    },
  });

  const result = await service.createBlockedSlot({
    dateLabel: "25/12/2026",
    time: "ALL",
    reason: "   ",
  });

  assert.equal(result.normalizedDate, "25/12/2026");
  assert.equal(result.reason, "PT bận / Nghỉ");
});
