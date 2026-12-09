import { Module, forwardRef } from '@nestjs/common';
import { AutoGenerationController } from './auto-generation.controller';
import { AutoGenerationService } from './auto-generation.service';
import { SchedulerModule } from '../scheduler/scheduler.module';

@Module({
  imports: [forwardRef(() => SchedulerModule)],
  controllers: [AutoGenerationController],
  providers: [AutoGenerationService],
  exports: [AutoGenerationService],
})
export class AutoGenerationModule {}
