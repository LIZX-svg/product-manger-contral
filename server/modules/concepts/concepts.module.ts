import { Module } from '@nestjs/common';
import { ConceptsController } from './concepts.controller';
import { ConceptsService } from './concepts.service';
import { MonthlyTasksModule } from '../monthly-tasks/monthly-tasks.module';

@Module({
  imports: [MonthlyTasksModule],
  controllers: [ConceptsController],
  providers: [ConceptsService],
  exports: [ConceptsService],
})
export class ConceptsModule {}
