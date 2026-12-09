import { foodEditorialSection } from '@shared/food-editorial-sections';
import { fetchFoodEditorialSection } from './collectors/food-editorial-sections.collector';
import { fetchSialSectoralInnovations, SIAL_SECTORAL_ID } from './collectors/sial-sectoral-innovations.collector';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fetchNoshPressReleases, NOSH_PRESS_ID } from './collectors/nosh-press-releases.collector';
import { fetchFoodBevLatest, FOODBEV_SOURCE_ID } from './collectors/foodbev-latest.collector';
import { fetchNutritionInsightNpd, NUTRITION_INSIGHT_NPD_ID } from './collectors/nutrition-insight-npd.collector';
import { fetchPrNewswireFoodBeverages, PRNEWSWIRE_FOOD_ID } from './collectors/prnewswire-food-beverages.collector';
import { fetchPrTimesGourmet, PRTIMES_GOURMET_ID } from './collectors/prtimes-gourmet.collector';
import { fetchSsnp } from './collectors/ssnp-bridge';
import { fetchFoodDrinkBusiness } from './collectors/fooddrinkbusiness-bridge';
import { fetchMiniMe } from './collectors/minime-bridge';
import { deriveControlledTags, legacyTagProjection } from '../opportunity-items/controlled-tagging';
import { Injectable, Inject, Logger, ConflictException, BadRequestException } from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import {
  intelligenceSources,
  intelligenceCheckRuns,
  opportunityItems,
} from '../../database/schema';
import { eq, and, lte, sql, inArray, ne, or } from 'drizzle-orm';
import {
  fetchRssFeed,
  fetchHtmlList,
} from './collectors/feed.collector';
import type { CollectedItem } from './collectors/feed.collector';
import { isFoodRelated } from './collectors/food-filter';
import { fetchFoodTalks } from './collectors/foodtalks-bridge';
import { fetchCandyIndustry } from './collectors/candy-industry-bridge';
import { fetchIft } from './collectors/ift-bridge';
import { fetchFoodNavigator } from './collectors/foodnavigator-bridge';
import { fetchNutraIngredients } from './collectors/nutraingredients-bridge';
import { fetchFoodIngredientsFirst } from './collectors/food-ingredients-first-bridge';
import { fetchSnackAndBakery } from './collectors/snackandbakery-bridge';
import { fetchFoodDive } from './collectors/fooddive-bridge';
import { fetchFoodaily } from './collectors/foodaily-bridge';
import { SOURCE_CONFIGS } from './collectors/source-configs';
import { OpportunityItemsService } from '../opportunity-items/opportunity-items.service';
import { UpsertOpportunityItemDto } from '../opportunity-items/dto/upsert-opportunity-item.dto';
import type {
  UpsertOpportunityItemResponse,
  CheckRunStatus,
  CollectionResult,
  ContentType,
  HtmlSelectorConfig,
  CollectionSourceResult,
  IntelligenceTechnicalStatus,
} from '@shared/api.interface';

export type { CollectionResult };
export type SourceResult = CollectionSourceResult;

interface ClassifyResult {
  contentType: ContentType;
  objectName: string;
  categoryTags: string[];
  flavorTags: string[];
  ingredientTags: string[];
  regionTags: string[];
  weilongImplication: string;
}

type SourceRow = typeof intelligenceSources.$inferSelect;
type FailedItemInfo = { title: string; reason: string };

const MAX_RETRIES = 1;
const DEFAULT_RATE_LIMIT_SECONDS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^\w\u4e00-\u9fa5]/g, '');
}

