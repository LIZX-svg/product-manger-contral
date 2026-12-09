import { publicLink, readProductLink } from './product-link';
import { join } from 'node:path';
import { mergeArticleBodyTags } from './merge-article-body';
import { TAG_DICTIONARY, TAG_SPEC_VERSION, type TagGroupEdit, type ControlledTagging } from '@shared/opportunity-tagging';
import { deriveControlledTags, legacyTagProjection, assertAllowedLegacyTags } from './controlled-tagging';
import {
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  OnModuleInit,
} from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
  conceptCards,
  opportunityItems,
  intelligenceSources,
  opportunityItemVersions,
  opportunityItemSources,
  trendSignals,
  intelligenceCheckRuns,
} from '../../database/schema';
import {
  eq,
  desc,
  asc,
  count,
  and,
  or,
  ilike,
  arrayContains,
  gte,
  isNull,
  isNotNull,
  inArray,
  sql,
} from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type {
  OpportunityItem,
  OpportunityItemListResponse,
  OpportunityStats,
  UpsertOpportunityItemResponse,
  OpportunityItemVersion,
  OpportunityItemSource,
  ContentType,
  VerificationStatus,
  IntelligenceCheckRun,
  CheckRunStatus,
} from '@shared/api.interface';
import {
  CONTENT_TYPES,
  VERIFICATION_STATUSES,
} from '@shared/api.interface';
import type { CreateOpportunityItemDto } from './dto/create-opportunity-item.dto';
import type { UpdateOpportunityItemDto } from './dto/update-opportunity-item.dto';
import type { UpsertOpportunityItemDto } from './dto/upsert-opportunity-item.dto';
import type { ListOpportunityItemsDto } from './dto/list-opportunity-items.dto';

const SUBSTANTIVE_FIELDS: (keyof typeof opportunityItems.$inferSelect)[] = [
  'title',
  'contentType',
  'objectName',
  'coreFacts',
  'eventDate',
  'eventRegion',
  'isLead',
  'verificationStatus',
  'regionTags',
  'audienceTags',
  'scenarioTags',
  'categoryTags',
  'flavorTags',
  'ingredientTags',
  'channelTags',
  'priceBandTags',
  'applicationRole',
  'applicableFood',
  'processLimits',
  'ingredientEvidence',
  'domesticUseVerification',
  'relatedItemIds',
  'unconfirmedItems',
  'weilongImplication',
];

const SOURCE_ONLY_FIELDS: (keyof typeof opportunityItems.$inferSelect)[] = [
  'sourceName',
  'sourceUrl',
  'sourceNature',
  'publishDate',
];

type ItemRow = typeof opportunityItems.$inferSelect;
type SourceRow = typeof opportunityItemSources.$inferSelect;

