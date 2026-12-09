import { FOOD_EDITORIAL_SECTIONS, foodEditorialSection } from '@shared/food-editorial-sections';
import { fetchFoodEditorialSection } from './collectors/food-editorial-sections.collector';
import { fetchSialSectoralInnovations, SIAL_SECTORAL_ID, SIAL_SECTORAL_NAME, SIAL_SECTORAL_URL } from './collectors/sial-sectoral-innovations.collector';
import { fetchNoshPressReleases, NOSH_PRESS_ID, NOSH_PRESS_NAME, NOSH_PRESS_URL } from './collectors/nosh-press-releases.collector';
import { fetchFoodBevLatest, FOODBEV_SOURCE_ID, FOODBEV_SOURCE_NAME, FOODBEV_LATEST_URL } from './collectors/foodbev-latest.collector';
import { fetchNutritionInsightNpd, NUTRITION_INSIGHT_NPD_ID, NUTRITION_INSIGHT_NPD_NAME, NUTRITION_INSIGHT_NPD_URL } from './collectors/nutrition-insight-npd.collector';
import { fetchPrNewswireFoodBeverages, PRNEWSWIRE_FOOD_ID, PRNEWSWIRE_FOOD_NAME, PRNEWSWIRE_FOOD_URL } from './collectors/prnewswire-food-beverages.collector';
import { fetchPrTimesGourmet, PRTIMES_GOURMET_ID, PRTIMES_GOURMET_NAME, PRTIMES_GOURMET_URL } from './collectors/prtimes-gourmet.collector';
import { fetchSsnp } from './collectors/ssnp-bridge';
import { fetchFoodDrinkBusiness } from './collectors/fooddrinkbusiness-bridge';
import { fetchMiniMe } from './collectors/minime-bridge';
import { Injectable, Inject, Logger, NotFoundException, ConflictException, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
  intelligenceSources,
  intelligenceCheckRuns,
  opportunityItems,
} from '../../database/schema';
import {
  eq,
  desc,
  asc,
  count,
  and,
  isNull,
  isNotNull,
  or,
  sql,
} from 'drizzle-orm';
import type {
  IntelligenceSource,
  IntelligenceCheckRun,
  CheckRunStatus,
  TranslatePendingResponse,
  DailyCheckConfig,
  BulkTechnicalStatusUpdate,
  TestSourceResult,
} from '@shared/api.interface';
import {
  INTELLIGENCE_ACCESS_METHODS,
  INTELLIGENCE_TECHNICAL_STATUSES,
} from '@shared/api.interface';
import type { CreateSourceDto } from './dto/create-source.dto';
import type { UpdateSourceDto } from './dto/update-source.dto';
import type { StartCheckRunDto } from './dto/start-check-run.dto';
import type { FinishCheckRunDto } from './dto/finish-check-run.dto';
import { TranslationService } from '../../ai-service/translation.service';
import { fetchFoodTalks } from './collectors/foodtalks-bridge';
import { fetchCandyIndustry } from './collectors/candy-industry-bridge';
import { fetchIft } from './collectors/ift-bridge';
import { fetchFoodNavigator } from './collectors/foodnavigator-bridge';
import { fetchNutraIngredients } from './collectors/nutraingredients-bridge';
import { fetchFoodIngredientsFirst } from './collectors/food-ingredients-first-bridge';
import { fetchSnackAndBakery } from './collectors/snackandbakery-bridge';
import { fetchFoodDive } from './collectors/fooddive-bridge';
import { fetchFoodaily } from './collectors/foodaily-bridge';
import {
  fetchRssFeed,
  fetchHtmlList,
} from './collectors/feed.collector';

