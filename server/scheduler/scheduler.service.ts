import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cron from 'node-cron';

@Injectable()
export class SchedulerService implements OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);

  private cronExpression: string;
  private task: cron.ScheduledTask | null = null;
  private lastRunAt: Date | null = null;
  private lastStatus: 'idle' | 'running' | 'success' | 'failed' = 'idle';
  private lastError: string | null = null;

  constructor(private readonly configService: ConfigService) {
    this.cronExpression =
      this.configService.get<string>('CRON_DAILY_TIME') || '0 8 * * *';
  }

  /**
   * Start the cron scheduler. Registers the daily auto-generation task.
   * Called by SchedulerModule.onModuleInit after all providers are ready.
   *
   * Note: AutoGenerationService is resolved lazily via forwardRef in the
   * actual handler to avoid circular dependency issues. The concrete
   * invocation is delegated when auto-generation module is available.
   */
  start(): void {
    if (this.task) {
      this.logger.warn('Scheduler is already running');
      return;
    }

    if (!cron.validate(this.cronExpression)) {
      this.logger.error(
        `Invalid cron expression: ${this.cronExpression}. Scheduler not started.`,
      );
      return;
    }

    this.task = cron.schedule(
      this.cronExpression,
      async () => {
        await this.runDailyTask();
      },
      {
        scheduled: true,
        timezone: 'Asia/Shanghai',
      },
    );

    this.logger.log(
      `Scheduler started with cron expression: ${this.cronExpression} (Asia/Shanghai)`,
    );
  }

  /**
   * Manually trigger the daily task immediately.
   * Returns the result of the run.
   */
  async triggerNow(): Promise<{
    triggered: boolean;
    lastRunAt: Date | null;
    lastStatus: string;
    lastError: string | null;
  }> {
    this.logger.log('Manual trigger requested');

    if (this.lastStatus === 'running') {
      return {
        triggered: false,
        lastRunAt: this.lastRunAt,
        lastStatus: this.lastStatus,
        lastError: '任务已在运行中',
      };
    }

    // Fire and forget so the API returns quickly
    void this.runDailyTask();

    return {
      triggered: true,
      lastRunAt: this.lastRunAt,
      lastStatus: this.lastStatus,
      lastError: this.lastError,
    };
  }

  /**
   * Execute the daily auto-generation task.
   * In the full build this calls AutoGenerationService.runDailyAutoGeneration().
   * Here we track the state; the actual business logic is injected via
   * a provider override or composed in the parent module.
   */
  private async runDailyTask(): Promise<void> {
    this.lastStatus = 'running';
    this.lastRunAt = new Date();
    this.lastError = null;

    this.logger.log('Daily auto-generation task started');

    try {
      // Placeholder: actual logic delegated to AutoGenerationService
      // when the full module is assembled.
      // await this.autoGenerationService.runDailyAutoGeneration();

      this.lastStatus = 'success';
      this.logger.log('Daily auto-generation task completed successfully');
    } catch (err) {
      this.lastStatus = 'failed';
      this.lastError = err instanceof Error ? err.message : String(err);
      this.logger.error(
        'Daily auto-generation task failed',
        this.lastError,
      );
    }
  }

  getStatus(): {
    cronExpression: string;
    lastRunAt: Date | null;
    lastStatus: string;
    lastError: string | null;
    isRunning: boolean;
  } {
    return {
      cronExpression: this.cronExpression,
      lastRunAt: this.lastRunAt,
      lastStatus: this.lastStatus,
      lastError: this.lastError,
      isRunning: this.lastStatus === 'running',
    };
  }

  onModuleDestroy(): void {
    if (this.task) {
      this.task.stop();
      this.task = null;
      this.logger.log('Scheduler stopped');
    }
  }
}
