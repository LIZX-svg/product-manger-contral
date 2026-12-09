import { Module } from '@nestjs/common';
import { MonthlyTasksController } from './monthly-tasks.controller';
import { MonthlyTasksService } from './monthly-tasks.service';

@Module({
  controllers: [MonthlyTasksController],
  providers: [MonthlyTasksService],
  exports: [MonthlyTasksService],
})
export class MonthlyTasksModule {}
