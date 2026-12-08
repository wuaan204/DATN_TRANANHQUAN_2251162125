// ============================================================
// Kiểu dữ liệu dùng chung cho xác thực
// JwtUser là payload được JwtAuthGuard gắn vào request.user
// ============================================================
import type { Request } from 'express';

export type UserRole = 'PT' | 'CLIENT';

// Thông tin tối thiểu lấy từ JWT - KHÔNG tin dữ liệu client gửi lên
export interface JwtUser {
  userId: number;
  phone: string;
  role: UserRole;
  clientId: number | null;
  name: string;
}

// Request đã đi qua JwtAuthGuard nên luôn có user
export interface RequestWithUser extends Request {
  user: JwtUser;
}
