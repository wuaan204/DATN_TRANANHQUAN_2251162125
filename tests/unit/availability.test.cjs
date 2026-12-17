// ============================================================
// Test thật cho Availability Engine dùng chung
// Nguồn: src/backend/src/sessions/slot-availability.ts (đã build)
// Kiểm tra đúng thứ tự ưu tiên: nghỉ -> ngoài giờ -> chặn -> đã đặt.
// ============================================================
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadBackend,
  statusOf,
  ALL_SLOTS,
} = require("../helpers/backend.cjs");

const {
  buildSlotAvailability: rawBuildSlotAvailability,
  assertSlotBookable: rawAssertSlotBookable,
} = loadBackend("sessions/slot-availability.js");

// Clock cố định trước DATE để test không phụ thuộc ngày chạy thực tế.
const NOW = new Date("2026-12-20T00:00:00.000Z");
const buildSlotAvailability = (prisma, dateLabel, role, excludeSessionId) =>
  rawBuildSlotAvailability(prisma, dateLabel, role, excludeSessionId, NOW);
const assertSlotBookable = (prisma, dateLabel, time, role, excludeSessionId) =>
  rawAssertSlotBookable(prisma, dateLabel, time, role, excludeSessionId, NOW);

const DATE = "25/12/2026"; // Thứ Sáu, dayOfWeek = 5

function schedule(overrides = {}) {
  return {
    id: 1,
    dayOfWeek: 5,
    dayLabel: "T6",
    isWorking: true,
    activeSlots: [...ALL_SLOTS],
    ...overrides,
  };
}

function makePrisma({ workSchedule = schedule(), blockedSlots = [], sessions = [] } = {}) {
  const calls = { sessionFindMany: null, blockedFindMany: null };
  return {
    calls,
    prisma: {
      workSchedule: {
        findUnique: async (args) => {
          assert.ok(args.where.dayOfWeek >= 0 && args.where.dayOfWeek <= 6);
          return workSchedule;
        },
      },
      blockedSlot: {
        findMany: async (args) => {
          calls.blockedFindMany = args;
          return blockedSlots;
        },
      },
      session: {
        findMany: async (args) => {
          calls.sessionFindMany = args;
          return sessions;
        },
      },
    },
  };
}

test("PT nghỉ ngày đó: cả 7 khung giờ đều không đặt được", async () => {
  const { prisma } = makePrisma({ workSchedule: null });
  const slots = await buildSlotAvailability(prisma, DATE, "PT");

  assert.equal(slots.length, 7);
  assert.ok(slots.every((slot) => slot.isAvailable === false));
  assert.ok(slots.every((slot) => slot.unavailableReason === "PT nghỉ ngày này"));
  assert.ok(slots.every((slot) => slot.dayOfWeek === 5));
  assert.ok(slots.every((slot) => slot.normalizedDate === DATE));
});

test("isWorking=false cũng bị coi là nghỉ cả ngày", async () => {
  const { prisma } = makePrisma({ workSchedule: schedule({ isWorking: false }) });
  const slots = await buildSlotAvailability(prisma, DATE, "PT", 99);

  assert.ok(slots.every((slot) => slot.unavailableReason === "PT nghỉ ngày này"));
});

test("Khung giờ ngoài activeSlots báo 'Ngoài giờ làm việc'", async () => {
  const { prisma } = makePrisma({
    workSchedule: schedule({ activeSlots: ["06:30 - 07:30"] }),
  });
  const slots = await buildSlotAvailability(prisma, DATE, "PT");

  const morning = slots.find((s) => s.time === "06:30 - 07:30");
  const evening = slots.find((s) => s.time === "19:30 - 20:30");

  assert.equal(morning.isAvailable, true);
  assert.equal(evening.isAvailable, false);
  assert.equal(evening.unavailableReason, "Ngoài giờ làm việc");
});

test("Chặn cả ngày (ALL) giữ nguyên lý do và blockedSlotId", async () => {
  const { prisma } = makePrisma({
    blockedSlots: [{ id: 7, time: "ALL", reason: "PT đi thi" }],
  });
  const slots = await buildSlotAvailability(prisma, DATE, "PT");

  assert.ok(slots.every((s) => s.unavailableReason === "PT đi thi"));
  assert.ok(slots.every((s) => s.blockedSlotId === 7));
});

test("Chặn 1 khung giờ chỉ ảnh hưởng đúng khung đó", async () => {
  const { prisma } = makePrisma({
    blockedSlots: [{ id: 9, time: "18:00 - 19:00", reason: "PT bận" }],
  });
  const slots = await buildSlotAvailability(prisma, DATE, "CLIENT");
  const blocked = slots.filter((s) => s.isAvailable === false);

  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].time, "18:00 - 19:00");
  // CLIENT chỉ nhận lý do an toàn, không lộ ID/lý do nội bộ
  assert.equal(blocked[0].unavailableReason, "PT đã chặn giờ");
  assert.equal(blocked[0].blockedSlotId, null);
});

