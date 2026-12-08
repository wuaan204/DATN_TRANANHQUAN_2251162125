// ============================================================
// Sinh 500 học viên mẫu cho bài test hiệu năng / dữ liệu lớn.
// Note được dùng làm "nhãn" để endpoint demo/reset xóa đúng các bản ghi này.
// ============================================================
import type { Prisma } from '@prisma/client';

// Nhãn nhận diện học viên mẫu (không dùng cho học viên thật)
export const BULK_CLIENT_NOTE = 'Học viên mẫu được tạo tự động để demo dữ liệu lớn.';

const familyNames = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng',
  'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý', 'Phan', 'Võ',
];

const middleNames = [
  'Văn', 'Thị', 'Minh', 'Hữu', 'Thanh', 'Ngọc', 'Gia', 'Khánh', 'Quốc', 'Thu',
];

const givenNames = [
  'An', 'Bình', 'Cường', 'Dung', 'Em', 'Phượng', 'Giang', 'Hạnh', 'Khải', 'Lan',
  'Minh', 'Nga', 'Phúc', 'Quân', 'Sơn', 'Trang', 'Tú', 'Vân', 'Yến', 'Hùng',
];

const goals = ['Giảm mỡ', 'Tăng cơ', 'Duy trì vóc dáng', 'Phục hồi chấn thương'];

const zaloMessages = [
  'PT ơi tuần này em bận, dời lịch tập được không ạ?',
  'Em gửi ảnh thực đơn bữa trưa, PT xem giúp em nhé',
  'Gói tập của em còn mấy buổi ạ?',
  'Sáng nay em hơi mệt, xin nghỉ buổi tập nhé PT',
  'PT tư vấn giúp em gói tập mới với ạ',
];

// Helper: lấy ngẫu nhiên 1 phần tử trong mảng
function randomItem<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

// Helper: số nguyên ngẫu nhiên trong khoảng [min, max]
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Tạo danh sách dữ liệu 500 học viên mẫu (chưa ghi database)
export function buildBulkClients(count = 500): Prisma.ClientCreateManyInput[] {
  const clients: Prisma.ClientCreateManyInput[] = [];

  for (let index = 0; index < count; index++) {
    const packageTotal = randomItem([12, 24, 36, 48]);
    const packageUsed = randomInt(0, packageTotal);
    const inactiveDays = randomInt(0, 15);
    const hasUnreadZalo = Math.random() < 0.1;

    // Khách dùng hết gói -> "Hết hạn"; ngược lại 15% "Tạm nghỉ"
    let status = 'Đang tập';
    if (packageUsed >= packageTotal) {
      status = 'Hết hạn';
    } else if (Math.random() < 0.15) {
      status = 'Tạm nghỉ';
    }

    // Mốc thời gian lùi về quá khứ để dashboard có dữ liệu cảnh báo vắng mặt
    const lastInteractionAt = new Date(Date.now() - inactiveDays * 86_400_000);

    clients.push({
      name: `${randomItem(familyNames)} ${randomItem(middleNames)} ${randomItem(givenNames)}`,
      // SĐT 10 số, duy nhất theo index -> createMany skipDuplicates an toàn khi bấm lại
      phone: '09' + String(10000000 + index * 137),
      goal: randomItem(goals),
      packageTotal,
      packageUsed,
      status,
      lastWorkoutDate: lastInteractionAt,
      lastInteractionAt,
      note: BULK_CLIENT_NOTE,
      hasUnreadZalo,
      lastZaloMessage: hasUnreadZalo
        ? randomItem(zaloMessages)
        : 'PT đã gửi lời nhắc lịch tập.',
      lastZaloTime: hasUnreadZalo
        ? randomItem(['10 phút trước', '30 phút trước', '1 giờ trước'])
        : inactiveDays === 0
          ? 'Hôm nay'
          : `${inactiveDays} ngày trước`,
    });
  }

  return clients;
}
