// ============================================================
// PrismaModule - module toàn cục (@Global)
// Nhờ vậy mọi Service chỉ cần khai báo constructor(private prisma: PrismaService)
// mà không phải import PrismaModule lại nhiều lần.
// ============================================================
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
