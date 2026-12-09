// Standalone 版类型定义
// 原项目从 @shared/api.interface 导入，这里集中定义

// ========== 提案相关 ==========
export type ProposalStatus = 'pending' | 'first_tier' | 'deep_research' | 'shelved' | 'sampled';
export type ProposalCategory = 'snacks' | 'supplements' | 'tonics' | 'beverages' | 'other';
export type RdDirection = 'domestic_rd' | 'global_trend';
export type ComplianceType = 'regular_food' | 'health_food' | 'special_diet' | 'auto_decide';
export type ChannelStrategy = 'auto_select' | 'unified_channel' | 'full_data';
export type TrackApproach = 'horizontal' | 'vertical' | 'mixed';
export type GenerationCount = 3 | 5 | 8 | 10;

export interface Proposal {
  id: string;
  name: string;
  status: ProposalStatus;
  category: ProposalCategory;
  productName?: string;
  targetAudience?: string;
  coreSellingPoint?: string;
  productDescription?: string;
  flavor?: string;
  differentiation?: string;
  channelStrategy?: string;
  unitEconomics?: string;
  barriers?: string;
  risks?: string;
  validationPlan?: string;
  createdAt?: string;
  updatedAt?: string;
  trackName?: string;
  targetSegment?: string;
  scenePitch?: string;
  priorityScore?: number;
  oneLiner?: string;
  productConcept?: string;
  overseasBenchmark?: string;
  domesticCompetitors?: string;
  innovationPoints?: string;
  compliancePath?: string;
  assumptions?: string;
  validationMethod?: string;
  scoreGrade?: string;
  scoreDimensions?: Record<string, unknown> | null;
  totalScore?: number;
  overseasBenchmarkDetail?: Record<string, unknown>[];
  domesticCompetitorsDetail?: Record<string, unknown>[];
  channelMatch?: Record<string, unknown> | null;
  industryAnalysis?: Record<string, unknown> | null;
}

export interface GenerateProposalRequest {
  categories: ProposalCategory[];
  rdDirection: RdDirection;
  complianceType: ComplianceType;
  targetAudience: string;
  channelStrategy: ChannelStrategy;
  trackApproach: TrackApproach;
  count: GenerationCount;
}

export interface ProposalListQuery {
  page?: number;
  pageSize?: number;
  status?: ProposalStatus;
  category?: ProposalCategory;
  search?: string;
}

export interface ProposalListResponse {
  items: Proposal[];
  total: number;
  page: number;
  pageSize: number;
}

// 常量与标签
export const PROPOSAL_CATEGORIES = ['snacks', 'supplements', 'tonics', 'beverages', 'other'] as const;
export const PROPOSAL_CATEGORY_LABELS: Record<ProposalCategory, string> = {
  snacks: '休闲零食',
  supplements: '零食化补充剂',
  tonics: '即食滋补品',
  beverages: '饮品',
  other: '其他品类',
};

export const RD_DIRECTIONS = ['domestic_rd', 'global_trend'] as const;
export const RD_DIRECTION_LABELS: Record<RdDirection, string> = {
  domestic_rd: '中国大陆研发与开发',
  global_trend: '全球寻找趋势与新品，面向中国大陆做概念立项',
};

export const COMPLIANCE_TYPES = ['regular_food', 'health_food', 'special_diet', 'auto_decide'] as const;
export const COMPLIANCE_TYPE_LABELS: Record<ComplianceType, string> = {
  regular_food: '普通食品（GB 7718）',
  health_food: '保健食品（蓝帽）',
  special_diet: '特殊膳食食品/运动营养食品',
  auto_decide: '每个方案自行判断并说明理由',
};

export const CHANNEL_STRATEGIES = ['auto_select', 'unified_channel', 'full_data'] as const;
export const CHANNEL_STRATEGY_LABELS: Record<ChannelStrategy, string> = {
  auto_select: '每个方案自选最适合的主渠道并论证',
  unified_channel: '统一锚定一个主渠道',
  full_data: '每个方案给出主渠道+次渠道+完整渠道数据',
};

export const TRACK_APPROACHES = ['horizontal', 'vertical', 'mixed'] as const;
export const TRACK_APPROACH_LABELS: Record<TrackApproach, string> = {
  horizontal: '横向铺赛道：每个方案打不同健康诉求',
  vertical: '纵向深挖：锁定一个赛道做多个方案',
  mixed: '混合：2-3个主赛道各出2-3个方案+1-2个黑马方向',
};

export const GENERATION_COUNTS = [3, 5, 8, 10] as const;

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: '待评审',
  first_tier: '初筛通过',
  deep_research: '深研中',
  shelved: '已搁置',
  sampled: '已打样',
};

// ========== 趋势信号 ==========
export interface TrendSignal {
  id: string;
  source: string;
  title?: string;
  data?: string;
  implication?: string;
  createdAt?: string;
}

export interface TrendSignalListResponse {
  items: TrendSignal[];
  total: number;
}

export interface CreateTrendSignalRequest {
  source: string;
  data: string;
  implication?: string;
}

// ========== 月度任务 ==========
export type MonthlyTaskStatus = 'draft' | 'generating_concepts' | 'concept_ready' | 'screening_done' | 'deep_research_done' | 'reported';
export type ExplorationType = 'health_upgrade' | 'cross_border' | 'new_base' | 'scenario' | 'mixed';

