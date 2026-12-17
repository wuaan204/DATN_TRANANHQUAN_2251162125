// ============================================================
// JwtAuthGuard - cổng kiểm tra đăng nhập cho mọi request bảo vệ
// 1. Đọc header Authorization: Bearer <token>
// 2. Xác thực chữ ký + hạn 7 ngày bằng JwtService
// 3. Kiểm tra lại tài khoản trong DB: còn tồn tại, role hợp lệ,
//    CLIENT phải có hồ sơ liên kết và chưa bị lưu trữ
// 4. Gắn dữ liệu tươi từ DB vào request.user (không tin payload cũ)
// Thiếu / sai token hoặc phiên không còn hợp lệ -> 401 Unauthorized
// ============================================================
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestWithUser, UserRole } from './auth.types';

const INVALID_TOKEN_MESSAGE = 'Token không hợp lệ hoặc đã hết hạn';
const INVALID_SESSION_MESSAGE = 'Phiên đăng nhập không còn hợp lệ';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers.authorization;

    // Bắt buộc dùng định dạng "Bearer <token>"
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Thiếu token đăng nhập');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Thiếu token đăng nhập');
    }

    let payload: any;
    try {
      // verifyAsync tự kiểm tra chữ ký JWT_SECRET và thời hạn token
      payload = await this.jwtService.verifyAsync(token);
    } catch {
      throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
    }

    const userId = Number(payload?.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new UnauthorizedException(INVALID_TOKEN_MESSAGE);
    }

    // Kiểm tra tài khoản thật trong DB mỗi request (không tin role/clientId trong token)
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { client: true },
    });

    if (!user) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }
    if (user.role !== 'PT' && user.role !== 'CLIENT') {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    if (user.role === 'CLIENT') {
      if (
        !user.clientId ||
        !user.client ||
        user.client.id !== user.clientId ||
        user.client.isArchived
      ) {
        // Học viên đã bị lưu trữ: JWT cũ hết hiệu lực ngay cả khi chưa hết hạn
        throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
      }
    } else if (user.clientId != null) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }

    request.user = {
      userId: user.id,
      phone: user.phone,
      role: user.role as UserRole,
      clientId: user.role === 'CLIENT' ? user.clientId : null,
      name: user.name,
    };

    return true;
  }
}
