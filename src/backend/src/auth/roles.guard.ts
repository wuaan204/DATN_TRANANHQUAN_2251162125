// ============================================================
// RolesGuard - cổng kiểm tra vai trò (giai đoạn 2, chạy sau JwtAuthGuard)
// So sánh request.user.role với danh sách @Roles(...) của route
// Không khớp -> 403 Forbidden
// ============================================================
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RequestWithUser, UserRole } from './auth.types';
import { ROLES_KEY } from './roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Đọc @Roles() ở cấp route, nếu không có thì lấy ở cấp controller
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Route không khai báo @Roles -> chỉ cần đăng nhập là đủ
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    // Thiếu user nghĩa là JwtAuthGuard chưa chạy -> chặn luôn
    if (!user) {
      throw new UnauthorizedException('Bạn cần đăng nhập để tiếp tục');
    }

    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Bạn không có quyền truy cập chức năng này');
    }

    return true;
  }
}
