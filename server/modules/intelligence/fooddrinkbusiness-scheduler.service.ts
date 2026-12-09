import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as cron from 'node-cron';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import { intelligenceSources } from '../../database/schema';
import { CollectionJobsService } from './collection-jobs.service';

@Injectable()
export class FoodDrinkBusinessSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FoodDrinkBusinessSchedulerService.name);
  private tasks: cron.ScheduledTask[] = [];
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase, private readonly jobs: CollectionJobsService) {}

  onModuleInit(): void { /* 已由统一网页采集调度器接管。 */ }

  async getConfig(): Promise<{ enabled: boolean; rateLimited: boolean; sourceActive: boolean }> {
    const [source] = await this.db.select().from(intelligenceSources).where(eq(intelligenceSources.sourceId, 'foodanddrinkbusiness_com_au')).limit(1);
    return {
      enabled: process.env.WEBSITE_COLLECTION_SCHEDULER_ENABLED !== 'false',
      sourceActive: Boolean(source && source.status === 'active' && source.accessMethod === 'html_list'),
      rateLimited: Boolean(source && (source.technicalStatus === 'rate_limited' || /429|限流/.test(source.lastFailureReason || ''))),
    };
  }

  private async start(): Promise<void> {
    const [source] = await this.db.select().from(intelligenceSources).where(eq(intelligenceSources.sourceId, 'foodanddrinkbusiness_com_au')).limit(1);
    if (!source || source.status !== 'active' || source.accessMethod !== 'html_list') return;
    if (source.technicalStatus === 'rate_limited' || /429|限流/.test(source.lastFailureReason || '')) {
      this.logger.warn('Food & Drink Business 上次遇到限流，定时任务暂停；请在来源测试恢复后再运行。');
      return;
    }
    if (this.jobs.getActive()) { this.logger.warn('已有采集任务，跳过本次 Food & Drink Business 定时检查。'); return; }
    this.jobs.start([source.id], undefined, 'daily_increment');
  }

  onModuleDestroy(): void { for (const task of this.tasks) task.stop(); }
}

