// ============================================================
// DTO: PT xác nhận đã liên hệ yêu cầu Zalo theo đúng zaloRevision
// ============================================================
import { IsInt, Min } from 'class-validator';

export class ConfirmClientContactDto {
  @IsInt({ message: 'zaloRevision phải là số nguyên' })
  @Min(0, { message: 'zaloRevision không hợp lệ' })
  zaloRevision: number;
}
