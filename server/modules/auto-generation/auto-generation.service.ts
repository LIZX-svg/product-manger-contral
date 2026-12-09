import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
  eq,
  desc,
  count,
  and,
  gte,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import {
  autoGenerationRuns,
} from '../../database/schema';
import {
  type AutoGenerationRun,
  type AutoGenReadinessDetails,
  type AutoGenRunListResponse,
  type AutoGenRunStatus,
  type MonthlyTask,
} from '@shared/api.interface';
import { MonthlyTasksService } from '../monthly-tasks/monthly-tasks.service';
import { ConceptsService } from '../concepts/concepts.service';
import { classifyPluginError } from '../../common/utils/plugin-error';

const MAX_RETRY_COUNT = 3;

interface ListRunsQuery {
  page?: number;
  pageSize?: number;
  taskId?: string;
  status?: AutoGenRunStatus;
  runType?: string;
}

@Injectable()
export class AutoGenerationService {
  private readonly logger = new Logger(AutoGenerationService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly monthlyTasksService: MonthlyTasksService,
    private readonly conceptsService: ConceptsService,
  ) {}

  async assessReadiness(taskId: string): Promise<AutoGenReadinessDetails> {
    const task: MonthlyTask = await this.monthlyTasksService.findOne(taskId);

    const dossier=await this.conceptsService.researchPreview(taskId);
    const signalTotal=dossier.facts.length;
    const verifiedReportedCount=dossier.facts.filter(f=>['verified','reported'].includes(f.verified)).length;
    const categoryCoverage=dossier.brief.segments.filter(s=>dossier.facts.some(f=>f.segments.includes(s)));
    return {signalTotal,verifiedReportedCount,verifiedReportedRatio:signalTotal?verifiedReportedCount/signalTotal:0,targetConceptCount:task.targetConceptCount,
      minSignalRatio:0,minVerifiedRatio:0,categoryCoverage,missingCategories:dossier.brief.segments.filter(s=>!categoryCoverage.includes(s)),passed:signalTotal>0,reasons:signalTotal?[]:['全库没有命中相关资料']};
  }

