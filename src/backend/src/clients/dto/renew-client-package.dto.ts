// ============================================================
// DTO: gia hạn gói tập (cộng thêm số buổi mua thêm)
// ============================================================
import { IsInt, Min } from 'class-validator';

export class RenewClientPackageDto {
  @IsInt({ message: 'Số buổi mua thêm phải là số nguyên dương' })
  @Min(1, { message: 'Số buổi mua thêm phải là số nguyên dương' })
  additionalSessions: number;
}