@Injectable()
export class IntelligenceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntelligenceService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly translationService: TranslationService,
  ) {}

  private rowToSource(row: typeof intelligenceSources.$inferSelect): IntelligenceSource {
    return {
      id: row.id,
      sourceId: row.sourceId ?? '',
      sourceName: row.sourceName,
      contentScope: row.contentScope,
      publisher: row.publisher ?? '',
      sourceType: row.sourceType ?? '',
      language: row.language ?? 'zh',
      region: row.region,
      website: row.website ?? '',
      sourceNature: (row.sourceNature as IntelligenceSource['sourceNature']) ?? 'industry',
      canonicalDomain: row.canonicalDomain ?? '',
      feedUrl: row.feedUrl,
      feedFormat: (row.feedFormat ?? null) as IntelligenceSource['feedFormat'] | null,
      pageUrl: row.pageUrl,
      listUrl: row.listUrl,
      articleUrlPattern: row.articleUrlPattern,
      htmlSelector: (row.htmlSelector ?? null) as IntelligenceSource['htmlSelector'] | null,
      parserVersion: row.parserVersion ?? '',
      parserHints: (row.parserHints ?? null) as Record<string, unknown> | null,
      robotsUrl: row.robotsUrl,
      robotsResult: row.robotsResult,
      termsUrl: row.termsUrl,
      termsReviewStatus: row.termsReviewStatus as IntelligenceSource['termsReviewStatus'],
      permittedUseScope: row.permittedUseScope as IntelligenceSource['permittedUseScope'],
      loginRequired: row.loginRequired ?? false,
      paywallStatus: (row.paywallStatus ?? 'none') as IntelligenceSource['paywallStatus'],
      technicalStatus: (row.technicalStatus ?? 'unknown') as IntelligenceSource['technicalStatus'],
      extractionLevel: row.extractionLevel as IntelligenceSource['extractionLevel'],
      deploymentStatus: row.deploymentStatus as IntelligenceSource['deploymentStatus'],
      coveredContentTypes: (row.coveredContentTypes ?? []) as IntelligenceSource['coveredContentTypes'],
      accessMethod: (row.accessMethod ?? 'manual') as IntelligenceSource['accessMethod'],
      accessConfig: (row.accessConfig ?? {}) as Record<string, unknown>,
      status: row.status as IntelligenceSource['status'],
      priority: row.priority ?? 5,
      notes: row.notes,
      lastSuccessAt: row.lastSuccessAt ? row.lastSuccessAt.toISOString() : null,
      lastFailureAt: row.lastFailureAt ? row.lastFailureAt.toISOString() : null,
      lastFailureReason: row.lastFailureReason,
      lastSuccessCheckpoint: row.lastSuccessCheckpoint,
      rateLimitSeconds: row.rateLimitSeconds ?? 0,
      foodFilterRequired: row.foodFilterRequired ?? false,
      sampleUrls: row.sampleUrls ?? [],
      checkedAt: row.checkedAt ? row.checkedAt.toISOString() : null,
    };
  }

  /* ────────────── Sources ────────────── */

  async findAllSources(): Promise<IntelligenceSource[]> {
    const rows = await this.db
      .select()
      .from(intelligenceSources)
      .orderBy(asc(intelligenceSources.priority), asc(intelligenceSources.sourceName));

    return rows.map((row) => this.rowToSource(row));
  }

  async createSource(dto: CreateSourceDto): Promise<IntelligenceSource> {
    const existing = await this.db.select({ id: intelligenceSources.id })
      .from(intelligenceSources)
      .where(or(eq(intelligenceSources.sourceId, dto.sourceId), eq(intelligenceSources.sourceName, dto.sourceName)))
      .limit(1);
    if (existing.length) throw new ConflictException('来源名称或编号已存在，请编辑已有来源或使用不同名称。');
    const inserted = await this.db
      .insert(intelligenceSources)
      .values({
        sourceName: dto.sourceName,
        sourceId: dto.sourceId,
        coveredContentTypes: dto.coveredContentTypes ?? [],
        accessMethod: dto.accessMethod ?? 'manual',
        accessConfig: dto.accessConfig,
        status: dto.status ?? 'active',
        priority: dto.priority ?? 5,
        notes: dto.notes ?? '',
        region: dto.region,
        sourceNature: dto.sourceNature ?? 'industry_media',
        feedUrl: dto.feedUrl,
        pageUrl: dto.pageUrl,
        htmlSelector: dto.htmlSelector ?? null,
        contentScope: dto.contentScope ?? '',
        publisher: dto.publisher ?? null,
        sourceType: dto.sourceType ?? 'industry_media',
        language: dto.language ?? null,
        website: dto.website ?? null,
        canonicalDomain: dto.canonicalDomain ?? null,
        feedFormat: dto.feedFormat ?? null,
        listUrl: dto.listUrl ?? null,
        articleUrlPattern: dto.articleUrlPattern ?? null,
        parserVersion: dto.parserVersion ?? null,
        parserHints: dto.parserHints ?? null,
        robotsUrl: dto.robotsUrl ?? null,
        robotsResult: dto.robotsResult ?? null,
        termsUrl: dto.termsUrl ?? null,
        termsReviewStatus: dto.termsReviewStatus ?? 'pending_review',
        permittedUseScope: dto.permittedUseScope ?? 'none',
        loginRequired: dto.loginRequired ?? false,
        paywallStatus: dto.paywallStatus ?? 'none',
        technicalStatus: dto.technicalStatus ?? 'unknown',
        extractionLevel: dto.extractionLevel ?? 'none',
        deploymentStatus: dto.deploymentStatus ?? 'pending_review',
        sampleUrls: dto.sampleUrls ?? [],
        foodFilterRequired: dto.foodFilterRequired ?? false,
        rateLimitSeconds: dto.rateLimitSeconds ?? 3,
      })
      .returning();

    return this.rowToSource(inserted[0]);
  }

  async updateSource(id: string, dto: UpdateSourceDto): Promise<IntelligenceSource> {
    const patch: Partial<typeof intelligenceSources.$inferInsert> = {};

    if (dto.sourceName !== undefined) patch.sourceName = dto.sourceName;
    if (dto.sourceId !== undefined) patch.sourceId = dto.sourceId;
    if (dto.coveredContentTypes !== undefined) patch.coveredContentTypes = dto.coveredContentTypes;
    if (dto.accessMethod !== undefined) patch.accessMethod = dto.accessMethod;
    if (dto.accessConfig !== undefined) patch.accessConfig = dto.accessConfig;
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.priority !== undefined) patch.priority = dto.priority;
    if (dto.notes !== undefined) patch.notes = dto.notes;
    if (dto.region !== undefined) patch.region = dto.region;
    if (dto.sourceNature !== undefined) patch.sourceNature = dto.sourceNature;
    if (dto.feedUrl !== undefined) patch.feedUrl = dto.feedUrl;
    if (dto.pageUrl !== undefined) patch.pageUrl = dto.pageUrl;
    if (dto.htmlSelector !== undefined) patch.htmlSelector = dto.htmlSelector;
    if (dto.contentScope !== undefined) patch.contentScope = dto.contentScope;
    if (dto.publisher !== undefined) patch.publisher = dto.publisher;
    if (dto.sourceType !== undefined) patch.sourceType = dto.sourceType;
    if (dto.language !== undefined) patch.language = dto.language;
    if (dto.website !== undefined) patch.website = dto.website;
    if (dto.canonicalDomain !== undefined) patch.canonicalDomain = dto.canonicalDomain;
    if (dto.feedFormat !== undefined) patch.feedFormat = dto.feedFormat;
    if (dto.listUrl !== undefined) patch.listUrl = dto.listUrl;
    if (dto.articleUrlPattern !== undefined) patch.articleUrlPattern = dto.articleUrlPattern;
    if (dto.parserVersion !== undefined) patch.parserVersion = dto.parserVersion;
    if (dto.parserHints !== undefined) patch.parserHints = dto.parserHints;
    if (dto.robotsUrl !== undefined) patch.robotsUrl = dto.robotsUrl;
    if (dto.robotsResult !== undefined) patch.robotsResult = dto.robotsResult;
    if (dto.termsUrl !== undefined) patch.termsUrl = dto.termsUrl;
    if (dto.termsReviewStatus !== undefined) patch.termsReviewStatus = dto.termsReviewStatus;
    if (dto.permittedUseScope !== undefined) patch.permittedUseScope = dto.permittedUseScope;
    if (dto.loginRequired !== undefined) patch.loginRequired = dto.loginRequired;
    if (dto.paywallStatus !== undefined) patch.paywallStatus = dto.paywallStatus;
    if (dto.technicalStatus !== undefined) patch.technicalStatus = dto.technicalStatus;
    if (dto.extractionLevel !== undefined) patch.extractionLevel = dto.extractionLevel;
    if (dto.deploymentStatus !== undefined) patch.deploymentStatus = dto.deploymentStatus;
    if (dto.sampleUrls !== undefined) patch.sampleUrls = dto.sampleUrls;
    if (dto.foodFilterRequired !== undefined) patch.foodFilterRequired = dto.foodFilterRequired;
    if (dto.rateLimitSeconds !== undefined) patch.rateLimitSeconds = dto.rateLimitSeconds;

    if (Object.keys(patch).length === 0) {
      throw new Error('未提供可更新字段');
    }

    patch.updatedAt = new Date();

    const updated = await this.db
      .update(intelligenceSources)
      .set(patch)
      .where(eq(intelligenceSources.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('情报来源不存在');
    }

    return this.rowToSource(updated[0]);
  }

  async toggleSourceStatus(id: string, status: string): Promise<IntelligenceSource> {
    const validStatuses = ['active', 'paused', 'draft'];
    if (!validStatuses.includes(status)) {
      throw new Error(`无效的状态: ${status}`);
    }

    const updated = await this.db
      .update(intelligenceSources)
      .set({
        status: status as 'active' | 'paused' | 'draft',
        updatedAt: new Date(),
      })
      .where(eq(intelligenceSources.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('情报来源不存在');
    }

    return this.rowToSource(updated[0]);
  }

  async getSourceStats(): Promise<{
    total: number;
    active: number;
    paused: number;
    byAccessMethod: Record<string, number>;
    byTechnicalStatus: Record<string, number>;
  }> {
    const totalResult = await this.db
      .select({ count: count() })
      .from(intelligenceSources);
    const total = totalResult[0]?.count ?? 0;

    const activeResult = await this.db
      .select({ count: count() })
      .from(intelligenceSources)
      .where(eq(intelligenceSources.status, 'active'));
    const active = activeResult[0]?.count ?? 0;

    const pausedResult = await this.db
      .select({ count: count() })
      .from(intelligenceSources)
      .where(eq(intelligenceSources.status, 'paused'));
    const paused = pausedResult[0]?.count ?? 0;

    const byAccessMethodRaw = await this.db
      .select({
        accessMethod: intelligenceSources.accessMethod,
        count: count(),
      })
      .from(intelligenceSources)
      .groupBy(intelligenceSources.accessMethod);

    const byAccessMethod: Record<string, number> = {};
    for (const m of INTELLIGENCE_ACCESS_METHODS) {
      byAccessMethod[m] = 0;
    }
    for (const row of byAccessMethodRaw) {
      byAccessMethod[row.accessMethod] = row.count;
    }

    const byTechnicalStatusRaw = await this.db
      .select({
        technicalStatus: intelligenceSources.technicalStatus,
        count: count(),
      })
      .from(intelligenceSources)
      .groupBy(intelligenceSources.technicalStatus);

    const byTechnicalStatus: Record<string, number> = {};
    for (const s of INTELLIGENCE_TECHNICAL_STATUSES) {
      byTechnicalStatus[s] = 0;
    }
    for (const row of byTechnicalStatusRaw) {
      const status: string = row.technicalStatus ?? 'unknown';
      if (status in byTechnicalStatus) {
        byTechnicalStatus[status] = row.count;
      }
    }

    return {
      total,
      active,
      paused,
      byAccessMethod,
      byTechnicalStatus,
    };
  }

  async bulkUpdateTechnicalStatus(
    results: BulkTechnicalStatusUpdate[],
  ): Promise<void> {
    if (results.length === 0) return;

    for (const r of results) {
      const patch: Partial<typeof intelligenceSources.$inferInsert> = {
        technicalStatus: r.technicalStatus,
        updatedAt: new Date(),
      };
      if (r.lastSuccessAt !== undefined) {
        patch.lastSuccessAt = r.lastSuccessAt;
      }
      if (r.lastFailureAt !== undefined) {
        patch.lastFailureAt = r.lastFailureAt;
      }
      if (r.failureReason !== undefined) {
        patch.lastFailureReason = r.failureReason;
      }

      await this.db
        .update(intelligenceSources)
        .set(patch)
        .where(eq(intelligenceSources.sourceId, r.sourceId));
    }
  }

  async testSource(id: string): Promise<TestSourceResult> {
    const rows = await this.db
      .select()
      .from(intelligenceSources)
      .where(eq(intelligenceSources.id, id))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new NotFoundException('情报来源不存在');
    }

    const startTime = Date.now();

    try {
      let items: { length: number } = { length: 0 };
      let httpStatus = 200;
      let contentType = '';

      if (row.sourceId === 'foodtalks_cn' && row.accessMethod === 'html_list') {
        items = await fetchFoodTalks();
        contentType = 'text/html';
      } else if (row.sourceId === 'candyindustry_com' && row.accessMethod === 'html_list') {
        items = await fetchCandyIndustry();
        contentType = 'text/html';
      } else if (row.sourceId === 'ift_org' && row.accessMethod === 'html_list') {
        items = await fetchIft();
        contentType = 'application/json';
      } else if (row.sourceId === 'foodnavigator_com' && row.accessMethod === 'html_list') {
        items = await fetchFoodNavigator();
        contentType = 'application/json';
      } else if (row.sourceId === 'nutraingredients_com' && row.accessMethod === 'html_list') {
        items = await fetchNutraIngredients();
        contentType = 'application/json';
      } else if (row.sourceId === 'foodingredientsfirst_com' && row.accessMethod === 'html_list') {
        items = await fetchFoodIngredientsFirst();
        contentType = 'application/json';
      } else if (row.sourceId === 'snackandbakery_com' && row.accessMethod === 'html_list') {
        items = await fetchSnackAndBakery();
        contentType = 'text/html';
      } else if (row.sourceId === 'fooddive_com' && row.accessMethod === 'html_list') {
        items = await fetchFoodDive();
        contentType = 'text/html';
      } else if (row.sourceId && foodEditorialSection(row.sourceId) && row.accessMethod === 'html_list') {
        items = await fetchFoodEditorialSection(row.sourceId, 2, undefined, true);
        contentType = 'text/html';
      } else if (row.sourceId === SIAL_SECTORAL_ID && row.accessMethod === 'html_list') {
        items = await fetchSialSectoralInnovations(2, undefined, true);
        contentType = 'text/html';
      } else if (row.sourceId === NOSH_PRESS_ID && row.accessMethod === 'html_list') {
        items = await fetchNoshPressReleases(2, undefined, false);
        contentType = 'text/html';
      } else if (row.sourceId === FOODBEV_SOURCE_ID && row.accessMethod === 'html_list') {
        items = await fetchFoodBevLatest();
        contentType = 'text/html';
      } else if (row.sourceId === NUTRITION_INSIGHT_NPD_ID && row.accessMethod === 'html_list') {
        items = await fetchNutritionInsightNpd();
        contentType = 'text/html';
      } else if (row.sourceId === PRNEWSWIRE_FOOD_ID && row.accessMethod === 'html_list') {
        items = await fetchPrNewswireFoodBeverages();
        contentType = 'text/html';
      } else if (row.sourceId === PRTIMES_GOURMET_ID && row.accessMethod === 'html_list') {
        items = await fetchPrTimesGourmet();
        contentType = 'application/json';
      } else if (row.sourceId === 'ssnp_co_jp' && row.accessMethod === 'html_list') {
        items = await fetchSsnp();
        contentType = 'text/html';
      } else if (row.sourceId === 'foodanddrinkbusiness_com_au' && row.accessMethod === 'html_list') {
        items = await fetchFoodDrinkBusiness();
        contentType = 'text/html';
      } else if (row.sourceId === 'minimeinsights_com' && row.accessMethod === 'html_list') {
        items = await fetchMiniMe();
        contentType = 'text/html';
      } else if (row.sourceId === 'foodaily_com' && row.accessMethod === 'html_list') {
        items = await fetchFoodaily();
        contentType = 'text/html';
      } else if (row.accessMethod === 'rss' && row.feedUrl) {
        items = await fetchRssFeed(row.feedUrl, row.sourceName);
        contentType = 'application/rss+xml';
      } else if (row.accessMethod === 'html_list' && row.pageUrl && row.htmlSelector) {
        const sel = row.htmlSelector as { itemSelector: string; titleSelector: string; linkSelector: string; summarySelector?: string; dateSelector?: string; baseUrl?: string };
        items = await fetchHtmlList(row.pageUrl, sel, row.sourceName);
        contentType = 'text/html';
      } else {
        return {
          httpStatus: 0,
          contentType: '',
          itemCount: 0,
          durationMs: Date.now() - startTime,
          error: '来源未配置采集方式或缺少必要参数',
        };
      }

      const durationMs = Date.now() - startTime;
      const validEmpty = (Boolean(foodEditorialSection(row.sourceId)) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', SIAL_SECTORAL_ID].includes(row.sourceId ?? '')) && row.accessMethod === 'html_list';
      const parsed = items.length > 0 || validEmpty;
      await this.db.update(intelligenceSources).set({
        checkedAt: new Date(), technicalStatus: parsed ? 'ok' : 'parse_error',
        ...(parsed ? { lastFailureReason: null } : { lastFailureReason: '端点可访问，但未解析到条目，请检查采集配置。' }),
        updatedAt: new Date(),
      }).where(eq(intelligenceSources.id, id));
      return {
        httpStatus,
        contentType,
        itemCount: items.length,
        durationMs,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const durationMs = Date.now() - startTime;

      let httpStatus = 0;
      const match = message.match(/HTTP (\d+)/);
      if (match && match[1]) {
        httpStatus = Number(match[1]);
      }

      await this.db.update(intelligenceSources).set({
        checkedAt: new Date(), lastFailureAt: new Date(), lastFailureReason: message,
        technicalStatus: httpStatus === 403 ? 'forbidden' : httpStatus === 429 ? 'rate_limited' : httpStatus === 404 ? 'not_found' : /解析失败/.test(message) ? 'parse_error' : 'unreachable',
        updatedAt: new Date(),
      }).where(eq(intelligenceSources.id, id));

      return {
        httpStatus,
        contentType: '',
        itemCount: 0,
        durationMs,
        error: message,
      };
    }
  }

  /* ────────────── Check Runs ────────────── */

  async findCheckRuns(limit: number = 10): Promise<IntelligenceCheckRun[]> {
    const rows = await this.db
      .select()
      .from(intelligenceCheckRuns)
      .orderBy(desc(intelligenceCheckRuns.runTime))
      .limit(limit);

    return rows.map((row): IntelligenceCheckRun => ({
      id: row.id,
      runTime: row.runTime.toISOString(),
      runType: row.runType as IntelligenceCheckRun['runType'],
      status: row.status as CheckRunStatus,
      newCount: row.newCount,
      updatedCount: row.updatedCount,
      duplicateCount: row.duplicateCount,
      pendingVerificationCount: row.pendingVerificationCount,
      coverageGaps: row.coverageGaps,
      failReason: row.failReason,
      durationMs: row.durationMs ?? null,
      sourceCountTotal: row.sourceCountTotal,
      sourceCountSuccess: row.sourceCountSuccess,
      sourceCountManual: row.sourceCountManual,
      sourceCountFailed: row.sourceCountFailed,
      sourceCountUnadapted: row.sourceCountUnadapted,
      substantiveChangeCount: row.substantiveChangeCount,
      translationChangeCount: row.translationChangeCount,
      sourceMaintenanceCount: row.sourceMaintenanceCount,
    }));
  }

  async findLatestCheckRun(): Promise<IntelligenceCheckRun | null> {
    const rows = await this.db
      .select()
      .from(intelligenceCheckRuns)
      .orderBy(desc(intelligenceCheckRuns.runTime))
      .limit(1);

    const row = rows[0];
    if (!row) return null;

    return {
      id: row.id,
      runTime: row.runTime.toISOString(),
      runType: row.runType as IntelligenceCheckRun['runType'],
      status: row.status as CheckRunStatus,
      newCount: row.newCount,
      updatedCount: row.updatedCount,
      duplicateCount: row.duplicateCount,
      pendingVerificationCount: row.pendingVerificationCount,
      coverageGaps: row.coverageGaps,
      failReason: row.failReason,
      durationMs: row.durationMs ?? null,
      sourceCountTotal: row.sourceCountTotal,
      sourceCountSuccess: row.sourceCountSuccess,
      sourceCountManual: row.sourceCountManual,
      sourceCountFailed: row.sourceCountFailed,
      sourceCountUnadapted: row.sourceCountUnadapted,
      substantiveChangeCount: row.substantiveChangeCount,
      translationChangeCount: row.translationChangeCount,
      sourceMaintenanceCount: row.sourceMaintenanceCount,
    };
  }

  async startCheckRun(dto: StartCheckRunDto): Promise<{ id: string }> {
    const inserted = await this.db
      .insert(intelligenceCheckRuns)
      .values({
        runType: dto.runType,
        status: 'running' as const,
        sourceCountTotal: dto.sourceCountTotal ?? 0,
        coverageGaps: '',
        failReason: '',
      })
      .returning();

    return { id: inserted[0].id };
  }

  /* ────────────── Translation ────────────── */

  private translationTimer?: ReturnType<typeof setInterval>;
  private translationRunning = false;
  private readonly translationRetryAfter = new Map<string, number>();

  async onModuleInit(): Promise<void> {
    const foodBev = {
      sourceType: 'industry_media',
      sourceNature: 'industry_media',
      region: '全球',
      language: 'en',
      website: 'https://www.foodbev.com/',
      pageUrl: FOODBEV_LATEST_URL,
      listUrl: FOODBEV_LATEST_URL,
      accessMethod: 'html_list',
      status: 'active',
      contentScope: 'Latest news',
      notes: '仅采集 Latest news 主列表及后续分页，保留网站发布日期和公开摘要。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    };
    const nosh = {
      sourceName: NOSH_PRESS_NAME,
      publisher: 'BevNET CPG Media',
      sourceType: 'company_press_release_platform',
      sourceNature: 'official_announcement',
      region: '全球',
      language: 'en',
      website: NOSH_PRESS_URL,
      pageUrl: NOSH_PRESS_URL,
      listUrl: NOSH_PRESS_URL,
      accessMethod: 'html_list',
      status: 'active',
      contentScope: 'All Press Releases',
      notes: '仅采集新闻稿主列表与官网月份归档。采集时通过本机浏览器打开公开栏目。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    };
    await this.db.insert(intelligenceSources).values([{
      sourceId: PRTIMES_GOURMET_ID,
      sourceName: PRTIMES_GOURMET_NAME,
      publisher: '株式会社PR TIMES',
      sourceType: 'company_press_release_platform',
      sourceNature: 'official_announcement',
      region: '日本',
      language: 'ja',
      website: PRTIMES_GOURMET_URL,
      pageUrl: PRTIMES_GOURMET_URL,
      accessMethod: 'html_list',
      status: 'active',
      priority: 5,
      contentScope: 'グルメのプレスリリース一覧',
      notes: '按日本日期采集美食新闻稿列表及分页，保留发布方与原文链接。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    }, {
      sourceId: PRNEWSWIRE_FOOD_ID,
      sourceName: PRNEWSWIRE_FOOD_NAME,
      publisher: 'Cision PR Newswire',
      sourceType: 'company_press_release_platform',
      sourceNature: 'official_announcement',
      region: '全球',
      language: 'en',
      website: PRNEWSWIRE_FOOD_URL,
      pageUrl: PRNEWSWIRE_FOOD_URL,
      accessMethod: 'html_list',
      status: 'active',
      priority: 5,
      contentScope: 'Food & Beverages · Latest',
      notes: '仅采集食品饮料 Latest 新闻稿列表及分页，日期按美东时间。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    }, {
      sourceId: NUTRITION_INSIGHT_NPD_ID,
      sourceName: NUTRITION_INSIGHT_NPD_NAME,
      publisher: 'Nutrition Insight',
      sourceType: 'industry_media',
      sourceNature: 'industry_media',
      region: '全球',
      language: 'en',
      website: NUTRITION_INSIGHT_NPD_URL,
      pageUrl: NUTRITION_INSIGHT_NPD_URL,
      accessMethod: 'html_list',
      status: 'active',
      priority: 5,
      contentScope: 'New product development',
      notes: '仅采集新品开发栏目，按网站 UTC 发布日期筛选。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    }, {
      sourceId: FOODBEV_SOURCE_ID,
      sourceName: FOODBEV_SOURCE_NAME,
      publisher: 'FoodBev Media',
      priority: 5,
      ...foodBev,
    }, {
      sourceId: NOSH_PRESS_ID,
      priority: 5,
      ...nosh,
    }, {
      sourceId: SIAL_SECTORAL_ID,
      sourceName: SIAL_SECTORAL_NAME,
      publisher: 'SIAL Paris',
      sourceType: 'industry_media',
      sourceNature: 'industry_media',
      region: '全球',
      language: 'en',
      website: 'https://www.sialparis.com/',
      pageUrl: SIAL_SECTORAL_URL,
      accessMethod: 'html_list',
      status: 'active',
      priority: 5,
      contentScope: 'Top trends · Sectoral innovations',
      notes: '采集行业创新文章卡片的标题、摘要、栏目日期及原文链接。按巴黎时间回查；访问受限时可重新测试。',
      permittedUseScope: 'summary_only',
      extractionLevel: 'summary',
      deploymentStatus: 'partially_enabled',
    }, ...Object.entries(FOOD_EDITORIAL_SECTIONS).map(([sourceId, section]) => ({
      sourceId, sourceName: section.name, publisher: section.publisher, sourceType: 'industry_media',
      sourceNature: 'industry_media', region: section.region, language: section.language,
      website: new URL(section.url).origin, pageUrl: section.url, accessMethod: 'html_list',
      status: 'active', priority: 5, contentScope: section.scope,
      notes: '仅采集指定栏目公开标题、摘要、发布日期和原文链接。',
      permittedUseScope: 'summary_only', extractionLevel: 'summary', deploymentStatus: 'partially_enabled',
    }))]).onConflictDoNothing();

    await this.db.update(intelligenceSources).set({ ...foodBev, updatedAt: new Date() }).where(and(
      eq(intelligenceSources.sourceId, FOODBEV_SOURCE_ID),
      eq(intelligenceSources.status, 'abandoned'),
      eq(intelligenceSources.accessMethod, 'rss'),
      eq(intelligenceSources.pageUrl, 'https://www.foodbev.com/'),
    ));

    await this.db.update(intelligenceSources).set({ ...nosh, updatedAt: new Date() }).where(and(
      eq(intelligenceSources.sourceId, NOSH_PRESS_ID),
      eq(intelligenceSources.status, 'paused'),
      eq(intelligenceSources.accessMethod, 'manual'),
      eq(intelligenceSources.pageUrl, 'https://www.nosh.com/'),
    ));

    if (process.env.INTELLIGENCE_AUTO_TRANSLATE !== 'true') return;
    const run = () => {
      if (!this.translationService.isConfigured() || this.translationRunning) return;
      void this.translatePendingItems(25).then(result => {
        if (result.total) this.logger.log(`机会条目自动翻译：完成 ${result.translated}，待重试 ${result.failed}`);
      }).catch(error => this.logger.warn(`机会条目自动翻译未完成：${String(error)}`));
    };
    this.translationTimer = setInterval(run, 20_000);
    this.translationTimer.unref();
    run();
  }

  onModuleDestroy(): void {
    if (this.translationTimer) clearInterval(this.translationTimer);
  }

  async translatePendingItems(maxCount: number = 50): Promise<TranslatePendingResponse> {
    const result = await this.translateArticleRows(maxCount);
    return result;
  }

  async translateGovernanceBatch(maxCount: number = 50) {
    return this.translateArticleRows(maxCount);
  }

  private async translateArticleRows(maxCount: number): Promise<
    Omit<TranslatePendingResponse, 'items'> & { items: (TranslatePendingResponse['items'][number] & { stableCode: string })[] }
  > {
    this.translationService.assertConfigured();
    if (this.translationRunning) throw new ConflictException('正在自动翻译，请稍后刷新机会条目。');
    this.translationRunning = true;
    try {
      const limit = Math.max(1, Math.min(Number(maxCount) || 10, 50));
      const now = Date.now();
      for (const [id, retryAt] of this.translationRetryAfter) {
        if (retryAt <= now) this.translationRetryAfter.delete(id);
      }
      const sources = await this.db.select({
        name: intelligenceSources.sourceName, language: intelligenceSources.language,
      }).from(intelligenceSources);
      const languages = new Map(sources.map(source => [source.name, source.language]));
      const rows = await this.db.select({
        id: opportunityItems.id, stableCode: opportunityItems.stableCode,
        title: opportunityItems.title, coreFacts: opportunityItems.coreFacts,
        originalTitle: opportunityItems.originalTitle, originalCoreFacts: opportunityItems.originalCoreFacts,
        sourceName: opportunityItems.sourceName, manualEditedFields: opportunityItems.manualEditedFields,
      }).from(opportunityItems).where(isNull(opportunityItems.deletedAt))
        .orderBy(desc(opportunityItems.createdAt), desc(opportunityItems.id));

      const result: Awaited<ReturnType<IntelligenceService['translateArticleRows']>> =
        { total: 0, translated: 0, failed: 0, items: [] };
      for (const row of rows) {
        if (result.total >= limit) break;
        if (this.translationRetryAfter.has(row.id)) continue;
        const hint = languages.get(row.sourceName) ?? undefined;
        const prose = (value: string) => row.sourceName ? value.replaceAll(row.sourceName, '') : value;
        const protectedFields = row.manualEditedFields ?? [];
        const titleTranslated = row.originalTitle && row.title !== row.originalTitle && /\p{Script=Han}/u.test(row.title);
        const factsTranslated = row.originalCoreFacts && row.coreFacts !== row.originalCoreFacts && /\p{Script=Han}/u.test(row.coreFacts);
        const titleLanguage = !titleTranslated && !protectedFields.includes('title') && this.translationService.foreignLanguage(prose(row.title), hint);
        const factsLanguage = !factsTranslated && !protectedFields.includes('coreFacts') && this.translationService.foreignLanguage(prose(row.coreFacts), hint);
        if (!titleLanguage && !factsLanguage) continue;
        result.total++;
        let titleAfter = row.title;
        try {
          const patch: Partial<typeof opportunityItems.$inferInsert> = {};
          if (titleLanguage) {
            titleAfter = (await this.translationService.translateArticleField(row.title, titleLanguage, row.sourceName)).slice(0, 500);
            patch.title = titleAfter;
            patch.originalTitle = row.originalTitle ?? row.title;
          }
          if (factsLanguage) {
            // Some feeds repeat the headline at the beginning of the excerpt.
            const hasHeadline = row.coreFacts.startsWith(row.title) && row.title.length > 10;
            const excerpt = hasHeadline ? row.coreFacts.slice(row.title.length).trim() : row.coreFacts;
            patch.coreFacts = excerpt
              ? await this.translationService.translateArticleField(excerpt, factsLanguage, row.sourceName)
              : titleAfter;
            patch.originalCoreFacts = row.originalCoreFacts ?? row.coreFacts;
          }
          // A concurrent collection or manual edit may have refreshed the original text.
          const saved = await this.db.update(opportunityItems).set(patch).where(and(
            eq(opportunityItems.id, row.id), isNull(opportunityItems.deletedAt),
            eq(opportunityItems.title, row.title), eq(opportunityItems.coreFacts, row.coreFacts),
            eq(opportunityItems.sourceName, row.sourceName),
          )).returning({ id: opportunityItems.id });
          if (!saved.length) throw new Error('条目已变更，稍后重新处理');
          result.translated++;
        } catch (error) {
          titleAfter = row.title;
          result.failed++;
          this.translationRetryAfter.set(row.id, Date.now() + 10 * 60_000);
          this.logger.warn(`机会条目 ${row.stableCode} 待重试：${error instanceof Error ? error.message : String(error)}`);
        }
        result.items.push({ id: row.id, stableCode: row.stableCode, titleBefore: row.title, titleAfter });
      }
      return result;
    } finally {
      this.translationRunning = false;
    }
  }

  async finishCheckRun(runId: string, dto: FinishCheckRunDto): Promise<void> {
    const patch: Partial<typeof intelligenceCheckRuns.$inferInsert> = {
      status: dto.status,
    };
    if (dto.newCount !== undefined) patch.newCount = dto.newCount;
    if (dto.updatedCount !== undefined) patch.updatedCount = dto.updatedCount;
    if (dto.duplicateCount !== undefined) patch.duplicateCount = dto.duplicateCount;
    if (dto.pendingVerificationCount !== undefined)
      patch.pendingVerificationCount = dto.pendingVerificationCount;
    if (dto.coverageGaps !== undefined) patch.coverageGaps = dto.coverageGaps;
    if (dto.failReason !== undefined) patch.failReason = dto.failReason;
    if (dto.durationMs !== undefined) patch.durationMs = dto.durationMs;
    if (dto.sourceCountSuccess !== undefined)
      patch.sourceCountSuccess = dto.sourceCountSuccess;
    if (dto.sourceCountTotal !== undefined)
      patch.sourceCountTotal = dto.sourceCountTotal;
    if (dto.sourceCountManual !== undefined)
      patch.sourceCountManual = dto.sourceCountManual;
    if (dto.sourceCountFailed !== undefined)
      patch.sourceCountFailed = dto.sourceCountFailed;
    if (dto.sourceCountUnadapted !== undefined)
      patch.sourceCountUnadapted = dto.sourceCountUnadapted;
    if (dto.substantiveChangeCount !== undefined)
      patch.substantiveChangeCount = dto.substantiveChangeCount;
    if (dto.translationChangeCount !== undefined)
      patch.translationChangeCount = dto.translationChangeCount;
    if (dto.sourceMaintenanceCount !== undefined)
      patch.sourceMaintenanceCount = dto.sourceMaintenanceCount;

    const updated = await this.db
      .update(intelligenceCheckRuns)
      .set(patch)
      .where(eq(intelligenceCheckRuns.id, runId))
      .returning({ id: intelligenceCheckRuns.id });

    if (updated.length === 0) {
      throw new NotFoundException('检查运行不存在');
    }
  }

  /* ────────────── Daily Check Config ────────────── */

  async getDailyCheckConfig(schedule?: { dailyCheckTime: string; timezone: string; nextRunAt: string | null; enabled: boolean; websiteSchedule?: import('@shared/api.interface').WebsiteSchedule }): Promise<DailyCheckConfig> {
    const latestRows = await this.db
      .select()
      .from(intelligenceCheckRuns)
      .orderBy(desc(intelligenceCheckRuns.runTime))
      .limit(1);

    const latest = latestRows[0];
    return {
      dailyCheckTime: '08:00',
      timezone: 'Asia/Shanghai',
      nextRunAt: null,
      lastRunAt: latest ? latest.runTime.toISOString() : null,
      ...schedule,
      translationConfigured: this.translationService.isConfigured(),
    };
  }
}
