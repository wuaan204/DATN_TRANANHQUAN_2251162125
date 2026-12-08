// ============================================================
// Script seed thủ công: npm run prisma:seed
// Dữ liệu thật nằm ở src/common/seed-data.ts để dùng chung với endpoint demo/reset
// ============================================================
import { PrismaClient } from '@prisma/client';
import { DEFAULT_PT } from '../src/common/auth-constants';
import {
  seedDefaultClients,
  seedPtAccount,
  seedWorkSchedules,
} from '../src/common/seed-data';

const prisma = new PrismaClient();

async function main() {
  console.log('Bắt đầu seed dữ liệu mẫu...');

  // Tài khoản quản trị PT: 0900000000 / 123456
  await seedPtAccount(prisma);
  console.log(`Đã seed tài khoản PT: ${DEFAULT_PT.phone} / 123456`);

  const count = await seedDefaultClients(prisma);
  console.log(
    `Seed hoàn tất: ${count} học viên gốc kèm tài khoản đăng nhập, buổi tập, InBody và ghi chú.`,
  );

  // 7 dòng WorkSchedule mặc định cho Availability Engine
  await seedWorkSchedules(prisma);
  console.log('Đã seed 7 ngày giờ làm việc mặc định (T2-T7 làm, CN nghỉ).');
}

main()
  .catch((error) => {
    console.error('Seed thất bại:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
