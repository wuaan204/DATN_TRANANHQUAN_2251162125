// ============================================================
// Phase 4 — HTTP integration tests thật (NestJS + PostgreSQL TEST)
// Khởi động AppModule thật trên cổng ngẫu nhiên; kiểm tra UC-01, UC-02,
// phân quyền HTTP, JWT cũ sau lưu trữ, mass assignment, gia hạn, lưu trữ.
// ============================================================
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadBackend, statusOf } = require('../helpers/backend.cjs');
const {
  loadTestConfig,
  createTestPrisma,
  assertTestDbReady,
  makeUniquePhone,
} = require('../helpers/test-db.cjs');
const { startHttpTestApp, httpJson } = require('../helpers/http-test-app.cjs');

const config = loadTestConfig();

if (!config) {
  test(
    'Phase 4 HTTP integration tests',
    { skip: 'Chưa cấu hình database test (.env.test / TEST_DATABASE_URL).' },
    () => {}
  );
} else {
  const dateUtils = loadBackend('sessions/date-utils.js');
  const { STANDARD_TIME_SLOTS, SESSION_STATUS } = loadBackend(
    'sessions/sessions.constants.js'
  );

  const NOTE_PREFIX = 'PHASE4HTTP_TEST';
  const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const PT_PASSWORD = 'PtPassword123!';
  const CLIENT_PASSWORD = 'ClientPass123!';

  let prisma;
  let app;
  let baseUrl;
  let jwtSecret;
  let hash;
  let compare;
  let JwtService;
  let ptUser;
  let ptToken;
  const extraUserPhones = [];
  let schedulesChanged = false;

  function display(ymd) {
    return dateUtils.ymdToDisplayDate(ymd);
  }

  async function api(method, endpoint, options = {}) {
    return httpJson(baseUrl, method, endpoint, options);
  }

  async function login(phone, password) {
    const res = await api('POST', '/auth/login', {
      body: { phone, password },
    });
    return res;
  }

  async function ensureAllActiveSchedules() {
    const rows = await prisma.workSchedule.findMany();
    const allActive =
      rows.length === 7 &&
      rows.every(
        (row) =>
          row.isWorking &&
          Array.isArray(row.activeSlots) &&
          row.activeSlots.length === STANDARD_TIME_SLOTS.length
      );
    if (allActive) return;
    for (let day = 0; day <= 6; day += 1) {
      await prisma.workSchedule.upsert({
        where: { dayOfWeek: day },
        update: {
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
        create: {
          dayOfWeek: day,
          dayLabel: DAY_LABELS[day],
          isWorking: true,
          activeSlots: [...STANDARD_TIME_SLOTS],
        },
      });
    }
    schedulesChanged = true;
  }

  async function createLinkedClient(suffix, overrides = {}) {
    const phone = overrides.phone || makeUniquePhone();
    const password = overrides.password || CLIENT_PASSWORD;
    const client = await prisma.client.create({
      data: {
        name: `Phase 4 HTTP ${suffix}`,
        phone,
        goal: 'Kiểm thử HTTP Phase 4',
        packageTotal: 12,
        packageUsed: 0,
        status: 'Đang tập',
        note: `${NOTE_PREFIX}_${suffix}`,
        ...overrides,
      },
    });
    const user = await prisma.user.create({
      data: {
        phone,
        passwordHash: await hash(password, 4),
        name: client.name,
        role: 'CLIENT',
        clientId: client.id,
      },
    });
    return { client, user, password };
  }

  async function createDirectSession(clientId, ymd, time, overrides = {}) {
    const d = dateUtils.toPrismaDate(ymd);
    return prisma.session.create({
      data: {
        clientId,
        dateLabel: display(ymd),
        sessionDate: d,
        sessionDateCanonical: d,
        time,
        workoutType: 'Phase 4 HTTP test',
        ...overrides,
      },
    });
  }

  async function createPendingRequest(clientId, session, targetYmd, targetTime) {
    const originalYmd = dateUtils.fromPrismaDate(session.sessionDateCanonical);
    return prisma.rescheduleRequest.create({
      data: {
        sessionId: session.id,
        clientId,
        requestedDateLabel: display(targetYmd),
        requestedDate: dateUtils.toPrismaDate(targetYmd),
        requestedTime: targetTime,
        originalSessionDate: dateUtils.toPrismaDate(originalYmd),
        originalTime: session.time,
        reason: 'Phase 4 HTTP pending',
        status: 'PENDING',
      },
    });
  }

  function cleanupClientWhere() {
    return {
      OR: [
        { note: { startsWith: NOTE_PREFIX } },
        { name: { startsWith: 'Phase 4 HTTP' } },
      ],
    };
  }

  before(async () => {
    prisma = createTestPrisma(config);
    await assertTestDbReady(prisma, config);
    await prisma.client.deleteMany({
      where: cleanupClientWhere(),
    });

    const started = await startHttpTestApp(config);
    app = started.app;
    baseUrl = started.baseUrl;
    jwtSecret = started.jwtSecret;
    JwtService = started.libs.JwtService;
    hash = started.libs.hash;
    compare = started.libs.compare;

    await ensureAllActiveSchedules();

    const ptPhone = makeUniquePhone();
    extraUserPhones.push(ptPhone);
    ptUser = await prisma.user.create({
      data: {
        phone: ptPhone,
        passwordHash: await hash(PT_PASSWORD, 4),
        name: 'Phase 4 HTTP PT',
        role: 'PT',
        clientId: null,
      },
    });
    const loginRes = await login(ptPhone, PT_PASSWORD);
    assert.equal(loginRes.ok, true);
    ptToken = loginRes.data.accessToken;
  });

  after(async () => {
    if (prisma) {
      await prisma.client
        .deleteMany({ where: cleanupClientWhere() })
        .catch(() => {});
      if (extraUserPhones.length > 0) {
        await prisma.user
          .deleteMany({ where: { phone: { in: [...new Set(extraUserPhones)] } } })
          .catch(() => {});
      }
    }
    if (schedulesChanged && prisma) {
      for (let day = 0; day <= 6; day += 1) {
        await prisma.workSchedule
          .upsert({
            where: { dayOfWeek: day },
            update: {
              dayLabel: DAY_LABELS[day],
              isWorking: true,
              activeSlots: [...STANDARD_TIME_SLOTS],
            },
            create: {
              dayOfWeek: day,
              dayLabel: DAY_LABELS[day],
              isWorking: true,
              activeSlots: [...STANDARD_TIME_SLOTS],
            },
          })
          .catch(() => {});
      }
    }
    if (app) await app.close().catch(() => {});
    if (prisma) await prisma.$disconnect().catch(() => {});
  });

  // ==========================================================
  // Nhóm A — Authentication & authorization qua HTTP thật
  // ==========================================================
  test('A1 — Đăng nhập PT/CLIENT hợp lệ, chuẩn hóa SĐT, JWT hạn 7 ngày, không trả passwordHash', async () => {
    const formattedPt = `+84 ${ptUser.phone.slice(1, 4)} ${ptUser.phone.slice(4)}`;
    const ptRes = await login(formattedPt, PT_PASSWORD);
    assert.equal(ptRes.status, 201);
    assert.ok(ptRes.data.accessToken);
    assert.equal(ptRes.data.user.role, 'PT');
    assert.equal(ptRes.data.user.clientId, null);
    assert.equal('passwordHash' in ptRes.data.user, false);
    assert.ok(!JSON.stringify(ptRes.data).includes('passwordHash'));

    const payload = JSON.parse(
      Buffer.from(ptRes.data.accessToken.split('.')[1], 'base64url').toString(
        'utf8'
      )
    );
    assert.equal(payload.sub, ptUser.id);
    assert.equal(payload.role, 'PT');
    assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);

    const active = await createLinkedClient('A1Active');
    const clientRes = await login(
      `${active.client.phone.slice(0, 4)} ${active.client.phone.slice(4, 7)} ${active.client.phone.slice(7)}`,
      active.password
    );
    assert.equal(clientRes.status, 201);
    assert.equal(clientRes.data.user.role, 'CLIENT');
    assert.equal(clientRes.data.user.clientId, active.client.id);
    assert.ok(!JSON.stringify(clientRes.data).includes('passwordHash'));

    // Tạm nghỉ / Hết hạn vẫn đăng nhập được
    for (const status of ['Tạm nghỉ', 'Hết hạn']) {
      const other = await createLinkedClient(`A1_${status}`, { status });
      const res = await login(other.client.phone, other.password);
      assert.equal(res.status, 201, `vai trò CLIENT ${status} phải đăng nhập được`);
      assert.ok(res.data.accessToken);
    }
  });

  test('A2 — Sai mật khẩu / tài khoản không tồn tại / SĐT không hợp lệ cùng thông báo chung 401', async () => {
    const wrongPassword = await login(ptUser.phone, 'sai-mat-khau');
    const unknownAccount = await login(makeUniquePhone(), 'sai-mat-khau');
    const invalidPhone = await login('khong-phai-so', 'sai-mat-khau');

    for (const res of [wrongPassword, unknownAccount, invalidPhone]) {
      assert.equal(res.status, 401);
      assert.equal(res.data.accessToken, undefined);
      assert.equal(
        res.data.message,
        'Số điện thoại hoặc mật khẩu không đúng'
      );
    }
  });

  test('A3 — JWT thiếu / sai / hết hạn bị từ chối 401', async () => {
    const noToken = await api('GET', '/auth/me');
    assert.equal(noToken.status, 401);

    const badToken = await api('GET', '/auth/me', {
      token: 'day.khong.phai.jwt',
    });
    assert.equal(badToken.status, 401);

    const jwtService = app.get(JwtService);
    const expired = await jwtService.signAsync(
      { sub: ptUser.id, phone: ptUser.phone, role: 'PT', clientId: null, name: ptUser.name },
      { expiresIn: '-1s' }
    );
    const expiredRes = await api('GET', '/auth/me', { token: expired });
    assert.equal(expiredRes.status, 401);

    const wrongSecretService = new JwtService({ secret: 'wrong-secret-1234567890' });
    const wrongSecretToken = await wrongSecretService.signAsync({
      sub: ptUser.id,
      phone: ptUser.phone,
      role: 'PT',
      clientId: null,
      name: ptUser.name,
    });
    const wrongSecretRes = await api('GET', '/auth/me', {
      token: wrongSecretToken,
    });
    assert.equal(wrongSecretRes.status, 401);
  });

  test('A4 — CLIENT không có hồ sơ liên kết hoặc đã lưu trữ không thể đăng nhập', async () => {
    const orphanPhone = makeUniquePhone();
    extraUserPhones.push(orphanPhone);
    await prisma.user.create({
      data: {
        phone: orphanPhone,
        passwordHash: await hash(CLIENT_PASSWORD, 4),
        name: 'Orphan HTTP Client',
        role: 'CLIENT',
        clientId: null,
      },
    });
    const orphanRes = await login(orphanPhone, CLIENT_PASSWORD);
    assert.equal(orphanRes.status, 403);
    assert.equal(orphanRes.data.accessToken, undefined);

    const archived = await createLinkedClient('A4Archived', {
      isArchived: true,
    });
    const archivedRes = await login(archived.client.phone, archived.password);
    assert.equal(archivedRes.status, 403);
    assert.equal(archivedRes.data.accessToken, undefined);
  });

  test('A5 — JWT cấp trước khi lưu trữ không thể tiếp tục truy cập API', async () => {
    const linked = await createLinkedClient('A5');
    const loginRes = await login(linked.client.phone, linked.password);
    assert.equal(loginRes.ok, true);
    const clientToken = loginRes.data.accessToken;

    const beforeProfile = await api('GET', '/client-portal/profile', {
      token: clientToken,
    });
    assert.equal(beforeProfile.status, 200);
    assert.equal(beforeProfile.data.id, linked.client.id);

    const archiveRes = await api('DELETE', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(archiveRes.ok, true);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);

    const profileAfter = await api('GET', '/client-portal/profile', {
      token: clientToken,
    });
    const meAfter = await api('GET', '/auth/me', { token: clientToken });
    const sessionsAfter = await api('GET', '/reschedule-requests', {
      token: clientToken,
    });
    for (const res of [profileAfter, meAfter, sessionsAfter]) {
      assert.equal(res.status, 401);
      assert.equal(res.ok, false);
    }
  });

  test('A6 — CLIENT bị chặn 403 khi gọi API PT, vẫn dùng được API học viên', async () => {
    const linked = await createLinkedClient('A6');
    const loginRes = await login(linked.client.phone, linked.password);
    const token = loginRes.data.accessToken;

    const ptOnlyRequests = [
      ['GET', '/clients'],
      ['POST', '/clients', { name: 'X', phone: makeUniquePhone(), goal: 'Y', packageTotal: 1 }],
      ['GET', `/clients/${linked.client.id}`],
      ['PATCH', `/clients/${linked.client.id}`, { name: 'X' }],
      ['PATCH', `/clients/${linked.client.id}/renew`, { additionalSessions: 1 }],
      ['DELETE', `/clients/${linked.client.id}`],
      ['GET', '/dashboard'],
      ['GET', '/sessions'],
      ['POST', '/sessions', { clientId: linked.client.id, dateLabel: 'Hôm nay', time: STANDARD_TIME_SLOTS[0], workoutType: 'X' }],
      ['GET', '/interactions'],
      ['PATCH', '/reschedule-requests/1/approve', {}],
      ['PATCH', '/reschedule-requests/1/reject', { ptNote: 'x' }],
      ['GET', '/work-schedule'],
      ['PUT', '/work-schedule', { schedules: [] }],
    ];
    for (const [method, endpoint, body] of ptOnlyRequests) {
      const res = await api(method, endpoint, { token, body });
      assert.equal(res.status, 403, `${method} ${endpoint} phải trả 403 cho CLIENT`);
    }

    const me = await api('GET', '/auth/me', { token });
    assert.equal(me.status, 200);
    const profile = await api('GET', '/client-portal/profile', { token });
    assert.equal(profile.status, 200);
    const availability = await api(
      'GET',
      `/sessions/availability?dateLabel=${encodeURIComponent('Ngày mai')}`,
      { token }
    );
    assert.equal(availability.status, 200);
  });

  test('A7 — CLIENT không đọc được dữ liệu học viên khác, không tin clientId từ body/query', async () => {
    const a = await createLinkedClient('A7A');
    const b = await createLinkedClient('A7B');
    const sessionB = await createDirectSession(
      b.client.id,
      '2099-12-26',
      STANDARD_TIME_SLOTS[0]
    );
    await createDirectSession(
      a.client.id,
      '2099-12-27',
      STANDARD_TIME_SLOTS[0]
    );
    await createPendingRequest(
      b.client.id,
      sessionB,
      '2099-12-28',
      STANDARD_TIME_SLOTS[1]
    );
    await prisma.inBodyRecord.create({
      data: {
        clientId: b.client.id,
        measuredAt: new Date('2099-12-01T00:00:00.000Z'),
        weight: 80,
        bodyFat: 25,
        muscleMass: 30,
        bmi: 24,
        note: 'B private inbody',
      },
    });

    const loginRes = await login(a.client.phone, a.password);
    const token = loginRes.data.accessToken;

    const profile = await api(
      'GET',
      `/client-portal/profile?clientId=${b.client.id}`,
      { token }
    );
    assert.equal(profile.status, 200);
    assert.equal(profile.data.id, a.client.id);
    assert.equal(profile.data.name, a.client.name);
    assert.ok(!JSON.stringify(profile.data).includes(b.client.name));
    assert.ok(!JSON.stringify(profile.data).includes(`${NOTE_PREFIX}_A7B`));

    const sessions = await api(
      'GET',
      `/client-portal/sessions?clientId=${b.client.id}`,
      { token }
    );
    assert.equal(sessions.status, 200);
    assert.ok(
      sessions.data.sessions.every((item) => item.clientId === a.client.id)
    );
    assert.ok(
      sessions.data.rescheduleRequests.every(
        (item) => item.clientId === a.client.id
      )
    );

    const requests = await api('GET', '/reschedule-requests', { token });
    assert.equal(requests.status, 200);
    assert.ok(requests.data.every((item) => item.clientId === a.client.id));

    const inbody = await api('GET', '/client-portal/inbody', { token });
    assert.equal(inbody.status, 200);
    assert.equal(inbody.data.length, 0);

    // Body có clientId khác vẫn chỉ cập nhật học viên đang đăng nhập
    const zalo = await api('POST', '/client-portal/zalo-message', {
      token,
      body: { messageText: 'Tin của A', clientId: b.client.id },
    });
    assert.equal(zalo.status, 201);
    const dbA = await prisma.client.findUnique({ where: { id: a.client.id } });
    const dbB = await prisma.client.findUnique({ where: { id: b.client.id } });
    assert.equal(dbA.lastZaloMessage, 'Tin của A');
    assert.equal(dbB.lastZaloMessage, '');
  });

  // ==========================================================
  // Nhóm B — Tạo/cập nhật học viên qua HTTP
  // ==========================================================
  test('B-HTTP1 — Tạo học viên trả mật khẩu khởi tạo đúng một lần, học viên đăng nhập được', async () => {
    const rawPhone = makeUniquePhone();
    const createRes = await api('POST', '/clients', {
      token: ptToken,
      body: {
        name: 'Phase 4 HTTP Created',
        phone: `${rawPhone.slice(0, 4)} ${rawPhone.slice(4, 7)} ${rawPhone.slice(7)}`,
        goal: 'Giảm mỡ',
        packageTotal: 12,
        note: `${NOTE_PREFIX}_CREATED`,
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.phone, rawPhone);
    assert.equal(createRes.data.packageUsed, 0);
    assert.equal(createRes.data.status, 'Đang tập');
    assert.equal(typeof createRes.data.initialPassword, 'string');
    assert.equal('passwordHash' in createRes.data, false);
    const initialPassword = createRes.data.initialPassword;
    const clientId = createRes.data.id;

    const dbUser = await prisma.user.findUnique({
      where: { clientId },
    });
    assert.ok(dbUser);
    assert.equal(await compare(initialPassword, dbUser.passwordHash), true);

    const listRes = await api('GET', '/clients', { token: ptToken });
    assert.equal(listRes.status, 200);
    const listItem = listRes.data.find((item) => item.id === clientId);
    assert.equal(listItem.initialPassword, undefined);
    assert.equal(listItem.passwordHash, undefined);

    const detailRes = await api('GET', `/clients/${clientId}`, {
      token: ptToken,
    });
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.data.initialPassword, undefined);
    assert.equal(detailRes.data.passwordHash, undefined);
    assert.ok(!JSON.stringify(detailRes.data).includes('passwordHash'));

    const clientLogin = await login(rawPhone, initialPassword);
    assert.equal(clientLogin.status, 201);
    assert.equal(clientLogin.data.user.clientId, clientId);

    // Trùng SĐT sau chuẩn hóa (kể cả +84) và trùng SĐT PT
    const dupRes = await api('POST', '/clients', {
      token: ptToken,
      body: {
        name: 'Duplicate',
        phone: `+84 ${rawPhone.slice(1, 4)} ${rawPhone.slice(4)}`,
        goal: 'Giảm mỡ',
        packageTotal: 12,
        note: `${NOTE_PREFIX}_DUP`,
      },
    });
    assert.equal(dupRes.status, 409);

    const dupPtRes = await api('POST', '/clients', {
      token: ptToken,
      body: {
        name: 'Duplicate PT',
        phone: ptUser.phone,
        goal: 'Giảm mỡ',
        packageTotal: 12,
        note: `${NOTE_PREFIX}_DUP_PT`,
      },
    });
    assert.equal(dupPtRes.status, 409);

    for (const badTotal of [0, -1, 1.5]) {
      const badRes = await api('POST', '/clients', {
        token: ptToken,
        body: {
          name: 'Bad total',
          phone: makeUniquePhone(),
          goal: 'Giảm mỡ',
          packageTotal: badTotal,
          note: `${NOTE_PREFIX}_BAD_TOTAL`,
        },
      });
      assert.equal(badRes.status, 400);
    }
  });

  test('B-HTTP2 — Cập nhật hồ sơ đồng bộ Client/User; chặn mass assignment; trùng SĐT', async () => {
    const linked = await createLinkedClient('UPDATE');
    const other = await createLinkedClient('UPDATE_OTHER');
    const newPhone = makeUniquePhone();

    const updateRes = await api('PATCH', `/clients/${linked.client.id}`, {
      token: ptToken,
      body: {
        name: 'Phase 4 HTTP Updated',
        phone: `+84 ${newPhone.slice(1, 4)} ${newPhone.slice(4)}`,
        goal: 'Tăng cơ',
        status: 'Tạm nghỉ',
        note: 'updated note',
      },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.name, 'Phase 4 HTTP Updated');
    assert.equal(updateRes.data.phone, newPhone);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const dbUser = await prisma.user.findUnique({
      where: { clientId: linked.client.id },
    });
    assert.equal(dbClient.phone, newPhone);
    assert.equal(dbClient.name, 'Phase 4 HTTP Updated');
    assert.equal(dbUser.phone, newPhone);
    assert.equal(dbUser.name, 'Phase 4 HTTP Updated');

    const oldLogin = await login(linked.client.phone, linked.password);
    assert.equal(oldLogin.status, 401);
    const newLogin = await login(newPhone, linked.password);
    assert.equal(newLogin.status, 201);

    const before = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    const forbiddenBodies = [
      { packageUsed: 5 },
      { packageTotal: 99 },
      { isArchived: true },
      { role: 'PT' },
      { passwordHash: 'hacked' },
      { clientId: other.client.id },
      { lastWorkoutDate: new Date().toISOString() },
      { lastInteractionAt: new Date().toISOString() },
      { zaloRevision: 999 },
      { name: 'Hacked', packageUsed: 1 },
    ];
    for (const body of forbiddenBodies) {
      const res = await api('PATCH', `/clients/${linked.client.id}`, {
        token: ptToken,
        body,
      });
      assert.equal(
        res.status,
        400,
        `phải chặn mass assignment: ${JSON.stringify(body)}`
      );
    }
    const after = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(after.packageUsed, before.packageUsed);
    assert.equal(after.packageTotal, before.packageTotal);
    assert.equal(after.isArchived, before.isArchived);
    assert.equal(after.name, before.name);
    assert.equal(after.zaloRevision, before.zaloRevision);

    const dupPhoneRes = await api('PATCH', `/clients/${linked.client.id}`, {
      token: ptToken,
      body: { phone: other.client.phone },
    });
    assert.equal(dupPhoneRes.status, 409);
  });

  // ==========================================================
  // Nhóm C — Gia hạn gói qua HTTP
  // ==========================================================
  test('C-HTTP — Gia hạn gói: validate, cộng đúng tổng, trạng thái Hết hạn mở lại Đang tập', async () => {
    const linked = await createLinkedClient('RENEW', {
      packageTotal: 5,
      packageUsed: 2,
      status: 'Hết hạn',
    });

    for (const additionalSessions of [0, -1, 1.5, '2', null]) {
      const res = await api('PATCH', `/clients/${linked.client.id}/renew`, {
        token: ptToken,
        body: { additionalSessions },
      });
      assert.equal(res.status, 400);
    }
    const unchanged = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(unchanged.packageTotal, 5);
    assert.equal(unchanged.status, 'Hết hạn');

    const renewRes = await api('PATCH', `/clients/${linked.client.id}/renew`, {
      token: ptToken,
      body: { additionalSessions: 7 },
    });
    assert.equal(renewRes.status, 200);
    assert.equal(renewRes.data.packageTotal, 12);
    assert.equal(renewRes.data.packageUsed, 2);
    assert.equal(renewRes.data.status, 'Đang tập');

    // Hồ sơ đã lưu trữ không gia hạn được
    const archiveRes = await api('DELETE', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(archiveRes.ok, true);
    const archivedRenew = await api('PATCH', `/clients/${linked.client.id}/renew`, {
      token: ptToken,
      body: { additionalSessions: 3 },
    });
    assert.equal(archivedRenew.status, 400);
  });

  // ==========================================================
  // Nhóm D — Lưu trữ qua HTTP
  // ==========================================================
  test('D-HTTP1 — Lưu trữ bị chặn khi còn buổi quá giờ chưa xử lý, trả affectedSessions', async () => {
    const linked = await createLinkedClient('ARCHIVE_BLOCK');
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const yesterdayYmd = dateUtils.addDaysYmd(todayYmd, -1);
    const overdue = await createDirectSession(
      linked.client.id,
      yesterdayYmd,
      STANDARD_TIME_SLOTS[0],
      { status: SESSION_STATUS.SCHEDULED }
    );

    const res = await api('DELETE', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(res.status, 409);
    assert.ok(Array.isArray(res.data.affectedSessions));
    assert.ok(res.data.affectedSessions.some((item) => item.id === overdue.id));

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, false);
    const dbSession = await prisma.session.findUnique({
      where: { id: overdue.id },
    });
    assert.equal(dbSession.status, SESSION_STATUS.SCHEDULED);
  });

  test('D-HTTP2 — Lưu trữ thành công: hủy buổi tương lai, đóng PENDING, giữ gói/lịch sử', async () => {
    const linked = await createLinkedClient('ARCHIVE_OK', {
      packageTotal: 8,
      packageUsed: 3,
    });
    const todayYmd = dateUtils.getVietnamTodayYmd();
    const futureYmd = dateUtils.addDaysYmd(todayYmd, 2);
    const future = await createDirectSession(
      linked.client.id,
      futureYmd,
      STANDARD_TIME_SLOTS[0],
      { status: SESSION_STATUS.SCHEDULED }
    );
    const pending = await createPendingRequest(
      linked.client.id,
      future,
      dateUtils.addDaysYmd(todayYmd, 4),
      STANDARD_TIME_SLOTS[1]
    );
    const history = await createDirectSession(
      linked.client.id,
      dateUtils.addDaysYmd(todayYmd, -3),
      STANDARD_TIME_SLOTS[2],
      { status: SESSION_STATUS.COMPLETED }
    );

    const loginRes = await login(linked.client.phone, linked.password);
    const oldClientToken = loginRes.data.accessToken;

    const res = await api('DELETE', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);

    const dbClient = await prisma.client.findUnique({
      where: { id: linked.client.id },
    });
    assert.equal(dbClient.isArchived, true);
    assert.equal(dbClient.packageTotal, 8);
    assert.equal(dbClient.packageUsed, 3);

    const dbFuture = await prisma.session.findUnique({
      where: { id: future.id },
    });
    const dbHistory = await prisma.session.findUnique({
      where: { id: history.id },
    });
    assert.equal(dbFuture.status, SESSION_STATUS.CANCELLED);
    assert.equal(dbHistory.status, SESSION_STATUS.COMPLETED);
    const dbPending = await prisma.rescheduleRequest.findUnique({
      where: { id: pending.id },
    });
    assert.equal(dbPending.status, 'INVALIDATED');
    assert.ok(dbPending.invalidatedAt);

    const oldTokenRes = await api('GET', '/client-portal/profile', {
      token: oldClientToken,
    });
    assert.equal(oldTokenRes.status, 401);

    // Không thể lưu trữ lại
    const again = await api('DELETE', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(again.status, 400);

    // Danh sách đã lưu trữ và xem lịch sử vẫn hoạt động
    const archivedList = await api('GET', '/clients?archived=true', {
      token: ptToken,
    });
    assert.equal(archivedList.status, 200);
    assert.ok(archivedList.data.some((item) => item.id === linked.client.id));
    const detail = await api('GET', `/clients/${linked.client.id}`, {
      token: ptToken,
    });
    assert.equal(detail.status, 200);
    assert.equal(detail.data.isArchived, true);
    assert.ok(detail.data.sessions.length >= 2);
  });
}
