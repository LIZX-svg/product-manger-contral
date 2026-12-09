import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AutoGenerationService } from './auto-generation.service';
import {
  type AutoGenerationRun,
  type AutoGenReadinessDetails,
  type AutoGenRunListResponse,
  type AutoGenRunStatus,
  isAutoGenRunStatus,
} from '@shared/api.interface';

@Controller('api/auto-generation')
@UseGuards(JwtAuthGuard)
export class AutoGenerationController {
  constructor(
    private readonly autoGenerationService: AutoGenerationService,
  ) {}

  @Get('runs')
  async listRuns(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('taskId') taskId?: string,
    @Query('status') status?: string,
    @Query('runType') runType?: string,
  ): Promise<AutoGenRunListResponse> {
    const query = {
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      taskId: taskId || undefined,
      status: undefined as AutoGenRunStatus | undefined,
      runType: runType || undefined,
    };

    if (status) {
      if (!isAutoGenRunStatus(status)) {
        throw new BadRequestException(`无效的状态值：${status}`);
      }
      query.status = status;
    }

    return this.autoGenerationService.listRuns(query);
  }

  @Get('runs/:id')
  async getRun(@Param('id') id: string): Promise<AutoGenerationRun> {
    return this.autoGenerationService.getRun(id);
  }

  @Post('trigger/:taskId')
  async triggerGeneration(
    @Param('taskId') taskId: string,
    @Req() req: Request,
  ): Promise<AutoGenerationRun> {
    return this.autoGenerationService.runAutoGeneration(taskId, 'manual');
  }

  @Post('retry/:runId')
  async retryRun(@Param('runId') runId: string): Promise<AutoGenerationRun> {
    return this.autoGenerationService.retryRun(runId);
  }

  @Post('assess/:taskId')
  async assessReadiness(
    @Param('taskId') taskId: string,
  ): Promise<AutoGenReadinessDetails> {
    return this.autoGenerationService.assessReadiness(taskId);
  }

  @Post('run-all')
  async runAll(@Req() req: Request): Promise<{ triggered: boolean }> {
    void this.autoGenerationService.runDailyAutoGeneration();
    return { triggered: true };
  }
}
