import { Module } from '@nestjs/common';
import { DeepResearchController } from './deep-research.controller';
import { DeepResearchService } from './deep-research.service';
import { MonthlyTasksModule } from '../monthly-tasks/monthly-tasks.module';

@Module({
  imports: [MonthlyTasksModule],
  controllers: [DeepResearchController],
  providers: [DeepResearchService],
})
export class DeepResearchModule {}
