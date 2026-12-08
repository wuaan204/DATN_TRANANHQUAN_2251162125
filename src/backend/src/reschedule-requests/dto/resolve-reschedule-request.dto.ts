// ============================================================
// DTO: PT duyệt / từ chối yêu cầu đổi lịch (kèm ghi chú phản hồi)
// ============================================================
import { IsOptional, IsString } from 'class-validator';

export class ResolveRescheduleRequestDto {
  @IsOptional()
  @IsString()
  ptNote?: string;
}
