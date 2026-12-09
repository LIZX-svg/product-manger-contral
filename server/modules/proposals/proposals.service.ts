import {
  Injectable,
  Inject,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { proposals } from '../../database/schema';
import { eq, and, desc, asc, count } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type {
  Proposal,
  ProposalStatus,
  ProposalCategory,
  GenerateProposalRequest,
  ProposalListResponse,
  ProposalListQuery,
  CompetitorDetail,
  ScoreDimensions,
  ChannelMatch,
  IndustryAnalysis,
} from '@shared/api.interface';
import { StructuredParserService } from '../../ai-service/structured-parser.service';
import {
  classifyPluginError,
  isPluginRateLimitError,
} from '../../common/utils/plugin-error';

interface AiProposalItem {
  name: string;
  trackName: string;
  trackScale: string;
  targetSegment: string;
  segmentSize: string;
  scenePitch: string;
  productConcept: string;
  overseasBenchmark: string;
  domesticCompetitors: string;
  overseasBenchmarkDetail?: CompetitorDetail[];
  domesticCompetitorsDetail?: CompetitorDetail[];
  innovationPoints: string;
  barriers: string;
  channelStrategyDesc: string;
  compliancePath: string;
  assumptions: string;
  validationMethod: string;
  priorityScore: number;
  channelMatch?: ChannelMatch;
  industryAnalysis?: IndustryAnalysis;
}

type ProposalRow = {
  id: string;
  name: string;
  category: string;
  trackName: string;
  trackScale: string;
  targetSegment: string;
  segmentSize: string;
  scenePitch: string;
  productConcept: string;
  overseasBenchmark: string;
  domesticCompetitors: string;
  innovationPoints: string;
  barriers: string;
  channelStrategy: string;
  compliancePath: string;
  assumptions: string;
  validationMethod: string;
  priorityScore: number;
  totalScore: string | number;
  scoreGrade: string;
  scoreDimensions: unknown;
  overseasBenchmarkDetail: unknown;
  domesticCompetitorsDetail: unknown;
  channelMatch: unknown;
  industryAnalysis: unknown;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  isDemo: boolean;
};

@Injectable()
export class ProposalsService {
  private readonly logger = new Logger(ProposalsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly structuredParserService: StructuredParserService,
  ) {}

  private toProposal(row: ProposalRow): Proposal {
    const overseasDetail: CompetitorDetail[] = Array.isArray(
      row.overseasBenchmarkDetail,
    )
      ? (row.overseasBenchmarkDetail as CompetitorDetail[])
      : [];
    const domesticDetail: CompetitorDetail[] = Array.isArray(
      row.domesticCompetitorsDetail,
    )
      ? (row.domesticCompetitorsDetail as CompetitorDetail[])
      : [];

    const totalScore: number = Number(row.totalScore) || 0;
    const scoreDimensions: ScoreDimensions | null =
      row.scoreDimensions &&
      typeof row.scoreDimensions === 'object' &&
      !Array.isArray(row.scoreDimensions) &&
      Object.keys(row.scoreDimensions as Record<string, unknown>).length > 0
        ? (row.scoreDimensions as ScoreDimensions)
        : null;

    const channelMatch: ChannelMatch | null =
      row.channelMatch &&
      typeof row.channelMatch === 'object' &&
      !Array.isArray(row.channelMatch) &&
      Object.keys(row.channelMatch as Record<string, unknown>).length > 0
        ? (row.channelMatch as ChannelMatch)
        : null;

    const industryAnalysis: IndustryAnalysis | null =
      row.industryAnalysis &&
      typeof row.industryAnalysis === 'object' &&
      !Array.isArray(row.industryAnalysis) &&
      Object.keys(row.industryAnalysis as Record<string, unknown>).length > 0
        ? (row.industryAnalysis as IndustryAnalysis)
        : null;

    return {
      id: row.id,
      name: row.name,
      category: row.category as ProposalCategory,
      trackName: row.trackName,
      trackScale: row.trackScale,
      targetSegment: row.targetSegment,
      segmentSize: row.segmentSize,
      scenePitch: row.scenePitch,
      productConcept: row.productConcept,
      overseasBenchmark: row.overseasBenchmark,
      domesticCompetitors: row.domesticCompetitors,
      innovationPoints: row.innovationPoints,
      barriers: row.barriers,
      channelStrategy: row.channelStrategy,
      compliancePath: row.compliancePath,
      assumptions: row.assumptions,
      validationMethod: row.validationMethod,
      priorityScore: row.priorityScore,
      totalScore,
      scoreGrade: row.scoreGrade ?? '',
      scoreDimensions,
      channelMatch,
      industryAnalysis,
      status: row.status as ProposalStatus,
      overseasBenchmarkDetail: overseasDetail,
      domesticCompetitorsDetail: domesticDetail,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isDemo: row.isDemo,
    };
  }

  async generate(dto: GenerateProposalRequest): Promise<Proposal[]> {
    const categoryLabels: Record<string, string> = {
      snacks: '零食',
      supplements: '零食化补充剂',
      tonics: '即食滋补品',
      beverages: '饮品',
      other: '其他',
    };
    const rdDirectionLabels: Record<string, string> = {
      domestic_rd: '中国大陆研发与开发',
      global_trend: '全球寻找趋势与新品，面向中国大陆做概念立项',
    };
    const complianceTypeLabels: Record<string, string> = {
      regular_food: '普通食品（GB 7718）',
      health_food: '保健食品（蓝帽）',
      special_diet: '特殊膳食食品/运动营养食品',
      auto_decide: '每个方案自行判断并说明理由',
    };
    const channelStrategyLabels: Record<string, string> = {
      auto_select: '每个方案自选最适合的主渠道并论证',
      unified_channel: '统一锚定一个主渠道',
      full_data: '每个方案给出主渠道+次渠道+完整渠道数据',
    };
    const trackApproachLabels: Record<string, string> = {
      horizontal: '横向铺赛道：每个方案打不同健康诉求',
      vertical: '纵向深挖：锁定一个赛道做多个方案',
      mixed: '混合：2-3个主赛道各出2-3个方案+1-2个黑马方向',
    };

    const categoryLabelsArr: string[] = dto.categories.map(
      (c: 'snacks' | 'supplements' | 'tonics' | 'beverages' | 'other') =>
        categoryLabels[c] ?? c,
    );

    const userPrompt = `请基于以下参数，生成 ${dto.count} 个快消新品提案：

品类方向：${categoryLabelsArr.join('、')}
研发方向：${rdDirectionLabels[dto.rdDirection] ?? dto.rdDirection}
合规类型：${complianceTypeLabels[dto.complianceType] ?? dto.complianceType}
目标人群：${dto.targetAudience}
渠道策略：${channelStrategyLabels[dto.channelStrategy] ?? dto.channelStrategy}
赛道方式：${trackApproachLabels[dto.trackApproach] ?? dto.trackApproach}

请输出 JSON 格式，外层结构为 { "proposals": [...] }，每个 proposal 包含字段：
- name: string 产品名称
- trackName: string 赛道名称
- trackScale: string 赛道规模
- targetSegment: string 目标人群细分
- segmentSize: string 细分人群规模
- scenePitch: string 场景与卖点
- productConcept: string 产品概念
- overseasBenchmark: string 海外对标产品
- domesticCompetitors: string 国内竞品
- overseasBenchmarkDetail: 数组，每项 { name, brand, market, positioning, price, differentiator, sourceUrl }
- domesticCompetitorsDetail: 同上结构的国内竞品详情数组
- innovationPoints: string 创新点
- barriers: string 壁垒
- channelStrategyDesc: string 渠道策略描述
- compliancePath: string 合规路径
- assumptions: string 关键假设
- validationMethod: string 验证方法
- priorityScore: number 优先级评分 0-100
- channelMatch: { online: number, offline: number, retail: number, cvs: number, ecommerce: number } 渠道适配度评分
- industryAnalysis: { marketSize: string, growthRate: string, trendSummary: string } 行业分析`;

    const schemaDescription = `JSON 对象，包含一个 proposals 数组。
数组中每个元素必须包含以下字段：
- name (string): 产品名称
- trackName (string): 赛道名称
- trackScale (string): 赛道规模描述
- targetSegment (string): 目标人群细分
- segmentSize (string): 细分人群规模描述
- scenePitch (string): 场景与卖点
- productConcept (string): 产品概念
- overseasBenchmark (string): 海外对标产品概述
- domesticCompetitors (string): 国内竞品概述
- overseasBenchmarkDetail (array): 海外竞品详情数组，每项含 name, brand, market, positioning, price, differentiator, sourceUrl
- domesticCompetitorsDetail (array): 国内竞品详情数组，结构同上
- innovationPoints (string): 创新点
- barriers (string): 进入壁垒
- channelStrategyDesc (string): 渠道策略描述
- compliancePath (string): 合规路径
- assumptions (string): 关键假设
- validationMethod (string): 验证方法
- priorityScore (number): 优先级评分 0-100
- channelMatch (object): 渠道适配度 { online, offline, retail, cvs, ecommerce }，每字段为数字评分
- industryAnalysis (object): 行业分析 { marketSize, growthRate, trendSummary }，每字段为字符串`;

    try {
      const result = await this.structuredParserService.parseToJson<{
        proposals: unknown[];
      }>(userPrompt, schemaDescription);

      const aiProposals: unknown = result.proposals;
      if (!Array.isArray(aiProposals)) {
        throw new BadRequestException('AI 生成提案失败：返回格式不正确');
      }

      const defaultCategory: ProposalCategory =
        dto.categories[0] ?? 'other';

      return this.batchCreate(aiProposals, defaultCategory);
    } catch (error: unknown) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('AI 生成提案失败', error as Error);
      const info = classifyPluginError(error);
      if (isPluginRateLimitError(error)) {
        throw new BadRequestException(info.message);
      }
      throw new BadRequestException(info.message);
    }
  }

  async findAll(query: ProposalListQuery): Promise<ProposalListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    const sortBy: 'priorityScore' | 'createdAt' =
      query.sortBy ?? 'createdAt';
    const sortOrder: 'asc' | 'desc' = query.sortOrder ?? 'desc';

    const conditions: SQL[] = [];
    if (query.status) {
      conditions.push(eq(proposals.status, query.status));
    }
    if (query.category) {
      conditions.push(eq(proposals.category, query.category));
    }

    const orderByCol =
      sortBy === 'priorityScore'
        ? proposals.totalScore
        : proposals.createdAt;
    const orderFn = sortOrder === 'asc' ? asc : desc;

    const countResult: { count: number }[] =
      conditions.length > 0
        ? await this.db
            .select({ count: count() })
            .from(proposals)
            .where(and(...(conditions as any)))
        : await this.db.select({ count: count() }).from(proposals);

    const total: number = countResult[0]?.count ?? 0;

    const offset: number = (page - 1) * pageSize;

    const rows: ProposalRow[] = (conditions.length > 0
      ? await this.db
          .select()
          .from(proposals)
          .where(and(...(conditions as any)))
          .orderBy(orderFn(orderByCol))
          .limit(pageSize)
          .offset(offset)
      : await this.db
          .select()
          .from(proposals)
          .orderBy(orderFn(orderByCol))
          .limit(pageSize)
          .offset(offset)) as ProposalRow[];

    const items: Proposal[] = rows.map((row: ProposalRow) =>
      this.toProposal(row),
    );

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string): Promise<Proposal> {
    const rows: ProposalRow[] = (await this.db
      .select()
      .from(proposals)
      .where(eq(proposals.id, id))) as ProposalRow[];

    if (rows.length === 0) {
      throw new NotFoundException('提案不存在');
    }

    return this.toProposal(rows[0]);
  }

  async updateStatus(id: string, status: ProposalStatus): Promise<Proposal> {
    const updated: ProposalRow[] = (await this.db
      .update(proposals)
      .set({ status })
      .where(eq(proposals.id, id))
      .returning()) as ProposalRow[];

    if (updated.length === 0) {
      throw new NotFoundException('提案不存在');
    }

    return this.toProposal(updated[0]);
  }

  async remove(id: string): Promise<{ id: string }> {
    const deleted: { id: string }[] = (await this.db
      .delete(proposals)
      .where(eq(proposals.id, id))
      .returning({ id: proposals.id })) as { id: string }[];

    if (deleted.length === 0) {
      throw new NotFoundException('提案不存在');
    }

    return { id: deleted[0].id };
  }

  async parseAndCreate(
    rawText: string,
    defaultCategory: ProposalCategory = 'other',
  ): Promise<Proposal[]> {
    const trimmed = rawText.trim();

    let extracted: unknown[] = [];

    extracted = this.tryParseAsArray(trimmed);
    if (extracted.length > 0) return this.batchCreate(extracted, defaultCategory);

    const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (codeBlockMatch) {
      extracted = this.tryParseAsArray(codeBlockMatch[1].trim());
      if (extracted.length > 0) return this.batchCreate(extracted, defaultCategory);
    }

    extracted = this.extractJsonArrayByBracketCount(trimmed);
    if (extracted.length > 0) return this.batchCreate(extracted, defaultCategory);

    extracted = this.tryLenientParse(trimmed);
    if (extracted.length > 0) return this.batchCreate(extracted, defaultCategory);

    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      try {
        const obj = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
        for (const key of ['proposals', 'data', 'items', 'result', 'list']) {
          const val = (obj as Record<string, unknown>)[key];
          if (Array.isArray(val) && val.length > 0) {
            return this.batchCreate(val, defaultCategory);
          }
        }
      } catch {
        // fall through
      }
    }

    this.logger.warn('后端解析失败，原始文本预览', {
      preview: trimmed.slice(0, 500),
      tail: trimmed.slice(-300),
      length: trimmed.length,
    });
    throw new BadRequestException('AI 生成格式异常，无法解析，请重试');
  }

  private tryParseAsArray(str: string): unknown[] {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        const obj = parsed as Record<string, unknown>;
        for (const key of ['proposals', 'data', 'items', 'result']) {
          if (Array.isArray(obj[key])) return obj[key] as unknown[];
        }
      }
      return [];
    } catch {
      return [];
    }
  }

  private extractJsonArrayByBracketCount(text: string): unknown[] {
    const startIdx = text.indexOf('[');
    if (startIdx === -1) return [];

    let depth = 0;
    let inString = false;
    let escapeNext = false;

    for (let i = startIdx; i < text.length; i++) {
      const char = text[i];

      if (escapeNext) {
        escapeNext = false;
        continue;
      }
      if (char === '\\' && inString) {
        escapeNext = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;

      if (char === '[') depth += 1;
      else if (char === ']') {
        depth -= 1;
        if (depth === 0) {
          const candidate = text.slice(startIdx, i + 1);
          try {
            const parsed = JSON.parse(candidate);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed;
          } catch {
            // continue searching
          }
        }
      }
    }
    return [];
  }

  private tryLenientParse(text: string): unknown[] {
    const startIdx = text.indexOf('[');
    if (startIdx === -1) return [];

    let candidate = text.slice(startIdx);
    const lastCloseBracket = candidate.lastIndexOf(']');
    const lastCloseBrace = candidate.lastIndexOf('}');
    const lastMeaningful = Math.max(lastCloseBracket, lastCloseBrace);
    if (lastMeaningful === -1) return [];
    candidate = candidate.slice(0, lastMeaningful + 1);

    if (lastCloseBracket > lastCloseBrace) {
      try {
        const parsed = JSON.parse(candidate);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // fall through
      }
    }

    const fixed = this.fixBrokenJsonArray(candidate);
    if (fixed) {
      try {
        const parsed = JSON.parse(fixed);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // fall through
      }
    }

    return [];
  }

  private fixBrokenJsonArray(str: string): string | null {
    let s = str.trim();
    s = s.replace(/,[\s\n]*([\]\}])/g, '$1');

    let braceDepth = 0;
    let bracketDepth = 0;
    let inString = false;
    let escapeNext = false;
    let lastCompleteObjEnd = -1;

    for (let i = 0; i < s.length; i++) {
      const char = s[i];
      if (escapeNext) { escapeNext = false; continue; }
      if (char === '\\' && inString) { escapeNext = true; continue; }
      if (char === '"') { inString = !inString; continue; }
      if (inString) continue;

      if (char === '{') braceDepth += 1;
      else if (char === '}') {
        braceDepth -= 1;
        if (braceDepth === 0 && bracketDepth === 1) {
          lastCompleteObjEnd = i;
        }
      } else if (char === '[') bracketDepth += 1;
      else if (char === ']') bracketDepth -= 1;
    }

    if (lastCompleteObjEnd !== -1) {
      return s.slice(0, lastCompleteObjEnd + 1) + '\n]';
    }
    return null;
  }

  async batchCreate(
    items: unknown[],
    defaultCategory: ProposalCategory = 'other',
  ): Promise<Proposal[]> {
    const insertValues: typeof proposals.$inferInsert[] = items.map(
      (item: unknown) => {
        const p = (item as Record<string, unknown>) ?? {};
        const scoreDimsRaw = p.scoreDimensions;
        let scoreDimJson: unknown = {};
        if (scoreDimsRaw && typeof scoreDimsRaw === 'object') {
          scoreDimJson = scoreDimsRaw;
        }
        const rawScore = Number(p.priorityScore) || 0;
        let totalScoreVal = rawScore;
        if (
          scoreDimJson &&
          typeof scoreDimJson === 'object' &&
          'totalScore' in (scoreDimJson as Record<string, unknown>)
        ) {
          const ts = (scoreDimJson as Record<string, unknown>).totalScore;
          if (typeof ts === 'number') totalScoreVal = ts;
        }
        let gradeVal = (p.scoreGrade as string) || 'C';
        if (
          scoreDimJson &&
          typeof scoreDimJson === 'object' &&
          'scoreGrade' in (scoreDimJson as Record<string, unknown>)
        ) {
          const sg = (scoreDimJson as Record<string, unknown>).scoreGrade;
          if (typeof sg === 'string' && sg) gradeVal = sg;
        }
        return {
          name: String(p.name ?? ''),
          category: defaultCategory,
          trackName: String(p.trackName ?? ''),
          trackScale: String(p.trackScale ?? ''),
          targetSegment: String(p.targetSegment ?? ''),
          segmentSize: String(p.segmentSize ?? ''),
          scenePitch: String(p.scenePitch ?? ''),
          productConcept: String(p.productConcept ?? ''),
          overseasBenchmark: String(p.overseasBenchmark ?? ''),
          domesticCompetitors: String(p.domesticCompetitors ?? ''),
          overseasBenchmarkDetail: Array.isArray(p.overseasBenchmarkDetail)
            ? p.overseasBenchmarkDetail
            : [],
          domesticCompetitorsDetail: Array.isArray(p.domesticCompetitorsDetail)
            ? p.domesticCompetitorsDetail
            : [],
          innovationPoints: String(p.innovationPoints ?? ''),
          barriers: String(p.barriers ?? ''),
          channelStrategy: String(p.channelStrategyDesc ?? p.channelStrategy ?? ''),
          compliancePath: String(p.compliancePath ?? ''),
          assumptions: String(p.assumptions ?? ''),
          validationMethod: String(p.validationMethod ?? ''),
          priorityScore: Math.round(rawScore),
          totalScore: String(totalScoreVal.toFixed(1)),
          scoreGrade: gradeVal,
          scoreDimensions: scoreDimJson as Record<string, unknown>,
          channelMatch:
            p.channelMatch && typeof p.channelMatch === 'object'
              ? (p.channelMatch as Record<string, unknown>)
              : {},
          industryAnalysis:
            p.industryAnalysis && typeof p.industryAnalysis === 'object'
              ? (p.industryAnalysis as Record<string, unknown>)
              : {},
          status: 'pending',
          isDemo: false,
        };
      },
    );

    if (insertValues.length === 0) {
      return [];
    }

    const inserted: ProposalRow[] = (await this.db
      .insert(proposals)
      .values(insertValues)
      .returning()) as ProposalRow[];

    return inserted.map((row: ProposalRow) => this.toProposal(row));
  }
}