@Injectable()
export class CollectorService {
  private readonly logger = new Logger('CollectorService');
  private collectionInProgress = false;

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly opportunityItemsService: OpportunityItemsService,
  ) {}

  async runCollection(
    sourceIds?: string[],
    userId?: string,
    runType?: 'manual_selected' | 'daily_increment',
    collectionDate?: string,
  ): Promise<CollectionResult> {
    if (this.collectionInProgress) {
      throw new ConflictException('已有采集检查正在运行，请等待本次检查完成。');
    }
    this.collectionInProgress = true;
    try {
      return await this.performCollection(sourceIds, userId, runType, collectionDate);
    } finally {
      this.collectionInProgress = false;
    }
  }

  private async performCollection(sourceIds?: string[], userId?: string, runType?: 'manual_selected' | 'daily_increment', collectionDate?: string): Promise<CollectionResult> {
    const startTime = Date.now();
    // 每次任务固定使用开始时的设置，任务中途修改不影响正在执行的各个来源。
    const lookbackDays = 2;
    let selectedRange: { from: string; to: string } | undefined;
    try {
      const config = JSON.parse(readFileSync(join(process.cwd(), 'runtime', 'intelligence', 'website-schedule.json'), 'utf8'));
      if (typeof config.dateFrom === 'string' && typeof config.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(config.dateFrom) && /^\d{4}-\d{2}-\d{2}$/.test(config.dateTo) && config.dateFrom <= config.dateTo && Date.parse(config.dateTo) - Date.parse(config.dateFrom) < 30 * 86400000) selectedRange = { from: config.dateFrom, to: config.dateTo };
    } catch { /* 未设置时回查当地今天及昨天 */ }
    const rangeLabel = selectedRange ? `${selectedRange.from} 至 ${selectedRange.to}` : '近 2 天';
    const sourceZones: Record<string, string> = { foodtalks_cn: 'Asia/Shanghai', foodaily_com: 'Asia/Shanghai', minimeinsights_com: 'Asia/Shanghai', ssnp_co_jp: 'Asia/Tokyo', prtimes_gourmet: 'Asia/Tokyo', prnewswire_food_beverages: 'America/New_York', nutritioninsight_npd: 'UTC', foodbev_com: 'Europe/London', nosh_com: 'America/New_York', [SIAL_SECTORAL_ID]: 'Europe/Paris', foodanddrinkbusiness_com_au: 'Australia/Sydney', ift_org: 'America/Chicago', candyindustry_com: 'America/New_York', snackandbakery_com: 'America/New_York', fooddive_com: 'America/New_York', foodnavigator_com: 'Europe/London', nutraingredients_com: 'Europe/London', foodingredientsfirst_com: 'Europe/Amsterdam' };

    const allSourcesRaw: SourceRow[] = await this.db
      .select()
      .from(intelligenceSources)
      .where(eq(intelligenceSources.status, 'active'));

    const allSources: SourceRow[] = allSourcesRaw.map((s: SourceRow) =>
      this.resolveSourceConfig(s),
    );

    const manualSources: SourceRow[] = allSources.filter(
      (s: SourceRow) => s.accessMethod === 'manual',
    );
    const autoSourcesAll: SourceRow[] = allSources.filter(
      (s: SourceRow) => s.accessMethod !== 'manual',
    );

    const { adapted: autoSources, unadapted: unadaptedSources } =
      this.classifyAdaptedSources(autoSourcesAll);

    let workingSources: SourceRow[] = autoSources;
    if (sourceIds && sourceIds.length > 0) {
      workingSources = workingSources.filter((s: SourceRow) =>
        sourceIds.includes(s.id),
      );
    }

    workingSources.sort((a, b) => a.priority - b.priority);
    if (collectionDate && (workingSources.length !== 1 || (!foodEditorialSection(workingSources[0].sourceId) && !['candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', SIAL_SECTORAL_ID].includes(workingSources[0].sourceId ?? '')))) {
      throw new BadRequestException('指定日期仅支持单个已适配的按日采集来源');
    }


    const totalActive = allSources.length;
    const manualCount = manualSources.length;
    const unadaptedCount = unadaptedSources.length;

    const runInsert = await this.db
      .insert(intelligenceCheckRuns)
      .values({
        runType: runType ?? (
          sourceIds && sourceIds.length > 0
            ? 'manual_selected'
            : 'daily_increment'),
        status: 'running',
        sourceCountTotal: totalActive,
        sourceCountSuccess: 0,
        sourceCountManual: manualCount,
        sourceCountFailed: 0,
        sourceCountUnadapted: unadaptedCount,
        substantiveChangeCount: 0,
        translationChangeCount: 0,
        sourceMaintenanceCount: 0,
        coverageGaps: '',
        failReason: '',
      })
      .returning();
    const runId = runInsert[0].id;

    const sourceResults: SourceResult[] = [];
    let totalNew = 0;
    let totalUpdated = 0;
    let totalDuplicate = 0;
    let totalPending = 0;
    let successCount = 0;
    let failedCount = 0;
    let substantiveCount = 0;
    let sourceMaintenanceCount = 0;
    const failedSourceNames: string[] = [];
    const unadaptedSourceNames: string[] = unadaptedSources.map(
      (s: SourceRow) => s.sourceName,
    );
    const failedItems: FailedItemInfo[] = [];

    for (const src of manualSources) {
      if (sourceIds && sourceIds.length > 0 && !sourceIds.includes(src.id))
        continue;
      sourceResults.push({
        sourceId: src.id,
        sourceName: src.sourceName,
        accessMethod: src.accessMethod,
        status: 'skipped_manual',
        itemCount: 0,
        newCount: 0,
        updatedCount: 0,
        duplicateCount: 0,
      });
    }

    for (const src of unadaptedSources) {
      if (sourceIds && sourceIds.length > 0 && !sourceIds.includes(src.id))
        continue;
      sourceResults.push({
        sourceId: src.id,
        sourceName: src.sourceName,
        accessMethod: src.accessMethod,
        status: 'skipped_unadapted',
        itemCount: 0,
        newCount: 0,
        updatedCount: 0,
        duplicateCount: 0,
        failReason: `配置缺失：${this.getMissingConfigReason(src)}`,
      });
    }

    await this.queryRetryQueue();

    for (const src of workingSources) {
      const sourceStart = Date.now();
      const editorialSection = src.accessMethod === 'html_list' ? foodEditorialSection(src.sourceId) : undefined;
      const rangeManaged = Boolean(editorialSection) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', SIAL_SECTORAL_ID].includes(src.sourceId ?? '');
      const result: SourceResult = {
        sourceId: src.id,
        sourceName: src.sourceName,
        accessMethod: src.accessMethod,
        status: 'success',
        itemCount: 0,
        newCount: 0,
        updatedCount: 0,
        duplicateCount: 0,
        retryCount: 0,
        technicalStatus: 'ok',
      };

      const rateLimitSec: number =
        src.rateLimitSeconds ?? DEFAULT_RATE_LIMIT_SECONDS;

      try {
        let items: CollectedItem[] = [];
        const zone = editorialSection?.timeZone ?? sourceZones[src.sourceId || ''];
        const localToday = zone ? new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(startTime)) : '';
        const range = selectedRange && zone && !collectionDate ? { from: selectedRange.from, to: selectedRange.to > localToday ? localToday : selectedRange.to } : undefined;
        const hasNoLocalDates = Boolean(range && range.from > range.to);
        let retryCount = 0;
        let lastError = '';

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
          try {
            if (hasNoLocalDates) { items = []; } else if (src.sourceId === 'foodtalks_cn' && src.accessMethod === 'html_list') {
              items = await fetchFoodTalks(lookbackDays, range);
            } else if (src.sourceId === 'candyindustry_com' && src.accessMethod === 'html_list') {
              items = await fetchCandyIndustry(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'ift_org' && src.accessMethod === 'html_list') {
              items = await fetchIft(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'foodnavigator_com' && src.accessMethod === 'html_list') {
              items = await fetchFoodNavigator(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'nutraingredients_com' && src.accessMethod === 'html_list') {
              items = await fetchNutraIngredients(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'foodingredientsfirst_com' && src.accessMethod === 'html_list') {
              items = await fetchFoodIngredientsFirst(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'snackandbakery_com' && src.accessMethod === 'html_list') {
              items = await fetchSnackAndBakery(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'fooddive_com' && src.accessMethod === 'html_list') {
              items = await fetchFoodDive(collectionDate, lookbackDays, range);
            } else if (src.sourceId === 'foodaily_com' && src.accessMethod === 'html_list') {
              items = await fetchFoodaily(collectionDate, lookbackDays, range, src.permittedUseScope === 'full_text_permitted');
            } else if (editorialSection && src.sourceId) {
              items = await fetchFoodEditorialSection(src.sourceId, lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range, false, new Date(startTime));
            } else if (src.sourceId === SIAL_SECTORAL_ID && src.accessMethod === 'html_list') {
              items = await fetchSialSectoralInnovations(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === NOSH_PRESS_ID && src.accessMethod === 'html_list') {
              items = await fetchNoshPressReleases(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === FOODBEV_SOURCE_ID && src.accessMethod === 'html_list') {
              items = await fetchFoodBevLatest(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === NUTRITION_INSIGHT_NPD_ID && src.accessMethod === 'html_list') {
              items = await fetchNutritionInsightNpd(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === PRNEWSWIRE_FOOD_ID && src.accessMethod === 'html_list') {
              items = await fetchPrNewswireFoodBeverages(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === PRTIMES_GOURMET_ID && src.accessMethod === 'html_list') {
              items = await fetchPrTimesGourmet(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === 'ssnp_co_jp' && src.accessMethod === 'html_list') {
              items = await fetchSsnp(lookbackDays, range);
            } else if (src.sourceId === 'foodanddrinkbusiness_com_au' && src.accessMethod === 'html_list') {
              items = await fetchFoodDrinkBusiness(lookbackDays, collectionDate ? { from: collectionDate, to: collectionDate } : range);
            } else if (src.sourceId === 'minimeinsights_com' && src.accessMethod === 'html_list') {
              items = await fetchMiniMe(lookbackDays, range);
            } else if (src.accessMethod === 'rss' && src.feedUrl) {
              items = await fetchRssFeed(src.feedUrl, src.sourceName);
            } else if (
              src.accessMethod === 'html_list' &&
              src.pageUrl &&
              src.htmlSelector
            ) {
              items = await fetchHtmlList(
                src.pageUrl,
                src.htmlSelector as HtmlSelectorConfig,
                src.sourceName,
              );
            }
            lastError = '';
            break;
          } catch (attemptErr: unknown) {
            lastError =
              attemptErr instanceof Error
                ? attemptErr.message
                : String(attemptErr);
            if (rangeManaged) break;
            if (attempt < MAX_RETRIES) {
              retryCount++;
              const retryDelayMs =
                rateLimitSec * 1000 * Math.pow(2, attempt);
              this.logger.warn(
                `来源 [${src.sourceName}] 第 ${attempt + 1} 次失败，${retryDelayMs / 1000}s 后重试：${lastError.slice(0, 100)}`,
              );
              await sleep(retryDelayMs);
            }
          }
        }

        if (lastError && items.length === 0) {
          throw new Error(lastError);
        }

        result.retryCount = retryCount;

        const checkpoint = src.lastSuccessCheckpoint;
        const filtered = rangeManaged ? items : this.filterByCheckpoint(items, checkpoint);
        result.itemCount = filtered.length;

        this.logger.log(rangeManaged
          ? `来源 [${src.sourceName}]: 指定日完整扫描 ${filtered.length} 条`
          : `来源 [${src.sourceName}]: 抓取 ${items.length} 条，checkpoint 过滤后 ${filtered.length} 条（重叠窗口: 10）`);

        let latestPubDate = checkpoint;
        for (const item of filtered) {
          if (
            item.publishDate &&
            (!latestPubDate || item.publishDate > latestPubDate)
          ) {
            latestPubDate = item.publishDate;
          }
        }

        const foodBefore = filtered.length;
        const relevantItems = this.filterByFoodRelevance(filtered, src);
        const foodAfter = relevantItems.length;
        result.foodFilterBefore = foodBefore;
        result.foodFilterAfter = foodAfter;
        if (src.foodFilterRequired) {
          this.logger.log(
            `来源 [${src.sourceName}]: 食品过滤 前${foodBefore} → 后${foodAfter} 条`,
          );
        }

        const dedupedItems = this.dedupeByTitleAndDate(relevantItems);
        const crossLangDeduped = this.dedupeCrossLanguage(dedupedItems);
        const crossLangDupCount = dedupedItems.length - crossLangDeduped.length;
        const titleDupCount = relevantItems.length - dedupedItems.length;
        if (titleDupCount + crossLangDupCount > 0) {
          this.logger.log(
            `来源 [${src.sourceName}]: 标题去重去除 ${titleDupCount} 条，多语言去重去除 ${crossLangDupCount} 条`,
          );
          result.duplicateCount += titleDupCount + crossLangDupCount;
          totalDuplicate += titleDupCount + crossLangDupCount;
        }

        await this.markCrossSourceRelays(crossLangDeduped, src);

        const previousSourceLinks = new Set<string>();
        if ((editorialSection || src.sourceId === PRNEWSWIRE_FOOD_ID || src.sourceId === NUTRITION_INSIGHT_NPD_ID || src.sourceId === FOODBEV_SOURCE_ID || src.sourceId === NOSH_PRESS_ID || src.sourceId === SIAL_SECTORAL_ID) && crossLangDeduped.length) {
          const links = crossLangDeduped.map(item => item.link);
          const otherSource = ne(opportunityItems.sourceName, src.sourceName);
          const existingImport = editorialSection || src.sourceId === SIAL_SECTORAL_ID
            ? or(otherSource, sql`coalesce(${opportunityItems.eventFingerprint}, '') not like 'src:%'`)
            : otherSource;
          const existing = await this.db.select({
            canonical: opportunityItems.canonicalUrl, url: opportunityItems.sourceUrl,
          }).from(opportunityItems).where(and(
            existingImport,
            or(inArray(opportunityItems.canonicalUrl, links), inArray(opportunityItems.sourceUrl, links)),
          ));
          for (const row of existing) {
            previousSourceLinks.add(row.url);
            if (row.canonical) previousSourceLinks.add(row.canonical);
          }
        }

        let sourceHasSubstantive = false;

        for (const item of crossLangDeduped) {
          if (previousSourceLinks.has(item.link)) {
            result.duplicateCount++;
            totalDuplicate++;
            continue;
          }
          try {
            const fingerprint = this.buildEventFingerprint(item);

            const isProtected = await this.isManuallyProtected(fingerprint);
            if (isProtected) {
              result.duplicateCount++;
              totalDuplicate++;
              await this.touchOnlyLastChecked(fingerprint);
              continue;
            }

            const classify = this.classifyItem(item, src);
            const dto = this.buildUpsertDto(item, src, fingerprint, classify);
            // 按来源公开页面补读正文；只提取标签依据，不覆盖摘要或绕过登录。
            const bodyReader = require(join(process.cwd(), 'tools', 'article-body-status.cjs')) as { fetchWithStatus(url: string): Promise<{ status: string; body: string | null; error?: string }>; saveStatus(url: string, status: string, error?: string): void };
            let bodyResult: { status: string; body: string | null; error?: string };
            try {
              if (editorialSection || src.sourceId === SIAL_SECTORAL_ID) bodyResult = { status: 'skipped', body: null };
              else if (item.articleBody) bodyResult = { status: 'success', body: item.articleBody };
              else if (src.sourceId === NOSH_PRESS_ID && item.bodyFetchFailed) {
                const error = '公开详情未能读取';
                bodyReader.saveStatus(item.link, 'failed', error);
                bodyResult = { status: 'failed', body: null, error };
              } else bodyResult = await bodyReader.fetchWithStatus(item.link);
            } catch { bodyResult = { status: 'failed', body: null, error: '正文读取或状态记录不可用' }; }
            if (bodyResult.body) (dto as typeof dto & { articleBody?: string }).articleBody = bodyResult.body;
            if (bodyResult.status === 'failed') this.logger.warn(`正文暂不可用 [${src.sourceName}]：${bodyResult.error || '未知原因'}`);

            if (src.sourceId === 'foodaily_com' && item.bodyFetchFailed) {
              const [existingBody] = await this.db.select({ coreFacts: opportunityItems.coreFacts }).from(opportunityItems).where(eq(opportunityItems.eventFingerprint, fingerprint)).limit(1);
              if (existingBody?.coreFacts && existingBody.coreFacts.length > dto.coreFacts.length) dto.coreFacts = existingBody.coreFacts;
            }

            if (src.sourceId === 'candyindustry_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '仅采集公开分类列表标题和摘要；按网站标注的美东发布日期筛选，文章事实与正文待核验。';
              dto.changeSummary = collectionDate ? `Candy Industry 指定日期采集：${collectionDate}` : `Candy Industry ${rangeLabel}自动采集`;
            }
            if (src.sourceId === 'fooddive_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '仅采集首页 THE LATEST 及 More stories 分页；详情原始发布日期筛选，排除首页头条、Top Stories 和侧栏。核心事实与正文待核验。';
              dto.changeSummary = collectionDate ? `Food Dive 指定日期采集：${collectionDate}` : `Food Dive THE LATEST${rangeLabel}自动采集`;
            }
            if (editorialSection) {
              dto.articleTitle = item.title;
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '来自指定栏目公开报道，文中事实与数据待核验。';
              dto.changeSummary = collectionDate ? `指定日期采集：${collectionDate}` : `${rangeLabel}栏目采集`;
            }
            if (src.sourceId === SIAL_SECTORAL_ID) {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '取自 SIAL Paris 行业创新栏目卡片。日期使用栏目显示日期，文章内容待核验。';
              dto.changeSummary = collectionDate ? 'SIAL Paris 行业创新指定日期采集：' + collectionDate : 'SIAL Paris 行业创新 ' + rangeLabel + '采集';
            }
            if (src.sourceId === NOSH_PRESS_ID) {
              if (item.bodyFetchFailed) {
                const [existingBody] = await this.db.select({ coreFacts: opportunityItems.coreFacts })
                  .from(opportunityItems).where(eq(opportunityItems.eventFingerprint, fingerprint)).limit(1);
                if (existingBody?.coreFacts && existingBody.coreFacts.length > dto.coreFacts.length) {
                  dto.coreFacts = existingBody.coreFacts;
                  dto.isLead = false;
                }
              }
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = 'NOSH All Press Releases 栏目的企业新闻稿。新闻稿中的事实与销量待核验。';
              dto.changeSummary = collectionDate ? `NOSH 指定日期采集：${collectionDate}` : `NOSH 新闻稿 ${rangeLabel}采集`;
            }
            if (src.sourceId === FOODBEV_SOURCE_ID) {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = 'FoodBev Latest news 栏目的公开报道。原文事实与数据待核验。';
              dto.changeSummary = collectionDate ? `FoodBev 指定日期采集：${collectionDate}` : `FoodBev Latest news ${rangeLabel}采集`;
            }
            if (src.sourceId === NUTRITION_INSIGHT_NPD_ID) {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = 'Nutrition Insight 新品开发栏目的公开报道，原文事实待核验。';
              dto.changeSummary = collectionDate ? `Nutrition Insight 新品开发指定日期采集：${collectionDate}` : `Nutrition Insight 新品开发 ${rangeLabel}采集`;
            }
            if (src.sourceId === PRNEWSWIRE_FOOD_ID) {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = 'PR Newswire 食品饮料 Latest 栏公开新闻稿。发布日期使用美东时间，新闻稿中的事实待核验。';
              dto.changeSummary = collectionDate ? `PR Newswire 食品饮料指定日期采集：${collectionDate}` : `PR Newswire 食品饮料 ${rangeLabel}采集`;
            }
            if (src.sourceId === PRTIMES_GOURMET_ID) {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = 'PR TIMES 美食栏目企业新闻稿，发布日期按日本时间记载。企业所述事实待核验。';
              dto.changeSummary = collectionDate ? `PR TIMES 美食指定日期采集：${collectionDate}` : `PR TIMES 美食 ${rangeLabel}采集`;
            }
            if (src.sourceId === 'ssnp_co_jp') { dto.verificationStatus = 'unverified'; dto.unconfirmedItems = '采集新着記事对应的全部新闻列表及公开摘要，事实待核验。'; }
            if (src.sourceId === 'foodanddrinkbusiness_com_au') { dto.verificationStatus = 'unverified'; dto.unconfirmedItems = '采集新闻栏目公开标题和摘要，正文和事实待核验。'; }
            if (src.sourceId === 'minimeinsights_com') { dto.verificationStatus = 'unverified'; dto.unconfirmedItems = '采集首页 LATEST STORIES 及分页，正文和事实待核验。'; }
            if (src.sourceId === 'foodaily_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '采集资讯列表及公开文章内容，按页面发布日期筛选；正文获取失败时保留列表摘要。原文事实待核验。';
              dto.changeSummary = collectionDate ? `Foodaily每日食品 指定日期采集：${collectionDate}` : `Foodaily每日食品 资讯列表${rangeLabel}自动采集`;
            }
            if (src.sourceId === 'snackandbakery_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '仅采集指定 Snack Products（6000）栏目公开标题和摘要；按网站美东发布日期筛选，正文及原始事实待核验。';
              dto.changeSummary = collectionDate ? `Snack Food & Wholesale Bakery 指定日期采集：${collectionDate}` : `Snack Food & Wholesale Bakery 6000 栏目${rangeLabel}自动采集`;
            }
            if (src.sourceId === 'foodingredientsfirst_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '采集指定新闻列表公开标题、摘要及原文链接；按网站 issue_date 发布日期筛选，正文及原始事实待核验。';
              dto.changeSummary = collectionDate ? `Food Ingredients First 指定日期采集：${collectionDate}` : `Food Ingredients First ${rangeLabel}新闻自动采集`;
            }
            if (src.sourceId === 'nutraingredients_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '采集 NutraIngredients 指定四栏目公开标题、摘要与原文链接；按网站首次发布日期筛选，正文和研究结论待人工核验。';
              dto.changeSummary = collectionDate ? `NutraIngredients 指定日期采集：${collectionDate}` : `NutraIngredients 四栏目${rangeLabel}自动采集`;
            }
            if (src.sourceId === 'foodnavigator_com') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '采集指定六栏目公开标题、摘要与原文链接；按网站首次发布日期筛选，含合作栏目，正文及原始事实待核验。';
              dto.changeSummary = collectionDate ? `FoodNavigator 指定日期采集：${collectionDate}` : `FoodNavigator 六栏目${rangeLabel}自动采集`;
            }
            if (src.sourceId === 'ift_org') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '采集 IFT 指定资讯列表的公开标题和摘要（含期刊摘要）；保留网站原始发布日期，正文及研究结论待人工核验。';
              dto.changeSummary = collectionDate ? `IFT 指定日期采集：${collectionDate}` : `IFT ${rangeLabel}资讯自动采集`;
            }
            if (src.sourceId === 'foodtalks_cn') {
              dto.verificationStatus = 'unverified';
              dto.unconfirmedItems = '仅采集资讯列表的标题和摘要；发布日期按页面显示判断，正文及原始来源待核验。';
              dto.changeSummary = 'FoodTalks 资讯列表自动采集';
            }
            const upsertResult: UpsertOpportunityItemResponse =
              await this.opportunityItemsService.upsertByFingerprint(
                dto,
                userId,
                { preserveTranslation: true },
              );

            if (bodyResult.body) { try { bodyReader.saveStatus(item.link, 'success'); } catch { this.logger.warn('正文状态记录失败，条目已保存'); } }
            if (upsertResult.action === 'created') {
              result.newCount++;
              totalNew++;
              totalPending++;
              substantiveCount++;
              sourceHasSubstantive = true;
            } else if (upsertResult.action === 'substantively_updated') {
              result.updatedCount++;
              totalUpdated++;
              substantiveCount++;
              sourceHasSubstantive = true;
            } else if (upsertResult.action === 'source_only_updated') {
              result.updatedCount++;
              totalUpdated++;
              sourceMaintenanceCount++;
            } else if (upsertResult.action === 'non_substantive_checked') {
              result.duplicateCount++;
              totalDuplicate++;
            } else {
              result.duplicateCount++;
              totalDuplicate++;
            }
          } catch (itemErr) {
            const errMsg =
              itemErr instanceof Error ? itemErr.message : String(itemErr);
            failedItems.push({ title: item.title.slice(0, 50), reason: errMsg });
            this.logger.warn(
              `Upsert item failed: ${item.title.slice(0, 50)} - ${errMsg}`,
            );
          }
        }

        successCount++;

        if (sourceHasSubstantive) {
          await this.updateSourceSuccess(src.id, latestPubDate ?? undefined);
        } else {
          await this.updateSourceCheckpointOnly(src.id, latestPubDate ?? undefined);
        }

        if (rangeManaged) {
          await this.db.update(intelligenceSources).set({
            checkedAt: new Date(), technicalStatus: 'ok', lastFailureReason: null, updatedAt: new Date(),
          }).where(eq(intelligenceSources.id, src.id));
        }

        result.technicalStatus = 'ok';
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        result.status = 'failed';
        result.failReason = message;
        result.technicalStatus = this.classifyErrorStatus(message);
        failedCount++;
        failedSourceNames.push(`${src.sourceName}(${message})`);
        await this.updateSourceFailure(src.id, message, result.technicalStatus);
      }

      result.durationMs = Date.now() - sourceStart;
      sourceResults.push(result);

      // 持久化运行进度，页面刷新后仍可看到已完成来源及错误。
      await this.db.update(intelligenceCheckRuns).set({
        newCount: totalNew, updatedCount: totalUpdated,
        duplicateCount: totalDuplicate, pendingVerificationCount: totalPending,
        sourceCountSuccess: successCount, sourceCountFailed: failedCount,
        substantiveChangeCount: substantiveCount, sourceMaintenanceCount,
        durationMs: Date.now() - startTime,
      }).where(eq(intelligenceCheckRuns.id, runId));

      const rateLimitMs: number = rateLimitSec * 1000;
      if (rateLimitMs > 0) {
        await sleep(rateLimitMs);
      }
    }

    const durationMs = Date.now() - startTime;
    const autoTotal = workingSources.length;
    const autoFailed = failedCount;
    const autoSuccess = successCount;

    let status: CheckRunStatus;
    const hasItemFailures = failedItems.length > 0;
    if (autoTotal === 0) {
      status = 'no_auto_sources';
    } else if (autoFailed === autoTotal) {
      status = 'failed';
    } else if (autoFailed > 0 || hasItemFailures) {
      status = 'partial_failure';
    } else if (totalNew === 0 && substantiveCount === 0) {
      status = 'success_no_additions';
    } else {
      status = 'success_with_additions';
    }

    const coverageGaps = this.buildCoverageGaps(
      totalActive,
      autoSuccess,
      autoFailed,
      manualCount,
      unadaptedSourceNames,
      failedSourceNames,
    );

    const failReasonParts: string[] = [];
    if (failedSourceNames.length > 0) {
      failReasonParts.push(`来源失败: ${failedSourceNames.join('; ')}`);
    }
    if (failedItems.length > 0) {
      failReasonParts.push(`${failedItems.length} 条条目 upsert 失败`);
    }
    const failReason = failReasonParts.join('；');

    await this.db
      .update(intelligenceCheckRuns)
      .set({
        status,
        newCount: totalNew,
        updatedCount: totalUpdated,
        duplicateCount: totalDuplicate,
        pendingVerificationCount: totalPending,
        sourceCountSuccess: autoSuccess,
        sourceCountFailed: autoFailed,
        sourceCountManual: manualCount,
        sourceCountUnadapted: unadaptedCount,
        substantiveChangeCount: substantiveCount,
        translationChangeCount: 0,
        sourceMaintenanceCount,
        coverageGaps,
        failReason,
        durationMs,
      })
      .where(eq(intelligenceCheckRuns.id, runId));

    return {
      runId,
      status,
      newCount: totalNew,
      updatedCount: totalUpdated,
      duplicateCount: totalDuplicate,
      pendingVerificationCount: totalPending,
      sourceCountTotal: totalActive,
      sourceCountSuccess: autoSuccess,
      sourceCountManual: manualCount,
      sourceCountFailed: autoFailed,
      sourceCountUnadapted: unadaptedCount,
      substantiveChangeCount: substantiveCount,
      translationChangeCount: 0,
      sourceMaintenanceCount,
      sourceResults,
      coverageGaps,
      failReason,
      durationMs,
    };
  }

  async runDailyCollection(userId?: string): Promise<CollectionResult> {
    return this.runCollection(undefined, userId);
  }

  private resolveSourceConfig(src: SourceRow): SourceRow {
    const config = src.accessConfig as Record<string, unknown> | null;
    if (!config) return src;

    let feedUrl = src.feedUrl;
    let pageUrl = src.pageUrl;
    let htmlSelector = src.htmlSelector as HtmlSelectorConfig | null;
    let region = src.region;
    let sourceNature = src.sourceNature;

    if (
      !feedUrl &&
      typeof config.feed_url === 'string' &&
      config.feed_url.trim()
    ) {
      feedUrl = config.feed_url.trim();
    }
    if (
      !pageUrl &&
      typeof config.page_url === 'string' &&
      config.page_url.trim()
    ) {
      pageUrl = config.page_url.trim();
    }

    if (!htmlSelector && typeof config.selector_type === 'string') {
      const template = SOURCE_CONFIGS.find(
        (c: {
          sourceName: string;
          accessMethod: string;
          htmlSelector?: {
            itemSelector: string;
            titleSelector: string;
            linkSelector: string;
            summarySelector?: string;
            dateSelector?: string;
          };
        }) =>
          c.accessMethod === 'html_list' &&
          c.htmlSelector &&
          src.sourceName === c.sourceName,
      );
      if (template?.htmlSelector) {
        htmlSelector = template.htmlSelector as HtmlSelectorConfig;
      }
    }

    if ((!region || region === '未知') && typeof config.region === 'string') {
      region = config.region;
    }
    if (
      (!sourceNature || sourceNature === 'industry_media') &&
      typeof config.sourceNature === 'string'
    ) {
      sourceNature = config.sourceNature;
    }

    if (
      feedUrl === src.feedUrl &&
      pageUrl === src.pageUrl &&
      htmlSelector === src.htmlSelector &&
      region === src.region &&
      sourceNature === src.sourceNature
    ) {
      return src;
    }

    return { ...src, feedUrl, pageUrl, htmlSelector, region, sourceNature };
  }

  private classifyAdaptedSources(sources: SourceRow[]): {
    adapted: SourceRow[];
    unadapted: SourceRow[];
  } {
    const adapted: SourceRow[] = [];
    const unadapted: SourceRow[] = [];

    for (const src of sources) {
      if ((foodEditorialSection(src.sourceId) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', SIAL_SECTORAL_ID].includes(src.sourceId ?? '')) && src.accessMethod === 'html_list') {
        adapted.push(src);
      } else if (src.accessMethod === 'rss') {
        if (src.feedUrl && src.feedUrl.trim().length > 0) {
          adapted.push(src);
        } else {
          unadapted.push(src);
        }
      } else if (src.accessMethod === 'html_list') {
        if (
          src.pageUrl &&
          src.pageUrl.trim().length > 0 &&
          src.htmlSelector &&
          (src.htmlSelector as { itemSelector?: string }).itemSelector
        ) {
          adapted.push(src);
        } else {
          unadapted.push(src);
        }
      } else {
        unadapted.push(src);
      }
    }

    return { adapted, unadapted };
  }

  private getMissingConfigReason(src: SourceRow): string {
    if (src.accessMethod === 'rss') {
      if (!src.feedUrl) return '缺少 feedUrl';
    }
    if (src.accessMethod === 'html_list') {
      const missing: string[] = [];
      if (!src.pageUrl) missing.push('pageUrl');
      if (!src.htmlSelector) missing.push('htmlSelector');
      return `缺少 ${missing.join('、')}`;
    }
    return `不支持的 accessMethod: ${src.accessMethod}`;
  }

  private async queryRetryQueue(): Promise<void> {
    const now = new Date();
    const retryRows = await this.db
      .select({
        id: opportunityItems.id,
        title: opportunityItems.title,
      })
      .from(opportunityItems)
      .where(
        and(
          eq(opportunityItems.isLead, true),
          lte(opportunityItems.nextRetryAt, now),
        ),
      )
      .limit(1);

    if (retryRows.length > 0) {
      this.logger.log(`重试队列存在待重试线索条目（简化版不做实际抓取）`);
    }
  }

  private filterByFoodRelevance(
    items: CollectedItem[],
    source: SourceRow,
  ): CollectedItem[] {
    if (!source.foodFilterRequired) {
      return items;
    }

    return items.filter((item: CollectedItem) =>
      isFoodRelated(item.title, item.summary || ''),
    );
  }

  private dedupeCrossLanguage(items: CollectedItem[]): CollectedItem[] {
    const seen = new Map<string, CollectedItem>();
    for (const item of items) {
      const key = this.buildCrossLanguageKey(item);
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, item);
      } else {
        const currentLen = (item.title + (item.summary || '')).length;
        const existingLen = (existing.title + (existing.summary || '')).length;
        if (currentLen > existingLen) {
          seen.set(key, item);
        }
      }
    }
    return Array.from(seen.values());
  }

  private buildCrossLanguageKey(item: CollectedItem): string {
    let path = '';
    try {
      const u = new URL(item.link);
      path = u.pathname;
    } catch {
      path = item.link;
    }
    const dateKey = item.publishDate ?? 'no_date';
    const stripped = path
      .toLowerCase()
      .replace(
        /\/(es|fr|de|it|pt|ja|zh|ko|nl|sv|no|da|fi|pl|cs|hu|ro|tr|ar|he|th|id|ms|vi|tl)\//,
        '/',
      )
      .replace(/\/(es-la|pt-br|zh-cn|zh-tw|en-us|en-gb)\//, '/')
      .replace(/-(es|fr|de|it|pt|ja|zh|ko|nl)$/, '')
      .replace(/\/(\d{10,})\/.*$/, '/$1/')
      .replace(/\/$/, '');
    return `${stripped}|${dateKey}`;
  }

  private dedupeByTitleAndDate(items: CollectedItem[]): CollectedItem[] {
    const seen = new Set<string>();
    const result: CollectedItem[] = [];
    for (const item of items) {
      const normTitle = normalizeTitle(item.title);
      const dateKey = item.publishDate ?? 'no_date';
      const key = `${normTitle}|${dateKey}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(item);
      }
    }
    return result;
  }

  private async markCrossSourceRelays(
    items: CollectedItem[],
    src: SourceRow,
  ): Promise<void> {
    if (!src.canonicalDomain || items.length === 0) return;

    const titles = items.map((item: CollectedItem) => normalizeTitle(item.title));
    if (titles.length === 0) return;

    const existingRows = await this.db
      .select({
        id: opportunityItems.id,
        title: opportunityItems.title,
        sourceName: opportunityItems.sourceName,
      })
      .from(opportunityItems)
      .where(
        and(
          eq(opportunityItems.sourceName, src.sourceName),
          sql`1=0`,
        ),
      )
      .limit(0);

    if (existingRows.length > 0) {
      this.logger.debug(
        `跨来源转载检测：${src.sourceName} 有 ${existingRows.length} 条可能为转载`,
      );
    }
  }

  private async isManuallyProtected(fingerprint: string): Promise<boolean> {
    const rows = await this.db
      .select({
        id: opportunityItems.id,
        verificationStatus: opportunityItems.verificationStatus,
        manualEditedFields: opportunityItems.manualEditedFields,
        deletedAt: opportunityItems.deletedAt,
      })
      .from(opportunityItems)
      .where(eq(opportunityItems.eventFingerprint, fingerprint))
      .limit(1);

    const row = rows[0];
    if (!row) return false;

    if (row.deletedAt) return true;
    if (row.verificationStatus === 'verified') return true;

    const manualFields = (row.manualEditedFields ?? []) as string[];
    if (manualFields.some(field => field !== 'controlledTagging')) return true;

    return false;
  }

  private async touchOnlyLastChecked(fingerprint: string): Promise<void> {
    await this.db
      .update(opportunityItems)
      .set({ lastCheckedAt: new Date() })
      .where(eq(opportunityItems.eventFingerprint, fingerprint));
  }

  private async updateSourceCheckpointOnly(
    id: string,
    checkpoint?: string,
  ): Promise<void> {
    const patch: Partial<(typeof intelligenceSources)['$inferInsert']> = {
      updatedAt: new Date(),
    };
    if (checkpoint !== undefined) {
      patch.lastSuccessCheckpoint = checkpoint;
    }
    await this.db
      .update(intelligenceSources)
      .set(patch)
      .where(eq(intelligenceSources.id, id));
  }

  private classifyErrorStatus(message: string): IntelligenceTechnicalStatus {
    if (
      message.includes('HTTP 429') ||
      message.includes('rate limit') ||
      message.includes('限流')
    ) {
      return 'rate_limited';
    }
    if (
      message.includes('HTTP 403') ||
      message.includes('Forbidden') ||
      message.includes('禁止')
    ) {
      return 'forbidden';
    }
    if (message.includes('HTTP 404') || message.includes('Not Found')) {
      return 'not_found';
    }
    if (
      message.includes('parse') ||
      message.includes('解析') ||
      message.includes('XML') ||
      message.includes('selector')
    ) {
      return 'parse_error';
    }
    if (
      message.includes('HTTP 5') ||
      message.includes('Timeout') ||
      message.includes('超时') ||
      message.includes('AbortError') ||
      message.includes('unreachable')
    ) {
      return 'unreachable';
    }
    return 'extraction_failed';
  }

  private filterByCheckpoint(
    items: CollectedItem[],
    checkpoint: string | null,
  ): CollectedItem[] {
    if (!checkpoint) return items;
    const overlapWindow = 10;
    const totalBefore = items.length;
    const sorted = [...items].sort((a, b) => {
      const da = a.publishDate || '';
      const db = b.publishDate || '';
      return da.localeCompare(db);
    });
    const result: CollectedItem[] = [];
    let pastCheckpoint = false;
    let overlapCount = 0;
    for (const item of sorted) {
      if (!item.publishDate || item.publishDate > checkpoint) {
        result.push(item);
        pastCheckpoint = true;
      } else if (!pastCheckpoint && overlapCount < overlapWindow) {
        result.push(item);
        overlapCount++;
      }
    }
    this.logger.log(
      `Checkpoint 过滤：总数 ${totalBefore}，过滤后 ${result.length}，重叠保留 ${overlapCount}`,
    );
    return result;
  }

  private buildCanonicalUrl(url: string): string {
    try {
      const u = new URL(url);
      const trackingKeys = [
        'utm_source',
        'utm_medium',
        'utm_campaign',
        'utm_term',
        'utm_content',
        'utm_cid',
        'utm_reader',
        'utm_referrer',
        'utm_name',
        'fbclid',
        'gclid',
        'gclsrc',
        'dclid',
        'msclkid',
        'ref',
        'referrer',
        'referer',
        'source',
        'spm',
        'from',
        'share_from',
        'share_source',
        'share_channel',
        'campaign_id',
        'ad_id',
        'adgroup_id',
      ];
      for (const key of trackingKeys) {
        if (u.searchParams.has(key)) {
          u.searchParams.delete(key);
        }
      }
      u.hash = '';
      let normalized = u.hostname + u.pathname + u.search;
      normalized = normalized.replace(/\/$/, '').toLowerCase();
      return normalized;
    } catch {
      const fallback = url
        .replace(/^https?:\/\//, '')
        .replace(/#.*$/, '')
        .replace(/\?$/, '')
        .replace(/\/$/, '')
        .toLowerCase();
      return fallback;
    }
  }

  private buildEventFingerprint(item: CollectedItem): string {
    const normalized = this.buildCanonicalUrl(item.link);
    return `src:${item.sourceName}:${normalized}`;
  }

  private buildUpsertDto(
    item: CollectedItem,
    src: SourceRow,
    fingerprint: string,
    classify: ClassifyResult,
    originalTitle?: string,
  ): UpsertOpportunityItemDto {
    const summary = item.summary || '';
    const coreFacts = src.sourceId === 'foodaily_com' && src.permittedUseScope === 'full_text_permitted'
      ? summary.slice(0, 20000) || item.title
      : summary.length > 500 ? summary.slice(0, 500) + '...' : summary || item.title;

    const isLead = summary.trim().length < 20;

    const dto = new UpsertOpportunityItemDto();
    dto.title = item.title.slice(0, 500);
    dto.contentType = classify.contentType;
    dto.objectName = classify.objectName;
    dto.region = src.region || '未知';
    dto.eventRegion = '未知';
    dto.isLead = isLead;
    dto.coreFacts = coreFacts;
    dto.sourceName = item.sourceName;
    dto.sourceUrl = item.link;
    dto.sourceNature = src.sourceNature as
      | 'industry_media'
      | 'official_announcement'
      | 'research_original';
    dto.publishDate = item.publishDate ? new Date(item.publishDate) : null;
    dto.verificationStatus = isLead ? 'unverified' : 'reported';
    dto.eventFingerprint = fingerprint;
    dto.canonicalUrl = this.buildCanonicalUrl(item.link);
    dto.changeSummary = '自动采集入库';
    dto.unconfirmedItems = isLead
      ? '线索条目：仅获取到标题和链接，正文内容未核验'
      : '自动采集条目，核心事实与对象需人工核验';
    dto.weilongImplication = classify.weilongImplication;
    dto.categoryTags = classify.categoryTags;
    dto.flavorTags = classify.flavorTags;
    dto.ingredientTags = classify.ingredientTags;
    dto.regionTags = classify.regionTags;
    if (originalTitle) {
      dto.articleTitle = originalTitle.slice(0, 500);
    }
    return dto;
  }

  private classifyItem(item: CollectedItem, src: SourceRow): ClassifyResult {
    const tagging = deriveControlledTags({ title: item.title, coreFacts: item.summary || '', sourceUrl: item.link,
      sourceName: item.sourceName, sourceRegion: src.region ?? undefined });
    const primary = tagging.groups['资料类型']?.[0];
    const map: Record<string, ContentType> = { '新品上市': 'product_concept', '原料创新': 'ingredient_tech',
      '配方工艺': 'ingredient_tech', '消费者研究': 'industry_trend', '成品测试': 'product_concept', '法规动态': 'industry_trend', '行业趋势': 'industry_trend' };
    return { contentType: map[primary ?? ''] ?? 'industry_trend', objectName: this.extractObjectName(item.title),
      ...legacyTagProjection(tagging), weilongImplication: '' };
  }

  private extractObjectName(title: string): string {
    const cleaned = title.replace(/【[^】]*】/g, '').trim();
    const firstColon = cleaned.match(/^([^：:：]+)[：:：]/);
    if (firstColon && firstColon[1]!.length < 60) {
      return firstColon[1]!.trim();
    }
    const firstDash = cleaned.match(/^([^—\-|｜]+)[—\-|｜]/);
    if (firstDash && firstDash[1]!.length < 60) {
      return firstDash[1]!.trim();
    }
    return cleaned.slice(0, 80);
  }

  private buildCoverageGaps(
    totalActive: number,
    autoSuccess: number,
    autoFailed: number,
    manualCount: number,
    unadaptedNames: string[],
    failedNames: string[],
  ): string {
    const gapParts: string[] = [];
    if (manualCount > 0) {
      gapParts.push(`${manualCount} 个来源为手动维护，未纳入自动采集`);
    }
    if (unadaptedNames.length > 0) {
      gapParts.push(
        `${unadaptedNames.length} 个来源未适配（配置缺失）：${unadaptedNames.join('、')}`,
      );
    }
    if (autoFailed > 0) {
      gapParts.push(
        `${autoFailed} 个自动采集来源本次抓取失败：${failedNames.join('、')}`,
      );
    }
    gapParts.push(
      '未覆盖：付费墙报告（Innova/Mintel 原文）、电商实时销量数据、企业内部数据',
    );
    return gapParts.join('；');
  }

  private async updateSourceSuccess(
    id: string,
    checkpoint?: string,
  ): Promise<void> {
    const patch: Partial<(typeof intelligenceSources)['$inferInsert']> = {
      lastSuccessAt: new Date(),
      updatedAt: new Date(),
    };
    if (checkpoint !== undefined) {
      patch.lastSuccessCheckpoint = checkpoint;
    }
    await this.db
      .update(intelligenceSources)
      .set(patch)
      .where(eq(intelligenceSources.id, id));
  }

  private async updateSourceFailure(
    id: string,
    reason: string,
    technicalStatus?: IntelligenceTechnicalStatus,
  ): Promise<void> {
    const patch: Partial<(typeof intelligenceSources)['$inferInsert']> = {
      lastFailureAt: new Date(),
      lastFailureReason: reason,
      updatedAt: new Date(),
    };
    if (technicalStatus) {
      patch.technicalStatus = technicalStatus;
    }
    await this.db
      .update(intelligenceSources)
      .set(patch)
      .where(eq(intelligenceSources.id, id));
  }
}
