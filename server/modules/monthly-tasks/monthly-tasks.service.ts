import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { monthlyTasks, conceptCards, deepResearchReports, autoGenerationRuns } from '../../database/schema';
import { eq, desc, count, and, inArray, isNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type {
  MonthlyTask,
  MonthlyTaskStatus,
  MonthlyTaskListResponse,
  CreateMonthlyTaskRequest,
  UpdateMonthlyTaskRequest,
  ReportSnapshot,
  ReportPriorityOpportunity,
  ReportTopRisk,
  ReportValidationConclusion,
  ReportDecisionNeeded,
  ReportExportResponse,
} from '@shared/api.interface';
import { MONTHLY_TASK_STATUSES, SCREENING_RESULT_LABELS } from '@shared/api.interface';
import type { MonthlyTaskListQueryDto } from './dto/monthly-task-list-query.dto';

@Injectable()
export class MonthlyTasksService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  private toMonthlyTask(row: typeof monthlyTasks.$inferSelect): MonthlyTask {
    return {
      id: row.id,
      monthLabel: row.monthLabel,
      taskName: row.taskName,
      growthProblem: row.growthProblem,
      targetAudience: row.targetAudience,
      scenarios: row.scenarios,
      timeWindow: row.timeWindow,
      priorityCategories: row.priorityCategories,
      priorityChannels: row.priorityChannels,
      priceRange: row.priceRange,
      availableResources: row.availableResources,
      investmentLimit: row.investmentLimit,
      businessRedLines: row.businessRedLines,
      explorationType: row.explorationType as MonthlyTask['explorationType'],
      targetConceptCount: row.targetConceptCount,
      targetDeepResearchCount: row.targetDeepResearchCount,
      specialTopic: row.specialTopic ?? undefined,
      status: row.status as MonthlyTask['status'],
      reportSummary: row.reportSummary,
      reportSnapshot: (row.reportSnapshot as ReportSnapshot | null) ?? null,
      reportFinalizedAt: row.reportFinalizedAt
        ? row.reportFinalizedAt.toISOString()
        : null,
      reportFinalizedBy: row.reportFinalizedBy ?? null,
      archivedAt: this.extractArchivedAt(row.reportSnapshot),
      archivedBy: this.extractArchivedBy(row.reportSnapshot),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private extractArchivedAt(snapshot: unknown): string | null {
    if (!snapshot || typeof snapshot !== 'object') return null;
    const obj = snapshot as Record<string, unknown>;
    const archived = obj._archived;
    if (!archived || typeof archived !== 'object') return null;
    const at = (archived as Record<string, unknown>).at;
    return typeof at === 'string' && at ? at : null;
  }

  private extractArchivedBy(snapshot: unknown): string | null {
    if (!snapshot || typeof snapshot !== 'object') return null;
    const obj = snapshot as Record<string, unknown>;
    const archived = obj._archived;
    if (!archived || typeof archived !== 'object') return null;
    const by = (archived as Record<string, unknown>).by;
    return typeof by === 'string' && by ? by : null;
  }

  async findAll(query: MonthlyTaskListQueryDto): Promise<MonthlyTaskListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 10;
    const offset: number = (page - 1) * pageSize;

    const conditions: SQL[] = [];
    if (query.status) {
      conditions.push(eq(monthlyTasks.status, query.status));
    }
    if (!query.includeArchived) {
      conditions.push(
        sql`${monthlyTasks.reportSnapshot}->'_archived'->>'at' IS NULL`,
      );
    }

    const whereClause = conditions.length > 0 ? and(...(conditions as any)) : undefined;

    const baseSelect = whereClause
      ? this.db.select().from(monthlyTasks).where(whereClause)
      : this.db.select().from(monthlyTasks);

    const rows: typeof monthlyTasks.$inferSelect[] = await baseSelect
      .orderBy(desc(monthlyTasks.createdAt))
      .limit(pageSize)
      .offset(offset);

    const items: MonthlyTask[] = rows.map(
      (row: typeof monthlyTasks.$inferSelect): MonthlyTask => this.toMonthlyTask(row),
    );

    const totalResult: { count: number }[] = whereClause
      ? await this.db.select({ count: count() }).from(monthlyTasks).where(whereClause)
      : await this.db.select({ count: count() }).from(monthlyTasks);
    const total: number = totalResult[0]?.count ?? 0;

    return { items, total, page, pageSize };
  }

  async findOne(id: string): Promise<MonthlyTask> {
    const rows: typeof monthlyTasks.$inferSelect[] = await this.db
      .select()
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, id));

    if (rows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    return this.toMonthlyTask(rows[0]);
  }

  async create(dto: CreateMonthlyTaskRequest, db=this.db, generating=false): Promise<MonthlyTask> {
    const inserted: typeof monthlyTasks.$inferSelect[] = await db
      .insert(monthlyTasks)
      .values({
        status:generating?'generating_concepts':'draft',
        monthLabel: dto.monthLabel,
        taskName: dto.taskName ?? '',
        growthProblem: dto.growthProblem,
        targetAudience: dto.targetAudience,
        scenarios: dto.scenarios,
        timeWindow: dto.timeWindow,
        priorityCategories: dto.priorityCategories,
        priorityChannels: dto.priorityChannels,
        priceRange: dto.priceRange,
        availableResources: dto.availableResources,
        investmentLimit: dto.investmentLimit,
        businessRedLines: dto.businessRedLines,
        explorationType: dto.explorationType,
        targetConceptCount: dto.targetConceptCount,
        targetDeepResearchCount: dto.targetDeepResearchCount,
        specialTopic: dto.specialTopic ?? null,
        reportSummary: '',
      })
      .returning();

    return this.toMonthlyTask(inserted[0]);
  }

  async update(id: string, dto: UpdateMonthlyTaskRequest): Promise<MonthlyTask> {
    const patch: Partial<typeof monthlyTasks.$inferInsert> = {};

    if (dto.monthLabel !== undefined) patch.monthLabel = dto.monthLabel;
    if (dto.taskName !== undefined) patch.taskName = dto.taskName;
    if (dto.growthProblem !== undefined) patch.growthProblem = dto.growthProblem;
    if (dto.targetAudience !== undefined) patch.targetAudience = dto.targetAudience;
    if (dto.scenarios !== undefined) patch.scenarios = dto.scenarios;
    if (dto.timeWindow !== undefined) patch.timeWindow = dto.timeWindow;
    if (dto.priorityCategories !== undefined) patch.priorityCategories = dto.priorityCategories;
    if (dto.priorityChannels !== undefined) patch.priorityChannels = dto.priorityChannels;
    if (dto.priceRange !== undefined) patch.priceRange = dto.priceRange;
    if (dto.availableResources !== undefined) patch.availableResources = dto.availableResources;
    if (dto.investmentLimit !== undefined) patch.investmentLimit = dto.investmentLimit;
    if (dto.businessRedLines !== undefined) patch.businessRedLines = dto.businessRedLines;
    if (dto.explorationType !== undefined) patch.explorationType = dto.explorationType;
    if (dto.targetConceptCount !== undefined) patch.targetConceptCount = dto.targetConceptCount;
    if (dto.targetDeepResearchCount !== undefined)
      patch.targetDeepResearchCount = dto.targetDeepResearchCount;
    if (dto.specialTopic !== undefined) patch.specialTopic = dto.specialTopic ?? null;
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.reportSummary !== undefined) patch.reportSummary = dto.reportSummary;

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('未提供可更新字段');
    }

    patch.updatedAt = new Date();

    const updated: typeof monthlyTasks.$inferSelect[] = await this.db
      .update(monthlyTasks)
      .set(patch)
      .where(and(eq(monthlyTasks.id, id), dto.targetConceptCount !== undefined ? eq(monthlyTasks.targetConceptCount, dto.targetConceptCount) : undefined))
      .returning();

    if (updated.length === 0) {
      const existing = await this.db.select({ id: monthlyTasks.id }).from(monthlyTasks).where(eq(monthlyTasks.id, id));
      if (existing.length) throw new ConflictException('概念卡数量不能直接修改，请通过任务详情保存并生成新增概念卡。');
      throw new NotFoundException('月度任务不存在');
    }

    return this.toMonthlyTask(updated[0]);
  }

  async remove(id: string): Promise<{ id: string }> {
    return this.db.transaction(async tx => {
      const [generation]=await tx.execute(sql`select pg_try_advisory_xact_lock(hashtextextended(${id},7183)) as acquired`);
      if(!generation.acquired)throw new ConflictException('任务正在生成研究底稿或概念卡');
      // Lock the parent while checking dependencies so a concurrent generation
      // cannot create a child between the check and the delete.
      const [task] = await tx.select({ id: monthlyTasks.id, status: monthlyTasks.status })
        .from(monthlyTasks).where(eq(monthlyTasks.id, id)).for('update');
      if (!task) throw new NotFoundException('月度任务不存在');
      const [running] = await tx.select({ id: autoGenerationRuns.id }).from(autoGenerationRuns).where(and(
        eq(autoGenerationRuns.monthlyTaskId, id), inArray(autoGenerationRuns.status, ['pending', 'running', 'processing']),
      )).limit(1);
      if (task.status === 'generating_concepts' || running) {
        throw new ConflictException('该任务正在等待或生成概念，请完成后再处理。');
      }
      const [concept] = await tx.select({ id: conceptCards.id }).from(conceptCards)
        .where(and(eq(conceptCards.monthlyTaskId, id), sql`(
          ${conceptCards.deletedAt} is null
          or exists (select 1 from decision_records where concept_id = ${conceptCards.id})
          or exists (select 1 from deep_research_reports where concept_id = ${conceptCards.id})
          or exists (select 1 from validation_tasks where concept_id = ${conceptCards.id})
          or exists (select 1 from concept_research_events where concept_id = ${conceptCards.id})
        )`)).limit(1);
      if (concept) throw new ConflictException('该任务已关联概念，请先处理关联概念后再删除，以保留概念和深研资料。');
      const [deleted] = await tx.delete(monthlyTasks).where(eq(monthlyTasks.id, id)).returning({ id: monthlyTasks.id });
      return { id: deleted.id };
    });
  }

  async archive(id: string, userId: string): Promise<MonthlyTask> {
    const now = new Date();

    const currentRows = await this.db
      .select({ reportSnapshot: monthlyTasks.reportSnapshot })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, id));

    if (currentRows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    const currentSnapshot = (currentRows[0].reportSnapshot ?? {}) as Record<string, unknown>;
    const newSnapshot = {
      ...currentSnapshot,
      _archived: { at: now.toISOString(), by: userId },
    };

    const updated: typeof monthlyTasks.$inferSelect[] = await this.db
      .update(monthlyTasks)
      .set({
        reportSnapshot: newSnapshot as typeof monthlyTasks.$inferInsert.reportSnapshot,
        updatedAt: now,
      })
      .where(eq(monthlyTasks.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    return this.toMonthlyTask(updated[0]);
  }

  async restore(id: string, userId: string): Promise<MonthlyTask> {
    const now = new Date();

    const currentRows = await this.db
      .select({ reportSnapshot: monthlyTasks.reportSnapshot })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, id));

    if (currentRows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    const currentSnapshot = (currentRows[0].reportSnapshot ?? {}) as Record<string, unknown>;
    const { _archived, ...restSnapshot } = currentSnapshot;
    void _archived;

    const updated: typeof monthlyTasks.$inferSelect[] = await this.db
      .update(monthlyTasks)
      .set({
        reportSnapshot: Object.keys(restSnapshot).length > 0
          ? (restSnapshot as typeof monthlyTasks.$inferInsert.reportSnapshot)
          : null,
        updatedAt: now,
      })
      .where(eq(monthlyTasks.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    return this.toMonthlyTask(updated[0]);
  }

  async tryAdvanceStatus(
    taskId: string,
    targetStatus: MonthlyTaskStatus,
  ): Promise<void> {
    const currentRows = await this.db
      .select({ status: monthlyTasks.status })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, taskId));

    if (currentRows.length === 0) return;

    const currentIdx = MONTHLY_TASK_STATUSES.indexOf(
      currentRows[0].status as MonthlyTaskStatus,
    );
    const targetIdx = MONTHLY_TASK_STATUSES.indexOf(targetStatus);

    if (currentIdx < 0 || targetIdx < 0) return;
    if (targetIdx <= currentIdx) return;

    await this.db
      .update(monthlyTasks)
      .set({ status: targetStatus, updatedAt: new Date() })
      .where(eq(monthlyTasks.id, taskId));
  }

  private async buildReportSnapshot(taskId: string): Promise<ReportSnapshot> {
    const taskRows = await this.db
      .select({ monthLabel: monthlyTasks.monthLabel })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, taskId));

    if (taskRows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    const month = taskRows[0].monthLabel;

    const allConcepts = await this.db
      .select({
        id: conceptCards.id,
        name: conceptCards.name,
        oneLiner: conceptCards.oneLiner,
        screeningResult: conceptCards.screeningResult,
        dimInitialScreening: conceptCards.dimInitialScreening,
        dimEvidenceItems: conceptCards.dimEvidenceItems,
      })
      .from(conceptCards)
      .where(and(
        eq(conceptCards.monthlyTaskId, taskId),
        eq(conceptCards.isDemo, false),
        isNull(conceptCards.deletedAt),
      ));

    const total = allConcepts.length;
    let deepResearch = 0;
    let moreEvidence = 0;
    let hold = 0;
    for (const c of allConcepts) {
      if (c.screeningResult === 'deep_research') deepResearch += 1;
      else if (c.screeningResult === 'more_evidence') moreEvidence += 1;
      else if (c.screeningResult === 'hold') hold += 1;
    }

    const priorityOpportunities: ReportPriorityOpportunity[] = allConcepts
      .filter((c) => c.screeningResult === 'deep_research')
      .map((c) => {
        const screening = c.dimInitialScreening as Record<string, unknown> | null;
        return {
          id: c.id,
          name: c.name,
          oneLiner: c.oneLiner,
          reason: (screening?.attractivenessReason as string) || '',
        };
      });

    let sufficient = 0;
    let partial = 0;
    let low = 0;
    for (const c of allConcepts) {
      const screening = c.dimInitialScreening as Record<string, unknown> | null;
      const ev = screening?.evidenceStatus as string | undefined;
      if (ev === 'sufficient') sufficient += 1;
      else if (ev === 'partial') partial += 1;
      else low += 1;
    }

    const deepResearchIds = allConcepts
      .filter((c) => c.screeningResult === 'deep_research')
      .map((c) => c.id);

    const topRisks: ReportTopRisk[] = [];
    const validationConclusions: ReportValidationConclusion[] = [];

    if (deepResearchIds.length > 0) {
      const reports = await this.db
        .select({
          id: deepResearchReports.id,
          conceptId: deepResearchReports.conceptId,
          conclusion: deepResearchReports.conclusion,
          conclusionReason: deepResearchReports.conclusionReason,
          nextDecisionEvidence: deepResearchReports.nextDecisionEvidence,
          barriers: deepResearchReports.barriers,
          barriersPending: deepResearchReports.barriersPending,
          isFinalized: deepResearchReports.isFinalized,
        })
        .from(deepResearchReports)
        .innerJoin(
          conceptCards,
          eq(deepResearchReports.conceptId, conceptCards.id),
        )
        .where(and(
          eq(conceptCards.monthlyTaskId, taskId),
          eq(conceptCards.isDemo, false),
          isNull(conceptCards.deletedAt),
        ));

      const conceptMap = new Map<string, (typeof allConcepts)[number]>();
      for (const c of allConcepts) {
        conceptMap.set(c.id, c);
      }

      for (const r of reports) {
        if (!r.isFinalized) continue;
        const concept = conceptMap.get(r.conceptId);
        const name = concept?.name ?? '未知概念';

        validationConclusions.push({
          id: r.id,
          name,
          conclusion: r.conclusionReason || r.conclusion,
          nextStep: r.nextDecisionEvidence || '',
        });

        const barriersText = r.barriersPending?.trim();
        if (barriersText && barriersText.length > 0) {
          topRisks.push({
            id: r.id,
            name,
            risk: barriersText.slice(0, 200),
            level: r.conclusion === 'suspend' ? 'high' : r.conclusion === 'more_evidence' ? 'medium' : 'low',
          });
        }
      }
    }

    const [registry] = await this.db.execute(sql`SELECT to_regclass('wukan_revisions') IS NOT NULL AS ready`);
    const researchProjects = registry?.ready ? await this.db.execute(sql`SELECT DISTINCT ON (project_id)
      project_id AS "projectId", id AS "revisionId", revision_number AS "version", payload #>> '{project,title}' AS title
      FROM wukan_revisions WHERE finalized_at IS NOT NULL AND payload #> '{project,monthly_task_ids}' ? ${taskId}
      ORDER BY project_id,revision_number DESC`) as unknown as NonNullable<ReportSnapshot['researchProjects']> : [];

    const decisionsNeeded: ReportDecisionNeeded[] = allConcepts
      .filter((c) => !c.screeningResult)
      .map((c, idx) => ({
        id: `screening-${idx}`,
        title: `初筛待决策：${c.name}`,
        description: c.oneLiner,
        impact: '未完成初筛会影响深研排期和月度结论',
      }));

    return {
      month,
      conceptSummary: { total, deepResearch, moreEvidence, hold },
      priorityOpportunities,
      ...(researchProjects.length ? {researchProjects} : {}),
      evidenceSufficiency: { sufficient, partial, low },
      topRisks,
      validationConclusions,
      decisionsNeeded,
    };
  }

  async finalizeReport(taskId: string, userId: string): Promise<MonthlyTask> {
    const taskRows = await this.db
      .select({
        id: monthlyTasks.id,
        status: monthlyTasks.status,
        reportFinalizedAt: monthlyTasks.reportFinalizedAt,
      })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, taskId));

    if (taskRows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    if (taskRows[0].reportFinalizedAt) {
      throw new ConflictException('月报已定稿，不可重复定稿');
    }

    const snapshot = await this.buildReportSnapshot(taskId);
    const now = new Date();

    const updated = await this.db
      .update(monthlyTasks)
      .set({
        reportSnapshot: snapshot as unknown as typeof monthlyTasks.$inferInsert.reportSnapshot,
        reportFinalizedAt: now,
        reportFinalizedBy: userId,
        status: 'reported',
        updatedAt: now,
      })
      .where(eq(monthlyTasks.id, taskId))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    return this.toMonthlyTask(updated[0]);
  }

  async getReportSnapshot(taskId: string): Promise<ReportSnapshot | null> {
    const rows = await this.db
      .select({ reportSnapshot: monthlyTasks.reportSnapshot })
      .from(monthlyTasks)
      .where(eq(monthlyTasks.id, taskId));

    if (rows.length === 0) {
      throw new NotFoundException('月度任务不存在');
    }

    const snapshot = rows[0].reportSnapshot as ReportSnapshot | null;
    return snapshot ?? null;
  }

  async exportReport(taskId: string): Promise<ReportExportResponse> {
    const snapshot = await this.getReportSnapshot(taskId);
    if (!snapshot) {
      throw new BadRequestException('月度汇报尚未生成');
    }

    const lines: string[] = [];
    lines.push(`# ${snapshot.month} 新品月度汇报`);
    lines.push('');

    lines.push('## 一、概念概览');
    lines.push('');
    lines.push(`- 总概念数：${snapshot.conceptSummary.total}`);
    lines.push(`- ${SCREENING_RESULT_LABELS.deep_research}：${snapshot.conceptSummary.deepResearch}`);
    lines.push(`- 补证候选：${snapshot.conceptSummary.moreEvidence}`);
    lines.push(`- 暂不推进：${snapshot.conceptSummary.hold}`);
    lines.push('');

    lines.push('## 二、优先机会');
    lines.push('');
    if (snapshot.priorityOpportunities.length === 0) {
      lines.push(`暂无${SCREENING_RESULT_LABELS.deep_research}的概念。`);
    } else {
      snapshot.priorityOpportunities.forEach((op, i) => {
        lines.push(`### ${i + 1}. ${op.name}`);
        lines.push('');
        lines.push(`一句话：${op.oneLiner}`);
        lines.push('');
        lines.push(`推荐理由：${op.reason || '—'}`);
        lines.push('');
      });
    }

    lines.push('## 三、证据充分度分布');
    lines.push('');
    lines.push(`- 充分：${snapshot.evidenceSufficiency.sufficient}`);
    lines.push(`- 部分：${snapshot.evidenceSufficiency.partial}`);
    lines.push(`- 不足：${snapshot.evidenceSufficiency.low}`);
    lines.push('');

    lines.push('## 四、主要风险');
    lines.push('');
    if (snapshot.topRisks.length === 0) {
      lines.push('暂无已识别的关键风险。');
    } else {
      snapshot.topRisks.forEach((r) => {
        lines.push(`- **${r.name}**（${r.level}）：${r.risk}`);
      });
    }
    lines.push('');

    lines.push('## 五、验证结论');
    lines.push('');
    if (snapshot.validationConclusions.length === 0) {
      lines.push('暂无已完成的深研验证结论。');
    } else {
      snapshot.validationConclusions.forEach((v) => {
        lines.push(`### ${v.name}`);
        lines.push('');
        lines.push(`结论：${v.conclusion || '—'}`);
        lines.push('');
        lines.push(`下一步：${v.nextStep || '—'}`);
        lines.push('');
      });
    }

    lines.push('## 六、待决策事项');
    lines.push('');
    if (snapshot.decisionsNeeded.length === 0) {
      lines.push('所有概念均已完成初筛决策。');
    } else {
      snapshot.decisionsNeeded.forEach((d) => {
        lines.push(`- **${d.title}**：${d.description}（影响：${d.impact}）`);
      });
    }
    lines.push('');

    if (snapshot.researchProjects?.length) {
      lines.push('## 七、五看研究版本', '');
      for (const project of snapshot.researchProjects)
        lines.push('- [' + project.title.replace(/[\\[\\]]/g, '') + ' V' + project.version + '](/research-projects/' + project.projectId + '?revision=' + project.revisionId + ')');
      lines.push('');
    }
    const filename = `${snapshot.month}_新品月度汇报.md`;
    const content = lines.join('\n');

    return { content, filename };
  }
}
