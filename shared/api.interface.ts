/* 前后端共享的类型定义 — Standalone Edition
 * 基于原项目改造，去除平台特定类型，保留所有业务类型
 */

// ============================================================================
// 提案 / Proposal
// ============================================================================

export const PROPOSAL_STATUSES = [
  'pending',
  'first_tier',
  'deep_research',
  'shelved',
  'sampled',
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];
export const isProposalStatus = (v: string): v is ProposalStatus =>
  (PROPOSAL_STATUSES as readonly string[]).includes(v);
export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: '待评审',
  first_tier: '第一梯队',
  deep_research: '深入调研',
  shelved: '搁置',
  sampled: '已打样',
};

export const PROPOSAL_CATEGORIES = [
  'snacks',
  'supplements',
  'tonics',
  'beverages',
  'other',
] as const;
export type ProposalCategory = (typeof PROPOSAL_CATEGORIES)[number];
export const PROPOSAL_CATEGORY_LABELS: Record<ProposalCategory, string> = {
  snacks: '零食',
  supplements: '零食化补充剂',
  tonics: '即食滋补品',
  beverages: '饮品',
  other: '其他',
};

export const RD_DIRECTIONS = ['domestic_rd', 'global_trend'] as const;
export type RdDirection = (typeof RD_DIRECTIONS)[number];
export const RD_DIRECTION_LABELS: Record<RdDirection, string> = {
  domestic_rd: '中国大陆研发与开发',
  global_trend: '全球寻找趋势与新品，面向中国大陆做概念立项',
};

export const COMPLIANCE_TYPES = [
  'regular_food',
  'health_food',
  'special_diet',
  'auto_decide',
] as const;
export type ComplianceType = (typeof COMPLIANCE_TYPES)[number];
export const COMPLIANCE_TYPE_LABELS: Record<ComplianceType, string> = {
  regular_food: '普通食品（GB 7718）',
  health_food: '保健食品（蓝帽）',
  special_diet: '特殊膳食食品/运动营养食品',
  auto_decide: '每个方案自行判断并说明理由',
};

export const CHANNEL_STRATEGIES = [
  'auto_select',
  'unified_channel',
  'full_data',
] as const;
export type ChannelStrategy = (typeof CHANNEL_STRATEGIES)[number];
export const CHANNEL_STRATEGY_LABELS: Record<ChannelStrategy, string> = {
  auto_select: '每个方案自选最适合的主渠道并论证',
  unified_channel: '统一锚定一个主渠道',
  full_data: '每个方案给出主渠道+次渠道+完整渠道数据',
};

export const TRACK_APPROACHES = ['horizontal', 'vertical', 'mixed'] as const;
export type TrackApproach = (typeof TRACK_APPROACHES)[number];
export const TRACK_APPROACH_LABELS: Record<TrackApproach, string> = {
  horizontal: '横向铺赛道：每个方案打不同健康诉求',
  vertical: '纵向深挖：锁定一个赛道做多个方案',
  mixed: '混合：2-3个主赛道各出2-3个方案+1-2个黑马方向',
};

export const GENERATION_COUNTS = [5, 8, 10] as const;
export type GenerationCount = (typeof GENERATION_COUNTS)[number];

export const MATCH_LEVELS = ['high', 'medium_high', 'medium', 'low'] as const;
export type MatchLevel = (typeof MATCH_LEVELS)[number];
export const MATCH_LEVEL_LABELS: Record<MatchLevel, string> = {
  high: '高',
  medium_high: '中高',
  medium: '中',
  low: '低',
};

export const DATA_CONFIDENCE_LEVELS = [
  'verified',
  'media_reported',
  'estimated',
] as const;
export type DataConfidence = (typeof DATA_CONFIDENCE_LEVELS)[number];
export const DATA_CONFIDENCE_LABELS: Record<DataConfidence, string> = {
  verified: '已查证',
  media_reported: '媒体转述',
  estimated: '合理预估',
};

export interface ScoreDimension {
  score: number;
  reason: string;
}

export interface ScoreDimensions {
  marketOpportunity: ScoreDimension;
  competitionGap: ScoreDimension;
  feasibility: ScoreDimension;
  barriers: ScoreDimension;
  profitability: ScoreDimension;
  totalScore: number;
  confidence?: 'high' | 'medium' | 'low';
}

export const isScoreDimensions = (v: unknown): v is ScoreDimensions => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const obj = v as Record<string, unknown>;
  const requiredKeys: string[] = [
    'marketOpportunity',
    'competitionGap',
    'feasibility',
    'barriers',
    'profitability',
  ];
  return requiredKeys.every((key: string) => {
    const dim = obj[key];
    return (
      typeof dim === 'object' &&
      dim !== null &&
      typeof (dim as Record<string, unknown>).score === 'number' &&
      typeof (dim as Record<string, unknown>).reason === 'string'
    );
  });
};

export const SCORE_GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
export type ScoreGrade = (typeof SCORE_GRADES)[number];
export const SCORE_GRADE_LABELS: Record<ScoreGrade, string> = {
  S: 'S级',
  A: 'A级',
  B: 'B级',
  C: 'C级',
  D: 'D级',
};

export const getScoreGrade = (score: number): ScoreGrade => {
  if (score >= 8.5) return 'S';
  if (score >= 7.0) return 'A';
  if (score >= 5.5) return 'B';
  if (score >= 4.0) return 'C';
  return 'D';
};

export interface ChannelMatchDimension {
  level: 'high' | 'medium' | 'low';
  reason: string;
}

export interface ChannelMatch {
  overall: 'high' | 'medium_high' | 'medium' | 'low';
  overallReason: string;
  recommendedChannel: string;
  dimensions: {
    traditionalTrade: ChannelMatchDimension;
    bulkSnack: ChannelMatchDimension;
    kaCvs: ChannelMatchDimension;
    online: ChannelMatchDimension;
    supplyChain: ChannelMatchDimension;
    brandFit: ChannelMatchDimension;
  };
}

export interface IndustryMarketSize {
  value: string;
  growthRate?: string;
  source: string;
  caliber: string;
  year: string;
  confidence: DataConfidence;
  note?: string;
}

export interface IndustryConcentration {
  cr5?: string;
  source: string;
  caliber: string;
  year: string;
  confidence: DataConfidence;
  note?: string;
}

export interface IndustryPlayer {
  name: string;
  description?: string;
  highlights?: string;
}

export interface IndustryPlayerTier {
  tierName: string;
  players: IndustryPlayer[];
}

export interface IndustryOverseasBenchmark {
  name: string;
  description?: string;
  funding?: string;
  revenue?: string;
  recentProducts?: string;
  source: string;
  confidence: DataConfidence;
  note?: string;
}

export interface IndustryChannelDistribution {
  online?: string;
  offline?: string;
  keyChannels: string[];
  source: string;
  confidence: DataConfidence;
}

export interface IndustryAnalysis {
  marketSize: IndustryMarketSize[];
  concentration: IndustryConcentration[];
  playerTiers: IndustryPlayerTier[];
  overseasBenchmarks?: IndustryOverseasBenchmark[];
  channelDistribution: IndustryChannelDistribution;
  trends?: string[];
  risks?: string[];
}

export interface CompetitorDetail {
  brandName: string;
  company?: string;
  foundedYear?: string;
  headquarters?: string;
  brandPositioning?: string;
  coreSellingPoints?: string;
  foundingTeam?: string;
  developmentStage?: string;
  businessModel?: string;
  salesChannels?: string;
  marketCoverage?: string;
  marketingStrategy?: string;
  keyMilestones?: string;
  teamSize?: string;
  fundingRounds?: string;
  investors?: string;
  valuation?: string;
  acquisitionInfo?: string;
  fundingUsage?: string;
  productLine?: string;
  priceRange?: string;
  productSpecs?: string;
  revenue?: string;
  salesData?: string;
  channelPerformance?: string;
  userReviews?: string;
  repurchaseRate?: string;
  recentUpdates?: string;
  dataSource?: string;
  dataConfidence?: string;
}