test("Ưu tiên: ngày nghỉ thắng cả chặn giờ và buổi đã đặt", async () => {
  const { prisma } = makePrisma({
    workSchedule: null,
    blockedSlots: [{ id: 7, time: "ALL", reason: "PT nghỉ phép" }],
    sessions: [
      {
        id: 11,
        time: "06:30 - 07:30",
        client: { name: "Học viên A" },
      },
    ],
  });
  const slots = await buildSlotAvailability(prisma, DATE, "PT");

  assert.ok(slots.every((s) => s.unavailableReason === "PT nghỉ ngày này"));
});

test("Ưu tiên: chặn giờ thắng buổi đã đặt", async () => {
  const { prisma } = makePrisma({
    blockedSlots: [{ id: 3, time: "06:30 - 07:30", reason: "PT họp" }],
    sessions: [
      { id: 11, time: "06:30 - 07:30", client: { name: "Học viên A" } },
    ],
  });
  const slots = await buildSlotAvailability(prisma, DATE, "PT");
  const slot = slots.find((s) => s.time === "06:30 - 07:30");

  assert.equal(slot.unavailableReason, "PT họp");
  assert.equal(slot.blockedSlotId, 3);
  assert.equal(slot.sessionId, null);
});

test("PT thấy tên người đã đặt, CLIENT chỉ thấy 'Đã có lịch'", async () => {
  const sessions = [
    { id: 42, time: "09:00 - 10:00", client: { name: "Nguyễn Văn Bí Mật" } },
  ];

  const pt = await buildSlotAvailability(makePrisma({ sessions }).prisma, DATE, "PT");
  const client = await buildSlotAvailability(
    makePrisma({ sessions }).prisma,
    DATE,
    "CLIENT"
  );

  const ptSlot = pt.find((s) => s.time === "09:00 - 10:00");
  const clientSlot = client.find((s) => s.time === "09:00 - 10:00");

  assert.equal(ptSlot.bookedBy, "Nguyễn Văn Bí Mật");
  assert.equal(clientSlot.bookedBy, "Đã có lịch");
  assert.equal(clientSlot.sessionId, null);
  assert.ok(!JSON.stringify(client).includes("Nguyễn Văn Bí Mật"));
  assert.equal(ptSlot.sessionId, 42);
});

test("Truy vấn buổi tập dùng ngày chuẩn, chỉ loại buổi đã hủy/vắng và buổi đang đổi", async () => {
  const { toPrismaDate } = loadBackend("sessions/date-utils.js");
  const { prisma, calls } = makePrisma();
  await buildSlotAvailability(prisma, DATE, "PT", 123);

  assert.deepEqual(calls.sessionFindMany.where.status, {
    notIn: ["Đã hủy", "Vắng mặt"],
  });
  assert.equal(calls.sessionFindMany.where.id.not, 123);
  assert.equal(
    calls.sessionFindMany.where.sessionDateCanonical.getTime(),
    toPrismaDate("2026-12-25").getTime()
  );
  assert.equal(calls.blockedFindMany.where.blockedDate.getTime(), toPrismaDate("2026-12-25").getTime());
});

test("Chặn ngày 'Hôm nay' dùng ngày chuẩn theo múi giờ Việt Nam", async () => {
  const { getVietnamTodayYmd, toPrismaDate } = loadBackend("sessions/date-utils.js");
  const todayYmd = getVietnamTodayYmd(NOW);
  const { prisma, calls } = makePrisma();

  await buildSlotAvailability(prisma, "Hôm nay", "PT");

  assert.equal(
    calls.sessionFindMany.where.sessionDateCanonical.getTime(),
    toPrismaDate(todayYmd).getTime()
  );
  assert.equal(
    calls.blockedFindMany.where.blockedDate.getTime(),
    toPrismaDate(todayYmd).getTime()
  );
});

test("assertSlotBookable cho qua khung giờ trống", async () => {
  const { prisma } = makePrisma();
  await assert.doesNotReject(
    assertSlotBookable(prisma, DATE, "06:30 - 07:30", "PT")
  );
});

test("assertSlotBookable ném 409 đúng thông báo khi đã có người đặt", async () => {
  const { prisma } = makePrisma({
    sessions: [
      { id: 1, time: "06:30 - 07:30", client: { name: "Học viên A" } },
    ],
  });

  await assert.rejects(
    assertSlotBookable(prisma, DATE, "06:30 - 07:30", "CLIENT"),
    (error) =>
      statusOf(error) === 409 &&
      error.message === "Khung giờ này đã có học viên đặt"
  );
});

test("assertSlotBookable ném 409 kèm lý do khi PT chặn giờ", async () => {
  const { prisma } = makePrisma({
    blockedSlots: [{ id: 4, time: "ALL", reason: "PT nghỉ ốm" }],
  });

  await assert.rejects(
    assertSlotBookable(prisma, DATE, "14:00 - 15:00", "PT"),
    (error) => statusOf(error) === 409 && error.message === "PT nghỉ ốm"
  );
});

test("assertSlotBookable ném 400 khi khung giờ không thuộc 7 khung chuẩn", async () => {
  const { prisma } = makePrisma();

  await assert.rejects(
    assertSlotBookable(prisma, DATE, "23:00 - 23:59", "PT"),
    (error) =>
      statusOf(error) === 400 && error.message === "Khung giờ không hợp lệ"
  );
});
