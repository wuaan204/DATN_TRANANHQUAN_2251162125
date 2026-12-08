// ============================================================
// DTO: hủy buổi tập / đánh dấu vắng mặt
// ============================================================
import { IsIn, IsOptional } from 'class-validator';

export class CancelSessionDto {
  // Mặc định là "Đã hủy" nếu không truyền
  @IsOptional()
  @IsIn(['Đã hủy', 'Vắng mặt'], {
    message: 'Trạng thái chỉ có thể là "Đã hủy" hoặc "Vắng mặt"',
  })
  status?: string;
}
