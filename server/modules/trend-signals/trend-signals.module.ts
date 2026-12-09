import { Module } from '@nestjs/common';
import { TrendSignalsController } from './trend-signals.controller';
import { TrendSignalsService } from './trend-signals.service';

@Module({
  controllers: [TrendSignalsController],
  providers: [TrendSignalsService],
})
export class TrendSignalsModule {}
