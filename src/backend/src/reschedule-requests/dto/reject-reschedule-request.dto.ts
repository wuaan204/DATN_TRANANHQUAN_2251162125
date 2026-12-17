// ============================================================
// DTO: PT từ chối yêu cầu đổi lịch — lý do là bắt buộc
// ============================================================
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';

export class RejectRescheduleRequestDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Lý do từ chối phải là chuỗi' })
  @IsNotEmpty({ message: 'Vui lòng nhập lý do từ chối' })
  ptNote: string;
}