  async runAutoGeneration(
    taskId: string,
    triggeredBy: 'scheduler' | 'manual' = 'scheduler',
  ): Promise<AutoGenerationRun> {
    const task: MonthlyTask = await this.monthlyTasksService.findOne(taskId);

    if (task.status !== 'draft') {
      const skipReason: string = `任务状态为 ${task.status}，跳过自动生成`;
      const inserted = await this.db
        .insert(autoGenerationRuns)
        .values({
          monthlyTaskId: taskId,
          runType: 'auto_concepts',
          status: 'skipped',
          triggeredBy,
          readinessPassed: false,
          errorMessage: skipReason,
          completedAt: new Date(),
          targetConceptCount: task.targetConceptCount,
        })
        .returning();
      return this.mapRunRow(inserted[0]);
    }

    const twentyFourHoursAgo: Date = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentSuccess = await this.db
      .select({ id: autoGenerationRuns.id })
      .from(autoGenerationRuns)
      .where(
        and(
          eq(autoGenerationRuns.monthlyTaskId, taskId),
          eq(autoGenerationRuns.status, 'success'),
          eq(autoGenerationRuns.runType, 'auto_concepts'),
          gte(autoGenerationRuns.createdAt, twentyFourHoursAgo),
        ),
      )
      .limit(1);

    if (recentSuccess.length > 0) {
      const skipReason: string = '24 小时内已有成功的自动生成记录，跳过';
      const inserted = await this.db
        .insert(autoGenerationRuns)
        .values({
          monthlyTaskId: taskId,
          runType: 'auto_concepts',
          status: 'skipped',
          triggeredBy,
          readinessPassed: false,
          errorMessage: skipReason,
          completedAt: new Date(),
          targetConceptCount: task.targetConceptCount,
        })
        .returning();
      return this.mapRunRow(inserted[0]);
    }

    const pendingRows = await this.db
      .insert(autoGenerationRuns)
      .values({
        monthlyTaskId: taskId,
        runType: 'auto_concepts',
        status: 'pending',
        triggeredBy,
        targetConceptCount: task.targetConceptCount,
      })
      .returning();

    const runId: string = pendingRows[0].id;

    try {
      const readiness: AutoGenReadinessDetails = await this.assessReadiness(taskId);

      if (!readiness.passed) {
        const updated = await this.db
          .update(autoGenerationRuns)
          .set({
            readinessPassed: false,
            readinessDetails: readiness as unknown as Record<string, unknown>,
            status: 'skipped',
            completedAt: new Date(),
            errorMessage: readiness.reasons.join('；'),
          })
          .where(eq(autoGenerationRuns.id, runId))
          .returning();
        return this.mapRunRow(updated[0]);
      }

      await this.db
        .update(autoGenerationRuns)
        .set({
          readinessPassed: true,
          readinessDetails: readiness as unknown as Record<string, unknown>,
          status: 'running',
          startedAt: new Date(),
        })
        .where(eq(autoGenerationRuns.id, runId));

      const result=await this.conceptsService.generateBatch({monthlyTaskId:taskId,count:task.targetConceptCount,requestId:'automatic-'+task.targetConceptCount});
      const actualCount: number = result.concepts.length;

      const updated = await this.db
        .update(autoGenerationRuns)
        .set({
          actualConceptCount: actualCount,
          itemCountUsed: readiness.signalTotal,
          status: 'success',
          completedAt: new Date(),
        })
        .where(eq(autoGenerationRuns.id, runId))
        .returning();

      try {
        await this.monthlyTasksService.tryAdvanceStatus(
          taskId,
          'concept_ready',
        );
      } catch (advanceErr: unknown) {
        this.logger.warn(
          `推进任务状态失败，taskId=${taskId}`,
          advanceErr instanceof Error ? advanceErr.message : String(advanceErr),
        );
      }

      return this.mapRunRow(updated[0]);
    } catch (err: unknown) {
      this.logger.error(
        `自动生成失败，runId=${runId}, taskId=${taskId}`,
        err instanceof Error ? err.stack : String(err),
      );

      const errorInfo = classifyPluginError(err);
      const isRetryable: boolean =
        errorInfo.type === 'rate_limit' || errorInfo.type === 'timeout';

      const currentRunRows = await this.db
        .select({ retryCount: autoGenerationRuns.retryCount })
        .from(autoGenerationRuns)
        .where(eq(autoGenerationRuns.id, runId));

      const currentRetryCount: number = currentRunRows[0]?.retryCount ?? 0;
      const nextRetryCount: number = currentRetryCount + 1;

      if (isRetryable && nextRetryCount <= MAX_RETRY_COUNT) {
        const backoffHours: number = Math.pow(2, nextRetryCount);
        const nextRetryAt: Date = new Date(
          Date.now() + backoffHours * 60 * 60 * 1000,
        );

        const updated = await this.db
          .update(autoGenerationRuns)
          .set({
            status: 'retry_pending',
            errorType: errorInfo.type,
            errorMessage: errorInfo.message,
            retryCount: nextRetryCount,
            nextRetryAt,
          })
          .where(eq(autoGenerationRuns.id, runId))
          .returning();
        return this.mapRunRow(updated[0]);
      }

      const updated = await this.db
        .update(autoGenerationRuns)
        .set({
          status: 'failed',
          errorType: errorInfo.type,
          errorMessage: errorInfo.message,
          completedAt: new Date(),
        })
        .where(eq(autoGenerationRuns.id, runId))
        .returning();
      return this.mapRunRow(updated[0]);
    }
  }

  async listRuns(query: ListRunsQuery): Promise<AutoGenRunListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    const offset: number = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (query.taskId) {
      conditions.push(eq(autoGenerationRuns.monthlyTaskId, query.taskId));
    }
    if (query.status) {
      conditions.push(eq(autoGenerationRuns.status, query.status));
    }
    if (query.runType) {
      conditions.push(eq(autoGenerationRuns.runType, query.runType));
    }

