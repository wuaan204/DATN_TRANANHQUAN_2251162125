// ============================================================
// Phase 6B — Seed fixture invariants test on real test PostgreSQL.
// Runs inside a transaction and rolls back so shared test DB is unchanged.
// ============================================================
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend } = require('../helpers/backend.cjs');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
} = require('../helpers/test-db.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 6B seed invariants test',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const {
    seedDefaultClients,
    seedWorkSchedules,
  } = loadBackend('common/seed-data.js');
  const { DEFAULT_WORK_SCHEDULES } = loadBackend(
    'work-schedule/work-schedule.constants.js'
  );
  const dateUtils = loadBackend('sessions/date-utils.js');
  const {
    STANDARD_TIME_SLOTS,
    SESSION_STATUS,
    REMINDER_STATUS,
  } = loadBackend('sessions/sessions.constants.js');

  const SEED_NOW = new Date('2026-12-17T03:00:00.000Z'); // 10:00 17/12/2026 VN
  const SEED_PHONES = [
    '0901234567',
    '0912345678',
    '0923456789',
    '0934567890',
    '0945678901',
  ];
  const ROLLBACK = new Error('PHASE6B_SEED_ROLLBACK');
  const EXTRA_PREFIX = 'PHASE6B_SEED_EXTRA';

  test('Seed fixture tuân thủ invariant và rollback không để lại dữ liệu', async () => {
    const prisma = createTestPrisma(config);
    try {
      await assertTestDbReady(prisma, config);

      await assert.rejects(
        () =>
          prisma.$transaction(
            async (tx) => {
              await tx.client.deleteMany({
                where: { phone: { in: SEED_PHONES } },
              });

              // Fixture legacy ngoài seed phải được giữ nguyên (không tự phân loại)
              const extraClient = await tx.client.create({
                data: {
                  name: 'Phase 6B Seed Extra',
                  phone: '0899999999',
                  goal: 'Legacy check',
                  packageTotal: 5,
                  packageUsed: 0,
                  status: 'Đang tập',
                  note: EXTRA_PREFIX,
                },
              });
              const legacyLog = await tx.interactionLog.create({
                data: {
                  clientId: extraClient.id,
                  content: 'Legacy không phân loại',
                },
              });

              // 7 lịch mặc định T2-T7 làm, CN nghỉ
              await seedWorkSchedules(tx);
              const schedules = await tx.workSchedule.findMany();
              assert.equal(schedules.length, 7);
              const scheduleByDay = new Map(
                schedules.map((item) => [item.dayOfWeek, item])
              );
              assert.equal(scheduleByDay.get(0).isWorking, false);
              assert.deepEqual(scheduleByDay.get(0).activeSlots, []);
              for (let day = 1; day <= 6; day += 1) {
                assert.equal(scheduleByDay.get(day).isWorking, true);
                assert.deepEqual(
                  [...scheduleByDay.get(day).activeSlots].sort(),
                  [...STANDARD_TIME_SLOTS].sort()
                );
              }

              const seededCount = await seedDefaultClients(tx, SEED_NOW);
              assert.equal(seededCount, 5);

              const clients = await tx.client.findMany({
                where: { phone: { in: SEED_PHONES } },
                include: { user: true, sessions: true },
              });
              assert.equal(clients.length, 5);
              assert.equal(
                clients.filter((c) => c.status === 'Đang tập').length,
                3
              );
              assert.equal(
                clients.filter((c) => c.status === 'Tạm nghỉ').length,
                1
              );
              assert.equal(
                clients.filter((c) => c.status === 'Hết hạn').length,
                1
              );

              let totalSessions = 0;
              for (const client of clients) {
                assert.ok(client.user);
                assert.equal(client.user.role, 'CLIENT');
                assert.equal(client.user.clientId, client.id);
                assert.equal(client.isArchived, false);
                assert.equal(client.zaloRevision, 0);

                const scheduledCount = client.sessions.filter(
                  (s) => s.status === SESSION_STATUS.SCHEDULED
                ).length;
                // Bất biến raw: không che bằng Math.max(0, ...)
                assert.ok(
                  client.packageTotal - client.packageUsed - scheduledCount >= 0,
                  `Client ${client.phone} vi phạm package capacity invariant`
                );

                for (const session of client.sessions) {
                  totalSessions += 1;
                  assert.equal(session.status, SESSION_STATUS.SCHEDULED);
                  assert.equal(session.reminderStatus, REMINDER_STATUS.NOT_REMINDED);
                  assert.ok(
                    client.status === 'Đang tập',
                    'Không được tạo lịch Sắp tới cho học viên Tạm nghỉ/Hết hạn'
                  );
                  assert.ok(client.packageUsed < client.packageTotal);
                  assert.ok(STANDARD_TIME_SLOTS.includes(session.time));
                  assert.equal(
                    session.progressText,
                    `Buổi ${client.packageUsed}/${client.packageTotal}`
                  );
                  assert.equal(
                    dateUtils.fromPrismaDate(session.sessionDateCanonical),
                    dateUtils.fromPrismaDate(session.sessionDate)
                  );
                  const ymd = dateUtils.fromPrismaDate(
                    session.sessionDateCanonical
                  );
                  const business = dateUtils.resolveBusinessDate(ymd, SEED_NOW);
                  const daySchedule = DEFAULT_WORK_SCHEDULES.find(
                    (d) => d.dayOfWeek === business.dayOfWeek
                  );
                  assert.ok(daySchedule && daySchedule.isWorking);
                  assert.ok(daySchedule.activeSlots.includes(session.time));
                  const range = dateUtils.getSlotDateRange(ymd, session.time);
                  assert.ok(range.start.getTime() > SEED_NOW.getTime());
                }
              }
              assert.equal(totalSessions, 3);

              const inBodyCount = await tx.inBodyRecord.count({
                where: { client: { phone: { in: SEED_PHONES } } },
              });
              assert.equal(inBodyCount, 17);
              const inBodyRows = await tx.inBodyRecord.findMany({
                where: { client: { phone: { in: SEED_PHONES } } },
              });
              const todayYmd = dateUtils.getVietnamTodayYmd(SEED_NOW);
              for (const row of inBodyRows) {
                assert.ok(row.weight > 0);
                assert.ok(row.bodyFat >= 0 && row.bodyFat <= 100);
                assert.ok(row.muscleMass > 0);
                assert.ok(row.bmi > 0);
                const measuredYmd = dateUtils.getVietnamDateFromInstant(
                  row.measuredAt
                );
                assert.ok(measuredYmd <= todayYmd);
              }

              const logs = await tx.interactionLog.findMany({
                where: { client: { phone: { in: SEED_PHONES } } },
              });
              assert.equal(logs.length, 10);
              for (const log of logs) {
                assert.equal(log.kind, 'INTERNAL_NOTE');
                assert.equal(log.eventType, 'NOTE_CREATED');
              }

              const legacyAfter = await tx.interactionLog.findUnique({
                where: { id: legacyLog.id },
              });
              assert.ok(legacyAfter);
              assert.equal(legacyAfter.kind, null);
              assert.equal(legacyAfter.eventType, null);

              throw ROLLBACK;
            },
            { timeout: 30000 }
          ),
        (error) => error === ROLLBACK
      );

      // Sau rollback: không còn seed data hay fixture extra
      assert.equal(
        await prisma.client.count({ where: { phone: { in: SEED_PHONES } } }),
        0
      );
      assert.equal(
        await prisma.client.count({ where: { note: EXTRA_PREFIX } }),
        0
      );
    } finally {
      await prisma.$disconnect();
    }
  });
}