export interface Proposal {
  id: string;
  name: string;
  category: ProposalCategory;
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
  scoreDimensions: ScoreDimensions | null;
  totalScore: number;
  scoreGrade: string;
  overseasBenchmarkDetail: CompetitorDetail[];
  domesticCompetitorsDetail: CompetitorDetail[];
  channelMatch: ChannelMatch | null;
  industryAnalysis: IndustryAnalysis | null;
  status: ProposalStatus;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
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

export interface AiGeneratedProposal {
  name: string;
  category?: string;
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
  channelStrategyDesc?: string;
  compliancePath: string;
  assumptions: string;
  validationMethod: string;
  priorityScore?: number | string;
  scoreDimensions?: ScoreDimensions | Record<string, unknown>;
  scoreGrade?: string;
  status?: string;
}

export interface BatchCreateProposalsRequest {
  proposals: Omit<AiGeneratedProposal, 'status'>[];
  defaultCategory?: ProposalCategory;
}

export interface ParseAndCreateProposalRequest {
  rawText: string;
  defaultCategory?: ProposalCategory;
}

export interface ProposalListResponse {
  items: Proposal[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ProposalListQuery {
  page?: number;
  pageSize?: number;
  status?: ProposalStatus;
  category?: ProposalCategory;
  sortBy?: 'priorityScore' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface UpdateProposalStatusRequest {
  status: ProposalStatus;
}

// ============================================================================
// 趋势信号 / TrendSignal
// ============================================================================

export interface TrendSignal {
  id: string;
  title: string;
  source: string;
  coreData: string;
  implication: string;
  category: string;
  isPreset: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTrendSignalRequest {
  title: string;
  source: string;
  coreData: string;
  implication: string;
  category: string;
}

export interface TrendSignalListResponse {
  items: TrendSignal[];
  total: number;
}

// ============================================================================
// 月度任务 / MonthlyTask
// ============================================================================

export const MONTHLY_TASK_STATUSES = [
  'draft',
  'generating_concepts',
  'concept_ready',
  'screening_done',
  'deep_research_done',
  'reported',
] as const;
export type MonthlyTaskStatus = (typeof MONTHLY_TASK_STATUSES)[number];
export const isMonthlyTaskStatus = (v: string): v is MonthlyTaskStatus =>
  (MONTHLY_TASK_STATUSES as readonly string[]).includes(v);
export const MONTHLY_TASK_STATUS_LABELS: Record<MonthlyTaskStatus, string> = {
  draft: '草稿',
  generating_concepts: '生成概念中',
  concept_ready: '概念待初筛',
  screening_done: '初筛完成',
  deep_research_done: '深研完成',
  reported: '已汇报',
};

export const EXPLORATION_TYPES = [
  'category_upgrade',
  'adjacent_extension',
  'new_track_exploration',
] as const;
export type ExplorationType = (typeof EXPLORATION_TYPES)[number];
export const EXPLORATION_TYPE_LABELS: Record<ExplorationType, string> = {
  category_upgrade: '现有品类升级',
  adjacent_extension: '相邻品类延伸',
  new_track_exploration: '新赛道探索',
};

export interface AttractivenessScore {
  demand?: string;
  productAppeal?: string;
  differentiation?: string;
  channelEntry?: string;
  fit?: string;
  overall?: string;
}

export interface EvidenceStatus {
  demandEvidence?: string;
  marketData?: string;
  competitorInfo?: string;
  supplyFeasibility?: string;
  overall?: string;
}

export const SCREENING_RESULTS = [
  'deep_research',
  'more_evidence',
  'hold',
] as const;
export type ScreeningResult = (typeof SCREENING_RESULTS)[number];
export const SCREENING_RESULT_LABELS: Record<ScreeningResult, string> = {
  deep_research: '进入深研',
  more_evidence: '补证候选',
  hold: '暂不推进',
};

export const DEEP_RESEARCH_CONCLUSIONS = [
  'pending',
  'proceed_validation',
  'more_evidence',
  'adjust',
  'suspend',
] as const;
export type DeepResearchConclusion =
  (typeof DEEP_RESEARCH_CONCLUSIONS)[number];
export const DEEP_RESEARCH_CONCLUSION_LABELS: Record<
  DeepResearchConclusion,
  string
> = {
  pending: '待完成',
  proceed_validation: '建议推进验证',
  more_evidence: '继续补证',
  adjust: '调整方案',
  suspend: '暂缓',
};

export const EVIDENCE_LEVELS = [
  'unverified',
  'low',
  'medium',
  'high',
] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];
export const EVIDENCE_LEVEL_LABELS: Record<EvidenceLevel, string> = {
  unverified: '未验证',
  low: '弱证据',
  medium: '中等证据',
  high: '强证据',
};

export const DECISION_STAGES = ['screening', 'deep_research', 'final'] as const;
export type DecisionStage = (typeof DECISION_STAGES)[number];
export const DECISION_STAGE_LABELS: Record<DecisionStage, string> = {
  screening: '初筛决策',
  deep_research: '深研决策',
  final: '老板决策',
};

export interface ReportConceptSummary {
  total: number;
  deepResearch: number;
  moreEvidence: number;
  hold: number;
}

export interface ReportPriorityOpportunity {
  id: string;
  name: string;
  oneLiner: string;
  reason: string;
}

export interface ReportEvidenceSufficiency {
  sufficient: number;
  partial: number;
  low: number;
}

export interface ReportTopRisk {
  id: string;
  name: string;
  risk: string;
  level: string;
}

export interface ReportValidationConclusion {
  id: string;
  name: string;
  conclusion: string;
  nextStep: string;
}

export interface ReportDecisionNeeded {
  id: string;
  title: string;
  description: string;
  impact: string;
}

export interface ReportSnapshot {
  researchProjects?: Array<{projectId:string;revisionId:string;version:number;title:string}>;
  month: string;
  conceptSummary: ReportConceptSummary;
  priorityOpportunities: ReportPriorityOpportunity[];
  evidenceSufficiency: ReportEvidenceSufficiency;
  topRisks: ReportTopRisk[];
  validationConclusions: ReportValidationConclusion[];
  decisionsNeeded: ReportDecisionNeeded[];
}

export interface ReportExportResponse {
  content: string;
  filename: string;
}

export interface MonthlyTask {
  taskName?: string;
  id: string;
  monthLabel: string;
  growthProblem: string;
  targetAudience: string;
  scenarios: string;
  timeWindow: string;
  priorityCategories: string;
  priorityChannels: string;
  priceRange: string;
  availableResources: string;
  investmentLimit: string;
  businessRedLines: string;
  explorationType: ExplorationType;
  targetConceptCount: number;
  targetDeepResearchCount: number;
  specialTopic?: string;
  status: MonthlyTaskStatus;
  reportSummary: string;
  reportSnapshot: ReportSnapshot | null;
  reportFinalizedAt: string | null;
  reportFinalizedBy: string | null;
  archivedAt: string | null;
  archivedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonthlyTaskRequest {
  generationPrompt?: string;
  submissionId?:string;
  growthBasis?:string;
  taskName?: string;
  monthLabel: string;
  growthProblem: string;
  targetAudience: string;
  scenarios: string;
  timeWindow: string;
  priorityCategories: string;
  priorityChannels: string;
  priceRange: string;
  availableResources: string;
  investmentLimit: string;
  businessRedLines: string;
  explorationType: ExplorationType;
  targetConceptCount: number;
  targetDeepResearchCount: number;
  specialTopic?: string;
}

export interface UpdateMonthlyTaskRequest {
  taskName?: string;
  monthLabel?: string;
  growthProblem?: string;
  targetAudience?: string;
  scenarios?: string;
  timeWindow?: string;
  priorityCategories?: string;
  priorityChannels?: string;
  priceRange?: string;
  availableResources?: string;
  investmentLimit?: string;
  businessRedLines?: string;
  explorationType?: ExplorationType;
  targetConceptCount?: number;
  targetDeepResearchCount?: number;
  specialTopic?: string;
  status?: MonthlyTaskStatus;
  reportSummary?: string;
}

export interface MonthlyTaskListResponse {
  items: MonthlyTask[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformMergedItem {
  name: string;
  flavorOrSpec: string;
}

export interface ReferencedOpportunityItem {
  itemId: string;
  version: number;
  supportsJudgment: string;
  isUnverified: boolean;
  isNewInDeepResearch?: boolean;
}

export const SIGNAL_VERIFY_STATUSES = [
  'verified',
  'reported',
  'unverified',
] as const;
export type SignalVerifyStatus = (typeof SIGNAL_VERIFY_STATUSES)[number];
export const isSignalVerifyStatus = (v: string): v is SignalVerifyStatus =>
  (SIGNAL_VERIFY_STATUSES as readonly string[]).includes(v);
export const SIGNAL_VERIFY_STATUS_LABELS: Record<SignalVerifyStatus, string> = {
  verified: '已核查',
  reported: '待核验',
  unverified: '未核验',
};

export interface LogicGraphSignalNode {
  id: string;
  code: string;
  title: string;
  verifyStatus: SignalVerifyStatus;
  summary?: string;
  itemId?: string;
}

export interface LogicGraphJudgmentNode {
  id: string;
  label: string;
}

export interface LogicGraphEdge {
  from: string;
  to: string;
  label?: string;
  isDashed?: boolean;
}

export interface LogicGraph {
  signalNodes: LogicGraphSignalNode[];
  judgmentNodes: LogicGraphJudgmentNode[];
  hypothesisNode: { id: string; label: string };
  edges: LogicGraphEdge[];
}

export interface ConceptCategoryTags {
  mainCategory: string;
  base: string;
  nutritionAttributes: string[];
  trendBackgrounds: string[];
}

export interface ConceptProductSolution {
  definition?: import('./product-definition').ProductDefinition;
  base: string;
  flavor: string;
  texture: string;
  portion: string;
  coreBenefit: string;
  nutritionTarget?: string;
  rdHypothesis?: string;
}

export const CLAIM_TYPES = ['fact', 'inference', 'hypothesis'] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];
export const isClaimType = (v: string): v is ClaimType =>
  (CLAIM_TYPES as readonly string[]).includes(v);
export const CLAIM_TYPE_LABELS: Record<ClaimType, string> = {
  fact: '事实',
  inference: '推断',
  hypothesis: '假设',
};

export interface ConsumerInsight {
  insight: string;
  targetGroup: string;
  ageRange: string;
  region: string;
  year: string;
  sampleSize: string;
  researchMethod: string;
  actualObservation: string;
  currentSolution: string;
  evidenceLink: string;
  extrapolationLimit: string;
  evidenceLevel: 'observed' | 'hypothesis';
}

export interface ConceptHealthTarget {
  targetName: string;
  targetValue: string;
  servingSize: string;
  comparisonBaseline: string;
  evidenceBasis: string;
  effectiveIntakeAssumption: string;
  rdFeasibility: string;
  testingPlan: string;
  evidenceBoundary: string;
  tasteTradeoff: string;
  convenienceTradeoff: string;
  toleranceTradeoff: string;
  otherNutrientTradeoff: string;
  ingredientResearchStatus: 'sufficient' | 'partial' | 'insufficient';
  humanStudyStatus: 'sufficient' | 'partial' | 'insufficient';
  finishedProductEvidence: 'sufficient' | 'partial' | 'insufficient';
  targetPopulation: string;
  actualClaimEligibility: 'verified' | 'pending' | 'not_applicable';
  claimDescription: string;
}

export interface RegulatoryCheckItem {
  regulation: string;
  standardRef: string;
  effectiveDate: string;
  status: 'compliant' | 'pending_verify' | 'needs_attention';
  note: string;
}

export interface ConceptRegulatoryCheck {
  ingredients: RegulatoryCheckItem[];
  claims: RegulatoryCheckItem[];
  labeling: RegulatoryCheckItem[];
  overallStatus: 'passed' | 'pending' | 'issues_found';
  lastVerifiedAt: string | null;
}

export interface BenchmarkProduct {
  brand: string;
  productName: string;
  sku: string;
  spec: string;
  price: string;
  collectedAt: string;
  coreBenefit: string;
  healthBasis: string;
  differentiation: string;
  disclosedPerformance: string;
  performanceSource: string;
  performanceLevel: 'product' | 'brand' | 'group';
  performancePeriod: string;
  performanceRegion: string;
  performanceCurrency: string;
  performanceMetricType:
    | 'revenue'
    | 'gmv'
    | 'sales_volume'
    | 'funding'
    | 'estimate'
    | 'undisclosed';
}

export interface BenchmarkStructured {
  globalBenchmarks: BenchmarkProduct[];
  domesticCompetitors: BenchmarkProduct[];
  selectionBasis: string;
  rankingEvidence: string;
  noRankingClaim: boolean;
}

export interface CostItem {
  category:
    | 'raw_material'
    | 'production'
    | 'packaging'
    | 'testing'
    | 'rd'
    | 'supply';
  itemName: string;
  amount: string;
  amountRangeMin?: string;
  amountRangeMax?: string;
  currency: string;
  unit: string;
  sourceType: 'quoted' | 'historical' | 'assumption';
  basis: string;
  taxIncluded: boolean;
  taxNote: string;
}

export interface NonChannelCosts {
  items: CostItem[];
  totalEstimate: string;
  totalRangeMin: string;
  totalRangeMax: string;
  currency: string;
  unit: string;
  canCalculateProfit: boolean;
  profitLimitation: string;
}

export interface BarrierItem {
  asset: string;
  owner: string;
  exclusivity: 'exclusive' | 'shared' | 'none';
  buildDifficulty: 'high' | 'medium' | 'low';
  estimatedCopyTime: string;
  timeBasis: string;
  alternativeRoute: string;
  verificationStatus: 'verified' | 'pending' | 'unverifiable';
  isFlavorOrCombo: boolean;
  isStrongBarrier: boolean;
  reason: string;
}

export interface BarriersStructured {
  items: BarrierItem[];
  overallAssessment: 'strong' | 'moderate' | 'weak';
  keyBarriers: string[];
  weakPoints: string[];
  channelCostsDeferred: boolean;
}

export const COST_CATEGORIES = [
  'raw_material',
  'production',
  'packaging',
  'testing',
  'rd',
  'supply',
] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];
export const COST_CATEGORY_LABELS: Record<CostCategory, string> = {
  raw_material: '原材料',
  production: '生产制造',
  packaging: '包装材料',
  testing: '检测认证',
  rd: '研发摊销',
  supply: '供应链管理',
};

export const COST_SOURCE_TYPES = ['quoted', 'historical', 'assumption'] as const;
export type CostSourceType = (typeof COST_SOURCE_TYPES)[number];
export const COST_SOURCE_TYPE_LABELS: Record<CostSourceType, string> = {
  quoted: '已报价',
  historical: '历史参考',
  assumption: '假设估算',
};

export const BARRIER_EXCLUSIVITY = ['exclusive', 'shared', 'none'] as const;
export type BarrierExclusivity = (typeof BARRIER_EXCLUSIVITY)[number];
export const BARRIER_EXCLUSIVITY_LABELS: Record<BarrierExclusivity, string> = {
  exclusive: '独家持有',
  shared: '共有/非独家',
  none: '无壁垒',
};

export const BARRIER_BUILD_DIFFICULTY = ['high', 'medium', 'low'] as const;
export type BarrierBuildDifficulty = (typeof BARRIER_BUILD_DIFFICULTY)[number];
export const BARRIER_BUILD_DIFFICULTY_LABELS: Record<
  BarrierBuildDifficulty,
  string
> = {
  high: '高',
  medium: '中',
  low: '低',
};

export const BARRIER_VERIFICATION_STATUSES = [
  'verified',
  'pending',
  'unverifiable',
] as const;
export type BarrierVerificationStatus =
  (typeof BARRIER_VERIFICATION_STATUSES)[number];
export const BARRIER_VERIFICATION_STATUS_LABELS: Record<
  BarrierVerificationStatus,
  string
> = {
  verified: '已验证',
  pending: '待验证',
  unverifiable: '无法直接验证',
};

export const BARRIER_OVERALL_ASSESSMENTS = ['strong', 'moderate', 'weak'] as const;
export type BarrierOverallAssessment =
  (typeof BARRIER_OVERALL_ASSESSMENTS)[number];
export const BARRIER_OVERALL_ASSESSMENT_LABELS: Record<
  BarrierOverallAssessment,
  string
> = {
  strong: '强壁垒',
  moderate: '中等壁垒',
  weak: '弱壁垒',
};

export const BENCHMARK_PERFORMANCE_LEVELS = [
  'product',
  'brand',
  'group',
] as const;
export type BenchmarkPerformanceLevel =
  (typeof BENCHMARK_PERFORMANCE_LEVELS)[number];
export const BENCHMARK_PERFORMANCE_LEVEL_LABELS: Record<
  BenchmarkPerformanceLevel,
  string
> = {
  product: '单品级',
  brand: '品牌级',
  group: '集团级',
};

export const BENCHMARK_PERFORMANCE_METRIC_TYPES = [
  'revenue',
  'gmv',
  'sales_volume',
  'funding',
  'estimate',
  'undisclosed',
] as const;
export type BenchmarkPerformanceMetricType =
  (typeof BENCHMARK_PERFORMANCE_METRIC_TYPES)[number];
export const BENCHMARK_PERFORMANCE_METRIC_TYPE_LABELS: Record<
  BenchmarkPerformanceMetricType,
  string
> = {
  revenue: '营收',
  gmv: 'GMV',
  sales_volume: '销量',
  funding: '融资额',
  estimate: '估算值',
  undisclosed: '未披露',
};

export interface QualityIssue {
  severity: 'error' | 'warning' | 'info';
  field: string;
  message: string;
}

export interface BenchmarkResearchSummary {
  checkedAt: string;
  issue: string | null;
}

export interface GenerationQuality {
  benchmarkResearch?: BenchmarkResearchSummary;
  research?: import('./monthly-research').CardResearch;
  sectionNotes?: { launchChannel?: string; launchChannelNote?: string; evidenceBoundary?: string; regulatory?: string };
  targetCount: number;
  actualCount: number;
  isTruncated: boolean;
  missingRequiredFields: string[];
  duplicateConcepts: string[];
  sameBaseMergedItems: string[];
  healthTargetIssues: string[];
  referenceIssues: string[];
  qualityIssues: QualityIssue[];
  canRetry: boolean;
  retryHint: string;
}

export interface ConceptEvidenceItem {
  code: string;
  itemId?: string | null;
  title: string;
  publishDate: string;
  verifyStatus: 'verified' | 'reported' | 'unverified';
  sourceUrl: string;
  supportsClaim: string;
  cannotClaim: string;
  claimType?: ClaimType;
  sourceNature?: SourceNature;
  eventDate?: string | null;
  statPeriod?: string | null;
  excerpt?: string | null;
  reviewedAt?: string | null;
}

export interface ConceptKeyHypothesis {
  idealHypothesis?: string;
  riskiestHypothesis: string;
  lowCostValidation: string;
  whatChangesJudgment: string;
}

export interface ConceptAlternativesBenchmark {
  comparison?: import('./benchmark-comparison').BenchmarkComparison;
  brandBasis?: import('./benchmark-comparison').BrandBasis;
  difference?: string;
  launchStatus?: string;
  statusSourceUrl?: string;
  introUrl?: string;
  brandAndProduct: string;
  country: string;
  launchDate: string;
  productDefinition: string;
  base: string;
  function: string;
  form: string;
  specification: string;
  salesInfo: string;
  salesSourceUrl: string;
  sourceUrl: string;
  mostSimilarPoint: string;
  whatToLearn: string;
}

export interface ConceptAlternativesAndSwitch {
  domesticComparison?: import('./benchmark-comparison').BenchmarkComparison;
  domesticBrandBasis?: import('./benchmark-comparison').BrandBasis;
  domesticLaunchStatus?: string;
  domesticStatusSourceUrl?: string;
  domesticIntroUrl?: string;
  domesticSalesInfo?: string;
  domesticSalesSourceUrl?: string;
  domesticCompetitors?: string;
  domesticCompetitorSimilarity?: string;
  domesticCompetitorDifference?: string;
  domesticCompetitorSourceUrl?: string;
  conceptAdvantage?: string;
  consumerChoiceReason?: string;
  alternatives: {
    productName: string;
    advantages: string;
    costToSwitch: string;
    switchReasonVerified: boolean;
    isReplacementPurchase: boolean | null;
  };
  globalBenchmark: ConceptAlternativesBenchmark | null;
  choiceReason: string;
  isChoiceReasonVerified: boolean;
}

export interface ConceptInitialScreening {
  attractiveness: 'high' | 'medium' | 'low';
  attractivenessReason: string;
  evidenceStatus: 'sufficient' | 'partial' | 'insufficient';
  evidenceReason: string;
  recommendedAction: 'deep_research' | 'more_evidence' | 'hold';
  reason: string;
}

export interface ScreeningSnapshot {
  concept: {
    name: string;
    oneLiner: string;
    dimCategoryTags: ConceptCategoryTags | null;
    dimProductSolution: ConceptProductSolution | null;
    dimEvidenceItems: ConceptEvidenceItem[];
    dimKeyHypothesis: ConceptKeyHypothesis | null;
    combinationLogic: string;
    referencedItems: ReferencedOpportunityItem[];
    attractivenessScore: AttractivenessScore | null;
    evidenceStatus: EvidenceStatus | null;
  };
  screeningResult: string;
  screeningReason: string;
  screeningQuestions: string;
  screenedBy: string;
  screenedAt: string;
  version?: number;
}

// ============================================================================
// 概念卡 / ConceptCard
// ============================================================================

export interface ConceptCard {
  id: string;
  monthlyTaskId: string;
  name: string;
  oneLiner: string;
  targetAudience: string;
  scenarioAndTask: string;
  demandEvidence: string;
  alternativesAndSwitch: string;
  productBase: string;
  flavorTexturePortion: string;
  channelAndPrice: string;
  weilongFit: string;
  differentiation: string;
  redLinesAndUncertainty: string;
  sourcesAndCheckDate: string;
  category: string;
  isPlatformConcept: boolean;
  combinationLogic: string;
  logicGraph: LogicGraph | null;
  platformMergedItems: PlatformMergedItem[];
  platformMergeBasis: string;
  attractivenessScore: AttractivenessScore | null;
  evidenceStatus: EvidenceStatus | null;
  dimCategoryTags: ConceptCategoryTags | null;
  dimProductSolution: ConceptProductSolution | null;
  dimEvidenceItems: ConceptEvidenceItem[];
  recommendationSourceCount?: number;
  dimKeyHypothesis: ConceptKeyHypothesis | null;
  dimAlternativesAndSwitch: ConceptAlternativesAndSwitch | null;
  dimConsumerInsights: ConsumerInsight[];
  dimHealthTarget: ConceptHealthTarget | null;
  dimRegulatoryCheck: ConceptRegulatoryCheck | null;
  dimInitialScreening: ConceptInitialScreening | null;
  generationQuality: GenerationQuality | null;
  screeningResult: ScreeningResult | null;
  screeningReason: string | null;
  screeningQuestions: string | null;
  screenedBy: string | null;
  screenedAt: string | null;
  referencedItems: ReferencedOpportunityItem[];
  evidenceReviewedAt: string | null;
  screeningSnapshot: ScreeningSnapshot | null;
  archivedAt: string | null;
  archivedBy: string | null;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

export interface ConceptCardListResponse {
  items: ConceptCard[];
  total: number;
}

export interface GenerateConceptsRequest {
  monthlyTaskId: string;
  count?: number;
}

export interface ScreeningDecisionRequest {
  conceptId: string;
  screeningResult: ScreeningResult;
  screeningReason: string;
  screeningQuestions: string;
}

// ============================================================================
// 深研报告 / DeepResearchReport
// ============================================================================

export interface DeepResearchModule {
  content: string;
  evidenceLevel: EvidenceLevel;
  pendingItems: string;
}

export interface DeepResearchReport {
  id: string;
  conceptId: string;
  version: number;
  consumerValidation: DeepResearchModule;
  benchmarksAndCompetitors: DeepResearchModule;
  productAndProcess: DeepResearchModule;
  supplyAndCapability: DeepResearchModule;
  channelFeasibility: DeepResearchModule;
  unitEconomics: DeepResearchModule;
  incrementalValue: DeepResearchModule;
  barriers: DeepResearchModule;
  benchmarkStructured: BenchmarkStructured | null;
  nonChannelCosts: NonChannelCosts | null;
  barriersStructured: BarriersStructured | null;
  validationAndStop: DeepResearchModule;
  conclusion: DeepResearchConclusion;
  conclusionReason: string;
  requiredResources: string;
  nextDecisionEvidence: string;
  status: string;
  referencedItems: ReferencedOpportunityItem[];
  evidenceReviewedAt: string | null;
  isFinalized: boolean;
  finalizedAt: string | null;
  finalizedBy: string | null;
  conceptSnapshot: ConceptSnapshot | null;
  evidenceSnapshot: EvidenceSnapshot | null;
  screeningResponse: ScreeningResponse | null;
  archivedAt: string | null;
  archivedBy: string | null;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

export type ConceptSnapshot = Pick<
  ConceptCard,
  | 'id'
  | 'name'
  | 'oneLiner'
  | 'targetAudience'
  | 'scenarioAndTask'
  | 'category'
  | 'isPlatformConcept'
  | 'combinationLogic'
  | 'attractivenessScore'
  | 'evidenceStatus'
  | 'dimCategoryTags'
  | 'dimProductSolution'
  | 'dimEvidenceItems'
  | 'dimKeyHypothesis'
  | 'dimInitialScreening'
  | 'screeningResult'
  | 'screeningReason'
  | 'screeningQuestions'
  | 'screenedBy'
  | 'screenedAt'
  | 'referencedItems'
>;

export interface EvidenceSnapshotItem {
  itemId: string;
  version: number;
  title: string;
  sourceName: string;
  publishDate: string;
  verificationStatus: string;
  coreFacts: string;
}

export interface EvidenceSnapshot {
  items: EvidenceSnapshotItem[];
}

export interface GenerateDeepResearchRequest {
  conceptId: string;
}

export interface UpdateDeepResearchRequest {
  conclusion?: DeepResearchConclusion;
  conclusionReason?: string;
  requiredResources?: string;
  nextDecisionEvidence?: string;
  evidenceReviewedAt?: string;
  screeningResponse?: ScreeningResponse | null;
}

// ============================================================================
// 决策记录 / DecisionRecord
// ============================================================================

export const DECISION_STATUSES = [
  'pending_approval',
  'approved',
  'rejected',
  'executed',
] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];
export const isDecisionStatus = (v: string): v is DecisionStatus =>
  (DECISION_STATUSES as readonly string[]).includes(v);
export const DECISION_STATUS_LABELS: Record<DecisionStatus, string> = {
  pending_approval: '待批准',
  approved: '已批准',
  rejected: '驳回',
  executed: '已执行',
};

export interface DecisionRecord {
  id: string;
  conceptId: string | null;
  deepResearchId: string | null;
  stage: DecisionStage;
  decision: string;
  reason: string;
  nextSteps: string;
  reEvaluateCondition: string;
  decisionMaker: string | null;
  changeSummary: string | null;
  snapshotBefore: unknown;
  snapshotAfter: unknown;
  decisionStatus: DecisionStatus;
  approver: string | null;
  approvedAt: string | null;
  approvalReason: string | null;
  followUpTasks: string | null;
  createdAt: string;
}

export interface CreateDecisionRecordRequest {
  conceptId: string;
  deepResearchId?: string;
  stage: DecisionStage;
  decision: string;
  reason: string;
  nextSteps: string;
  reEvaluateCondition: string;
}

export interface DecisionActionRequest {
  reason: string;
}

// ============================================================================
// 初筛问题回应（深研对初筛的回应）
// ============================================================================

export interface AnsweredQuestion {
  question: string;
  answer: string;
  newEvidence: string;
  overturnedHypothesis: string;
  judgmentChange: string;
}

export interface ScreeningResponse {
  answeredQuestions: AnsweredQuestion[];
  unansweredQuestions: string[];
  overallJudgmentChange: string;
}

// ============================================================================
// 月报快照
// ============================================================================

export interface PriorityOpportunityItem {
  id: string;
  name: string;
  oneLiner: string;
  reason: string;
}

export interface EvidenceSufficiencyStat {
  sufficient: number;
  partial: number;
  low: number;
}

export interface TopRiskItem {
  id: string;
  name: string;
  risk: string;
  level: 'high' | 'medium' | 'low';
}

export interface ValidationConclusionItem {
  id: string;
  name: string;
  conclusion: string;
  nextStep: string;
}

export interface DecisionNeededItem {
  id: string;
  title: string;
  description: string;
  impact: string;
}

export interface MonthlyReportSnapshot {
  id: string;
  monthlyTaskId: string;
  month: string;
  conceptSummary: {
    total: number;
    deepResearch: number;
    moreEvidence: number;
    hold: number;
  };
  priorityOpportunities: PriorityOpportunityItem[];
  evidenceSufficiency: EvidenceSufficiencyStat;
  topRisks: TopRiskItem[];
  validationConclusions: ValidationConclusionItem[];
  decisionsNeeded: DecisionNeededItem[];
  finalizedAt: string | null;
  finalizedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FinalizeReportRequest {
  summary?: string;
}

export interface MonthlyReportData {
  task: MonthlyTask;
  conceptSummary: {
    total: number;
    deepResearch: number;
    moreEvidence: number;
    hold: number;
  };
  recommendedConcepts: ConceptCard[];
  deepResearchDone: Array<{
    concept: ConceptCard;
    report: DeepResearchReport;
  }>;
  decisions: DecisionRecord[];
  pendingDecisions: string[];
}

// ============================================================================
// 五看三定 深研报告框架
// ============================================================================

export const DEEP_RESEARCH_FRAMEWORKS = [
  'nine_module',
  'wukansanding',
] as const;
export type DeepResearchFramework = (typeof DEEP_RESEARCH_FRAMEWORKS)[number];

export interface DeepResearchSource {
  name: string;
  url: string;
  publishDate: string;
  sourceNature: SourceNature;
  evidenceLevel: EvidenceLevel;
}

export interface DeepResearchEvidenceBoundary {
  supports: string;
  cannotClaim: string;
}

export interface AutoSection {
  type: 'auto';
  content: string;
  sources: DeepResearchSource[];
  evidenceBoundary: DeepResearchEvidenceBoundary;
}

export interface ManualSectionAttachment {
  fileName: string;
  filePath: string;
  fileType: string;
  downloadUrl: string;
  parsedContent: string;
  parseStatus: 'pending' | 'success' | 'failed';
  parseError?: string;
}

export interface ManualSection {
  type: 'manual';
  manualText: string;
  attachments: ManualSectionAttachment[];
  fillStatus: 'filled' | 'pending';
  sourceLabel: '内部提供';
}

export type WukansandingSection = AutoSection | ManualSection;

// 首页·三定
export interface WukansandingHome {
  topic: AutoSection;
  currentStatus: AutoSection;
  targets: ManualSection;
}

// 一、看宏观&行业
export interface WukansandingMacro {
  policyRegulation: AutoSection;
  socialMediaVolume: ManualSection;
  scaleStatus: ManualSection;
  categorySize: ManualSection;
}

// 二、看竞争
export interface WukansandingCompetition {
  competition: AutoSection;
  brandShare: ManualSection;
}

// 三、看产品
export interface WukansandingProduct {
  productBenchmark: AutoSection;
  benchmarkPerformance: ManualSection;
}

// 四、看消费者
export interface WukansandingConsumer {
  consumerInsight: AutoSection;
  consumerProfile: ManualSection;
  surveyData: ManualSection;
}

// 五、看机会
export interface WukansandingOpportunity {
  opportunityDefinition: AutoSection;
  newProductDefinition: ManualSection;
}

export interface WukansandingReport {
  id: string;
  conceptId: string;
  version: number;
  framework: 'wukansanding';
  status: 'draft' | 'completed';
  isFinalized: boolean;
  finalizedAt: string | null;
  finalizedBy: string | null;
  conclusion: DeepResearchConclusion;
  conclusionReason: string;
  requiredResources: string;
  nextDecisionEvidence: string;
  home: WukansandingHome;
  macroIndustry: WukansandingMacro;
  competition: WukansandingCompetition;
  product: WukansandingProduct;
  consumer: WukansandingConsumer;
  opportunity: WukansandingOpportunity;
  referencedItems: ReferencedOpportunityItem[];
  conceptSnapshot: ConceptSnapshot | null;
  evidenceSnapshot: EvidenceSnapshot | null;
  screeningResponse: ScreeningResponse | null;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
}

// 联合类型：报告可能是旧框架或新框架
export type DeepResearchReportV2 = DeepResearchReport | WukansandingReport;

export interface UpdateWukansandingRequest {
  conclusion?: DeepResearchConclusion;
  conclusionReason?: string;
  requiredResources?: string;
  nextDecisionEvidence?: string;
  status?: string;
  referencedItems?: ReferencedOpportunityItem[];
  screeningResponse?: ScreeningResponse | null;
  topic?: AutoSection;
  currentStatus?: AutoSection;
  targets?: ManualSection;
  policyRegulation?: AutoSection;
  socialMediaVolume?: ManualSection;
  scaleStatus?: ManualSection;
  categorySize?: ManualSection;
  competition?: AutoSection;
  brandShare?: ManualSection;
  productBenchmark?: AutoSection;
  benchmarkPerformance?: ManualSection;
  consumerInsight?: AutoSection;
  consumerProfile?: ManualSection;
  surveyData?: ManualSection;
  opportunityDefinition?: AutoSection;
  newProductDefinition?: ManualSection;
}

export interface DeepResearchListQuery {
  page?: number;
  pageSize?: number;
  conclusion?: DeepResearchConclusion | 'pending_generate';
  framework?: DeepResearchFramework | 'none';
  finalized?: boolean;
  category?: string;
  sortBy?: 'updatedAt' | 'screenedAt';
  sortOrder?: 'asc' | 'desc';
}

export interface DeepResearchListItem {
  conceptId: string;
  conceptName: string;
  oneLiner: string;
  category: string;
  screeningResult: ScreeningResult | null;
  screenedBy: string | null;
  screenedAt: string | null;
  reportId: string | null;
  reportVersion: number | null;
  reportStatus: 'draft' | 'completed' | 'pending_generate' | null;
  framework: DeepResearchFramework | null;
  conclusion: DeepResearchConclusion | null;
  conclusionReason: string | null;
  isFinalized: boolean;
  finalizedAt: string | null;
  finalizedBy: string | null;
  evidenceCount: number;
  reportUpdatedAt: string | null;
  conceptUpdatedAt: string;
}

export interface DeepResearchListResponse {
  items: DeepResearchListItem[];
  total: number;
  stats: {
    totalInDeepResearch: number;
    completed: number;
    finalized: number;
    pendingDecision: number;
  };
}

// ============================================================================
// 情报来源 / IntelligenceSource + OpportunityItem
// ============================================================================

export const CONTENT_TYPES = [
  'product_concept',
  'industry_trend',
  'flavor_texture',
  'ingredient_tech',
  'channel_commerce',
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];
export const isContentType = (v: string): v is ContentType =>
  (CONTENT_TYPES as readonly string[]).includes(v);
export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  product_concept: '产品与概念',
  industry_trend: '行业与消费趋势',
  flavor_texture: '风味与口感',
  ingredient_tech: '原料与配方技术',
  channel_commerce: '渠道与商业验证',
};

export const VERIFICATION_STATUSES = [
  'verified',
  'reported',
  'estimated',
  'unverified',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export const isVerificationStatus = (v: string): v is VerificationStatus =>
  (VERIFICATION_STATUSES as readonly string[]).includes(v);
export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  verified: '已核验',
  reported: '媒体转述',
  estimated: '合理预估',
  unverified: '未核验',
};

export const SOURCE_NATURES = [
  'other',
  'official_announcement',
  'regulatory',
  'research_original',
  'industry_media',
  'brand_promotion',
  'retail_data',
  'social_signal',
  'research_paper',
  'company_announcement',
  'brand_self_report',
] as const;
export type SourceNature = (typeof SOURCE_NATURES)[number];
export const isSourceNature = (v: string): v is SourceNature =>
  (SOURCE_NATURES as readonly string[]).includes(v);
export const SOURCE_NATURE_LABELS: Record<SourceNature, string> = {
  other: '其他／待核验',
  official_announcement: '官方公告',
  regulatory: '监管机构',
  research_original: '研究原文',
  industry_media: '行业媒体',
  brand_promotion: '品牌宣传',
  retail_data: '零售数据',
  social_signal: '社媒信号',
  research_paper: '研究原文',
  company_announcement: '企业公告',
  brand_self_report: '品牌自述',
};

export const CHECK_RUN_STATUSES = [
  'running',
  'success_with_additions',
  'success_no_additions',
  'partial_failure',
  'failed',
  'no_auto_sources',
] as const;
export type CheckRunStatus = (typeof CHECK_RUN_STATUSES)[number];
export const isCheckRunStatus = (v: string): v is CheckRunStatus =>
  (CHECK_RUN_STATUSES as readonly string[]).includes(v);
export const CHECK_RUN_STATUS_LABELS: Record<CheckRunStatus, string> = {
  running: '检查中',
  success_with_additions: '成功·有新增',
  success_no_additions: '成功·无新增',
  partial_failure: '部分失败',
  failed: '检查失败',
  no_auto_sources: '无自动来源',
};

export interface OpportunityItemSource {
  id: string;
  itemId: string;
  publisher: string;
  articleTitle: string;
  sourceUrl: string;
  sourceNature: SourceNature;
  isMediaRelay: boolean;
  reportPublishDate: string | null;
  dataStatisticalPeriod: string;
  sortOrder: number;
  createdAt: string;
  updatedBy: string | null;
  originalArticleTitle?: string | null;
}

export interface OpportunityItem {
  bodyReadStatus?: { status: 'success' | 'failed'; error: string | null; checkedAt: string } | null;
  controlledTagging?: import('./opportunity-tagging').ControlledTagging | null;
  id: string;
  stableCode: string;
  title: string;
  contentType: ContentType;
  objectName: string;
  region: string;
  eventRegion: string;
  isLead: boolean;
  fetchAttempts: number;
  lastFetchError: string | null;
  nextRetryAt: string | null;
  coreFacts: string;
  sourceName: string;
  sourceUrl: string;
  sourceNature: SourceNature;
  publishDate: string | null;
  eventDate: string | null;
  dataStatisticalPeriod: string;
  firstFoundAt: string;
  lastCheckedAt: string;
  lastSubstantiveUpdateAt: string | null;
  verificationStatus: VerificationStatus;
  unconfirmedItems: string;
  weilongImplication: string;
  eventFingerprint: string | null;
  regionTags: string[];
  audienceTags: string[];
  scenarioTags: string[];
  categoryTags: string[];
  flavorTags: string[];
  ingredientTags: string[];
  channelTags: string[];
  priceBandTags: string[];
  applicationRole: string | null;
  applicableFood: string | null;
  processLimits: string | null;
  ingredientEvidence: string | null;
  domesticUseVerification: string | null;
  relatedItemIds: string[];
  linkedConceptIds: string[];
  sources?: OpportunityItemSource[];
  deletedAt: string | null;
  deletedBy: string | null;
  deletedCode: string;
  createdAt: string;
  updatedAt: string;
  eventId: string | null;
  matchScore: number | null;
  matchBasis: string | null;
  isDemo: boolean;
  manualEditedFields: string[];
  canonicalUrl: string | null;
  deletedFingerprint: string | null;
  originalTitle: string | null;
  originalCoreFacts: string | null;
  originalLanguage: string;
  isTranslationOnly: boolean;
}

export interface OpportunityItemVersion {
  id: string;
  itemId: string;
  version: number;
  changeSummary: string;
  changedFields: string[];
  sourceImpact: 'no_change' | 'refined' | 'revised' | 'invalidated';
  createdAt: string;
}

export interface HtmlSelectorConfig {
  itemSelector: string;
  titleSelector: string;
  linkSelector: string;
  summarySelector?: string;
  dateSelector?: string;
  dateFormat?: 'iso' | 'relative' | 'text';
  baseUrl?: string;
}

export const INTELLIGENCE_SOURCE_STATUSES = [
  'active',
  'paused',
  'deprecated',
  'abandoned',
  'deleted',
] as const;
export type IntelligenceSourceStatus =
  (typeof INTELLIGENCE_SOURCE_STATUSES)[number];

export const INTELLIGENCE_ACCESS_METHODS = [
  'rss',
  'html_list',
  'manual',
] as const;
export type IntelligenceAccessMethod =
  (typeof INTELLIGENCE_ACCESS_METHODS)[number];

export const INTELLIGENCE_FEED_FORMATS = ['rss2', 'atom', 'rdf'] as const;
export type IntelligenceFeedFormat = (typeof INTELLIGENCE_FEED_FORMATS)[number];

export const INTELLIGENCE_TECHNICAL_STATUSES = [
  'unknown',
  'ok',
  'rate_limited',
  'forbidden',
  'not_found',
  'parse_error',
  'extraction_failed',
  'unreachable',
] as const;
export type IntelligenceTechnicalStatus =
  (typeof INTELLIGENCE_TECHNICAL_STATUSES)[number];

export const INTELLIGENCE_PERMITTED_SCOPES = [
  'none',
  'directory_only',
  'metadata_only',
  'summary_only',
  'full_text_permitted',
  'ai_training_permitted',
] as const;
export type IntelligencePermittedScope =
  (typeof INTELLIGENCE_PERMITTED_SCOPES)[number];

export const INTELLIGENCE_DEPLOYMENT_STATUSES = [
  'pending_review',
  'in_review',
  'approved',
  'partially_enabled',
  'rejected',
  'deprecated',
] as const;
export type IntelligenceDeploymentStatus =
  (typeof INTELLIGENCE_DEPLOYMENT_STATUSES)[number];

export const INTELLIGENCE_EXTRACTION_LEVELS = [
  'none',
  'metadata',
  'summary',
  'full_text',
  'structured',
] as const;
export type IntelligenceExtractionLevel =
  (typeof INTELLIGENCE_EXTRACTION_LEVELS)[number];

export interface ParserHints {
  articleBodySelector?: string;
  articleBodySource?: string;
  preferredLevel?: string;
  validation?: string;
  dateSelector?: string;
  authorSelector?: string;
}

export interface IntelligenceSource {
  id: string;
  sourceId: string;
  sourceName: string;
  publisher: string;
  sourceType: string;
  region: string;
  language: string;
  website: string;
  canonicalDomain: string;
  contentScope: string;
  accessMethod: IntelligenceAccessMethod;
  accessConfig: Record<string, unknown>;
  feedUrl: string | null;
  feedFormat: IntelligenceFeedFormat | null;
  listUrl: string | null;
  articleUrlPattern: string | null;
  parserVersion: string | null;
  parserHints: ParserHints | null;
  robotsUrl: string | null;
  robotsResult: string | null;
  termsUrl: string | null;
  termsReviewStatus: string | null;
  permittedUseScope: IntelligencePermittedScope;
  loginRequired: boolean;
  paywallStatus: string;
  technicalStatus: IntelligenceTechnicalStatus;
  extractionLevel: IntelligenceExtractionLevel;
  deploymentStatus: IntelligenceDeploymentStatus;
  checkedAt: string | null;
  sampleUrls: string[];
  status: IntelligenceSourceStatus;
  lastSuccessCheckpoint: string | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureReason: string | null;
  priority: number;
  notes: string;
  sourceNature: SourceNature;
  pageUrl: string | null;
  htmlSelector: HtmlSelectorConfig | null;
  coveredContentTypes: ContentType[];
  foodFilterRequired: boolean;
  rateLimitSeconds: number;
}

export interface IntelligenceCheckRun {
  id: string;
  runTime: string;
  runType: 'first_backfill' | 'daily_increment' | 'manual_selected';
  status: CheckRunStatus;
  newCount: number;
  updatedCount: number;
  duplicateCount: number;
  pendingVerificationCount: number;
  coverageGaps: string;
  failReason: string;
  durationMs: number | null;
  sourceCountTotal: number;
  sourceCountSuccess: number;
  sourceCountManual: number;
  sourceCountFailed: number;
  sourceCountUnadapted: number;
  substantiveChangeCount: number;
  translationChangeCount: number;
  sourceMaintenanceCount: number;
}

export interface OpportunityItemListQuery {
  dataOrigin?: 'ai_collection' | 'manual_import';
  tagFilters?: string;
  materialType?: string;
  contentType?: ContentType;
  verificationStatus?: VerificationStatus;
  categoryTag?: string;
  flavorTag?: string;
  ingredientTag?: string;
  channelTag?: string;
  regionTag?: string;
  audienceTag?: string;
  scenarioTag?: string;
  priceBandTag?: string;
  keyword?: string;
  view?:
    | 'all'
    | 'today_new'
    | 'week_changed'
    | 'pending_verification'
    | 'linked_concepts'
    | 'deleted';
  page?: number;
  pageSize?: number;
  includeDemo?: boolean;
  hasOriginal?: boolean;
  isTranslationOnly?: boolean;
  dateField?:
    | 'publishDate'
    | 'eventDate'
    | 'firstFoundAt'
    | 'lastCheckedAt'
    | 'lastSubstantiveUpdateAt';
  dateFrom?: string;
  dateTo?: string;
  recencyDays?: number;
}

export interface OpportunityItemListResponse {
  items: OpportunityItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateOpportunityItemRequest {
  title: string;
  contentType: ContentType;
  objectName: string;
  region?: string;
  eventRegion?: string;
  isLead?: boolean;
  coreFacts: string;
  sourceName: string;
  sourceUrl?: string;
  sourceNature?: SourceNature;
  articleTitle?: string;
  publishDate?: string | null;
  eventDate?: string | null;
  verificationStatus?: VerificationStatus;
  unconfirmedItems?: string;
  weilongImplication?: string;
  eventFingerprint?: string | null;
  regionTags?: string[];
  audienceTags?: string[];
  scenarioTags?: string[];
  categoryTags?: string[];
  flavorTags?: string[];
  ingredientTags?: string[];
  channelTags?: string[];
  priceBandTags?: string[];
  applicationRole?: string | null;
  applicableFood?: string | null;
  processLimits?: string | null;
  ingredientEvidence?: string | null;
  domesticUseVerification?: string | null;
  relatedItemIds?: string[];
}

export interface UpdateOpportunityItemRequest {
  title?: string;
  contentType?: ContentType;
  objectName?: string;
  region?: string;
  eventRegion?: string;
  isLead?: boolean;
  coreFacts?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceNature?: SourceNature;
  publishDate?: string | null;
  eventDate?: string | null;
  verificationStatus?: VerificationStatus;
  unconfirmedItems?: string;
  weilongImplication?: string;
  regionTags?: string[];
  audienceTags?: string[];
  scenarioTags?: string[];
  categoryTags?: string[];
  flavorTags?: string[];
  ingredientTags?: string[];
  channelTags?: string[];
  priceBandTags?: string[];
  applicationRole?: string | null;
  applicableFood?: string | null;
  processLimits?: string | null;
  ingredientEvidence?: string | null;
  domesticUseVerification?: string | null;
  relatedItemIds?: string[];
}

export interface UpsertOpportunityItemRequest extends CreateOpportunityItemRequest {
  eventFingerprint: string;
  changeSummary: string;
}

export interface UpsertOpportunityItemResponse {
  item: OpportunityItem;
  action:
    | 'created'
    | 'substantively_updated'
    | 'source_only_updated'
    | 'non_substantive_checked'
    | 'duplicate_skipped';
  version?: number;
}

export interface StartCheckRunRequest {
  runType: 'first_backfill' | 'daily_increment' | 'manual_selected';
  sourceCountTotal?: number;
}

export interface FinishCheckRunRequest {
  status: CheckRunStatus;
  newCount?: number;
  updatedCount?: number;
  duplicateCount?: number;
  pendingVerificationCount?: number;
  coverageGaps?: string;
  failReason?: string;
  durationMs?: number;
  sourceCountSuccess?: number;
  sourceCountTotal?: number;
  sourceCountManual?: number;
  sourceCountFailed?: number;
  sourceCountUnadapted?: number;
  substantiveChangeCount?: number;
  translationChangeCount?: number;
  sourceMaintenanceCount?: number;
}

export interface CollectionSourceResult {
  sourceId: string;
  sourceName: string;
  accessMethod: string;
  status: 'success' | 'failed' | 'skipped_manual' | 'skipped_unadapted';
  itemCount: number;
  newCount: number;
  updatedCount: number;
  duplicateCount: number;
  failReason?: string;
  technicalStatus?: IntelligenceTechnicalStatus;
  foodFilterBefore?: number;
  foodFilterAfter?: number;
  durationMs?: number;
  retryCount?: number;
}

export interface CollectionResult {
  runId: string;
  status: CheckRunStatus;
  newCount: number;
  updatedCount: number;
  duplicateCount: number;
  pendingVerificationCount: number;
  sourceCountTotal: number;
  sourceCountSuccess: number;
  sourceCountManual: number;
  sourceCountFailed: number;
  sourceCountUnadapted: number;
  substantiveChangeCount: number;
  translationChangeCount: number;
  sourceMaintenanceCount: number;
  sourceResults: CollectionSourceResult[];
  coverageGaps: string;
  failReason: string;
  durationMs: number;
}

export interface WebsiteSchedule { startTime: string; endTime: string; intervalMinutes: number; lookbackDays: number; dateFrom?: string | null; dateTo?: string | null }

export interface DailyCheckConfig {
  websiteSchedule?: WebsiteSchedule;
  dailyCheckTime: string;
  timezone: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  enabled?: boolean;
  translationConfigured?: boolean;
  foodDiveSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  foodailySchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  snackAndBakerySchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  foodIngredientsFirstSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  nutraIngredientsSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  foodNavigatorSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  iftSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  candyIndustrySchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
  foodTalksSchedule?: { enabled: boolean; sourceActive: boolean; rateLimited: boolean };
}

export interface CollectionJob {
  id: string;
  status: 'running' | 'completed' | 'failed';
  startedAt: string;
  finishedAt: string | null;
  result: CollectionResult | null;
  error: string | null;
}

export interface OpportunityStats {
  total: number;
  byContentType: Record<ContentType, number>;
  byVerificationStatus: Record<VerificationStatus, number>;
  todayNew: number;
  weekChanged: number;
  pendingVerification: number;
  deletedCount: number;
  demoCount: number;
  lastCheckRun: IntelligenceCheckRun | null;
}

export interface TranslatePendingResponse {
  total: number;
  translated: number;
  failed: number;
  items: Array<{
    id: string;
    titleBefore: string;
    titleAfter: string;
  }>;
}

export interface CreateIntelligenceSourceRequest {
  sourceId: string;
  sourceName: string;
  publisher?: string;
  sourceType?: string;
  accessMethod: IntelligenceAccessMethod;
  feedUrl?: string;
  feedFormat?: IntelligenceFeedFormat;
  pageUrl?: string;
  website?: string;
  canonicalDomain?: string;
  listUrl?: string;
  articleUrlPattern?: string;
  parserVersion?: string;
  parserHints?: ParserHints;
  htmlSelector?: {
    itemSelector?: string;
    titleSelector?: string;
    linkSelector?: string;
    summarySelector?: string;
    dateSelector?: string;
  };
  region?: string;
  language?: string;
  sourceNature?: SourceNature;
  coveredContentTypes?: ContentType[];
  contentScope?: string;
  status?: IntelligenceSourceStatus;
  technicalStatus?: IntelligenceTechnicalStatus;
  extractionLevel?: IntelligenceExtractionLevel;
  deploymentStatus?: IntelligenceDeploymentStatus;
  permittedUseScope?: IntelligencePermittedScope;
  robotsUrl?: string;
  robotsResult?: string;
  termsUrl?: string;
  termsReviewStatus?: string;
  loginRequired?: boolean;
  paywallStatus?: string;
  sampleUrls?: string[];
  notes?: string;
  priority?: number;
  foodFilterRequired?: boolean;
  rateLimitSeconds?: number;
}

export type UpdateIntelligenceSourceRequest =
  Partial<CreateIntelligenceSourceRequest>;

export interface SourceStatsResponse {
  total: number;
  active: number;
  paused: number;
  byAccessMethod: Record<string, number>;
  byTechnicalStatus: Record<string, number>;
}

export interface TestSourceResult {
  httpStatus: number;
  contentType: string;
  itemCount: number;
  durationMs: number;
  error?: string;
}

export interface BulkTechnicalStatusUpdate {
  sourceId: string;
  technicalStatus: IntelligenceTechnicalStatus;
  lastSuccessAt?: Date;
  lastFailureAt?: Date;
  failureReason?: string;
}

// ============================================================================
// 自动生成 / AutoGeneration
// ============================================================================

export const AUTO_GEN_RUN_STATUSES = [
  'pending',
  'running',
  'success',
  'failed',
  'skipped',
  'retry_pending',
] as const;
export type AutoGenRunStatus = (typeof AUTO_GEN_RUN_STATUSES)[number];
export const isAutoGenRunStatus = (v: string): v is AutoGenRunStatus =>
  (AUTO_GEN_RUN_STATUSES as readonly string[]).includes(v);
export const AUTO_GEN_RUN_STATUS_LABELS: Record<AutoGenRunStatus, string> = {
  pending: '待执行',
  running: '执行中',
  success: '成功',
  failed: '失败',
  skipped: '已跳过',
  retry_pending: '待重试',
};

export const AUTO_GEN_RUN_TYPES = ['auto_concepts'] as const;
export type AutoGenRunType = (typeof AUTO_GEN_RUN_TYPES)[number];

export const AUTO_GEN_TRIGGER_SOURCES = ['scheduler', 'manual'] as const;
export type AutoGenTriggerSource = (typeof AUTO_GEN_TRIGGER_SOURCES)[number];

export interface AutoGenReadinessDetails {
  signalTotal: number;
  verifiedReportedCount: number;
  verifiedReportedRatio: number;
  targetConceptCount: number;
  minSignalRatio: number;
  minVerifiedRatio: number;
  categoryCoverage: string[];
  missingCategories: string[];
  passed: boolean;
  reasons: string[];
}

export interface AutoGenerationRun {
  id: string;
  monthlyTaskId: string;
  runType: AutoGenRunType;
  status: AutoGenRunStatus;
  triggeredBy: AutoGenTriggerSource;
  readinessPassed: boolean;
  readinessDetails: AutoGenReadinessDetails | null;
  targetConceptCount: number;
  actualConceptCount: number;
  itemCountUsed: number;
  errorType: string | null;
  errorMessage: string | null;
  retryCount: number;
  nextRetryAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutoGenRunListResponse {
  items: AutoGenerationRun[];
  total: number;
  page: number;
  pageSize: number;
}

// ============================================================================
// 验证任务 / ValidationTask
// ============================================================================

export const VALIDATION_TASK_STATUSES = [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type ValidationTaskStatus = (typeof VALIDATION_TASK_STATUSES)[number];
export const VALIDATION_TASK_STATUS_LABELS: Record<ValidationTaskStatus, string> =
  {
    planned: '已计划',
    in_progress: '进行中',
    completed: '已完成',
    cancelled: '已取消',
  };

export const VALIDATION_TASK_OUTCOMES = [
  'pass',
  'fail',
  'inconclusive',
] as const;
export type ValidationTaskOutcome =
  (typeof VALIDATION_TASK_OUTCOMES)[number];

// ============================================================================
// Auth
// ============================================================================

export interface LoginRequest {
  email: string;
  password: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
}

export interface LoginResponse {
  token: string;
  user: CurrentUser;
}

// ============================================================================
// 文件上传
// ============================================================================

export interface UploadFileResponse {
  filePath: string;
  downloadUrl: string;
  size: number;
  name: string;
  type: string;
}

// ============================================================================
// Scheduler
// ============================================================================

export interface SchedulerStatusResponse {
  cronExpression: string;
  lastRunAt: string | null;
  lastStatus: string;
  lastError: string | null;
  isRunning: boolean;
}