    const whereClause =
      conditions.length > 0 ? and(...(conditions as any)) : undefined;

    const [countResult, rows] = await Promise.all([
      this.db
        .select({ count: count() })
        .from(autoGenerationRuns)
        .where(whereClause),
      this.db
        .select()
        .from(autoGenerationRuns)
        .where(whereClause)
        .orderBy(desc(autoGenerationRuns.createdAt))
        .limit(pageSize)
        .offset(offset),
    ]);

    const total: number = Number(countResult[0]?.count ?? 0);
    const items: AutoGenerationRun[] = rows.map((row) => this.mapRunRow(row));

    return { items, total, page, pageSize };
  }

  async getRun(id: string): Promise<AutoGenerationRun> {
    const rows = await this.db
      .select()
      .from(autoGenerationRuns)
      .where(eq(autoGenerationRuns.id, id))
      .limit(1);

    if (rows.length === 0) {
      throw new NotFoundException('运行记录不存在');
    }

    return this.mapRunRow(rows[0]);
  }

  async retryRun(runId: string): Promise<AutoGenerationRun> {
    const rows = await this.db
      .select()
      .from(autoGenerationRuns)
      .where(eq(autoGenerationRuns.id, runId))
      .limit(1);

    if (rows.length === 0) {
      throw new NotFoundException('运行记录不存在');
    }

    const run = rows[0];
    if (run.status !== 'retry_pending' && run.status !== 'failed') {
      throw new BadRequestException(
        `仅 retry_pending 或 failed 状态的运行可重试，当前状态：${run.status}`,
      );
    }

    return this.runAutoGeneration(run.monthlyTaskId, 'manual');
  }

  async runDailyAutoGeneration(): Promise<void> {
    this.logger.log('开始每日自动概念生成扫描');

    const { items: allDraftTasks } = await this.monthlyTasksService.findAll({
      status: 'draft',
      page: 1,
      pageSize: 100,
      includeArchived: false,
    });

    this.logger.log(`发现 ${allDraftTasks.length} 个草稿状态任务`);

    let successCount = 0;
    let failCount = 0;
    let skipCount = 0;

    for (const task of allDraftTasks) {
      try {
        const result: AutoGenerationRun = await this.runAutoGeneration(
          task.id,
          'scheduler',
        );
        if (result.status === 'success') {
          successCount += 1;
        } else if (result.status === 'skipped') {
          skipCount += 1;
        } else {
          failCount += 1;
        }
      } catch (err: unknown) {
        failCount += 1;
        this.logger.error(
          `自动生成任务失败，taskId=${task.id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }

    this.logger.log(
      `每日自动概念生成完成：成功 ${successCount}，跳过 ${skipCount}，失败 ${failCount}`,
    );
  }

  private mapRunRow(
    row: (typeof autoGenerationRuns)['$inferSelect'],
  ): AutoGenerationRun {
    const detailsRaw = row.readinessDetails;
    let readinessDetails: AutoGenReadinessDetails | null = null;
    if (detailsRaw && typeof detailsRaw === 'object') {
      readinessDetails = detailsRaw as unknown as AutoGenReadinessDetails;
    }

    return {
      id: row.id,
      monthlyTaskId: row.monthlyTaskId,
      runType: row.runType as 'auto_concepts',
      status: row.status as AutoGenRunStatus,
      triggeredBy: row.triggeredBy as 'scheduler' | 'manual',
      readinessPassed: row.readinessPassed ?? false,
      readinessDetails,
      targetConceptCount: row.targetConceptCount ?? 0,
      actualConceptCount: row.actualConceptCount ?? 0,
      itemCountUsed: row.itemCountUsed ?? 0,
      errorType: row.errorType ?? null,
      errorMessage: row.errorMessage ?? null,
      retryCount: row.retryCount ?? 0,
      nextRetryAt: row.nextRetryAt ? row.nextRetryAt.toISOString() : null,
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      completedAt: row.completedAt ? row.completedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
