// ============================================================
// @Roles(...) - khai báo vai trò được phép gọi một route
// Ví dụ: @Roles('PT') hoặc @Roles('PT', 'CLIENT')
// RolesGuard sẽ đọc metadata này để kiểm tra quyền
// ============================================================
import { SetMetadata } from '@nestjs/common';
import type { UserRole } from './auth.types';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
