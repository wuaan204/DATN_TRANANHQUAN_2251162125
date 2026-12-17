// ============================================================
// Dữ liệu seed dùng chung cho script prisma/seed.ts (npm run prisma:seed).
// Fixture được tính theo giờ Việt Nam tại thời điểm seed, tuân thủ:
// - Chỉ tạo lịch Sắp tới cho học viên Đang tập còn đủ buổi.
// - Không xếp lịch vào ngày nghỉ hoặc khung giờ ngoài lịch làm việc mặc định.
// - progressText nhất quán với packageUsed/packageTotal.
// - Ghi chú mẫu mới có kind/eventType phân loại rõ ràng.
// ============================================================
import type { Prisma, PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { DEFAULT_PASSWORD, DEFAULT_PT } from './auth-constants';
import { DEFAULT_WORK_SCHEDULES } from '../work-schedule/work-schedule.constants';
import {
  addDaysYmd,
  getSlotDateRange,
  getVietnamDateFromInstant,
  getVietnamTodayYmd,
  resolveBusinessDate,
  toPrismaDate,
  ymdToDisplayDate,
} from '../sessions/date-utils';
import {
  INACTIVE_SESSION_STATUSES,
  REMINDER_STATUS,
  SESSION_STATUS,
  STANDARD_TIME_SLOTS,
} from '../sessions/sessions.constants';

// Số học viên gốc của fixture
export const DEFAULT_CLIENT_COUNT = 5;

// PrismaClient hoặc transaction client (dùng cho test rollback cô lập)
type SeedPrisma = PrismaClient | Prisma.TransactionClient;

const MS_PER_DAY = 86_400_000;

// Helper: tạo timestamp 12:00 giờ Việt Nam (05:00 UTC) cho một ngày YYYY-MM-DD.
function vnNoonInstant(ymd: string): Date {
  return new Date(`${ymd}T05:00:00.000Z`);
}

// ----- Kiểu dữ liệu seed cho dễ đọc -----
type SeedClient = {
  name: string;
  phone: string;
  goal: string;
  packageTotal: number;
  packageUsed: number;
  status: string;
  inactiveDays: number;
  note: string;
  hasUnreadZalo: boolean;
  lastZaloMessage: string;
  lastZaloTime: string;
};

type SeedSession = {
  phone: string;
  workoutType: string;
  exercises: string[];
  note: string;
};

type SeedInBody = {
  phone: string;
  daysAgo: number;
  weight: number;
  bodyFat: number;
  muscleMass: number;
  bmi: number;
  note: string;
};

type SeedInteraction = {
  phone: string;
  daysAgo: number;
  content: string;
  nextAction: string;
};

// ----- (1) 5 học viên gốc -----
const seedClients: SeedClient[] = [
  {
    name: 'Nguyễn Văn An',
    phone: '0901234567',
    goal: 'Giảm mỡ',
    packageTotal: 24,
    packageUsed: 8,
    status: 'Đang tập',
    inactiveDays: 2,
    note: 'Muốn giảm cân trước Tết. Cần chú ý dinh dưỡng.',
    hasUnreadZalo: false,
    lastZaloMessage: 'PT ơi em đã gửi ảnh bữa trưa, PT xem giúp em nhé',
    lastZaloTime: '2 ngày trước',
  },
  {
    name: 'Trần Thị Bình',
    phone: '0912345678',
    goal: 'Tăng cơ',
    packageTotal: 36,
    packageUsed: 15,
    status: 'Đang tập',
    inactiveDays: 0,
    note: 'Đang tập upper/lower. Cần tăng trọng lượng từ từ.',
    hasUnreadZalo: true,
    lastZaloMessage: 'Em xin đổi lịch tập buổi tối thứ 5 nhé',
    lastZaloTime: 'Vừa xong',
  },
  {
    name: 'Lê Văn Cường',
    phone: '0923456789',
    goal: 'Duy trì vóc dáng',
    packageTotal: 24,
    packageUsed: 22,
    status: 'Đang tập',
    inactiveDays: 7,
    note: 'Sắp hết gói 24 buổi. Cần tư vấn gia hạn hoặc nâng cấp.',
    hasUnreadZalo: false,
    lastZaloMessage: 'Gói của em còn 2 buổi đúng không PT?',
    lastZaloTime: '7 ngày trước',
  },
  {
    name: 'Phạm Thị Dung',
    phone: '0934567890',
    goal: 'Phục hồi chấn thương',
    packageTotal: 12,
    packageUsed: 3,
    status: 'Tạm nghỉ',
    inactiveDays: 10,
    note: 'Tạm nghỉ do đau khớp gối và bận công việc. Hẹn quay lại sau 2 tuần.',
    hasUnreadZalo: false,
    lastZaloMessage: 'Em bận deadline dự án, hẹn PT sang tháng sau ạ',
    lastZaloTime: '10 ngày trước',
  },
  {
    name: 'Hoàng Văn Em',
    phone: '0945678901',
    goal: 'Tăng cơ',
    packageTotal: 24,
    packageUsed: 24,
    status: 'Hết hạn',
    inactiveDays: 8,
    note: 'Đã hết gói 24 buổi. Cần gọi tư vấn gói mới khi khách về.',
    hasUnreadZalo: false,
    lastZaloMessage: 'Cảm ơn PT, em vừa đi công tác về ạ',
    lastZaloTime: '8 ngày trước',
  },
];

// Bài tập mặc định cho buổi tập mẫu
const DEFAULT_EXERCISES = [
  'Khởi động 10 phút',
  'Bài tập chính theo giáo án',
  'Giãn cơ 5 phút',
];

// ----- (2) Buổi tập mẫu -----
// Chỉ tạo cho học viên Đang tập còn đủ buổi. Học viên Tạm nghỉ / Hết hạn
// không nhận lịch Sắp tới để fixture tuân thủ invariant của SessionsService.
const seedSessions: SeedSession[] = [
  {
    phone: '0901234567',
    workoutType: 'Thân trên - Ngực & Tay sau',
    exercises: DEFAULT_EXERCISES,
    note: 'Tăng trọng lượng bench press 5kg. Chú ý form đùi.',
  },
  {
    phone: '0912345678',
    workoutType: 'Chân & Mông',
    exercises: DEFAULT_EXERCISES,
    note: 'Khách chưa xác nhận. Gửi Zalo nhắc 30 phút trước.',
  },
  {
    phone: '0923456789',
    workoutType: 'Cardio & Core',
    exercises: DEFAULT_EXERCISES,
    note: 'Buổi gần cuối gói. Chuẩn bị tư vấn gia hạn.',
  },
];

// ----- (3) Bản ghi InBody mẫu (mới nhất -> cũ nhất), ngày tính theo giờ VN -----
const seedInBodyRecords: SeedInBody[] = [
  { phone: '0901234567', daysAgo: 58, weight: 74.2, bodyFat: 22.8, muscleMass: 32.4, bmi: 25.1, note: 'Giảm tốt, mỡ nội tạng xuống 1 cấp. Duy trì cardio 3 buổi/tuần và siết carb buổi tối.' },
  { phone: '0901234567', daysAgo: 73, weight: 75.6, bodyFat: 24.2, muscleMass: 32.0, bmi: 25.6, note: 'Cơ xương tăng nhẹ, mỡ giảm đều. Tăng thêm 1 buổi HIIT mỗi tuần.' },
  { phone: '0901234567', daysAgo: 88, weight: 76.8, bodyFat: 25.6, muscleMass: 31.6, bmi: 26.0, note: 'Bắt đầu siết dinh dưỡng, ngủ chưa đủ giấc nên cần nhắc khách đi ngủ sớm.' },
  { phone: '0901234567', daysAgo: 103, weight: 78.0, bodyFat: 27.0, muscleMass: 31.2, bmi: 26.4, note: 'Đo lần đầu khi bắt đầu gói tập. Thể trạng trung bình, ưu tiên giảm mỡ.' },

  { phone: '0912345678', daysAgo: 60, weight: 55.4, bodyFat: 24.0, muscleMass: 23.1, bmi: 20.9, note: 'Tăng 0.4kg cơ trong 2 tuần, rất tốt. Giữ protein 2g/kg cân nặng và ngủ 7-8 tiếng.' },
  { phone: '0912345678', daysAgo: 76, weight: 55.0, bodyFat: 24.6, muscleMass: 22.7, bmi: 20.7, note: 'Sức mạnh squat tăng, cơ mông phát triển rõ. Tăng tạ thêm 2.5kg mỗi tuần.' },
  { phone: '0912345678', daysAgo: 93, weight: 54.2, bodyFat: 25.3, muscleMass: 22.2, bmi: 20.4, note: 'Ăn chưa đủ bữa sáng, cần bổ sung thêm tinh bột tốt trước buổi tập.' },
  { phone: '0912345678', daysAgo: 107, weight: 53.6, bodyFat: 26.0, muscleMass: 21.8, bmi: 20.2, note: 'Đo lần đầu. Mục tiêu tăng cơ nạc, hạn chế tăng mỡ.' },

  { phone: '0923456789', daysAgo: 64, weight: 72.0, bodyFat: 16.2, muscleMass: 33.8, bmi: 24.9, note: 'Chỉ số ổn định, form giữ tốt. Có thể giảm 1 buổi cardio để dành thời gian cho mobility.' },
  { phone: '0923456789', daysAgo: 78, weight: 72.4, bodyFat: 16.8, muscleMass: 33.5, bmi: 25.1, note: 'Duy trì tốt. Chú ý giãn cơ hông vì khách làm việc ngồi nhiều.' },
  { phone: '0923456789', daysAgo: 96, weight: 71.8, bodyFat: 16.0, muscleMass: 33.6, bmi: 24.8, note: 'Kiểm tra định kỳ. Toàn bộ chỉ số trong ngưỡng an toàn.' },

  { phone: '0934567890', daysAgo: 68, weight: 63.5, bodyFat: 32.5, muscleMass: 22.0, bmi: 25.4, note: 'Tạm dừng 2 tuần nên mỡ tăng nhẹ trở lại. Khi quay lại sẽ tập nhẹ, tránh quá tải.' },
  { phone: '0934567890', daysAgo: 82, weight: 64.2, bodyFat: 33.2, muscleMass: 21.8, bmi: 25.7, note: 'Giảm mỡ chậm nhưng đều. Đi bộ 6000 bước/ngày ngoài giờ tập.' },
  { phone: '0934567890', daysAgo: 96, weight: 65.0, bodyFat: 34.0, muscleMass: 21.5, bmi: 26.0, note: 'Đo lần đầu sau khi khám sức khỏe. Ưu tiên giảm mỡ nội tạng trước.' },

  { phone: '0945678901', daysAgo: 62, weight: 68.4, bodyFat: 18.0, muscleMass: 35.2, bmi: 22.1, note: 'Chuẩn bị marathon 10km. Cơ xương giữ tốt, mỡ giảm nhẹ đúng kế hoạch.' },
  { phone: '0945678901', daysAgo: 77, weight: 68.9, bodyFat: 18.6, muscleMass: 34.8, bmi: 22.2, note: 'Long run 8km ổn. Tăng carb trước các buổi chạy dài.' },
  { phone: '0945678901', daysAgo: 90, weight: 69.5, bodyFat: 19.2, muscleMass: 34.5, bmi: 22.4, note: 'Đo lần đầu của chu kỳ luyện marathon. Nền tảng sức bền khá tốt.' },
];

// ----- (4) Lịch sử tương tác mẫu (ghi chú nội bộ có phân loại) -----
const seedInteractionLogs: SeedInteraction[] = [
  { phone: '0901234567', daysAgo: 66, content: 'Tư vấn menu ăn kiêng giảm carb', nextAction: 'Gửi file menu qua Zalo' },
  { phone: '0901234567', daysAgo: 73, content: 'Buổi tập số 8 - HIIT 20 phút', nextAction: 'Đặt lịch buổi 9 thứ 4 tới' },

  { phone: '0912345678', daysAgo: 65, content: 'Buổi tập số 15 - Leg day, PR squat 80kg', nextAction: 'Tăng 5kg cho buổi tới' },
  { phone: '0912345678', daysAgo: 72, content: 'Check form deadlift - cần sửa lưng gù', nextAction: 'Tập core thêm 3 bài' },

  { phone: '0923456789', daysAgo: 72, content: 'Buổi tập số 22 - Full body maintenance', nextAction: 'Nhắc gia hạn gói tập' },
  { phone: '0923456789', daysAgo: 79, content: 'Buổi tập số 21 - Cardio + Core', nextAction: 'Đặt lịch buổi cuối cùng' },

  { phone: '0934567890', daysAgo: 74, content: 'Thông báo tạm nghỉ do deadline dự án', nextAction: 'Liên hệ lại 20/10' },
  { phone: '0934567890', daysAgo: 81, content: 'Buổi tập số 3 - HIIT cường độ nhẹ', nextAction: 'Hướng dẫn bài tập tại nhà' },

  { phone: '0945678901', daysAgo: 71, content: 'Hoàn thành buổi cuối của gói 24 buổi', nextAction: 'Tư vấn gia hạn gói 36 buổi' },
  { phone: '0945678901', daysAgo: 78, content: 'Buổi tập số 23 - Thân trên', nextAction: 'Theo dõi phục hồi cơ' },
];

// Tìm ngày làm việc gần nhất (theo lịch mặc định T2-T7, CN nghỉ) có đủ 3 khung giờ
// còn ở tương lai và chưa bị buổi tập của học viên khác chiếm.
async function pickSeedSessionPlan(
  prisma: SeedPrisma,
  now: Date,
): Promise<{ ymd: string; slots: string[] }> {
  const todayYmd = getVietnamTodayYmd(now);
  const seedPhones = new Set(seedClients.map((client) => client.phone));

  for (let offset = 0; offset < 60; offset += 1) {
    const ymd = addDaysYmd(todayYmd, offset);
    const business = resolveBusinessDate(ymd, now);
    const schedule = DEFAULT_WORK_SCHEDULES.find(
      (item) => item.dayOfWeek === business.dayOfWeek,
    );
    if (!schedule || !schedule.isWorking) continue;

    const validSlots = schedule.activeSlots.filter((slot) => {
      if (!STANDARD_TIME_SLOTS.includes(slot)) return false;
      try {
        return getSlotDateRange(ymd, slot).start.getTime() > now.getTime();
      } catch {
        return false;
      }
    });
    if (validSlots.length < 3) continue;

    // Bỏ qua buổi của chính 5 học viên seed (sẽ bị xoá/tạo lại), nhưng tôn trọng
    // các buổi Sắp tới/Đã hoàn thành của học viên khác để không trùng khung giờ.
    const occupyingSessions = await prisma.session.findMany({
      where: {
        sessionDateCanonical: toPrismaDate(ymd),
        status: { notIn: [...INACTIVE_SESSION_STATUSES] },
      },
      include: { client: { select: { phone: true } } },
    });
    const occupiedTimes = new Set(
      occupyingSessions
        .filter((session) => !seedPhones.has(session.client.phone))
        .map((session) => session.time),
    );
    const freeSlots = validSlots.filter((slot) => !occupiedTimes.has(slot));
    if (freeSlots.length >= 3) {
      return { ymd, slots: freeSlots.slice(0, 3) };
    }
  }

  throw new Error('Không tìm được ngày làm việc hợp lệ cho seed');
}

// Timestamp 12:00 giờ VN cho ngày cách `now` đúng `daysAgo` ngày lịch VN.
function pastVnNoon(now: Date, daysAgo: number): Date {
  const targetInstant = new Date(now.getTime() - daysAgo * MS_PER_DAY);
  const ymd = getVietnamDateFromInstant(targetInstant);
  if (!ymd) {
    throw new Error('Không tính được ngày seed');
  }
  return vnNoonInstant(ymd);
}

// ============================================================
// Hàm seed 5 học viên gốc + dữ liệu mẫu.
// Idempotent: upsert theo phone, sau đó tạo lại dữ liệu con.
// Mật khẩu tài khoản seed là mật khẩu demo cố định (khác với mật khẩu
// ngẫu nhiên một lần của tài khoản học viên mới tạo qua UC-02/D01).
// ============================================================
export async function seedDefaultClients(
  prisma: SeedPrisma,
  now: Date = new Date(),
): Promise<number> {
  // Băm mật khẩu demo của tài khoản seed ĐÚNG 1 LẦN cho cả 5 tài khoản mẫu
  const passwordHash = await hash(DEFAULT_PASSWORD, 10);
  const sessionPlan = await pickSeedSessionPlan(prisma, now);

  for (const client of seedClients) {
    // Tính theo thời điểm seed để inactiveDays giữ đúng ý nghĩa dữ liệu mẫu
    const lastInteractionAt = new Date(
      now.getTime() - client.inactiveDays * MS_PER_DAY,
    );

    // Upsert theo phone: chạy lại không tạo trùng học viên
    const savedClient = await prisma.client.upsert({
      where: { phone: client.phone },
      update: {
        name: client.name,
        goal: client.goal,
        packageTotal: client.packageTotal,
        packageUsed: client.packageUsed,
        status: client.status,
        lastWorkoutDate: lastInteractionAt,
        lastInteractionAt,
        note: client.note,
        hasUnreadZalo: client.hasUnreadZalo,
        lastZaloMessage: client.lastZaloMessage,
        lastZaloTime: client.lastZaloTime,
        zaloRevision: 0,
        isArchived: false,
      },
      create: {
        name: client.name,
        phone: client.phone,
        goal: client.goal,
        packageTotal: client.packageTotal,
        packageUsed: client.packageUsed,
        status: client.status,
        lastWorkoutDate: lastInteractionAt,
        lastInteractionAt,
        note: client.note,
        hasUnreadZalo: client.hasUnreadZalo,
        lastZaloMessage: client.lastZaloMessage,
        lastZaloTime: client.lastZaloTime,
        zaloRevision: 0,
      },
    });

    // Tài khoản đăng nhập mẫu dùng mật khẩu demo cố định (tài liệu rõ là seed account)
    await prisma.user.upsert({
      where: { phone: client.phone },
      update: {
        name: client.name,
        passwordHash,
        role: 'CLIENT',
        clientId: savedClient.id,
      },
      create: {
        phone: client.phone,
        passwordHash,
        name: client.name,
        role: 'CLIENT',
        clientId: savedClient.id,
      },
    });

    // Dữ liệu con không có khóa tự nhiên -> xóa rồi tạo lại để seed idempotent
    await prisma.session.deleteMany({ where: { clientId: savedClient.id } });
    await prisma.inBodyRecord.deleteMany({ where: { clientId: savedClient.id } });
    await prisma.interactionLog.deleteMany({ where: { clientId: savedClient.id } });

    // Buổi tập mẫu: chỉ tạo nếu học viên đang tập, còn đủ buổi và có slot hợp lệ
    const sessionTemplate = seedSessions.find(
      (item) => item.phone === client.phone,
    );
    const sessionIndex = seedSessions.findIndex(
      (item) => item.phone === client.phone,
    );
    const remaining = client.packageTotal - client.packageUsed;
    if (
      sessionTemplate &&
      client.status === 'Đang tập' &&
      remaining > 0 &&
      sessionPlan.slots[sessionIndex]
    ) {
      const ymd = sessionPlan.ymd;
      const canonicalDate = toPrismaDate(ymd);
      const slot = sessionPlan.slots[sessionIndex];

      await prisma.session.create({
        data: {
          clientId: savedClient.id,
          dateLabel: ymdToDisplayDate(ymd),
          sessionDate: canonicalDate,
          sessionDateCanonical: canonicalDate,
          reminderStatus: REMINDER_STATUS.NOT_REMINDED,
          time: slot,
          workoutType: sessionTemplate.workoutType,
          exercises: sessionTemplate.exercises,
          progressText: `Buổi ${client.packageUsed}/${client.packageTotal}`,
          status: SESSION_STATUS.SCHEDULED,
          note: sessionTemplate.note,
        },
      });
    }

    // Bản ghi InBody: ngày đo lùi theo số ngày so với thời điểm seed (giờ VN)
    const clientRecords = seedInBodyRecords.filter(
      (item) => item.phone === client.phone,
    );
    if (clientRecords.length > 0) {
      await prisma.inBodyRecord.createMany({
        data: clientRecords.map((item) => ({
          clientId: savedClient.id,
          measuredAt: pastVnNoon(now, item.daysAgo),
          weight: item.weight,
          bodyFat: item.bodyFat,
          muscleMass: item.muscleMass,
          bmi: item.bmi,
          note: item.note,
        })),
      });
    }

    // Lịch sử tương tác mới: ghi rõ kind/eventType (không tạo log legacy NULL mới)
    const clientLogs = seedInteractionLogs.filter(
      (item) => item.phone === client.phone,
    );
    if (clientLogs.length > 0) {
      await prisma.interactionLog.createMany({
        data: clientLogs.map((item) => ({
          clientId: savedClient.id,
          content: item.content,
          nextAction: item.nextAction,
          kind: 'INTERNAL_NOTE',
          eventType: 'NOTE_CREATED',
          createdAt: pastVnNoon(now, item.daysAgo),
        })),
      });
    }
  }

  return seedClients.length;
}

// ============================================================
// Seed 7 dòng giờ làm việc mặc định: T2-T7 làm việc, CN nghỉ.
// Upsert theo dayOfWeek nên chạy lại nhiều lần vẫn đúng 7 dòng.
// ============================================================
export async function seedWorkSchedules(prisma: SeedPrisma): Promise<void> {
  for (const schedule of DEFAULT_WORK_SCHEDULES) {
    await prisma.workSchedule.upsert({
      where: { dayOfWeek: schedule.dayOfWeek },
      update: {
        dayLabel: schedule.dayLabel,
        isWorking: schedule.isWorking,
        activeSlots: schedule.activeSlots,
      },
      create: schedule,
    });
  }
}

// ============================================================
// Seed tài khoản PT mặc định (quản trị viên hệ thống).
// Upsert theo SĐT nên chạy lại nhiều lần vẫn chỉ có 1 tài khoản PT.
// ============================================================
export async function seedPtAccount(prisma: SeedPrisma): Promise<void> {
  const passwordHash = await hash(DEFAULT_PASSWORD, 10);

  await prisma.user.upsert({
    where: { phone: DEFAULT_PT.phone },
    update: {
      name: DEFAULT_PT.name,
      passwordHash,
      role: DEFAULT_PT.role,
      clientId: null,
    },
    create: {
      phone: DEFAULT_PT.phone,
      name: DEFAULT_PT.name,
      passwordHash,
      role: DEFAULT_PT.role,
    },
  });
}