export interface MonthlyTask {
  id: string;
  month: string;
  status: MonthlyTaskStatus;
  growthProblem?: string;
  targetAudience?: string;
  priorityCategories?: string[];
  availableResources?: string;
  businessRedLines?: string;
  explorationType?: ExplorationType;
  conceptCountConfig?: number;
  deepResearchCountConfig?: number;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface MonthlyTaskListResponse {
  items: MonthlyTask[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateMonthlyTaskRequest {
  month: string;
  growthProblem?: string;
  targetAudience?: string;
  [key: string]: unknown;
}

export interface UpdateMonthlyTaskRequest {
  growthProblem?: string;
  targetAudience?: string;
  priorityCategories?: string[];
  availableResources?: string;
  businessRedLines?: string;
  explorationType?: ExplorationType;
  conceptCountConfig?: number;
  deepResearchCountConfig?: number;
  status?: MonthlyTaskStatus;
  [key: string]: unknown;
}

export interface MonthlyReportSnapshot {
  taskId: string;
  month: string;
  totalConcepts: number;
  deepResearchCount: number;
  proceedCount: number;
  holdCount: number;
  [key: string]: unknown;
}

export interface FinalizeReportRequest {
  taskId?: string;
  decisionNotes?: string;
  [key: string]: unknown;
}

export const MONTHLY_TASK_STATUS_LABELS: Record<MonthlyTaskStatus, string> = {
  draft: '草稿',
  generating_concepts: '生成概念中',
  concept_ready: '概念已就绪',
  screening_done: '初筛完成',
  deep_research_done: '深研完成',
  reported: '已汇报',
};

export const EXPLORATION_TYPE_LABELS: Record<ExplorationType, string> = {
  health_upgrade: '健康升级',
  cross_border: '跨境/引进',
  new_base: '新基底创新',
  scenario: '场景创新',
  mixed: '混合探索',
};

// ========== 机会库 ==========
export type OpportunityItemSource = 'ai_discovery' | 'manual' | 'imported';
export type OpportunityImpact = 'high' | 'medium' | 'low';
export type OpportunityStatus = 'active' | 'archived' | 'reviewing';

export interface OpportunityItem {
  id: string;
  title: string;
  description?: string;
  category?: string;
  source?: OpportunityItemSource;
  impact?: OpportunityImpact;
  status?: OpportunityStatus;
  referenceUrl?: string;
  sourceName?: string;
  tags?: string[];
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface OpportunityItemListQuery {
  page?: number;
  pageSize?: number;
  category?: string;
  impact?: OpportunityImpact;
  status?: OpportunityStatus;
  search?: string;
}

export interface OpportunityItemListResponse {
  items: OpportunityItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface OpportunityStats {
  total: number;
  byCategory: Record<string, number>;
  byImpact: Record<OpportunityImpact, number>;
}

export interface CreateOpportunityItemRequest {
  title: string;
  description?: string;
  category?: string;
  impact?: OpportunityImpact;
  referenceUrl?: string;
  sourceName?: string;
  tags?: string[];
}

export interface UpdateOpportunityItemRequest {
  title?: string;
  description?: string;
  category?: string;
  impact?: OpportunityImpact;
  status?: OpportunityStatus;
  referenceUrl?: string;
  sourceName?: string;
  tags?: string[];
}

export interface UpsertOpportunityItemRequest {
  items: Array<Record<string, unknown>>;
}

export interface UpsertOpportunityItemResponse {
  created: number;
  updated: number;
  skipped: number;
}

// ========== 情报源 ==========
export type IntelligenceSourceStatus = 'active' | 'paused' | 'archived';
export type IntelligenceSourceType = 'paid_report' | 'social_media' | 'paid_tool' | 'free_news' | 'internal';

export interface IntelligenceSource {
  id: string;
  name: string;
  type: IntelligenceSourceType;
  category: string;
  status: IntelligenceSourceStatus;
  description?: string;
  config?: Record<string, unknown>;
  lastCheckAt?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface IntelligenceCheckRun {
  id: string;
  sourceId: string;
  status: 'running' | 'success' | 'failed';
  itemsFound?: number;
  startedAt: string;
  finishedAt?: string;
  errorMessage?: string;
}

export interface CollectionResult {
  itemsFound: number;
  newItems: number;
  skippedItems: number;
}

export interface TranslatePendingResponse {
  pendingCount: number;
}

export interface DailyCheckConfig {
  enabled: boolean;
  time?: string;
  sources?: string[];
}

export interface CreateIntelligenceSourceRequest {
  name: string;
  type: IntelligenceSourceType;
  category: string;
  description?: string;
  config?: Record<string, unknown>;
}

export interface UpdateIntelligenceSourceRequest {
  name?: string;
  type?: IntelligenceSourceType;
  category?: string;
  status?: IntelligenceSourceStatus;
  description?: string;
  config?: Record<string, unknown>;
}

// ========== 决策记录 ==========
export type DecisionStage = 'screening' | 'deep_research' | 'final';
export type DecisionResult = 'approve' | 'hold' | 'more_evidence' | 'reject';

export interface DecisionRecord {
  id: string;
  conceptId?: string;
  deepResearchId?: string;
  stage: DecisionStage;
  result: DecisionResult;
  reason?: string;
  nextSteps?: string;
  reevaluationCondition?: string;
  decisionMaker?: string;
  decisionDate?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface DecisionActionRequest {
  conceptId: string;
  stage: DecisionStage;
  result: DecisionResult;
  reason?: string;
  nextSteps?: string;
  reevaluationCondition?: string;
}

// ========== 自动生成 ==========
export type AutoGenRunStatus = 'pending' | 'running' | 'success' | 'failed';

export interface AutoGenerationRun {
  id: string;
  taskName: string;
  taskType: string;
  status: AutoGenRunStatus;
  startedAt: string;
  endedAt?: string;
  conceptsGenerated?: number;
  errorMessage?: string;
  [key: string]: unknown;
}

export interface AutoGenRunListResponse {
  items: AutoGenerationRun[];
  total: number;
  page: number;
  pageSize: number;
}