@Injectable()
export class OpportunityItemsService implements OnModuleInit {
  private readonly logger = new Logger(OpportunityItemsService.name);

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.migrateFromTrendSignals();
    } catch (error: unknown) {
      this.logger.error('趋势信号迁移失败', error as Error);
    }
  }

  private rowToItem(row: ItemRow): OpportunityItem {
    let bodyReadStatus: OpportunityItem['bodyReadStatus'] = null;
    try { const status = require(join(process.cwd(), 'tools', 'article-body-status.cjs')).getStatus(row.sourceUrl); if (status && (status.status === 'success' || status.status === 'failed')) { const raw = String(status.error || ''); const error = /Timeout|timeout|aborted/i.test(raw) ? '正文加载超时或需要登录' : /ERR_CONNECTION_RESET|fetch failed/i.test(raw) ? '网站连接失败' : raw.split('\n')[0].slice(0,180); bodyReadStatus = { status: status.status, error: error || null, checkedAt: status.checkedAt }; } } catch { /* 状态不可用时保留原始条目 */ }
    return {
      bodyReadStatus,
      id: row.id,
      stableCode: row.stableCode,
      title: row.title,
      contentType: row.contentType as ContentType,
      objectName: row.objectName,
      region: row.region,
      eventRegion: row.eventRegion,
      isLead: row.isLead,
      isDemo: row.isDemo,
      fetchAttempts: row.fetchAttempts,
      lastFetchError: row.lastFetchError ?? null,
      nextRetryAt: row.nextRetryAt ? row.nextRetryAt.toISOString() : null,
      coreFacts: row.coreFacts,
      ...this.getOriginalFields(row),
      sourceName: row.sourceName,
      sourceUrl: row.sourceUrl,
      sourceNature: row.sourceNature as
        | 'official_announcement'
        | 'regulatory'
        | 'research_original'
        | 'industry_media'
        | 'brand_promotion'
        | 'retail_data'
        | 'social_signal'
        | 'research_paper'
        | 'company_announcement'
        | 'brand_self_report',
      publishDate: row.publishDate ?? null,
      eventDate: row.eventDate ?? null,
      firstFoundAt: row.firstFoundAt.toISOString(),
      lastCheckedAt: row.lastCheckedAt.toISOString(),
      lastSubstantiveUpdateAt: row.lastSubstantiveUpdateAt
        ? row.lastSubstantiveUpdateAt.toISOString()
        : null,
      verificationStatus: row.verificationStatus as VerificationStatus,
      unconfirmedItems: row.unconfirmedItems,
      weilongImplication: row.weilongImplication,
      eventFingerprint: row.eventFingerprint,
      regionTags: row.regionTags,
      audienceTags: row.audienceTags,
      scenarioTags: row.scenarioTags,
      categoryTags: row.categoryTags,
      controlledTagging: row.controlledTagging as import('@shared/opportunity-tagging').ControlledTagging | null,
      flavorTags: row.flavorTags,
      ingredientTags: row.ingredientTags,
      channelTags: row.channelTags,
      priceBandTags: row.priceBandTags,
      applicationRole: row.applicationRole,
      applicableFood: row.applicableFood,
      processLimits: row.processLimits,
      ingredientEvidence: row.ingredientEvidence,
      domesticUseVerification: row.domesticUseVerification,
      relatedItemIds: row.relatedItemIds,
      linkedConceptIds: row.linkedConceptIds,
      dataStatisticalPeriod: row.dataStatisticalPeriod,
      deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
      deletedBy: row.deletedBy ?? null,
      deletedCode: row.deletedCode,
      deletedFingerprint: row.deletedFingerprint ?? null,
      eventId: row.eventId ?? null,
      matchScore: row.matchScore !== null ? Number(row.matchScore) : null,
      matchBasis: row.matchBasis ?? null,
      manualEditedFields: row.manualEditedFields ?? [],
      canonicalUrl: row.canonicalUrl ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private parseMatchBasis(raw: string | null): Record<string, unknown> {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
    } catch {
      // 不是合法 JSON，视为纯文本
    }
    return {};
  }

  private getOriginalFields(row: ItemRow): {
    originalTitle: string | null;
    originalCoreFacts: string | null;
    originalLanguage: string;
    isTranslationOnly: boolean;
  } {
    if (row.originalTitle || row.originalCoreFacts) {
      return {
        originalTitle: row.originalTitle ?? null,
        originalCoreFacts: row.originalCoreFacts ?? null,
        originalLanguage: /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test((row.originalTitle ?? '') + (row.originalCoreFacts ?? '')) ? 'ja' : 'und',
        isTranslationOnly: false,
      };
    }
    return this.extractOriginalFromMatchBasis(row.matchBasis ?? null);
  }

  private extractOriginalFromMatchBasis(raw: string | null): {
    originalTitle: string | null;
    originalCoreFacts: string | null;
    originalLanguage: string;
    isTranslationOnly: boolean;
  } {
    const parsed = this.parseMatchBasis(raw);
    const original = parsed._original;
    if (!original || typeof original !== 'object') {
      return {
        originalTitle: null,
        originalCoreFacts: null,
        originalLanguage: 'zh',
        isTranslationOnly: false,
      };
    }
    const o = original as Record<string, unknown>;
    return {
      originalTitle: typeof o.title === 'string' ? o.title : null,
      originalCoreFacts: typeof o.coreFacts === 'string' ? o.coreFacts : null,
      originalLanguage: typeof o.language === 'string' ? o.language : 'zh',
      isTranslationOnly: o.isTranslationOnly === true,
    };
  }

  private sourceRowToSource(row: SourceRow): OpportunityItemSource {
    return {
      id: row.id,
      itemId: row.itemId,
      publisher: row.publisher,
      articleTitle: row.articleTitle,
      originalArticleTitle: null,
      sourceUrl: row.sourceUrl,
      sourceNature: row.sourceNature as OpportunityItemSource['sourceNature'],
      isMediaRelay: row.isMediaRelay,
      reportPublishDate: row.reportPublishDate ?? null,
      dataStatisticalPeriod: row.dataStatisticalPeriod,
      sortOrder: row.sortOrder,
      createdAt: row.createdAt.toISOString(),
      updatedBy: row.updatedBy ?? null,
    };
  }

  private getTodayStartIso(): string {
    const now: Date = new Date();
    const year: number = now.getFullYear();
    const month: string = String(now.getMonth() + 1).padStart(2, '0');
    const day: string = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}T00:00:00.000Z`;
  }

  private getWeekAgoIso(): string {
    const date: Date = new Date();
    date.setDate(date.getDate() - 7);
    return date.toISOString();
  }

  async findAll(query: ListOpportunityItemsDto): Promise<OpportunityItemListResponse> {
    const conditions: SQL[] = [];

    if (query.dataOrigin) {
      // 网页和社交采集器在首次写入时分别分配 src: 和 social: 指纹。手动触发采集也沿用该标识。
      const collected = sql`(coalesce(${opportunityItems.eventFingerprint}, '') like 'src:%' or coalesce(${opportunityItems.eventFingerprint}, '') like 'social:%')`;
      conditions.push(query.dataOrigin === 'ai_collection' ? collected : sql`not ${collected}`);
    }
    if (query.contentType) {
      conditions.push(eq(opportunityItems.contentType, query.contentType));
    }
    if (query.verificationStatus) {
      conditions.push(eq(opportunityItems.verificationStatus, query.verificationStatus));
    }
    if (query.keyword) {
      const kw: string = `%${query.keyword}%`;
      conditions.push(
        or(
          ilike(opportunityItems.title, kw),
          ilike(opportunityItems.objectName, kw),
          ilike(opportunityItems.coreFacts, kw),
          ilike(opportunityItems.originalTitle, kw),
          ilike(opportunityItems.originalCoreFacts, kw),
        ) as SQL<unknown>,
      );
    }
    if (query.tagFilters) {
      let filters: unknown;
      try { filters = JSON.parse(query.tagFilters); } catch { throw new BadRequestException('标签筛选格式无效'); }
      if (!filters || typeof filters !== 'object' || Array.isArray(filters)) throw new BadRequestException('标签筛选格式无效');
      for (const [group, value] of Object.entries(filters)) {
        const allowed = TAG_DICTIONARY[group as keyof typeof TAG_DICTIONARY] as readonly string[] | undefined;
        if (!allowed || typeof value !== 'string' || !allowed.includes(value)) throw new BadRequestException('标签筛选超出允许范围');
        conditions.push(sql`${opportunityItems.controlledTagging}->'groups'->${group} @> ${JSON.stringify([value])}::jsonb`);
      }
    }
    if (query.materialType) {
      conditions.push(sql`${opportunityItems.controlledTagging}->'groups'->'资料类型' @> ${JSON.stringify([query.materialType])}::jsonb`);
    }
    if (query.categoryTag) {
      conditions.push(arrayContains(opportunityItems.categoryTags, [query.categoryTag]));
    }
    if (query.flavorTag) {
      conditions.push(arrayContains(opportunityItems.flavorTags, [query.flavorTag]));
    }
    if (query.ingredientTag) {
      conditions.push(arrayContains(opportunityItems.ingredientTags, [query.ingredientTag]));
    }
    if (query.channelTag) {
      conditions.push(arrayContains(opportunityItems.channelTags, [query.channelTag]));
    }
    if (query.regionTag) {
      conditions.push(arrayContains(opportunityItems.regionTags, [query.regionTag]));
    }
    if (query.audienceTag) {
      conditions.push(arrayContains(opportunityItems.audienceTags, [query.audienceTag]));
    }
    if (query.scenarioTag) {
      conditions.push(arrayContains(opportunityItems.scenarioTags, [query.scenarioTag]));
    }
    if (query.priceBandTag) {
      conditions.push(arrayContains(opportunityItems.priceBandTags, [query.priceBandTag]));
    }

    // hasOriginal / isTranslationOnly 筛选存储在 matchBasis(text) 的 JSON _original 属性中
    // 数据库层面不好做 text→jsonb 查询，先查出数据再内存过滤
    const needOriginalFilter = query.hasOriginal || query.isTranslationOnly;

    if (query.dateField && (query.dateFrom || query.dateTo)) {
      const field = this.getDateColumn(query.dateField);
      if (query.dateFrom) {
        conditions.push(gte(field, query.dateFrom));
      }
      if (query.dateTo) {
        conditions.push(sql`${field} <= ${query.dateTo}`);
      }
    }

    if (query.recencyDays && query.recencyDays > 0) {
      const cutoff: Date = new Date(Date.now() - query.recencyDays * 24 * 60 * 60 * 1000);
      const field = query.dateField === 'publishDate'
        ? (opportunityItems.publishDate as unknown as typeof opportunityItems.lastSubstantiveUpdateAt)
        : opportunityItems.lastSubstantiveUpdateAt;
      conditions.push(gte(field, cutoff));
    }

    const view: string = query.view ?? 'all';
    if (view === 'deleted') {
      conditions.push(isNotNull(opportunityItems.deletedAt));
    } else {
      conditions.push(isNull(opportunityItems.deletedAt));
    }

    if (!query.includeDemo) {
      conditions.push(eq(opportunityItems.isDemo, false));
    }

    if (view === 'today_new') {
      const todayStart: Date = new Date(this.getTodayStartIso());
      conditions.push(gte(opportunityItems.createdAt, todayStart));
    } else if (view === 'week_changed') {
      const weekAgo: Date = new Date(this.getWeekAgoIso());
      conditions.push(gte(opportunityItems.lastSubstantiveUpdateAt, weekAgo));
    } else if (view === 'pending_verification') {
      conditions.push(
        or(
          eq(opportunityItems.verificationStatus, 'unverified'),
          eq(opportunityItems.verificationStatus, 'reported'),
        ) as SQL<unknown>,
      );
    } else if (view === 'linked_concepts') {
      conditions.push(
        sql`array_length(${opportunityItems.linkedConceptIds}, 1) > 0`,
      );
    }

    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    const offset: number = (page - 1) * pageSize;

    const whereClause = conditions.length > 0 ? and(...(conditions as any)) : undefined;

    const baseQuery = whereClause
      ? this.db.select().from(opportunityItems).where(whereClause)
      : this.db.select().from(opportunityItems);

    // hasOriginal / isTranslationOnly 是 matchBasis(text) 里的 JSON 字段
    // 需要查出后内存过滤，因此不取分页而是全量（数据量不大时可接受）
    let rows: ItemRow[];
    let total: number;

    if (needOriginalFilter) {
      const allRows: ItemRow[] = await baseQuery.orderBy(
        sql`${opportunityItems.lastSubstantiveUpdateAt} DESC NULLS LAST`,
        desc(opportunityItems.createdAt),
      );

      const filtered: ItemRow[] = allRows.filter((row: ItemRow) => {
        const parsed = this.parseMatchBasis(row.matchBasis ?? null);
        const original = parsed._original;
        const hasOriginal = !!(original && typeof original === 'object' && (original as Record<string, unknown>).title);
        const isTranslationOnly = !!(original && typeof original === 'object' && (original as Record<string, unknown>).isTranslationOnly === true);
        if (query.hasOriginal && !hasOriginal) return false;
        if (query.isTranslationOnly && !isTranslationOnly) return false;
        return true;
      });

      total = filtered.length;
      rows = filtered.slice(offset, offset + pageSize);
    } else {
      rows = await baseQuery
        .orderBy(
          sql`${opportunityItems.lastSubstantiveUpdateAt} DESC NULLS LAST`,
          desc(opportunityItems.createdAt),
        )
        .limit(pageSize)
        .offset(offset);

      const totalResult: { count: number }[] = whereClause
        ? await this.db.select({ count: count() }).from(opportunityItems).where(whereClause)
        : await this.db.select({ count: count() }).from(opportunityItems);
      total = totalResult[0]?.count ?? 0;
    }

    const items: OpportunityItem[] = rows.map((row: ItemRow): OpportunityItem =>
      this.rowToItem(row),
    );

    return { items, total, page, pageSize };
  }

  private getDateColumn(field: string): typeof opportunityItems.publishDate {
    switch (field) {
      case 'publishDate': return opportunityItems.publishDate;
      case 'eventDate': return opportunityItems.eventDate as unknown as typeof opportunityItems.publishDate;
      case 'firstFoundAt': return opportunityItems.firstFoundAt as unknown as typeof opportunityItems.publishDate;
      case 'lastCheckedAt': return opportunityItems.lastCheckedAt as unknown as typeof opportunityItems.publishDate;
      case 'lastSubstantiveUpdateAt': return opportunityItems.lastSubstantiveUpdateAt as unknown as typeof opportunityItems.publishDate;
      default: return opportunityItems.publishDate;
    }
  }

  async findOne(id: string): Promise<OpportunityItem> {
    const rows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(eq(opportunityItems.id, id))
      .limit(1);

    const row: ItemRow | undefined = rows[0];
    if (!row) {
      throw new NotFoundException('机会条目不存在');
    }
    const item: OpportunityItem = this.rowToItem(row);
    item.sources = await this.getSources(id);
    return item;
  }

  async findByIds(ids: string[]): Promise<OpportunityItem[]> {
    if (ids.length === 0) return [];
    const rows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(inArray(opportunityItems.id, ids));
    return rows.map((row: ItemRow) => this.rowToItem(row));
  }

  async getVersions(itemId: string): Promise<OpportunityItemVersion[]> {
    const rows = await this.db
      .select()
      .from(opportunityItemVersions)
      .where(eq(opportunityItemVersions.itemId, itemId))
      .orderBy(desc(opportunityItemVersions.version));

    return rows.map((row) => ({
      id: row.id,
      itemId: row.itemId,
      version: row.version,
      changeSummary: row.changeSummary,
      changedFields: row.changedFields as string[],
      sourceImpact: row.sourceImpact as OpportunityItemVersion['sourceImpact'],
      createdAt: row.createdAt.toISOString(),
      createdBy: row.createdBy ?? null,
    }));
  }

  private async generateStableCode(): Promise<string> {
    const year: number = new Date().getFullYear();
    const prefix: string = `OPP-${year}-`;
    const pattern: string = `^OPP-${year}-([0-9]+)$`;

    const result: { maxNum: number | null }[] = await this.db
      .select({
        maxNum: sql<number | null>`
          COALESCE(MAX(CAST(SUBSTRING(${opportunityItems.stableCode} FROM ${pattern}) AS INTEGER)), 0)
        `,
      })
      .from(opportunityItems)
      .where(sql`${opportunityItems.stableCode} ~ ${pattern}`);

    const maxNum: number = result[0]?.maxNum ?? 0;
    const nextNum: number = maxNum + 1;
    return `${prefix}${String(nextNum).padStart(4, '0')}`;
  }

  private extractPostgresErrorCode(error: unknown): string | undefined {
    let current: unknown = error;
    for (let depth: number = 0; depth < 4 && current && typeof current === 'object'; depth += 1) {
      const { code, cause } = current as { code?: unknown; cause?: unknown };
      if (typeof code === 'string') return code;
      current = cause;
    }
    return undefined;
  }

  private unchangedManualTags(existing: ItemRow): SQL {
    return sql`(not ('controlledTagging' = any(${opportunityItems.manualEditedFields})) or
      ${opportunityItems.controlledTagging} is not distinct from ${JSON.stringify(existing.controlledTagging)}::jsonb)`;
  }

  private async applyControlledTags(dto: CreateOpportunityItemDto | UpdateOpportunityItemDto, existing?: ItemRow): Promise<void> {
    try { assertAllowedLegacyTags(dto as unknown as Record<string, unknown>); }
    catch (error) { throw new BadRequestException(error instanceof Error ? error.message : '标签不在附件范围内'); }
    if (existing?.manualEditedFields.includes('controlledTagging') && existing.controlledTagging) {
      const tagging = existing.controlledTagging as ControlledTagging;
      Object.assign(dto, legacyTagProjection(tagging), { controlledTagging: tagging });
      return;
    }
    const sourceName = dto.sourceName ?? existing?.sourceName ?? '';
    const [source] = await this.db.select({ region: intelligenceSources.region }).from(intelligenceSources)
      .where(eq(intelligenceSources.sourceName, sourceName)).limit(1);
    const title = dto.title ?? existing?.title ?? '';
    const coreFacts = dto.coreFacts ?? existing?.coreFacts ?? '';
    const tagging = deriveControlledTags({ title, coreFacts, sourceName, sourceUrl: dto.sourceUrl ?? existing?.sourceUrl,
      originalTitle: existing && title === existing.title && !existing.manualEditedFields.includes('title') ? existing.originalTitle : undefined,
      originalCoreFacts: existing && coreFacts === existing.coreFacts && !existing.manualEditedFields.includes('coreFacts') ? existing.originalCoreFacts : undefined,
      sourceRegion: source?.region ?? undefined });
    // 已核对的正文摘录随原文链接保留；普通列表摘要更新不能抹掉正文依据。
    const oldTagging = existing?.controlledTagging as import('@shared/opportunity-tagging').ControlledTagging | null | undefined;
    if (existing && (dto.sourceUrl ?? existing.sourceUrl) === existing.sourceUrl && oldTagging && Array.isArray(oldTagging.evidence)) {
      for (const evidence of oldTagging.evidence.filter(e => e.field === 'articleBody')) {
        const group = evidence.group;
        const validGroup = Object.prototype.hasOwnProperty.call(TAG_DICTIONARY, group);
        if (!validGroup || !(TAG_DICTIONARY[group] as readonly string[]).includes(evidence.value)) continue;
        const values = tagging.groups[group] ??= [];
        if (!values.includes(evidence.value)) { values.push(evidence.value); tagging.evidence.push(evidence); }
      }
    }
    const articleBody = (dto as typeof dto & { articleBody?: string }).articleBody;
    if (articleBody && !existing?.manualEditedFields?.some(field => ['controlledTagging','categoryTags','flavorTags','ingredientTags','regionTags','audienceTags','scenarioTags'].includes(field))) mergeArticleBodyTags(tagging, articleBody, title, dto.sourceUrl ?? existing?.sourceUrl ?? '');
    Object.assign(dto, legacyTagProjection(tagging), { controlledTagging: tagging });
  }

  private readonly importingLinks = new Map<string, Promise<OpportunityItem>>();

  async importLink(raw: string, userId: string): Promise<OpportunityItem> {
    const url = publicLink(raw).href;
    const pending = this.importingLinks.get(url);
    if (pending) return pending;
    const read = async () => {
      const find = async (link: string) => {
        const [row] = await this.db.select().from(opportunityItems).where(or(eq(opportunityItems.canonicalUrl, link), eq(opportunityItems.sourceUrl, link))).limit(1);
        if (row?.deletedAt) throw new ConflictException('该链接已有已删除条目，可在已删除列表恢复');
        return row && this.rowToItem(row);
      };
      const existing = await find(url);
      if (existing) return existing;
      let draft;
      try { draft = await readProductLink(url); }
      catch (e) {
        if (e instanceof BadRequestException) throw e;
        throw new BadRequestException('暂时无法读取该网站，请重试或改用公开的新品介绍链接');
      }
      const redirected = draft.canonicalUrl !== url && await find(draft.canonicalUrl);
      return redirected || this.create(draft, userId);
    };
    const result = read();
    this.importingLinks.set(url, result);
    try { return await result; } finally { this.importingLinks.delete(url); }
  }

  async create(dto: CreateOpportunityItemDto, userId?: string): Promise<OpportunityItem> {
    const now: Date = new Date();

    await this.applyControlledTags(dto);
    const tagDefaults = {
      regionTags: dto.regionTags ?? [],
      audienceTags: dto.audienceTags ?? [],
      scenarioTags: dto.scenarioTags ?? [],
      categoryTags: dto.categoryTags ?? [],
      flavorTags: dto.flavorTags ?? [],
      ingredientTags: dto.ingredientTags ?? [],
      channelTags: dto.channelTags ?? [],
      priceBandTags: dto.priceBandTags ?? [],
    };

    let row: ItemRow | null = null;
    const maxRetries: number = 3;

    for (let attempt: number = 0; attempt < maxRetries; attempt += 1) {
      const stableCode: string = await this.generateStableCode();
      try {
        const inserted: ItemRow[] = await this.db
          .insert(opportunityItems)
          .values({
            stableCode,
            title: dto.title,
            contentType: dto.contentType,
            objectName: dto.objectName,
            region: dto.region ?? '中国',
            eventRegion: dto.eventRegion ?? '未知',
            isLead: dto.isLead ?? false,
            coreFacts: dto.coreFacts,
            sourceName: dto.sourceName,
            sourceUrl: dto.sourceUrl ?? '',
            sourceNature: dto.sourceNature ?? 'industry_media',
            publishDate: dto.publishDate
              ? (dto.publishDate as Date).toISOString().slice(0, 10)
              : null,
            eventDate: dto.eventDate
              ? (dto.eventDate as Date).toISOString().slice(0, 10)
              : null,
            firstFoundAt: now,
            lastCheckedAt: now,
            lastSubstantiveUpdateAt: now,
            verificationStatus: dto.verificationStatus ?? 'unverified',
            unconfirmedItems: dto.unconfirmedItems ?? '',
            weilongImplication: dto.weilongImplication ?? '',
            eventFingerprint: dto.eventFingerprint ?? null,
            ...tagDefaults,
            controlledTagging: dto.controlledTagging,
            applicationRole: dto.applicationRole ?? null,
            applicableFood: dto.applicableFood ?? null,
            processLimits: dto.processLimits ?? null,
            ingredientEvidence: dto.ingredientEvidence ?? null,
            domesticUseVerification: dto.domesticUseVerification ?? null,
            relatedItemIds: dto.relatedItemIds ?? [],
            eventId: dto.eventId ?? null,
            canonicalUrl: dto.canonicalUrl ?? null,
            dataStatisticalPeriod: '',
            deletedCode: '',
          })
          .returning();
        row = inserted[0];
        break;
      } catch (error: unknown) {
        const code: string | undefined = this.extractPostgresErrorCode(error);
        if (code === '23505' && attempt < maxRetries - 1) {
          continue;
        }
        throw error;
      }
    }

    if (!row) {
      throw new ConflictException('生成稳定编号失败，请重试');
    }

    const allBusinessFields: string[] = SUBSTANTIVE_FIELDS.map((f) => String(f));
    await this.db.insert(opportunityItemVersions).values({
      itemId: row.id,
      version: 1,
      changeSummary: '初始录入',
      changedFields: allBusinessFields,
      sourceImpact: 'no_change',
      ...(userId ? { createdBy: userId } : {}),
    });

    if (dto.articleTitle) {
      await this.db.insert(opportunityItemSources).values({
        itemId: row.id,
        publisher: dto.sourceName,
        articleTitle: dto.articleTitle,
        sourceUrl: dto.sourceUrl ?? '',
        sourceNature: dto.sourceNature ?? 'industry_media',
        isMediaRelay: false,
        reportPublishDate: dto.publishDate
          ? (dto.publishDate as Date).toISOString().slice(0, 10)
          : null,
        dataStatisticalPeriod: '',
        sortOrder: 0,
      });
    }

    return this.rowToItem(row);
  }

  private detectSubstantiveChanges(
    existing: ItemRow,
    dto: UpdateOpportunityItemDto,
  ): string[] {
    const changed: string[] = [];

    const fieldMapping: [keyof UpdateOpportunityItemDto, keyof ItemRow][] = [
      ['title', 'title'],
      ['contentType', 'contentType'],
      ['objectName', 'objectName'],
      ['region', 'region'],
      ['eventRegion', 'eventRegion'],
      ['coreFacts', 'coreFacts'],
      ['sourceName', 'sourceName'],
      ['sourceUrl', 'sourceUrl'],
      ['sourceNature', 'sourceNature'],
      ['publishDate', 'publishDate'],
      ['eventDate', 'eventDate'],
      ['verificationStatus', 'verificationStatus'],
      ['unconfirmedItems', 'unconfirmedItems'],
      ['weilongImplication', 'weilongImplication'],
      ['regionTags', 'regionTags'],
      ['audienceTags', 'audienceTags'],
      ['scenarioTags', 'scenarioTags'],
      ['categoryTags', 'categoryTags'],
      ['flavorTags', 'flavorTags'],
      ['ingredientTags', 'ingredientTags'],
      ['channelTags', 'channelTags'],
      ['priceBandTags', 'priceBandTags'],
      ['applicationRole', 'applicationRole'],
      ['applicableFood', 'applicableFood'],
      ['processLimits', 'processLimits'],
      ['ingredientEvidence', 'ingredientEvidence'],
      ['domesticUseVerification', 'domesticUseVerification'],
      ['relatedItemIds', 'relatedItemIds'],
    ];

    for (const [dtoKey, rowKey] of fieldMapping) {
      const dtoVal = dto[dtoKey];
      if (dtoVal === undefined) continue;

      const rowVal = existing[rowKey];

      if (Array.isArray(dtoVal) && Array.isArray(rowVal)) {
        const dtoArr: string[] = dtoVal as string[];
        const rowArr: string[] = rowVal as string[];
        if (
          dtoArr.length !== rowArr.length ||
          dtoArr.some((v: string, i: number) => v !== rowArr[i])
        ) {
          changed.push(String(dtoKey));
        }
        continue;
      }

      if (dtoVal instanceof Date && typeof rowVal === 'string') {
        const dtoStr: string = (dtoVal as Date).toISOString().slice(0, 10);
        if (dtoStr !== rowVal) {
          changed.push(String(dtoKey));
        }
        continue;
      }
      if (dtoVal instanceof Date && rowVal instanceof Date) {
        if (dtoVal.getTime() !== rowVal.getTime()) {
          changed.push(String(dtoKey));
        }
        continue;
      }

      if (dtoVal !== rowVal) {
        changed.push(String(dtoKey));
      }
    }

    return changed;
  }

  private buildUpdatePatch(dto: UpdateOpportunityItemDto): Partial<typeof opportunityItems.$inferInsert> {
    const patch: Partial<typeof opportunityItems.$inferInsert> = {};

    if (dto.controlledTagging !== undefined) patch.controlledTagging = dto.controlledTagging;
    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.contentType !== undefined) patch.contentType = dto.contentType;
    if (dto.objectName !== undefined) patch.objectName = dto.objectName;
    if (dto.region !== undefined) patch.region = dto.region;
    if (dto.eventRegion !== undefined) patch.eventRegion = dto.eventRegion;
    if (dto.isLead !== undefined) patch.isLead = dto.isLead;
    if (dto.coreFacts !== undefined) patch.coreFacts = dto.coreFacts;
    if (dto.sourceName !== undefined) patch.sourceName = dto.sourceName;
    if (dto.sourceUrl !== undefined) patch.sourceUrl = dto.sourceUrl;
    if (dto.sourceNature !== undefined) patch.sourceNature = dto.sourceNature;
    if (dto.publishDate !== undefined)
      patch.publishDate = dto.publishDate
        ? (dto.publishDate as Date).toISOString().slice(0, 10)
        : null;
    if (dto.eventDate !== undefined)
      patch.eventDate = dto.eventDate
        ? (dto.eventDate as Date).toISOString().slice(0, 10)
        : null;
    if (dto.verificationStatus !== undefined) patch.verificationStatus = dto.verificationStatus;
    if (dto.unconfirmedItems !== undefined) patch.unconfirmedItems = dto.unconfirmedItems;
    if (dto.weilongImplication !== undefined) patch.weilongImplication = dto.weilongImplication;
    if (dto.regionTags !== undefined) patch.regionTags = dto.regionTags;
    if (dto.audienceTags !== undefined) patch.audienceTags = dto.audienceTags;
    if (dto.scenarioTags !== undefined) patch.scenarioTags = dto.scenarioTags;
    if (dto.categoryTags !== undefined) patch.categoryTags = dto.categoryTags;
    if (dto.flavorTags !== undefined) patch.flavorTags = dto.flavorTags;
    if (dto.ingredientTags !== undefined) patch.ingredientTags = dto.ingredientTags;
    if (dto.channelTags !== undefined) patch.channelTags = dto.channelTags;
    if (dto.priceBandTags !== undefined) patch.priceBandTags = dto.priceBandTags;
    if (dto.applicationRole !== undefined) patch.applicationRole = dto.applicationRole;
    if (dto.applicableFood !== undefined) patch.applicableFood = dto.applicableFood;
    if (dto.processLimits !== undefined) patch.processLimits = dto.processLimits;
    if (dto.ingredientEvidence !== undefined) patch.ingredientEvidence = dto.ingredientEvidence;
    if (dto.domesticUseVerification !== undefined)
      patch.domesticUseVerification = dto.domesticUseVerification;
    if (dto.relatedItemIds !== undefined) patch.relatedItemIds = dto.relatedItemIds;
    if (dto.eventId !== undefined) patch.eventId = dto.eventId;
    if (dto.canonicalUrl !== undefined) patch.canonicalUrl = dto.canonicalUrl;
    if (dto.manualEditedFields !== undefined)
      patch.manualEditedFields = dto.manualEditedFields;

    return patch;
  }

  async updateTags(id: string, input: unknown, userId: string): Promise<OpportunityItem> {
    if (!Array.isArray(input) || !input.length || input.length > Object.keys(TAG_DICTIONARY).length) {
      throw new BadRequestException('请选择要修改的标签');
    }
    const seen = new Set<string>();
    const edits: TagGroupEdit[] = input.map(edit => {
      if (!edit || typeof edit.group !== 'string' || !Object.prototype.hasOwnProperty.call(TAG_DICTIONARY, edit.group) || seen.has(edit.group)) {
        throw new BadRequestException('标签维度无效或重复');
      }
      const group = edit.group as TagGroupEdit['group'];
      const allowed: readonly string[] = TAG_DICTIONARY[group];
      for (const values of [edit.before, edit.values]) {
        if (!Array.isArray(values) || values.length > allowed.length || values.some(value => !allowed.includes(value)) ||
            new Set(values).size !== values.length) throw new BadRequestException(`${group}只能选择字典内的标签`);
      }
      seen.add(group);
      return { group, before: edit.before, values: edit.values };
    });
    return this.db.transaction(async tx => {
      const [row] = await tx.select().from(opportunityItems).where(eq(opportunityItems.id, id)).for('update');
      if (!row || row.deletedAt) throw new NotFoundException('条目已删除或不存在');
      const tagging: ControlledTagging = (row.controlledTagging as ControlledTagging | null) ??
        { version: TAG_SPEC_VERSION, groups: {}, evidence: [], markets: [], notes: [], primaryMaterialType: null };
      const changed: string[] = [];
      const manual = tagging.manuallyAdded ??= {};
      for (const { group, before, values } of edits) {
        const current = tagging.groups[group] ?? [];
        if (JSON.stringify(current) === JSON.stringify(values)) continue;
        if (JSON.stringify(current) !== JSON.stringify(before)) throw new ConflictException(`${group}标签已变化，请重新打开编辑`);
        if (values.length) tagging.groups[group] = values;
        else delete tagging.groups[group];
        const additions = values.filter(value => !current.includes(value) || manual[group]?.includes(value));
        if (additions.length) manual[group] = additions;
        else delete manual[group];
        changed.push(group);
      }
      if (!changed.length) return this.rowToItem(row);
      tagging.primaryMaterialType = tagging.groups['资料类型']?.[0] ?? null;
      const oldEvidence = tagging.evidence;
      tagging.evidence = oldEvidence.filter(e => tagging.groups[e.group]?.includes(e.value));
      tagging.markets = tagging.markets.flatMap(market => {
        const evidenceIndex = tagging.evidence.indexOf(oldEvidence[market.evidenceIndex]);
        return evidenceIndex >= 0 && tagging.groups['市场角色']?.includes(market.role) && tagging.groups['地区层级']?.includes(market.region)
          ? [{ ...market, evidenceIndex }] : [];
      });
      tagging.notes = tagging.notes.filter(note => !note.includes('标签留空') &&
        (!note.startsWith('营养宣称来自原文') || tagging.evidence.some(e => e.group === '营养宣称')));
      const now = new Date();
      const [updated] = await tx.update(opportunityItems).set({
        controlledTagging: tagging, ...legacyTagProjection(tagging),
        manualEditedFields: [...new Set([...row.manualEditedFields, 'controlledTagging'])],
        updatedAt: now, lastSubstantiveUpdateAt: now,
      }).where(eq(opportunityItems.id, id)).returning();
      const [latest] = await tx.select({ version: sql<number>`coalesce(max(${opportunityItemVersions.version}), 0)` })
        .from(opportunityItemVersions).where(eq(opportunityItemVersions.itemId, id));
      await tx.insert(opportunityItemVersions).values({ itemId: id, version: latest.version + 1, createdBy: userId,
        changeSummary: '人工修改标签：' + changed.join('、'), changedFields: ['controlledTagging'], sourceImpact: 'refined' });
      return this.rowToItem(updated);
    });
  }

  async update(
    id: string,
    dto: UpdateOpportunityItemDto,
    userId?: string,
  ): Promise<OpportunityItem> {
    const existingRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(eq(opportunityItems.id, id))
      .limit(1);

    const existing: ItemRow | undefined = existingRows[0];
    if (!existing) {
      throw new NotFoundException('机会条目不存在');
    }

    if (Object.keys(this.buildUpdatePatch(dto)).length === 0) {
      throw new BadRequestException('未提供可更新字段');
    }
    await this.applyControlledTags(dto, existing);
    const patch: Partial<typeof opportunityItems.$inferInsert> = this.buildUpdatePatch(dto);

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('未提供可更新字段');
    }

    const substantiveChanges: string[] = this.detectSubstantiveChanges(existing, dto);
    const hasSubstantiveChange: boolean = substantiveChanges.length > 0;

    const existingManualFields: string[] = existing.manualEditedFields ?? [];
    const changedFieldKeys = Object.keys(patch).filter(key => !['controlledTagging','categoryTags','flavorTags','ingredientTags','regionTags','audienceTags','scenarioTags','channelTags','priceBandTags'].includes(key));
    const mergedManual: string[] = [...new Set([...existingManualFields, ...changedFieldKeys])];
    if (dto.verificationStatus === 'verified' && !mergedManual.includes('verificationStatus')) {
      mergedManual.push('verificationStatus');
    }
    if (mergedManual.length > existingManualFields.length || existingManualFields.includes('controlledTagging')) {
      patch.manualEditedFields = mergedManual;
    }

    const now: Date = new Date();
    patch.lastCheckedAt = now;
    patch.updatedAt = now;

    if (hasSubstantiveChange) {
      patch.lastSubstantiveUpdateAt = now;
    }

    const updated: ItemRow[] = await this.db
      .update(opportunityItems)
      .set(patch)
      .where(and(eq(opportunityItems.id, id), this.unchangedManualTags(existing)))
      .returning();

    const row: ItemRow | undefined = updated[0];
    if (!row) {
      throw new ConflictException('条目已变更，请刷新后重试');
    }

    if (hasSubstantiveChange) {
      const currentVersionResult: { version: number }[] = await this.db
        .select({ version: sql<number>`max(${opportunityItemVersions.version})` })
        .from(opportunityItemVersions)
        .where(eq(opportunityItemVersions.itemId, id));
      const currentVersion: number = currentVersionResult[0]?.version ?? 0;
      const nextVersion: number = currentVersion + 1;

      await this.db.insert(opportunityItemVersions).values({
        itemId: id,
        version: nextVersion,
        changeSummary: '手动更新',
        changedFields: substantiveChanges,
        sourceImpact: 'refined',
        ...(userId ? { createdBy: userId } : {}),
      });
    }

    return this.rowToItem(row);
  }

  async getSources(itemId: string): Promise<OpportunityItemSource[]> {
    const rows: SourceRow[] = await this.db
      .select()
      .from(opportunityItemSources)
      .where(eq(opportunityItemSources.itemId, itemId))
      .orderBy(
        asc(opportunityItemSources.sortOrder),
        asc(opportunityItemSources.createdAt),
      );
    return rows.map((row: SourceRow) => this.sourceRowToSource(row));
  }

  async addSource(
    itemId: string,
    dto: { publisher: string; articleTitle: string; sourceUrl: string; sourceNature?: string; isMediaRelay?: boolean; reportPublishDate?: Date | null; dataStatisticalPeriod?: string; sortOrder?: number },
  ): Promise<OpportunityItemSource> {
    const itemRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(eq(opportunityItems.id, itemId))
      .limit(1);
    if (itemRows.length === 0) {
      throw new NotFoundException('机会条目不存在');
    }

    const inserted: SourceRow[] = await this.db
      .insert(opportunityItemSources)
      .values({
        itemId,
        publisher: dto.publisher,
        articleTitle: dto.articleTitle,
        sourceUrl: dto.sourceUrl,
        sourceNature: dto.sourceNature ?? 'industry_media',
        isMediaRelay: dto.isMediaRelay ?? false,
        reportPublishDate: dto.reportPublishDate
          ? dto.reportPublishDate.toISOString().slice(0, 10)
          : null,
        dataStatisticalPeriod: dto.dataStatisticalPeriod ?? '',
        sortOrder: dto.sortOrder ?? 0,
      })
      .returning();

    return this.sourceRowToSource(inserted[0]);
  }

  async updateSource(
    sourceId: string,
    dto: { publisher?: string; articleTitle?: string; sourceUrl?: string; sourceNature?: string; isMediaRelay?: boolean; reportPublishDate?: Date | null; dataStatisticalPeriod?: string; sortOrder?: number },
  ): Promise<OpportunityItemSource> {
    const patch: Partial<typeof opportunityItemSources.$inferInsert> = {};
    if (dto.publisher !== undefined) patch.publisher = dto.publisher;
    if (dto.articleTitle !== undefined) patch.articleTitle = dto.articleTitle;
    if (dto.sourceUrl !== undefined) patch.sourceUrl = dto.sourceUrl;
    if (dto.sourceNature !== undefined) patch.sourceNature = dto.sourceNature;
    if (dto.isMediaRelay !== undefined) patch.isMediaRelay = dto.isMediaRelay;
    if (dto.reportPublishDate !== undefined)
      patch.reportPublishDate = dto.reportPublishDate
        ? dto.reportPublishDate.toISOString().slice(0, 10)
        : null;
    if (dto.dataStatisticalPeriod !== undefined)
      patch.dataStatisticalPeriod = dto.dataStatisticalPeriod;
    if (dto.sortOrder !== undefined) patch.sortOrder = dto.sortOrder;

    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('未提供可更新字段');
    }

    const updated: SourceRow[] = await this.db
      .update(opportunityItemSources)
      .set(patch)
      .where(eq(opportunityItemSources.id, sourceId))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('来源不存在');
    }

    return this.sourceRowToSource(updated[0]);
  }

  async deleteSource(sourceId: string): Promise<void> {
    const deleted: { id: string }[] = await this.db
      .delete(opportunityItemSources)
      .where(eq(opportunityItemSources.id, sourceId))
      .returning({ id: opportunityItemSources.id });

    if (deleted.length === 0) {
      throw new NotFoundException('来源不存在');
    }
  }

  async setSources(
    itemId: string,
    sources: { publisher: string; articleTitle: string; sourceUrl: string; sourceNature?: string; isMediaRelay?: boolean; reportPublishDate?: Date | null; dataStatisticalPeriod?: string; sortOrder?: number }[],
  ): Promise<OpportunityItemSource[]> {
    const itemRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(eq(opportunityItems.id, itemId))
      .limit(1);
    if (itemRows.length === 0) {
      throw new NotFoundException('机会条目不存在');
    }

    await this.db
      .delete(opportunityItemSources)
      .where(eq(opportunityItemSources.itemId, itemId));

    if (sources.length === 0) return [];

    const values = sources.map((s, i) => ({
      itemId,
      publisher: s.publisher,
      articleTitle: s.articleTitle,
      sourceUrl: s.sourceUrl,
      sourceNature: s.sourceNature ?? 'industry_media',
      isMediaRelay: s.isMediaRelay ?? false,
      reportPublishDate: s.reportPublishDate
        ? s.reportPublishDate.toISOString().slice(0, 10)
        : null,
      dataStatisticalPeriod: s.dataStatisticalPeriod ?? '',
      sortOrder: s.sortOrder ?? i,
    }));

    const inserted: SourceRow[] = await this.db
      .insert(opportunityItemSources)
      .values(values as unknown as typeof opportunityItemSources.$inferInsert[])
      .returning();

    return inserted
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((row: SourceRow) => this.sourceRowToSource(row));
  }

  async softDelete(
    id: string,
    userId: string,
    deletedCode?: string,
  ): Promise<OpportunityItem> {
    const existingRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(and(eq(opportunityItems.id, id), isNull(opportunityItems.deletedAt)))
      .limit(1);

    const existing: ItemRow | undefined = existingRows[0];
    if (!existing) {
      throw new NotFoundException('机会条目不存在或已删除');
    }

    const now: Date = new Date();
    const updated: ItemRow[] = await this.db
      .update(opportunityItems)
      .set({
        deletedAt: now,
        deletedBy: userId,
        deletedCode: deletedCode ?? 'manual',
        deletedFingerprint: existing.eventFingerprint ?? undefined,
        updatedAt: now,
      })
      .where(eq(opportunityItems.id, id))
      .returning();

    const row: ItemRow | undefined = updated[0];
    if (!row) {
      throw new NotFoundException('机会条目不存在');
    }

    return this.rowToItem(row);
  }

  async restore(id: string, userId: string): Promise<OpportunityItem> {
    const existingRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(and(eq(opportunityItems.id, id), isNotNull(opportunityItems.deletedAt)))
      .limit(1);

    const existing: ItemRow | undefined = existingRows[0];
    if (!existing) {
      throw new NotFoundException('机会条目不存在或未删除');
    }

    const now: Date = new Date();
    const updated: ItemRow[] = await this.db
      .update(opportunityItems)
      .set({
        deletedAt: null,
        deletedBy: null,
        deletedCode: '',
        deletedFingerprint: null,
        updatedAt: now,
      })
      .where(eq(opportunityItems.id, id))
      .returning();

    const row: ItemRow | undefined = updated[0];
    if (!row) {
      throw new NotFoundException('机会条目不存在');
    }

    return this.rowToItem(row);
  }

  async remove(id: string): Promise<void> {
    const deleted: { id: string }[] = await this.db
      .delete(opportunityItems)
      .where(eq(opportunityItems.id, id))
      .returning({ id: opportunityItems.id });

    if (deleted.length === 0) {
      throw new NotFoundException('机会条目不存在');
    }
  }

  async upsertByFingerprint(
    dto: UpsertOpportunityItemDto,
    userId?: string,
    options: { preserveTranslation: boolean } = { preserveTranslation: true },
  ): Promise<UpsertOpportunityItemResponse> {
    const existingRows: ItemRow[] = await this.db
      .select()
      .from(opportunityItems)
      .where(eq(opportunityItems.eventFingerprint, dto.eventFingerprint))
      .limit(1);

    let existing: ItemRow | undefined = existingRows[0];

    if (existing && existing.deletedAt) {
      return {
        item: this.rowToItem(existing),
        action: 'duplicate_skipped',
      };
    }

    if (!existing && dto.canonicalUrl) {
      const deletedByCanonical: ItemRow[] = await this.db
        .select()
        .from(opportunityItems)
        .where(
          and(
            eq(opportunityItems.canonicalUrl, dto.canonicalUrl),
            isNotNull(opportunityItems.deletedAt),
          ),
        )
        .limit(1);
      if (deletedByCanonical.length > 0) {
        return {
          item: this.rowToItem(deletedByCanonical[0]),
          action: 'duplicate_skipped',
        };
      }
    }

    if (!existing) {
      const item: OpportunityItem = await this.create(dto, userId);
      return {
        item,
        action: 'created',
        version: 1,
      };
    }

    const manualProtected: string[] = existing.manualEditedFields ?? [];
    const resetOriginal: Partial<typeof opportunityItems.$inferInsert> = {};
    if (options?.preserveTranslation) {
      dto = { ...dto };
      // The collector sees the source text again on every check. Compare it with
      // the stored original and keep the Chinese display text for unchanged fields.
      for (const [field, original] of [['title', 'originalTitle'], ['coreFacts', 'originalCoreFacts']] as const) {
        if (manualProtected.includes(field) || !existing[original]) continue;
        if (dto[field] === existing[original]) dto[field] = existing[field];
        else if (dto[field] !== existing[field]) resetOriginal[original] = null;
      }
      if (dto.title === existing.title && dto.coreFacts === existing.coreFacts) {
        // A taxonomy policy change alone is not a new market event.
        dto.contentType = existing.contentType as ContentType;
      }
    }

    await this.applyControlledTags(dto, existing);
    const allChanges: string[] = this.detectSubstantiveChanges(existing, dto);

    if (allChanges.length === 0) {
      const hasBody = Boolean((dto as typeof dto & { articleBody?: string }).articleBody) && !existing.manualEditedFields?.some(field => ['controlledTagging','categoryTags','flavorTags','ingredientTags','regionTags','audienceTags','scenarioTags'].includes(field));
      const { channelTags: _channelTags, priceBandTags: _priceBandTags, ...bodyProjection } = hasBody ? legacyTagProjection(dto.controlledTagging!) : { channelTags: [], priceBandTags: [] };
      await this.db
        .update(opportunityItems)
        .set({ lastCheckedAt: new Date(), ...(hasBody ? { controlledTagging: dto.controlledTagging, ...bodyProjection } : {}) })
        .where(and(eq(opportunityItems.id, existing.id), hasBody ? this.unchangedManualTags(existing) : undefined));

      const refreshedRows: ItemRow[] = await this.db
        .select()
        .from(opportunityItems)
        .where(eq(opportunityItems.id, existing.id))
        .limit(1);

      return {
        item: this.rowToItem(refreshedRows[0]),
        action: 'non_substantive_checked',
      };
    }

    const sourceFieldNames: string[] = SOURCE_ONLY_FIELDS.map((f) => String(f));
    const substantiveChanges: string[] = allChanges.filter(
      (f: string) => !sourceFieldNames.includes(f),
    );
    const sourceChanges: string[] = allChanges.filter((f: string) =>
      sourceFieldNames.includes(f),
    );

    if (substantiveChanges.length === 0 && sourceChanges.length > 0) {
      const now: Date = new Date();
      const patch: Partial<typeof opportunityItems.$inferInsert> =
        this.buildUpdatePatch(dto);
      for (const field of manualProtected) {
        const key = field as keyof typeof patch;
        if (key in patch) {
          delete patch[key];
        }
      }
      patch.lastCheckedAt = now;
      Object.assign(patch, resetOriginal);

      const updated: ItemRow[] = await this.db
        .update(opportunityItems)
        .set(patch)
        .where(and(eq(opportunityItems.id, existing.id), this.unchangedManualTags(existing)))
        .returning();

      if (!updated.length) throw new ConflictException('标签刚被人工修改，请重试');
      return {
        item: this.rowToItem(updated[0]),
        action: 'source_only_updated',
      };
    }

    const now: Date = new Date();
    const patch: Partial<typeof opportunityItems.$inferInsert> = this.buildUpdatePatch(dto);
    for (const field of manualProtected) {
      const key = field as keyof typeof patch;
      if (key in patch) {
        delete patch[key];
      }
    }
    patch.lastCheckedAt = now;
    patch.lastSubstantiveUpdateAt = now;
    Object.assign(patch, resetOriginal);

    const updated: ItemRow[] = await this.db
      .update(opportunityItems)
      .set(patch)
      .where(and(eq(opportunityItems.id, existing.id), this.unchangedManualTags(existing)))
      .returning();

    if (!updated.length) throw new ConflictException('标签刚被人工修改，请重试');
    const currentVersionResult: { version: number }[] = await this.db
      .select({ version: sql<number>`max(${opportunityItemVersions.version})` })
      .from(opportunityItemVersions)
      .where(eq(opportunityItemVersions.itemId, existing.id));
    const currentVersion: number = currentVersionResult[0]?.version ?? 0;
    const nextVersion: number = currentVersion + 1;

    await this.db.insert(opportunityItemVersions).values({
      itemId: existing.id,
      version: nextVersion,
      changeSummary: dto.changeSummary,
      changedFields: substantiveChanges,
      sourceImpact: 'refined',
      ...(userId ? { createdBy: userId } : {}),
    });

    return {
      item: this.rowToItem(updated[0]),
      action: 'substantively_updated',
      version: nextVersion,
    };
  }

  async getStats(): Promise<OpportunityStats> {
    const baseWhere = and(
      isNull(opportunityItems.deletedAt),
      eq(opportunityItems.isDemo, false),
    );

    const totalResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(baseWhere);
    const total: number = totalResult[0]?.count ?? 0;

    const deletedResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(isNotNull(opportunityItems.deletedAt));
    const deletedCount: number = deletedResult[0]?.count ?? 0;

    const demoResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(and(isNull(opportunityItems.deletedAt), eq(opportunityItems.isDemo, true)));
    const demoCount: number = demoResult[0]?.count ?? 0;

    const byContentTypeRaw: { contentType: string; count: number }[] = await this.db
      .select({
        contentType: opportunityItems.contentType,
        count: count(),
      })
      .from(opportunityItems)
      .where(baseWhere)
      .groupBy(opportunityItems.contentType);

    const byContentType: Record<string, number> = {};
    for (const ct of CONTENT_TYPES) {
      byContentType[ct] = 0;
    }
    for (const row of byContentTypeRaw) {
      byContentType[row.contentType] = row.count;
    }

    const byVerificationRaw: { verificationStatus: string; count: number }[] = await this.db
      .select({
        verificationStatus: opportunityItems.verificationStatus,
        count: count(),
      })
      .from(opportunityItems)
      .where(baseWhere)
      .groupBy(opportunityItems.verificationStatus);

    const byVerificationStatus: Record<string, number> = {};
    for (const vs of VERIFICATION_STATUSES) {
      byVerificationStatus[vs] = 0;
    }
    for (const row of byVerificationRaw) {
      byVerificationStatus[row.verificationStatus] = row.count;
    }

    const todayStart: Date = new Date(this.getTodayStartIso());
    const todayNewResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(and(baseWhere, gte(opportunityItems.createdAt, todayStart)));
    const todayNew: number = todayNewResult[0]?.count ?? 0;

    const weekAgo: Date = new Date(this.getWeekAgoIso());
    const weekChangedResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(and(baseWhere, gte(opportunityItems.lastSubstantiveUpdateAt, weekAgo)));
    const weekChanged: number = weekChangedResult[0]?.count ?? 0;

    const pendingResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(
        and(
          baseWhere,
          or(
            eq(opportunityItems.verificationStatus, 'unverified'),
            eq(opportunityItems.verificationStatus, 'reported'),
          ),
        ),
      );
    const pendingVerification: number = pendingResult[0]?.count ?? 0;

    const lastCheckRunRows: typeof intelligenceCheckRuns.$inferSelect[] = await this.db
      .select()
      .from(intelligenceCheckRuns)
      .orderBy(desc(intelligenceCheckRuns.runTime))
      .limit(1);

    let lastCheckRun: IntelligenceCheckRun | null = null;
    if (lastCheckRunRows.length > 0) {
      const r = lastCheckRunRows[0];
      lastCheckRun = {
        id: r.id,
        runTime: r.runTime.toISOString(),
        runType: r.runType as IntelligenceCheckRun['runType'],
        status: r.status as CheckRunStatus,
        newCount: r.newCount,
        updatedCount: r.updatedCount,
        duplicateCount: r.duplicateCount,
        pendingVerificationCount: r.pendingVerificationCount,
        coverageGaps: r.coverageGaps,
        failReason: r.failReason,
        durationMs: r.durationMs,
        sourceCountTotal: r.sourceCountTotal,
        sourceCountSuccess: r.sourceCountSuccess,
        sourceCountManual: r.sourceCountManual,
        sourceCountFailed: r.sourceCountFailed,
        sourceCountUnadapted: r.sourceCountUnadapted,
        substantiveChangeCount: r.substantiveChangeCount,
        translationChangeCount: r.translationChangeCount,
        sourceMaintenanceCount: r.sourceMaintenanceCount,
      };
    }

    return {
      total,
      deletedCount,
      demoCount,
      byContentType: byContentType as Record<ContentType, number>,
      byVerificationStatus: byVerificationStatus as Record<VerificationStatus, number>,
      todayNew,
      weekChanged,
      pendingVerification,
      lastCheckRun,
    };
  }

  async addLinkedConcept(itemId: string, conceptId: string): Promise<OpportunityItem> {
    return this.db.transaction(async tx => {
      const [card] = await tx.select({ id: conceptCards.id }).from(conceptCards)
        .where(and(eq(conceptCards.id, conceptId), isNull(conceptCards.deletedAt))).for('share');
      if (!card) throw new NotFoundException('概念卡不存在');
      const [item] = await tx.select().from(opportunityItems).where(eq(opportunityItems.id, itemId)).for('update');
      if (!item) throw new NotFoundException('机会条目不存在');
      if (item.linkedConceptIds.includes(conceptId)) return this.rowToItem(item);
      const [updated] = await tx.update(opportunityItems).set({
        linkedConceptIds: [...item.linkedConceptIds, conceptId], updatedAt: new Date(),
      }).where(eq(opportunityItems.id, itemId)).returning();
      return this.rowToItem(updated);
    });
  }

  async migrateFromTrendSignals(): Promise<void> {
    const existingCountResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(opportunityItems)
      .where(sql`${opportunityItems.stableCode} LIKE '%TS%'`);
    const existingCount: number = existingCountResult[0]?.count ?? 0;

    if (existingCount > 0) {
      this.logger.log(`历史迁移项已存在（${existingCount} 条），跳过迁移`);
      return;
    }

    const allSignals: typeof trendSignals.$inferSelect[] = await this.db
      .select()
      .from(trendSignals)
      .orderBy(trendSignals.id);

    if (allSignals.length === 0) {
      this.logger.log('trend_signals 表为空，跳过迁移');
      return;
    }

    const year: number = new Date().getFullYear();
    const now: Date = new Date();

    const insertRows: Partial<typeof opportunityItems.$inferInsert>[] = allSignals.map(
      (signal: typeof trendSignals.$inferSelect, index: number) => {
        const seq: string = String(index + 1).padStart(3, '0');
        const stableCode: string = `OPP-${year}-TS${seq}`;
        const tagging = deriveControlledTags({ title: signal.title, coreFacts: signal.coreData, sourceName: signal.source });
        return {
          stableCode,
          title: signal.title,
          contentType: 'industry_trend',
          objectName: signal.source,
          region: '中国',
          coreFacts: signal.coreData,
          sourceName: signal.source,
          sourceUrl: '',
          sourceNature: 'industry_media',
          verificationStatus: 'unverified',
          unconfirmedItems: '历史预置项，缺少原始链接、发布时间、统计口径，需补充核验',
          weilongImplication: signal.implication,
          eventFingerprint: null,
          firstFoundAt: now,
          lastCheckedAt: now,
          lastSubstantiveUpdateAt: now,
          controlledTagging: tagging,
          ...legacyTagProjection(tagging),
          relatedItemIds: [],
          linkedConceptIds: [],
          dataStatisticalPeriod: '',
          deletedCode: '',
        };
      },
    );

    await this.db.insert(opportunityItems).values(insertRows as unknown as typeof opportunityItems.$inferInsert[]);

    this.logger.log(
      `trend_signals 迁移完成，共插入 ${insertRows.length} 条 opportunity_items`,
    );
  }
}
