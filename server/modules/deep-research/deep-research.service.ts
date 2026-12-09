import { Injectable, Inject, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { deepResearchReports, conceptCards, opportunityItems, decisionRecords } from '../../database/schema';
import { eq, desc, sql, inArray, count, and, isNull, asc, gt } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type {
  DeepResearchReport,
  DeepResearchModule,
  DeepResearchConclusion,
  EvidenceLevel,
  ReferencedOpportunityItem,
  ConceptSnapshot,
  EvidenceSnapshot,
  EvidenceSnapshotItem,
  AttractivenessScore,
  EvidenceStatus,
  BenchmarkStructured,
  NonChannelCosts,
  BarriersStructured,
  ScreeningResponse,
  DeepResearchReportV2,
  AutoSection,
  ManualSection,
  WukansandingHome,
  WukansandingMacro,
  WukansandingCompetition,
  WukansandingProduct,
  WukansandingConsumer,
  WukansandingOpportunity,
  WukansandingReport,
  DeepResearchListResponse,
  DeepResearchListItem,
} from '@shared/api.interface';
import { MonthlyTasksService } from '../monthly-tasks/monthly-tasks.service';
import type { CreateDeepResearchDto } from './dto/create-deep-research.dto';
import type { UpdateDeepResearchDto } from './dto/update-deep-research.dto';
import type { CreateWukansandingDto } from './dto/create-wukansanding.dto';
import type { UpdateWukansandingDto } from './dto/update-wukansanding.dto';
import type { DeepResearchListQueryDto } from './dto/deep-research-list.dto';

interface DeepResearchVersionItem {
  id: string;
  version: number;
  status: string;
  conclusion: string;
  createdAt: string;
}

interface DeepResearchListRow {
  conceptId: string;
  conceptName: string;
  oneLiner: string;
  category: string;
  screeningResult: string | null;
  screenedBy: string | null;
  screenedAt: Date | null;
  reportId: string | null;
  reportVersion: number | null;
  reportStatus: string | null;
  framework: string | null;
  conclusion: string | null;
  conclusionReason: string | null;
  isFinalized: boolean | null;
  finalizedAt: Date | null;
  finalizedBy: string | null;
  evidenceCount: number | null;
  reportUpdatedAt: Date | null;
  conceptUpdatedAt: Date;
}

@Injectable()
export class DeepResearchService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly monthlyTasksService: MonthlyTasksService,
  ) {}

  private mapModule(
    content: string,
    evidenceLevel: string,
    pending: string,
  ): DeepResearchModule {
    return {
      content,
      evidenceLevel: evidenceLevel as EvidenceLevel,
      pendingItems: pending,
    };
  }

  private mapNineModuleRow(
    row: typeof deepResearchReports.$inferSelect,
  ): DeepResearchReport {
    return {
      id: row.id,
      conceptId: row.conceptId,
      version: row.version,
      consumerValidation: this.mapModule(
        row.consumerValidation,
        row.consumerEvidenceLevel,
        row.consumerPending,
      ),
      benchmarksAndCompetitors: this.mapModule(
        row.benchmarksAndCompetitors,
        row.benchmarkEvidenceLevel,
        row.benchmarkPending,
      ),
      productAndProcess: this.mapModule(
        row.productAndProcess,
        row.productEvidenceLevel,
        row.productPending,
      ),
      supplyAndCapability: this.mapModule(
        row.supplyAndCapability,
        row.supplyEvidenceLevel,
        row.supplyPending,
      ),
      channelFeasibility: this.mapModule(
        row.channelFeasibility,
        row.channelEvidenceLevel,
        row.channelPending,
      ),
      unitEconomics: this.mapModule(
        row.unitEconomics,
        row.economicsEvidenceLevel,
        row.economicsPending,
      ),
      incrementalValue: this.mapModule(
        row.incrementalValue,
        row.incrementalEvidenceLevel,
        row.incrementalPending,
      ),
      barriers: this.mapModule(
        row.barriers,
        row.barriersEvidenceLevel,
        row.barriersPending,
      ),
      validationAndStop: this.mapModule(
        row.validationAndStop,
        row.validationEvidenceLevel,
        row.validationPending,
      ),
      conclusion: row.conclusion as DeepResearchConclusion,
      conclusionReason: row.conclusionReason,
      requiredResources: row.requiredResources,
      nextDecisionEvidence: row.nextDecisionEvidence,
      status: row.status,
      referencedItems:
        (row.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
      evidenceReviewedAt: row.evidenceReviewedAt
        ? row.evidenceReviewedAt.toISOString()
        : null,
      isFinalized: row.isFinalized,
      finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
      finalizedBy: row.finalizedBy ?? null,
      conceptSnapshot: (row.conceptSnapshot as ConceptSnapshot | null) ?? null,
      evidenceSnapshot: (row.evidenceSnapshot as EvidenceSnapshot | null) ?? null,
      benchmarkStructured:
        (row.benchmarkStructured as BenchmarkStructured | null) ?? null,
      nonChannelCosts:
        (row.nonChannelCosts as NonChannelCosts | null) ?? null,
      barriersStructured:
        (row.barriersStructured as BarriersStructured | null) ?? null,
      screeningResponse: (row.screeningResponse as ScreeningResponse | null) ?? null,
      archivedAt: this.extractArchivedAt(row.benchmarkStructured),
      archivedBy: this.extractArchivedBy(row.benchmarkStructured),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isDemo: row.isDemo,
    };
  }

  private buildAutoSectionEmpty(): AutoSection {
    return {
      type: 'auto',
      content: '',
      sources: [],
      evidenceBoundary: { supports: '', cannotClaim: '' },
    };
  }

  private buildManualSectionEmpty(): ManualSection {
    return {
      type: 'manual',
      manualText: '',
      attachments: [],
      fillStatus: 'pending',
      sourceLabel: '内部提供',
    };
  }

  private safeAuto(value: unknown): AutoSection {
    const v = value as AutoSection | null;
    return v && typeof v === 'object' && v.type === 'auto'
      ? v
      : this.buildAutoSectionEmpty();
  }

  private safeManual(value: unknown): ManualSection {
    const v = value as ManualSection | null;
    return v && typeof v === 'object' && v.type === 'manual'
      ? v
      : this.buildManualSectionEmpty();
  }

  private mapWukansandingRow(
    row: typeof deepResearchReports.$inferSelect,
  ): WukansandingReport {
    const home: WukansandingHome = {
      topic: this.safeAuto(row.topic),
      currentStatus: this.safeAuto(row.currentStatus),
      targets: this.safeManual(row.targets),
    };
    const macroIndustry: WukansandingMacro = {
      policyRegulation: this.safeAuto(row.policyRegulation),
      socialMediaVolume: this.safeManual(row.socialMediaVolume),
      scaleStatus: this.safeManual(row.scaleStatus),
      categorySize: this.safeManual(row.categorySize),
    };
    const competition: WukansandingCompetition = {
      competition: this.safeAuto(row.competition),
      brandShare: this.safeManual(row.brandShare),
    };
    const product: WukansandingProduct = {
      productBenchmark: this.safeAuto(row.productBenchmark),
      benchmarkPerformance: this.safeManual(row.benchmarkPerformance),
    };
    const consumer: WukansandingConsumer = {
      consumerInsight: this.safeAuto(row.consumerInsight),
      consumerProfile: this.safeManual(row.consumerProfile),
      surveyData: this.safeManual(row.surveyData),
    };
    const opportunity: WukansandingOpportunity = {
      opportunityDefinition: this.safeAuto(row.opportunityDefinition),
      newProductDefinition: this.safeManual(row.newProductDefinition),
    };

    return {
      id: row.id,
      conceptId: row.conceptId,
      version: row.version,
      framework: 'wukansanding',
      status: (row.status as 'draft' | 'completed') ?? 'draft',
      isFinalized: row.isFinalized,
      finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
      finalizedBy: row.finalizedBy ?? null,
      conclusion: row.conclusion as DeepResearchConclusion,
      conclusionReason: row.conclusionReason,
      requiredResources: row.requiredResources,
      nextDecisionEvidence: row.nextDecisionEvidence,
      home,
      macroIndustry,
      competition,
      product,
      consumer,
      opportunity,
      referencedItems:
        (row.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
      conceptSnapshot: (row.conceptSnapshot as ConceptSnapshot | null) ?? null,
      evidenceSnapshot: (row.evidenceSnapshot as EvidenceSnapshot | null) ?? null,
      screeningResponse: (row.screeningResponse as ScreeningResponse | null) ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isDemo: row.isDemo,
    };
  }

  private mapReportRow(
    row: typeof deepResearchReports.$inferSelect,
  ): DeepResearchReportV2 {
    if (row.framework === 'wukansanding') {
      return this.mapWukansandingRow(row);
    }
    return this.mapNineModuleRow(row);
  }

  private extractArchivedAt(benchmarkStructured: unknown): string | null {
    const bs = (benchmarkStructured ?? null) as { _archived?: { at?: string } } | null;
    return bs?._archived?.at ?? null;
  }

  private extractArchivedBy(benchmarkStructured: unknown): string | null {
    const bs = (benchmarkStructured ?? null) as { _archived?: { by?: string } } | null;
    return bs?._archived?.by ?? null;
  }

  async findByConceptId(conceptId: string): Promise<DeepResearchReportV2 | null> {
    const rows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.conceptId, conceptId),
          isNull(deepResearchReports.deletedAt),
        ),
      )
      .orderBy(desc(deepResearchReports.version))
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    return this.mapReportRow(rows[0]);
  }

  async findOne(id: string): Promise<DeepResearchReportV2> {
    const rows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.id, id),
          isNull(deepResearchReports.deletedAt),
        ),
      );

    if (rows.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    return this.mapReportRow(rows[0]);
  }

  async listByConcept(conceptId: string): Promise<DeepResearchVersionItem[]> {
    const rows = await this.db
      .select({
        id: deepResearchReports.id,
        version: deepResearchReports.version,
        status: deepResearchReports.status,
        conclusion: deepResearchReports.conclusion,
        createdAt: deepResearchReports.createdAt,
      })
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.conceptId, conceptId),
          isNull(deepResearchReports.deletedAt),
        ),
      )
      .orderBy(desc(deepResearchReports.version));

    return rows.map((row) => ({
      id: row.id,
      version: row.version,
      status: row.status,
      conclusion: row.conclusion,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async list(query: DeepResearchListQueryDto): Promise<DeepResearchListResponse> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const sortBy = query.sortBy ?? 'updatedAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const latestReport = this.db
      .select({
        conceptId: deepResearchReports.conceptId,
        reportId: deepResearchReports.id,
        reportVersion: deepResearchReports.version,
        reportStatus: deepResearchReports.status,
        framework: deepResearchReports.framework,
        conclusion: deepResearchReports.conclusion,
        conclusionReason: deepResearchReports.conclusionReason,
        isFinalized: deepResearchReports.isFinalized,
        finalizedAt: deepResearchReports.finalizedAt,
        finalizedBy: deepResearchReports.finalizedBy,
        reportUpdatedAt: deepResearchReports.updatedAt,
        evidenceCount: sql<number>`jsonb_array_length(${deepResearchReports.referencedItems})`.as('evidence_count'),
        rn: sql<number>`row_number() over (partition by ${deepResearchReports.conceptId} order by ${deepResearchReports.version} desc)`.as('rn'),
      })
      .from(deepResearchReports)
      .where(isNull(deepResearchReports.deletedAt))
      .as('latest_report');

    const baseConditions = [
      isNull(conceptCards.deletedAt),
      eq(conceptCards.screeningResult, 'deep_research'),
    ];

    const filters: SQL[] = [];
    if (query.conclusion === 'pending_generate') {
      filters.push(isNull((latestReport as any).reportId));
    } else if (query.conclusion) {
      filters.push(eq((latestReport as any).conclusion, query.conclusion));
    }
    if (query.framework === 'none') {
      filters.push(isNull((latestReport as any).framework));
    } else if (query.framework) {
      filters.push(eq((latestReport as any).framework, query.framework));
    }
    if (query.finalized !== undefined) {
      filters.push(query.finalized
        ? eq((latestReport as any).isFinalized, true)
        : eq((latestReport as any).isFinalized, false),
      );
    }
    if (query.category) {
      filters.push(eq(conceptCards.category, query.category));
    }

    const allConditions = [...baseConditions, ...filters];
    const whereClause = allConditions.length > 0 ? and(...(allConditions as any)) : undefined;

    const baseQuery = this.db
      .select({
        conceptId: conceptCards.id,
        conceptName: conceptCards.name,
        oneLiner: conceptCards.oneLiner,
        category: conceptCards.category,
        screeningResult: conceptCards.screeningResult,
        screenedBy: conceptCards.screenedBy,
        screenedAt: conceptCards.screenedAt,
        conceptUpdatedAt: conceptCards.updatedAt,
        reportId: (latestReport as any).reportId,
        reportVersion: (latestReport as any).reportVersion,
        reportStatus: (latestReport as any).reportStatus,
        framework: (latestReport as any).framework,
        conclusion: (latestReport as any).conclusion,
        conclusionReason: (latestReport as any).conclusionReason,
        isFinalized: (latestReport as any).isFinalized,
        finalizedAt: (latestReport as any).finalizedAt,
        finalizedBy: (latestReport as any).finalizedBy,
        evidenceCount: (latestReport as any).evidenceCount,
        reportUpdatedAt: (latestReport as any).reportUpdatedAt,
      })
      .from(conceptCards)
      .leftJoin(latestReport, and(
        eq((latestReport as any).conceptId, conceptCards.id),
        eq((latestReport as any).rn, 1),
      ))
      .where(whereClause);

    const sortColumn = sortBy === 'screenedAt'
      ? conceptCards.screenedAt
      : (latestReport as any).reportUpdatedAt;
    const orderFn = sortOrder === 'asc' ? asc : desc;

    const rows = await baseQuery
      .orderBy(orderFn(sortColumn))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    const countResult = await this.db
      .select({ count: count() })
      .from(conceptCards)
      .leftJoin(latestReport, and(
        eq((latestReport as any).conceptId, conceptCards.id),
        eq((latestReport as any).rn, 1),
      ))
      .where(whereClause);

    const total = Number(countResult[0]?.count ?? 0);

    const typedRows = rows as unknown as DeepResearchListRow[];
    const items: DeepResearchListItem[] = typedRows.map((row) => ({
      conceptId: row.conceptId,
      conceptName: row.conceptName,
      oneLiner: row.oneLiner,
      category: row.category,
      screeningResult: row.screeningResult as 'deep_research' | null,
      screenedBy: row.screenedBy,
      screenedAt: row.screenedAt ? row.screenedAt.toISOString() : null,
      reportId: row.reportId,
      reportVersion: row.reportVersion,
      reportStatus: row.reportId
        ? (row.reportStatus as 'draft' | 'completed')
        : 'pending_generate',
      framework: row.framework as 'nine_module' | 'wukansanding' | null,
      conclusion: row.conclusion as DeepResearchConclusion | null,
      conclusionReason: row.conclusionReason,
      isFinalized: row.isFinalized ?? false,
      finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
      finalizedBy: row.finalizedBy ?? null,
      evidenceCount: row.evidenceCount ?? 0,
      reportUpdatedAt: row.reportUpdatedAt
        ? row.reportUpdatedAt.toISOString()
        : null,
      conceptUpdatedAt: row.conceptUpdatedAt.toISOString(),
    }));

    const stats = await this.getStats();

    return { items, total, stats };
  }

  private async getStats(): Promise<DeepResearchListResponse['stats']> {
    const statsLatest = this.db
      .select({
        conceptId: deepResearchReports.conceptId,
        status: deepResearchReports.status,
        conclusion: deepResearchReports.conclusion,
        isFinalized: deepResearchReports.isFinalized,
        rn: sql<number>`row_number() over (partition by ${deepResearchReports.conceptId} order by ${deepResearchReports.version} desc)`.as('rn'),
      })
      .from(deepResearchReports)
      .where(isNull(deepResearchReports.deletedAt))
      .as('stats_latest_report');

    const rows = await this.db
      .select({
        conceptId: conceptCards.id,
        reportStatus: (statsLatest as any).status,
        conclusion: (statsLatest as any).conclusion,
        isFinalized: (statsLatest as any).isFinalized,
      })
      .from(conceptCards)
      .leftJoin(statsLatest, and(
        eq((statsLatest as any).conceptId, conceptCards.id),
        eq((statsLatest as any).rn, 1),
      ))
      .where(
        and(
          isNull(conceptCards.deletedAt),
          eq(conceptCards.screeningResult, 'deep_research'),
        ),
      );

    const totalInDeepResearch = rows.length;
    let completed = 0;
    let finalized = 0;
    let pendingDecision = 0;

    for (const row of rows) {
      if (row.reportStatus === 'completed') completed += 1;
      if (row.isFinalized) finalized += 1;
      if (!row.conclusion || row.conclusion === 'pending') pendingDecision += 1;
    }

    return { totalInDeepResearch, completed, finalized, pendingDecision };
  }

  async create(dto: CreateDeepResearchDto): Promise<DeepResearchReportV2> {
    const conceptRow = await this.db
      .select({ screeningResult: conceptCards.screeningResult, isDemo: conceptCards.isDemo })
      .from(conceptCards)
      .where(eq(conceptCards.id, dto.conceptId));

    if (conceptRow.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    const conceptIsDemo: boolean = conceptRow[0]?.isDemo ?? false;

    if (conceptRow[0].screeningResult !== 'deep_research') {
      throw new ForbiddenException(
        '该概念尚未通过人工初筛，无法创建深研报告。请先在概念详情页完成初筛并选择「进入深研」。',
      );
    }

    // 在事务中分配版本号并插入，避免并发冲突
    const inserted = await this.db.transaction(async (tx) => {
      const maxVersionRow = await tx
        .select({ maxVersion: sql<number>`max(${deepResearchReports.version})` })
        .from(deepResearchReports)
        .where(eq(deepResearchReports.conceptId, dto.conceptId));

      const nextVersion = (maxVersionRow[0]?.maxVersion ?? 0) + 1;

      const rows = await tx
        .insert(deepResearchReports)
        .values({
          conceptId: dto.conceptId,
          version: nextVersion,
          consumerValidation: dto.consumerValidation?.content ?? '',
          consumerEvidenceLevel: dto.consumerValidation?.evidenceLevel ?? 'unverified',
          consumerPending: dto.consumerValidation?.pendingItems ?? '',
          benchmarksAndCompetitors: dto.benchmarksAndCompetitors?.content ?? '',
          benchmarkEvidenceLevel: dto.benchmarksAndCompetitors?.evidenceLevel ?? 'unverified',
          benchmarkPending: dto.benchmarksAndCompetitors?.pendingItems ?? '',
          productAndProcess: dto.productAndProcess?.content ?? '',
          productEvidenceLevel: dto.productAndProcess?.evidenceLevel ?? 'unverified',
          productPending: dto.productAndProcess?.pendingItems ?? '',
          supplyAndCapability: dto.supplyAndCapability?.content ?? '',
          supplyEvidenceLevel: dto.supplyAndCapability?.evidenceLevel ?? 'unverified',
          supplyPending: dto.supplyAndCapability?.pendingItems ?? '',
          channelFeasibility: dto.channelFeasibility?.content ?? '',
          channelEvidenceLevel: dto.channelFeasibility?.evidenceLevel ?? 'unverified',
          channelPending: dto.channelFeasibility?.pendingItems ?? '',
          unitEconomics: dto.unitEconomics?.content ?? '',
          economicsEvidenceLevel: dto.unitEconomics?.evidenceLevel ?? 'unverified',
          economicsPending: dto.unitEconomics?.pendingItems ?? '',
          incrementalValue: dto.incrementalValue?.content ?? '',
          incrementalEvidenceLevel: dto.incrementalValue?.evidenceLevel ?? 'unverified',
          incrementalPending: dto.incrementalValue?.pendingItems ?? '',
          barriers: dto.barriers?.content ?? '',
          barriersEvidenceLevel: dto.barriers?.evidenceLevel ?? 'unverified',
          barriersPending: dto.barriers?.pendingItems ?? '',
          validationAndStop: dto.validationAndStop?.content ?? '',
          validationEvidenceLevel: dto.validationAndStop?.evidenceLevel ?? 'unverified',
          validationPending: dto.validationAndStop?.pendingItems ?? '',
          conclusion: dto.conclusion ?? 'pending',
          conclusionReason: dto.conclusionReason ?? '',
          requiredResources: dto.requiredResources ?? '',
          nextDecisionEvidence: dto.nextDecisionEvidence ?? '',
          status: 'draft',
          isFinalized: false,
          referencedItems: dto.referencedItems ?? [],
          benchmarkStructured: dto.benchmarkStructured ?? null,
          nonChannelCosts: dto.nonChannelCosts ?? null,
          barriersStructured: dto.barriersStructured ?? null,
          screeningResponse: dto.screeningResponse ?? null,
          isDemo: conceptIsDemo,
        })
        .returning();

      return rows[0];
    });

    return this.mapReportRow(inserted);
  }

  async update(
    id: string,
    dto: UpdateDeepResearchDto,
    userId: string,
  ): Promise<DeepResearchReportV2> {
    // 先查出当前报告状态
    const currentRows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(eq(deepResearchReports.id, id));

    if (currentRows.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    const current = currentRows[0];

    // 定稿保护：已报告不能再修改实质内容
    const SUBSTANTIVE_FIELDS = [
      'consumerValidation',
      'benchmarksAndCompetitors',
      'productAndProcess',
      'supplyAndCapability',
      'channelFeasibility',
      'unitEconomics',
      'incrementalValue',
      'barriers',
      'validationAndStop',
      'conclusion',
      'conclusionReason',
      'requiredResources',
      'nextDecisionEvidence',
      'status',
      'referencedItems',
      'benchmarkStructured',
      'nonChannelCosts',
      'barriersStructured',
      'screeningResponse',
    ] as const;

    const hasSubstantiveChange = SUBSTANTIVE_FIELDS.some(
      (field: (typeof SUBSTANTIVE_FIELDS)[number]) =>
        (dto as Record<string, unknown>)[field] !== undefined,
    );

    if (current.isFinalized && hasSubstantiveChange) {
      throw new ConflictException('报告已定稿，如需修改请创建新版本');
    }

    const patch: Partial<typeof deepResearchReports.$inferInsert> = {};

    if (dto.conclusion !== undefined) patch.conclusion = dto.conclusion;
    if (dto.conclusionReason !== undefined) patch.conclusionReason = dto.conclusionReason;
    if (dto.requiredResources !== undefined) patch.requiredResources = dto.requiredResources;
    if (dto.nextDecisionEvidence !== undefined) {
      patch.nextDecisionEvidence = dto.nextDecisionEvidence;
    }
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.referencedItems !== undefined) {
      patch.referencedItems =
        dto.referencedItems as typeof deepResearchReports.$inferInsert.referencedItems;
    }
    if (dto.benchmarkStructured !== undefined) {
      patch.benchmarkStructured =
        dto.benchmarkStructured as typeof deepResearchReports.$inferInsert.benchmarkStructured;
    }
    if (dto.nonChannelCosts !== undefined) {
      patch.nonChannelCosts =
        dto.nonChannelCosts as typeof deepResearchReports.$inferInsert.nonChannelCosts;
    }
    if (dto.barriersStructured !== undefined) {
      patch.barriersStructured =
        dto.barriersStructured as typeof deepResearchReports.$inferInsert.barriersStructured;
    }
    if (dto.screeningResponse !== undefined) {
      patch.screeningResponse =
        dto.screeningResponse as typeof deepResearchReports.$inferInsert.screeningResponse;
    }
    if (dto.evidenceReviewedAt !== undefined) {
      patch.evidenceReviewedAt = dto.evidenceReviewedAt
        ? new Date(dto.evidenceReviewedAt)
        : null;
    }

    // 9 个模块的内容字段
    if (dto.consumerValidation !== undefined) {
      patch.consumerValidation = dto.consumerValidation.content;
      patch.consumerEvidenceLevel = dto.consumerValidation.evidenceLevel;
      patch.consumerPending = dto.consumerValidation.pendingItems;
    }
    if (dto.benchmarksAndCompetitors !== undefined) {
      patch.benchmarksAndCompetitors = dto.benchmarksAndCompetitors.content;
      patch.benchmarkEvidenceLevel = dto.benchmarksAndCompetitors.evidenceLevel;
      patch.benchmarkPending = dto.benchmarksAndCompetitors.pendingItems;
    }
    if (dto.productAndProcess !== undefined) {
      patch.productAndProcess = dto.productAndProcess.content;
      patch.productEvidenceLevel = dto.productAndProcess.evidenceLevel;
      patch.productPending = dto.productAndProcess.pendingItems;
    }
    if (dto.supplyAndCapability !== undefined) {
      patch.supplyAndCapability = dto.supplyAndCapability.content;
      patch.supplyEvidenceLevel = dto.supplyAndCapability.evidenceLevel;
      patch.supplyPending = dto.supplyAndCapability.pendingItems;
    }
    if (dto.channelFeasibility !== undefined) {
      patch.channelFeasibility = dto.channelFeasibility.content;
      patch.channelEvidenceLevel = dto.channelFeasibility.evidenceLevel;
      patch.channelPending = dto.channelFeasibility.pendingItems;
    }
    if (dto.unitEconomics !== undefined) {
      patch.unitEconomics = dto.unitEconomics.content;
      patch.economicsEvidenceLevel = dto.unitEconomics.evidenceLevel;
      patch.economicsPending = dto.unitEconomics.pendingItems;
    }
    if (dto.incrementalValue !== undefined) {
      patch.incrementalValue = dto.incrementalValue.content;
      patch.incrementalEvidenceLevel = dto.incrementalValue.evidenceLevel;
      patch.incrementalPending = dto.incrementalValue.pendingItems;
    }
    if (dto.barriers !== undefined) {
      patch.barriers = dto.barriers.content;
      patch.barriersEvidenceLevel = dto.barriers.evidenceLevel;
      patch.barriersPending = dto.barriers.pendingItems;
    }
    if (dto.validationAndStop !== undefined) {
      patch.validationAndStop = dto.validationAndStop.content;
      patch.validationEvidenceLevel = dto.validationAndStop.evidenceLevel;
      patch.validationPending = dto.validationAndStop.pendingItems;
    }

    if (Object.keys(patch).length === 0) {
      return this.mapReportRow(current);
    }

    patch.updatedAt = new Date();

    // 状态从非 completed 变为 completed：定稿 + 打快照
    const isCompleting =
      dto.status === 'completed' && current.status !== 'completed';

    if (isCompleting) {
      // 校验核心模块内容非空
      const consumerContent = dto.consumerValidation?.content ?? current.consumerValidation;
      const benchmarkContent = dto.benchmarksAndCompetitors?.content ?? current.benchmarksAndCompetitors;
      const productContent = dto.productAndProcess?.content ?? current.productAndProcess;
      const supplyContent = dto.supplyAndCapability?.content ?? current.supplyAndCapability;
      const economicsContent = dto.unitEconomics?.content ?? current.unitEconomics;
      const incrementalContent = dto.incrementalValue?.content ?? current.incrementalValue;
      const barriersContent = dto.barriers?.content ?? current.barriers;

      const coreEmptyModules: string[] = [];
      if (consumerContent.trim().length === 0) coreEmptyModules.push('消费者验证');
      if (benchmarkContent.trim().length === 0) coreEmptyModules.push('标杆与竞品');
      if (productContent.trim().length === 0) coreEmptyModules.push('产品与工艺');
      if (supplyContent.trim().length === 0) coreEmptyModules.push('供应与企业能力');
      if (economicsContent.trim().length === 0) coreEmptyModules.push('单位经济');
      if (incrementalContent.trim().length === 0) coreEmptyModules.push('增量价值');
      if (barriersContent.trim().length === 0) coreEmptyModules.push('壁垒');

      if (coreEmptyModules.length > 0) {
        throw new BadRequestException(
          `核心模块内容为空，不能标记为研究完成：${coreEmptyModules.join('、')}（渠道模块本轮暂缓，不参与校验）`,
        );
      }

      const now = new Date();
      patch.isFinalized = true;
      patch.finalizedAt = now;
      patch.finalizedBy = userId;

      // 打概念快照
      const conceptRows = await this.db
        .select()
        .from(conceptCards)
        .where(eq(conceptCards.id, current.conceptId));

      if (conceptRows.length > 0) {
        const concept = conceptRows[0];
        const conceptSnapshot: ConceptSnapshot = {
          id: concept.id,
          name: concept.name,
          oneLiner: concept.oneLiner,
          targetAudience: concept.targetAudience,
          scenarioAndTask: concept.scenarioAndTask,
          category: concept.category,
          isPlatformConcept: concept.isPlatformConcept,
          combinationLogic: concept.combinationLogic ?? '',
          attractivenessScore:
            (concept.attractivenessScore as AttractivenessScore | null) ?? null,
          evidenceStatus: (concept.evidenceStatus as EvidenceStatus | null) ?? null,
          dimCategoryTags: concept.dimCategoryTags as ConceptSnapshot['dimCategoryTags'],
          dimProductSolution:
            concept.dimProductSolution as ConceptSnapshot['dimProductSolution'],
          dimEvidenceItems:
            concept.dimEvidenceItems as ConceptSnapshot['dimEvidenceItems'],
          dimKeyHypothesis:
            concept.dimKeyHypothesis as ConceptSnapshot['dimKeyHypothesis'],
          dimInitialScreening:
            concept.dimInitialScreening as ConceptSnapshot['dimInitialScreening'],
          screeningResult: concept.screeningResult as ConceptSnapshot['screeningResult'],
          screeningReason: concept.screeningReason,
          screeningQuestions: concept.screeningQuestions,
          screenedBy: concept.screenedBy ?? null,
          screenedAt: concept.screenedAt ? concept.screenedAt.toISOString() : null,
          referencedItems:
            (concept.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
        };
        patch.conceptSnapshot =
          conceptSnapshot as typeof deepResearchReports.$inferInsert.conceptSnapshot;
      }

      // 打证据快照
      const refItems = (dto.referencedItems ??
        (current.referencedItems as ReferencedOpportunityItem[] | null) ??
        []) as ReferencedOpportunityItem[];

      const itemIds = [...new Set(refItems.map((it: ReferencedOpportunityItem) => it.itemId))];

      if (itemIds.length > 0) {
        const oppRows = await this.db
          .select({
            id: opportunityItems.id,
            title: opportunityItems.title,
            sourceName: opportunityItems.sourceName,
            publishDate: opportunityItems.publishDate,
            verificationStatus: opportunityItems.verificationStatus,
            coreFacts: opportunityItems.coreFacts,
          })
          .from(opportunityItems)
          .where(inArray(opportunityItems.id, itemIds));

        const oppMap = new Map<string, (typeof oppRows)[number]>();
        for (const row of oppRows) {
          oppMap.set(row.id, row);
        }

        const versionMap = new Map<string, number>();
        for (const it of refItems) {
          versionMap.set(it.itemId, it.version);
        }

        const snapshotItems: EvidenceSnapshotItem[] = itemIds
          .map((itemId: string) => {
            const opp = oppMap.get(itemId);
            if (!opp) return null;
            return {
              itemId,
              version: versionMap.get(itemId) ?? 1,
              title: opp.title,
              sourceName: opp.sourceName,
              publishDate: opp.publishDate ?? '',
              verificationStatus: opp.verificationStatus,
              coreFacts: opp.coreFacts,
            };
          })
          .filter((it): it is EvidenceSnapshotItem => it !== null);

        patch.evidenceSnapshot = {
          items: snapshotItems,
        } as typeof deepResearchReports.$inferInsert.evidenceSnapshot;
      }
    }

    const updated: typeof deepResearchReports.$inferSelect[] = await this.db
      .update(deepResearchReports)
      .set(patch)
      .where(eq(deepResearchReports.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    if (isCompleting) {
      void this.tryAdvanceDeepResearchDone(current.conceptId).catch(
        () => {},
      );
    }

    return this.mapReportRow(updated[0]);
  }

  private async tryAdvanceDeepResearchDone(conceptId: string): Promise<void> {
    const conceptRows = await this.db
      .select({ monthlyTaskId: conceptCards.monthlyTaskId })
      .from(conceptCards)
      .where(eq(conceptCards.id, conceptId));
    if (conceptRows.length === 0) return;

    const taskId = conceptRows[0].monthlyTaskId;

    const deepResearchCountResult = await this.db
      .select({ count: count() })
      .from(conceptCards)
      .where(
        and(
          eq(conceptCards.monthlyTaskId, taskId),
          eq(conceptCards.screeningResult, 'deep_research'),
        ),
      );
    const deepResearchTotal = deepResearchCountResult[0]?.count ?? 0;
    if (deepResearchTotal === 0) return;

    const finalizedResult = await this.db
      .select({ count: count() })
      .from(deepResearchReports)
      .innerJoin(
        conceptCards,
        eq(deepResearchReports.conceptId, conceptCards.id),
      )
      .where(
        and(
          eq(conceptCards.monthlyTaskId, taskId),
          eq(conceptCards.screeningResult, 'deep_research'),
          eq(deepResearchReports.isFinalized, true),
          isNull(deepResearchReports.deletedAt),
        ),
      );
    const finalized = finalizedResult[0]?.count ?? 0;

    if (finalized >= deepResearchTotal) {
      await this.monthlyTasksService.tryAdvanceStatus(
        taskId,
        'deep_research_done',
      );
    }
  }

  async remove(id: string): Promise<{ id: string }> {
    const updated: { id: string }[] = await this.db
      .update(deepResearchReports)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(deepResearchReports.id, id),
          isNull(deepResearchReports.deletedAt),
        ),
      )
      .returning({ id: deepResearchReports.id });

    if (updated.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    return { id: updated[0].id };
  }

  // ---- 五看三定框架方法 ----

  async createWukansanding(dto: CreateWukansandingDto): Promise<DeepResearchReportV2> {
    const conceptRow = await this.db
      .select({
        screeningResult: conceptCards.screeningResult,
        isDemo: conceptCards.isDemo,
      })
      .from(conceptCards)
      .where(eq(conceptCards.id, dto.conceptId));

    if (conceptRow.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    const conceptIsDemo: boolean = conceptRow[0]?.isDemo ?? false;

    if (conceptRow[0].screeningResult !== 'deep_research') {
      throw new ForbiddenException(
        '该概念尚未通过人工初筛，无法创建深研报告。请先在概念详情页完成初筛并选择「进入深研」。',
      );
    }

    const autoEmpty = this.buildAutoSectionEmpty();
    const manualEmpty = this.buildManualSectionEmpty();

    const inserted = await this.db.transaction(async (tx) => {
      const maxVersionRow = await tx
        .select({ maxVersion: sql<number>`max(${deepResearchReports.version})` })
        .from(deepResearchReports)
        .where(eq(deepResearchReports.conceptId, dto.conceptId));

      const nextVersion = (maxVersionRow[0]?.maxVersion ?? 0) + 1;

      const rows = await tx
        .insert(deepResearchReports)
        .values({
          conceptId: dto.conceptId,
          version: nextVersion,
          framework: 'wukansanding',
          conclusion: 'pending',
          conclusionReason: '',
          requiredResources: '',
          nextDecisionEvidence: '',
          status: 'draft',
          isFinalized: false,
          isDemo: conceptIsDemo,
          referencedItems: [],
          // 九模块 legacy 字段（NOT NULL 占位）
          consumerValidation: '',
          consumerEvidenceLevel: 'unverified',
          consumerPending: '',
          benchmarksAndCompetitors: '',
          benchmarkEvidenceLevel: 'unverified',
          benchmarkPending: '',
          productAndProcess: '',
          productEvidenceLevel: 'unverified',
          productPending: '',
          supplyAndCapability: '',
          supplyEvidenceLevel: 'unverified',
          supplyPending: '',
          channelFeasibility: '',
          channelEvidenceLevel: 'unverified',
          channelPending: '',
          unitEconomics: '',
          economicsEvidenceLevel: 'unverified',
          economicsPending: '',
          incrementalValue: '',
          incrementalEvidenceLevel: 'unverified',
          incrementalPending: '',
          barriers: '',
          barriersEvidenceLevel: 'unverified',
          barriersPending: '',
          validationAndStop: '',
          validationEvidenceLevel: 'unverified',
          validationPending: '',
          // 五看三定 JSONB 字段
          topic: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.topic,
          currentStatus: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.currentStatus,
          targets: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.targets,
          policyRegulation: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.policyRegulation,
          socialMediaVolume: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.socialMediaVolume,
          scaleStatus: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.scaleStatus,
          categorySize: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.categorySize,
          competition: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.competition,
          brandShare: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.brandShare,
          productBenchmark: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.productBenchmark,
          benchmarkPerformance: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.benchmarkPerformance,
          consumerInsight: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.consumerInsight,
          consumerProfile: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.consumerProfile,
          surveyData: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.surveyData,
          opportunityDefinition: autoEmpty as unknown as typeof deepResearchReports.$inferInsert.opportunityDefinition,
          newProductDefinition: manualEmpty as unknown as typeof deepResearchReports.$inferInsert.newProductDefinition,
        })
        .returning();

      return rows[0];
    });

    return this.mapReportRow(inserted);
  }

  async updateWukansanding(
    id: string,
    dto: UpdateWukansandingDto,
    userId: string,
  ): Promise<DeepResearchReportV2> {
    const currentRows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.id, id),
          isNull(deepResearchReports.deletedAt),
        ),
      );

    if (currentRows.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    const current = currentRows[0];
    const SUBSTANTIVE_FIELDS = [
      'topic',
      'currentStatus',
      'targets',
      'policyRegulation',
      'socialMediaVolume',
      'scaleStatus',
      'categorySize',
      'competition',
      'brandShare',
      'productBenchmark',
      'benchmarkPerformance',
      'consumerInsight',
      'consumerProfile',
      'surveyData',
      'opportunityDefinition',
      'newProductDefinition',
      'conclusion',
      'conclusionReason',
      'requiredResources',
      'nextDecisionEvidence',
      'status',
      'referencedItems',
      'screeningResponse',
    ] as const;

    const hasSubstantiveChange = SUBSTANTIVE_FIELDS.some(
      (field: (typeof SUBSTANTIVE_FIELDS)[number]) =>
        (dto as Record<string, unknown>)[field] !== undefined,
    );

    if (current.isFinalized && hasSubstantiveChange) {
      throw new ConflictException('报告已定稿，如需修改请创建新版本');
    }

    const patch: Partial<typeof deepResearchReports.$inferInsert> = {};

    if (dto.conclusion !== undefined) patch.conclusion = dto.conclusion;
    if (dto.conclusionReason !== undefined) patch.conclusionReason = dto.conclusionReason;
    if (dto.requiredResources !== undefined) patch.requiredResources = dto.requiredResources;
    if (dto.nextDecisionEvidence !== undefined) {
      patch.nextDecisionEvidence = dto.nextDecisionEvidence;
    }
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.referencedItems !== undefined) {
      patch.referencedItems =
        dto.referencedItems as typeof deepResearchReports.$inferInsert.referencedItems;
    }
    if (dto.screeningResponse !== undefined) {
      patch.screeningResponse =
        dto.screeningResponse as typeof deepResearchReports.$inferInsert.screeningResponse;
    }

    // 五看三定各 JSONB 小节
    const jsonbAutoFields: (keyof typeof deepResearchReports.$inferInsert)[] = [
      'topic',
      'currentStatus',
      'policyRegulation',
      'competition',
      'productBenchmark',
      'consumerInsight',
      'opportunityDefinition',
    ];
    const jsonbManualFields: (keyof typeof deepResearchReports.$inferInsert)[] = [
      'targets',
      'socialMediaVolume',
      'scaleStatus',
      'categorySize',
      'brandShare',
      'benchmarkPerformance',
      'consumerProfile',
      'surveyData',
      'newProductDefinition',
    ];

    for (const field of [...jsonbAutoFields, ...jsonbManualFields]) {
      const dtoField = field as keyof UpdateWukansandingDto;
      const value = dto[dtoField];
      if (value !== undefined) {
        (patch as Record<string, unknown>)[field] = value;
      }
    }

    if (Object.keys(patch).length === 0) {
      return this.mapReportRow(current);
    }

    patch.updatedAt = new Date();

    const isCompleting =
      dto.status === 'completed' && current.status !== 'completed';

    if (isCompleting) {
      const now = new Date();
      patch.isFinalized = true;
      patch.finalizedAt = now;
      patch.finalizedBy = userId;

      // 打概念快照
      const conceptRows = await this.db
        .select()
        .from(conceptCards)
        .where(eq(conceptCards.id, current.conceptId));

      if (conceptRows.length > 0) {
        const concept = conceptRows[0];
        const conceptSnapshot: ConceptSnapshot = {
          id: concept.id,
          name: concept.name,
          oneLiner: concept.oneLiner,
          targetAudience: concept.targetAudience,
          scenarioAndTask: concept.scenarioAndTask,
          category: concept.category,
          isPlatformConcept: concept.isPlatformConcept,
          combinationLogic: concept.combinationLogic ?? '',
          attractivenessScore:
            (concept.attractivenessScore as AttractivenessScore | null) ?? null,
          evidenceStatus: (concept.evidenceStatus as EvidenceStatus | null) ?? null,
          dimCategoryTags: concept.dimCategoryTags as ConceptSnapshot['dimCategoryTags'],
          dimProductSolution:
            concept.dimProductSolution as ConceptSnapshot['dimProductSolution'],
          dimEvidenceItems:
            concept.dimEvidenceItems as ConceptSnapshot['dimEvidenceItems'],
          dimKeyHypothesis:
            concept.dimKeyHypothesis as ConceptSnapshot['dimKeyHypothesis'],
          dimInitialScreening:
            concept.dimInitialScreening as ConceptSnapshot['dimInitialScreening'],
          screeningResult: concept.screeningResult as ConceptSnapshot['screeningResult'],
          screeningReason: concept.screeningReason,
          screeningQuestions: concept.screeningQuestions,
          screenedBy: concept.screenedBy ?? null,
          screenedAt: concept.screenedAt ? concept.screenedAt.toISOString() : null,
          referencedItems:
            (concept.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
        };
        patch.conceptSnapshot =
          conceptSnapshot as typeof deepResearchReports.$inferInsert.conceptSnapshot;
      }

      // 打证据快照
      const refItems = (dto.referencedItems ??
        (current.referencedItems as ReferencedOpportunityItem[] | null) ??
        []) as ReferencedOpportunityItem[];

      const itemIds = [...new Set(refItems.map((it: ReferencedOpportunityItem) => it.itemId))];

      if (itemIds.length > 0) {
        const oppRows = await this.db
          .select({
            id: opportunityItems.id,
            title: opportunityItems.title,
            sourceName: opportunityItems.sourceName,
            publishDate: opportunityItems.publishDate,
            verificationStatus: opportunityItems.verificationStatus,
            coreFacts: opportunityItems.coreFacts,
          })
          .from(opportunityItems)
          .where(inArray(opportunityItems.id, itemIds));

        const oppMap = new Map<string, (typeof oppRows)[number]>();
        for (const row of oppRows) {
          oppMap.set(row.id, row);
        }

        const versionMap = new Map<string, number>();
        for (const it of refItems) {
          versionMap.set(it.itemId, it.version);
        }

        const snapshotItems: EvidenceSnapshotItem[] = itemIds
          .map((itemId: string) => {
            const opp = oppMap.get(itemId);
            if (!opp) return null;
            return {
              itemId,
              version: versionMap.get(itemId) ?? 1,
              title: opp.title,
              sourceName: opp.sourceName,
              publishDate: opp.publishDate ?? '',
              verificationStatus: opp.verificationStatus,
              coreFacts: opp.coreFacts,
            };
          })
          .filter((it): it is EvidenceSnapshotItem => it !== null);

        patch.evidenceSnapshot = {
          items: snapshotItems,
        } as typeof deepResearchReports.$inferInsert.evidenceSnapshot;
      }
    }

    const updated: typeof deepResearchReports.$inferSelect[] = await this.db
      .update(deepResearchReports)
      .set(patch)
      .where(eq(deepResearchReports.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    if (isCompleting) {
      void this.tryAdvanceDeepResearchDone(current.conceptId).catch(
        () => {},
      );
    }

    return this.mapReportRow(updated[0]);
  }

  async finalize(
    id: string,
    userId: string,
  ): Promise<DeepResearchReportV2> {
    const currentRows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.id, id),
          isNull(deepResearchReports.deletedAt),
        ),
      );

    if (currentRows.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    const current = currentRows[0];

    if (current.isFinalized) {
      return this.mapReportRow(current);
    }

    const patch: Partial<typeof deepResearchReports.$inferInsert> = {
      isFinalized: true,
      finalizedAt: new Date(),
      finalizedBy: userId,
      status: 'completed',
      updatedAt: new Date(),
    };

    const conceptRows = await this.db
      .select()
      .from(conceptCards)
      .where(eq(conceptCards.id, current.conceptId));

    if (conceptRows.length > 0) {
      const concept = conceptRows[0];
      const conceptSnapshot: ConceptSnapshot = {
        id: concept.id,
        name: concept.name,
        oneLiner: concept.oneLiner,
        targetAudience: concept.targetAudience,
        scenarioAndTask: concept.scenarioAndTask,
        category: concept.category,
        isPlatformConcept: concept.isPlatformConcept,
        combinationLogic: concept.combinationLogic ?? '',
        attractivenessScore:
          (concept.attractivenessScore as AttractivenessScore | null) ?? null,
        evidenceStatus: (concept.evidenceStatus as EvidenceStatus | null) ?? null,
        dimCategoryTags: concept.dimCategoryTags as ConceptSnapshot['dimCategoryTags'],
        dimProductSolution:
          concept.dimProductSolution as ConceptSnapshot['dimProductSolution'],
        dimEvidenceItems:
          concept.dimEvidenceItems as ConceptSnapshot['dimEvidenceItems'],
        dimKeyHypothesis:
          concept.dimKeyHypothesis as ConceptSnapshot['dimKeyHypothesis'],
        dimInitialScreening:
          concept.dimInitialScreening as ConceptSnapshot['dimInitialScreening'],
        screeningResult: concept.screeningResult as ConceptSnapshot['screeningResult'],
        screeningReason: concept.screeningReason,
        screeningQuestions: concept.screeningQuestions,
        screenedBy: concept.screenedBy ?? null,
        screenedAt: concept.screenedAt ? concept.screenedAt.toISOString() : null,
        referencedItems:
          (concept.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
      };
      patch.conceptSnapshot =
        conceptSnapshot as typeof deepResearchReports.$inferInsert.conceptSnapshot;
    }

    const refItems = (current.referencedItems as ReferencedOpportunityItem[] | null) ??
      [];
    const itemIds = [...new Set(refItems.map((it: ReferencedOpportunityItem) => it.itemId))];

    if (itemIds.length > 0) {
      const oppRows = await this.db
        .select({
          id: opportunityItems.id,
          title: opportunityItems.title,
          sourceName: opportunityItems.sourceName,
          publishDate: opportunityItems.publishDate,
          verificationStatus: opportunityItems.verificationStatus,
          coreFacts: opportunityItems.coreFacts,
        })
        .from(opportunityItems)
        .where(inArray(opportunityItems.id, itemIds));

      const oppMap = new Map<string, (typeof oppRows)[number]>();
      for (const row of oppRows) {
        oppMap.set(row.id, row);
      }

      const versionMap = new Map<string, number>();
      for (const it of refItems) {
        versionMap.set(it.itemId, it.version);
      }

      const snapshotItems: EvidenceSnapshotItem[] = itemIds
        .map((itemId: string) => {
          const opp = oppMap.get(itemId);
          if (!opp) return null;
          return {
            itemId,
            version: versionMap.get(itemId) ?? 1,
            title: opp.title,
            sourceName: opp.sourceName,
            publishDate: opp.publishDate ?? '',
            verificationStatus: opp.verificationStatus,
            coreFacts: opp.coreFacts,
          };
        })
        .filter((it): it is EvidenceSnapshotItem => it !== null);

      patch.evidenceSnapshot = {
        items: snapshotItems,
      } as typeof deepResearchReports.$inferInsert.evidenceSnapshot;
    }

    const updated: typeof deepResearchReports.$inferSelect[] = await this.db
      .update(deepResearchReports)
      .set(patch)
      .where(eq(deepResearchReports.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    void this.tryAdvanceDeepResearchDone(current.conceptId).catch(() => {});

    return this.mapReportRow(updated[0]);
  }

  async createNewVersion(
    id: string,
    userId: string,
    changeReason?: string,
  ): Promise<DeepResearchReportV2> {
    const sourceRows: typeof deepResearchReports.$inferSelect[] = await this.db
      .select()
      .from(deepResearchReports)
      .where(
        and(
          eq(deepResearchReports.id, id),
          isNull(deepResearchReports.deletedAt),
        ),
      );

    if (sourceRows.length === 0) {
      throw new NotFoundException('深研报告不存在');
    }

    const source = sourceRows[0];

    const inserted = await this.db.transaction(async (tx) => {
      const maxVersionRow = await tx
        .select({ maxVersion: sql<number>`max(${deepResearchReports.version})` })
        .from(deepResearchReports)
        .where(eq(deepResearchReports.conceptId, source.conceptId));

      const nextVersion = (maxVersionRow[0]?.maxVersion ?? 0) + 1;

      const baseValues: Partial<typeof deepResearchReports.$inferInsert> = {
        conceptId: source.conceptId,
        version: nextVersion,
        conclusion: source.conclusion,
        conclusionReason: source.conclusionReason,
        requiredResources: source.requiredResources,
        nextDecisionEvidence: source.nextDecisionEvidence,
        status: 'draft',
        referencedItems: source.referencedItems,
        evidenceReviewedAt: source.evidenceReviewedAt,
        isFinalized: false,
        finalizedAt: null,
        finalizedBy: null,
        conceptSnapshot: null,
        evidenceSnapshot: null,
        screeningResponse: source.screeningResponse,
        framework: source.framework,
      };

      if (source.framework === 'wukansanding') {
        Object.assign(baseValues, {
          topic: source.topic,
          currentStatus: source.currentStatus,
          targets: source.targets,
          policyRegulation: source.policyRegulation,
          socialMediaVolume: source.socialMediaVolume,
          scaleStatus: source.scaleStatus,
          categorySize: source.categorySize,
          competition: source.competition,
          brandShare: source.brandShare,
          productBenchmark: source.productBenchmark,
          benchmarkPerformance: source.benchmarkPerformance,
          consumerInsight: source.consumerInsight,
          consumerProfile: source.consumerProfile,
          surveyData: source.surveyData,
          opportunityDefinition: source.opportunityDefinition,
          newProductDefinition: source.newProductDefinition,
        });
      } else {
        Object.assign(baseValues, {
          consumerValidation: source.consumerValidation,
          consumerEvidenceLevel: source.consumerEvidenceLevel,
          consumerPending: source.consumerPending,
          benchmarksAndCompetitors: source.benchmarksAndCompetitors,
          benchmarkEvidenceLevel: source.benchmarkEvidenceLevel,
          benchmarkPending: source.benchmarkPending,
          productAndProcess: source.productAndProcess,
          productEvidenceLevel: source.productEvidenceLevel,
          productPending: source.productPending,
          supplyAndCapability: source.supplyAndCapability,
          supplyEvidenceLevel: source.supplyEvidenceLevel,
          supplyPending: source.supplyPending,
          channelFeasibility: source.channelFeasibility,
          channelEvidenceLevel: source.channelEvidenceLevel,
          channelPending: source.channelPending,
          unitEconomics: source.unitEconomics,
          economicsEvidenceLevel: source.economicsEvidenceLevel,
          economicsPending: source.economicsPending,
          incrementalValue: source.incrementalValue,
          incrementalEvidenceLevel: source.incrementalEvidenceLevel,
          incrementalPending: source.incrementalPending,
          barriers: source.barriers,
          barriersEvidenceLevel: source.barriersEvidenceLevel,
          barriersPending: source.barriersPending,
          validationAndStop: source.validationAndStop,
          validationEvidenceLevel: source.validationEvidenceLevel,
          validationPending: source.validationPending,
          benchmarkStructured: source.benchmarkStructured,
          nonChannelCosts: source.nonChannelCosts,
          barriersStructured: source.barriersStructured,
        });
      }

      const rows = await tx
        .insert(deepResearchReports)
        .values(baseValues as typeof deepResearchReports.$inferInsert)
        .returning();

      // 记录新建版本决策
      const beforeSnapshot = {
        id: source.id,
        version: source.version,
        status: source.status,
        conclusion: source.conclusion,
        isFinalized: source.isFinalized,
        framework: source.framework,
      };

      await tx.insert(decisionRecords).values({
        conceptId: source.conceptId,
        deepResearchId: rows[0].id,
        stage: 'deep_research',
        decision: 'new_version',
        reason: changeReason ?? '创建新版本',
        nextSteps: '',
        reEvaluateCondition: '',
        decisionMaker: userId,
        changeSummary: changeReason ?? '创建新版本',
        snapshotBefore:
          beforeSnapshot as typeof decisionRecords.$inferInsert.snapshotBefore,
      });

      return rows[0];
    });

    return this.mapReportRow(inserted);
  }
}
