// ============================================================
// DTO: tạo ghi chú tương tác với học viên
// ============================================================
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateInteractionDto {
  @Type(() => Number)
  @IsInt({ message: 'clientId phải là số nguyên' })
  @Min(1, { message: 'clientId không hợp lệ' })
  clientId: number;

  // Nội dung trao đổi / tình trạng khách hàng
  @IsString()
  @IsNotEmpty({ message: 'Nội dung ghi chú không được để trống' })
  content: string;

  // Việc cần làm tiếp theo (không bắt buộc)
  @IsOptional()
  @IsString()
  nextAction?: string;

  @IsOptional()
  @IsBoolean({ message: 'isActionDone phải là true/false' })
  isActionDone?: boolean;
}
