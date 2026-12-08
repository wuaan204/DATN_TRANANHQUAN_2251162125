// ============================================================
// InbodyModule - gom Controller + Service của nghiệp vụ InBody
// ============================================================
import { Module } from '@nestjs/common';
import { InbodyController } from './inbody.controller';
import { InbodyService } from './inbody.service';

@Module({
  controllers: [InbodyController],
  providers: [InbodyService],
})
export class InbodyModule {}
