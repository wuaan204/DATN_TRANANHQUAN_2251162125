// ============================================================
// Dữ liệu seed dùng chung cho:
// - script prisma/seed.ts (npm run prisma:seed)
// - endpoint POST /api/clients/demo/reset
// Nguồn dữ liệu khớp 100% với my-app/src/context/AppContext.jsx
// ============================================================
import type { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { DEFAULT_PASSWORD, DEFAULT_PT } from './auth-constants';
import { DEFAULT_WORK_SCHEDULES } from '../work-schedule/work-schedule.constants';

// Số học viên gốc được khôi phục khi reset demo
export const DEFAULT_CLIENT_COUNT = 5;

// Helper: "YYYY-MM-DD" -> Date, đặt 12:00 để tránh lệch ngày do múi giờ
function isoToDate(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`);
}

// Helper: đổi "DD/MM/YYYY" (định dạng frontend) -> "YYYY-MM-DD"
function displayDateToIso(displayDate: string): string {
  const [day, month, year] = displayDate.split('/');
  return `${year}-${month}-${day}`;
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
  dateLabel: string;
  sessionDate: string;
  time: string;
  workoutType: string;
  exercises: string[];
  progressText: string;
  status: string;
  note: string;
};

type SeedInBody = {
  phone: string;
  measuredAt: string; // DD/MM/YYYY
  weight: number;
  bodyFat: number;
  muscleMass: number;
  bmi: number;
  note: string;
};

type SeedInteraction = {
  phone: string;
  date: string; // YYYY-MM-DD
  content: string;
  nextAction: string;
};

// ----- (1) 5 học viên gốc -----
const seedClients: SeedClient[] = [
  {
    name: 'Nguyễn Văn An',
    phone: '0901 234 567',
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
    phone: '0912 345 678',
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
    phone: '0923 456 789',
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
    phone: '0934 567 890',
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
    phone: '0945 678 901',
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
const seedSessions: SeedSession[] = [
  {
    phone: '0901 234 567',
    dateLabel: 'Hôm nay',
    sessionDate: '2026-10-15',
    time: '06:30 - 07:30',
    workoutType: 'Thân trên - Ngực & Tay sau',
    exercises: DEFAULT_EXERCISES,
    progressText: 'Buổi 9/24',
    status: 'Sắp tới',
    note: 'Tăng trọng lượng bench press 5kg. Chú ý form đùi.',
  },
  {
    phone: '0912 345 678',
    dateLabel: 'Hôm nay',
    sessionDate: '2026-10-15',
    time: '07:45 - 08:45',
    workoutType: 'Chân & Mông',
    exercises: DEFAULT_EXERCISES,
    progressText: 'Buổi 16/36',
    status: 'Cần nhắc lịch',
    note: 'Khách chưa xác nhận. Gửi Zalo nhắc 30 phút trước.',
  },
  {
    phone: '0923 456 789',
    dateLabel: 'Hôm nay',
    sessionDate: '2026-10-15',
    time: '18:00 - 19:00',
    workoutType: 'Cardio & Core',
    exercises: DEFAULT_EXERCISES,
    progressText: 'Buổi 23/24',
    status: 'Sắp tới',
    note: 'Buổi gần cuối gói. Chuẩn bị tư vấn gia hạn.',
  },
  {
    phone: '0934 567 890',
    dateLabel: 'Ngày mai',
    sessionDate: '2026-10-16',
    time: '14:00 - 15:00',
    workoutType: 'Full Body - HIIT',
    exercises: DEFAULT_EXERCISES,
    progressText: 'Buổi 4/12',
    status: 'Sắp tới',
    note: 'Quay lại sau nghỉ 2 tuần. Cường độ nhẹ, tập form.',
  },
  {
    phone: '0945 678 901',
    dateLabel: 'Ngày mai',
    sessionDate: '2026-10-16',
    time: '16:00 - 17:00',
    workoutType: 'Thân trên - Lưng & Vai',
    exercises: DEFAULT_EXERCISES,
    progressText: 'Buổi 13/24',
    status: 'Sắp tới',
    note: 'Chuẩn bị marathon 10km. Thêm pull-up band assisted.',
  },
];

// ----- (3) Bản ghi InBody mẫu (mới nhất -> cũ nhất) -----
const seedInBodyRecords: SeedInBody[] = [
  { phone: '0901 234 567', measuredAt: '20/10/2026', weight: 74.2, bodyFat: 22.8, muscleMass: 32.4, bmi: 25.1, note: 'Giảm tốt, mỡ nội tạng xuống 1 cấp. Duy trì cardio 3 buổi/tuần và siết carb buổi tối.' },
  { phone: '0901 234 567', measuredAt: '05/10/2026', weight: 75.6, bodyFat: 24.2, muscleMass: 32.0, bmi: 25.6, note: 'Cơ xương tăng nhẹ, mỡ giảm đều. Tăng thêm 1 buổi HIIT mỗi tuần.' },
  { phone: '0901 234 567', measuredAt: '20/09/2026', weight: 76.8, bodyFat: 25.6, muscleMass: 31.6, bmi: 26.0, note: 'Bắt đầu siết dinh dưỡng, ngủ chưa đủ giấc nên cần nhắc khách đi ngủ sớm.' },
  { phone: '0901 234 567', measuredAt: '05/09/2026', weight: 78.0, bodyFat: 27.0, muscleMass: 31.2, bmi: 26.4, note: 'Đo lần đầu khi bắt đầu gói tập. Thể trạng trung bình, ưu tiên giảm mỡ.' },

  { phone: '0912 345 678', measuredAt: '18/10/2026', weight: 55.4, bodyFat: 24.0, muscleMass: 23.1, bmi: 20.9, note: 'Tăng 0.4kg cơ trong 2 tuần, rất tốt. Giữ protein 2g/kg cân nặng và ngủ 7-8 tiếng.' },
  { phone: '0912 345 678', measuredAt: '02/10/2026', weight: 55.0, bodyFat: 24.6, muscleMass: 22.7, bmi: 20.7, note: 'Sức mạnh squat tăng, cơ mông phát triển rõ. Tăng tạ thêm 2.5kg mỗi tuần.' },
  { phone: '0912 345 678', measuredAt: '15/09/2026', weight: 54.2, bodyFat: 25.3, muscleMass: 22.2, bmi: 20.4, note: 'Ăn chưa đủ bữa sáng, cần bổ sung thêm tinh bột tốt trước buổi tập.' },
  { phone: '0912 345 678', measuredAt: '01/09/2026', weight: 53.6, bodyFat: 26.0, muscleMass: 21.8, bmi: 20.2, note: 'Đo lần đầu. Mục tiêu tăng cơ nạc, hạn chế tăng mỡ.' },

  { phone: '0923 456 789', measuredAt: '14/10/2026', weight: 72.0, bodyFat: 16.2, muscleMass: 33.8, bmi: 24.9, note: 'Chỉ số ổn định, form giữ tốt. Có thể giảm 1 buổi cardio để dành thời gian cho mobility.' },
  { phone: '0923 456 789', measuredAt: '30/09/2026', weight: 72.4, bodyFat: 16.8, muscleMass: 33.5, bmi: 25.1, note: 'Duy trì tốt. Chú ý giãn cơ hông vì khách làm việc ngồi nhiều.' },
  { phone: '0923 456 789', measuredAt: '12/09/2026', weight: 71.8, bodyFat: 16.0, muscleMass: 33.6, bmi: 24.8, note: 'Kiểm tra định kỳ. Toàn bộ chỉ số trong ngưỡng an toàn.' },

  { phone: '0934 567 890', measuredAt: '10/10/2026', weight: 63.5, bodyFat: 32.5, muscleMass: 22.0, bmi: 25.4, note: 'Tạm dừng 2 tuần nên mỡ tăng nhẹ trở lại. Khi quay lại sẽ tập nhẹ, tránh quá tải.' },
  { phone: '0934 567 890', measuredAt: '26/09/2026', weight: 64.2, bodyFat: 33.2, muscleMass: 21.8, bmi: 25.7, note: 'Giảm mỡ chậm nhưng đều. Đi bộ 6000 bước/ngày ngoài giờ tập.' },
  { phone: '0934 567 890', measuredAt: '12/09/2026', weight: 65.0, bodyFat: 34.0, muscleMass: 21.5, bmi: 26.0, note: 'Đo lần đầu sau khi khám sức khỏe. Ưu tiên giảm mỡ nội tạng trước.' },

  { phone: '0945 678 901', measuredAt: '16/10/2026', weight: 68.4, bodyFat: 18.0, muscleMass: 35.2, bmi: 22.1, note: 'Chuẩn bị marathon 10km. Cơ xương giữ tốt, mỡ giảm nhẹ đúng kế hoạch.' },
  { phone: '0945 678 901', measuredAt: '01/10/2026', weight: 68.9, bodyFat: 18.6, muscleMass: 34.8, bmi: 22.2, note: 'Long run 8km ổn. Tăng carb trước các buổi chạy dài.' },
  { phone: '0945 678 901', measuredAt: '18/09/2026', weight: 69.5, bodyFat: 19.2, muscleMass: 34.5, bmi: 22.4, note: 'Đo lần đầu của chu kỳ luyện marathon. Nền tảng sức bền khá tốt.' },
];

// ----- (4) Lịch sử tương tác mẫu -----
const seedInteractionLogs: SeedInteraction[] = [
  { phone: '0901 234 567', date: '2026-10-12', content: 'Tư vấn menu ăn kiêng giảm carb', nextAction: 'Gửi file menu qua Zalo' },
  { phone: '0901 234 567', date: '2026-10-05', content: 'Buổi tập số 8 - HIIT 20 phút', nextAction: 'Đặt lịch buổi 9 thứ 4 tới' },

  { phone: '0912 345 678', date: '2026-10-13', content: 'Buổi tập số 15 - Leg day, PR squat 80kg', nextAction: 'Tăng 5kg cho buổi tới' },
  { phone: '0912 345 678', date: '2026-10-06', content: 'Check form deadlift - cần sửa lưng gù', nextAction: 'Tập core thêm 3 bài' },

  { phone: '0923 456 789', date: '2026-10-06', content: 'Buổi tập số 22 - Full body maintenance', nextAction: 'Nhắc gia hạn gói tập' },
  { phone: '0923 456 789', date: '2026-09-29', content: 'Buổi tập số 21 - Cardio + Core', nextAction: 'Đặt lịch buổi cuối cùng' },

  { phone: '0934 567 890', date: '2026-10-04', content: 'Thông báo tạm nghỉ do deadline dự án', nextAction: 'Liên hệ lại 20/10' },
  { phone: '0934 567 890', date: '2026-09-27', content: 'Buổi tập số 3 - HIIT cường độ nhẹ', nextAction: 'Hướng dẫn bài tập tại nhà' },

  { phone: '0945 678 901', date: '2026-10-07', content: 'Hoàn thành buổi cuối của gói 24 buổi', nextAction: 'Tư vấn gia hạn gói 36 buổi' },
  { phone: '0945 678 901', date: '2026-09-30', content: 'Buổi tập số 23 - Thân trên', nextAction: 'Theo dõi phục hồi cơ' },
];

// ============================================================
// Hàm seed 5 học viên gốc + dữ liệu mẫu.
// Idempotent: upsert theo phone, sau đó tạo lại dữ liệu con.
// Dùng chung cho prisma/seed.ts và endpoint demo/reset.
// ============================================================
export async function seedDefaultClients(prisma: PrismaClient): Promise<number> {
  // Băm mật khẩu mặc định ĐÚNG 1 LẦN rồi dùng lại cho cả 5 tài khoản học viên
  const passwordHash = await hash(DEFAULT_PASSWORD, 10);

  for (const client of seedClients) {
    // Tính theo thời điểm seed để inactiveDays giữ đúng ý nghĩa dữ liệu mẫu
    const lastInteractionAt = new Date(
      Date.now() - client.inactiveDays * 86_400_000,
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
      },
    });

    // Tài khoản đăng nhập của học viên: cùng SĐT, mật khẩu mặc định 123456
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

    // Buổi tập mẫu
    const clientSessions = seedSessions.filter((item) => item.phone === client.phone);
    if (clientSessions.length > 0) {
      await prisma.session.createMany({
        data: clientSessions.map((item) => ({
          clientId: savedClient.id,
          dateLabel: item.dateLabel,
          sessionDate: isoToDate(item.sessionDate),
          time: item.time,
          workoutType: item.workoutType,
          exercises: item.exercises,
          progressText: item.progressText,
          status: item.status,
          note: item.note,
        })),
      });
    }

    // Bản ghi InBody (đổi DD/MM/YYYY -> Date)
    const clientRecords = seedInBodyRecords.filter((item) => item.phone === client.phone);
    if (clientRecords.length > 0) {
      await prisma.inBodyRecord.createMany({
        data: clientRecords.map((item) => ({
          clientId: savedClient.id,
          measuredAt: isoToDate(displayDateToIso(item.measuredAt)),
          weight: item.weight,
          bodyFat: item.bodyFat,
          muscleMass: item.muscleMass,
          bmi: item.bmi,
          note: item.note,
        })),
      });
    }

    // Lịch sử tương tác
    const clientLogs = seedInteractionLogs.filter((item) => item.phone === client.phone);
    if (clientLogs.length > 0) {
      await prisma.interactionLog.createMany({
        data: clientLogs.map((item) => ({
          clientId: savedClient.id,
          content: item.content,
          nextAction: item.nextAction,
          createdAt: isoToDate(item.date),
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
export async function seedWorkSchedules(prisma: PrismaClient): Promise<void> {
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
export async function seedPtAccount(prisma: PrismaClient): Promise<void> {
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
