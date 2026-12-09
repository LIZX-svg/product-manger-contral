import { Injectable, OnModuleInit, Logger, OnModuleDestroy } from '@nestjs/common';
import * as cron from 'node-cron';
import { AutoGenerationService } from './auto-generation.service';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private dailyTask: cron.ScheduledTask | null = null;

  constructor(
    private readonly autoGenerationService: AutoGenerationService,
  ) {}

  onModuleInit(): void {
    const cronExpression = process.env.CRON_DAILY_TIME || '0 8 * * *';

    this.logger.log(
      `初始化每日自动生成定时任务，cron 表达式: ${cronExpression}`,
    );

    if (!cron.validate(cronExpression)) {
      this.logger.error(
        `无效的 cron 表达式：${cronExpression}，定时任务未启动`,
      );
      return;
    }

    this.dailyTask = cron.schedule(cronExpression, () => {
      this.handleDailyGeneration();
    });

    this.logger.log('每日自动生成定时任务已启动');
  }

  onModuleDestroy(): void {
    if (this.dailyTask) {
      this.dailyTask.stop();
      this.logger.log('每日自动生成定时任务已停止');
    }
  }

  private async handleDailyGeneration(): Promise<void> {
    this.logger.log('每日自动概念生成任务触发（定时调度）');
    try {
      await this.autoGenerationService.runDailyAutoGeneration();
      this.logger.log('每日自动概念生成任务执行完成');
    } catch (err) {
      this.logger.error(
        '每日自动概念生成任务失败',
        err instanceof Error ? err.stack : String(err),
      );
      // 定时任务失败不抛出，避免影响后续调度
    }
  }

  /**
   * 手动触发定时任务（用于测试 / 立即执行）
   */
  triggerDaily(): void {
    void this.handleDailyGeneration();
  }
}
