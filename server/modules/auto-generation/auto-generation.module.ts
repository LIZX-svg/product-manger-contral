import { Module } from '@nestjs/common';
import { AutoGenerationController } from './auto-generation.controller';
import { AutoGenerationService } from './auto-generation.service';
import { SchedulerService } from './scheduler.service';
import { MonthlyTasksModule } from '../monthly-tasks/monthly-tasks.module';
import { ConceptsModule } from '../concepts/concepts.module';

@Module({
  imports: [MonthlyTasksModule, ConceptsModule],
  controllers: [AutoGenerationController],
  providers: [AutoGenerationService, SchedulerService],
  exports: [AutoGenerationService],
})
export class AutoGenerationModule {}
