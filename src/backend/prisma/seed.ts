// ============================================================
// Script seed thủ công: npm run prisma:seed
// Dữ liệu fixture nằm ở src/common/seed-data.ts.
// Lưu ý: seed tạo tài khoản demo với mật khẩu cố định (khác mật khẩu
// ngẫu nhiên PT cấp một lần cho học viên mới qua UC-02/D01).
// Chỉ chạy trên database đích đã được xác nhận (không tự chạy trên production).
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
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.SEED_ALLOW_PRODUCTION !== 'true'
  ) {
    throw new Error(
      'Từ chối seed khi NODE_ENV=production (đặt SEED_ALLOW_PRODUCTION=true nếu thực sự được duyệt).',
    );
  }

  console.log('Bắt đầu seed dữ liệu mẫu trên database đích đã cấu hình...');

  // Tài khoản quản trị PT dùng mật khẩu demo seed cố định (không in ra log)
  await seedPtAccount(prisma);
  console.log(`Đã seed tài khoản PT demo: ${DEFAULT_PT.phone}`);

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
