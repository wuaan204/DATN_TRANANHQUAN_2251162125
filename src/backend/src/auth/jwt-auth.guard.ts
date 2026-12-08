// ============================================================
// JwtAuthGuard - cổng kiểm tra đăng nhập (giai đoạn 1)
// 1. Đọc header: Authorization: Bearer <token>
// 2. Xác thực token bằng JwtService (chữ ký + hạn 7 ngày)
// 3. Gắn { userId, phone, role, clientId, name } vào request.user
// Thiếu / sai token -> 401 Unauthorized
// ============================================================
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { RequestWithUser } from './auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = request.headers.authorization;

    // Bắt buộc đúng định dạng "Bearer <token>"
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Thiếu token đăng nhập');
    }

    const token = authHeader.slice('Bearer '.length);

    try {
      // verifyAsync tự kiểm tra chữ ký JWT_SECRET và thời hạn token
      const payload = await this.jwtService.verifyAsync(token);

      // Chỉ tin dữ liệu nằm trong token, không đọc clientId từ query/body
      request.user = {
        userId: payload.sub,
        phone: payload.phone,
        role: payload.role,
        clientId: payload.clientId ?? null,
        name: payload.name,
      };

      return true;
    } catch {
      throw new UnauthorizedException('Token không hợp lệ hoặc đã hết hạn');
    }
  }
}
