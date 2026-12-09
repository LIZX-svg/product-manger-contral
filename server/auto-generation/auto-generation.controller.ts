import {
  Controller,
  Inject,
  Post,
  UseGuards,
  forwardRef,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SchedulerService } from '../scheduler/scheduler.service';
import { AutoGenerationService } from './auto-generation.service';
import type { SchedulerStatusResponse } from '@shared/api.interface';

@Controller('api/auto-generation')
@UseGuards(JwtAuthGuard)
export class AutoGenerationController {
  constructor(
    @Inject(forwardRef(() => SchedulerService))
    private readonly schedulerService: SchedulerService,
    private readonly autoGenerationService: AutoGenerationService,
  ) {}

  @Post('trigger')
  async trigger(): Promise<SchedulerStatusResponse> {
    await this.schedulerService.triggerNow();
    // Fire the actual business logic asynchronously
    void this.autoGenerationService.runDailyAutoGeneration();

    const status = this.schedulerService.getStatus();
    return {
      cronExpression: status.cronExpression,
      lastRunAt: status.lastRunAt
        ? new Date(status.lastRunAt).toISOString()
        : null,
      lastStatus: status.lastStatus,
      lastError: status.lastError,
      isRunning: status.isRunning,
    };
  }
}
