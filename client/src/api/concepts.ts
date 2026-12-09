import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';
import type { LogicGraph } from '@shared/api.interface';

export interface DimCategoryTags {
  mainCategory?: string;
  base?: string;
  nutritionAttributes?: string[];
  trendBackgrounds?: string[];
}

export interface DimProductSolution {
  definition?: import('@shared/product-definition').ProductDefinition;
  base?: string;
  flavor?: string;
  texture?: string;
  portion?: string;
  coreBenefit?: string;
  nutritionTarget?: string;
  rdHypothesis?: string;
}

export interface DimEvidenceItem {
  code?: string;
  title?: string;
  publishDate?: string;
  verifyStatus?: string;
  sourceUrl?: string;
  supportsClaim?: string;
  cannotClaim?: string;
}

export interface DimKeyHypothesis {
  idealHypothesis?: string;
  riskiestHypothesis?: string;
  lowCostValidation?: string;
  whatChangesJudgment?: string;
}

export interface DimInitialScreening {
  attractiveness?: string | number;
  attractivenessReason?: string;
  evidenceStatus?: string;
  evidenceReason?: string;
  recommendedAction?: string;
  reason?: string;
}

export interface ConceptCard {
  generationQuality?: Pick<import('@shared/api.interface').GenerationQuality, 'research' | 'sectionNotes'> | null;
  id: string;
  name: string;
  oneLiner: string;
  category: string;
  screeningResult: 'pending' | 'deep_research' | 'more_evidence' | 'hold';
  score?: number;
  targetAudience?: string;
  scenarioAndTask?: string;
  scenario?: string;
  productSolution?: string;
  channelAndPrice?: string;
  channel?: string;
  alternativesAndSwitch?: string;
  dimAlternativesAndSwitch?: {
    domesticLaunchStatus?: string; domesticStatusSourceUrl?: string; domesticIntroUrl?: string; domesticSalesInfo?: string; domesticSalesSourceUrl?: string;
    domesticComparison?: import('@shared/benchmark-comparison').BenchmarkComparison;
    domesticBrandBasis?: import('@shared/benchmark-comparison').BrandBasis;
    domesticCompetitors?: string;
    domesticCompetitorSimilarity?: string;
    domesticCompetitorDifference?: string;
    domesticCompetitorSourceUrl?: string;
    conceptAdvantage?: string;
    consumerChoiceReason?: string;
    choiceReason?: string;
    globalBenchmark?: { comparison?: import('@shared/benchmark-comparison').BenchmarkComparison; brandBasis?: import('@shared/benchmark-comparison').BrandBasis; launchStatus?: string; statusSourceUrl?: string; introUrl?: string; salesInfo?: string; salesSourceUrl?: string; brandAndProduct?: string; country?: string; sourceUrl?: string; whatToLearn?: string; mostSimilarPoint?: string; difference?: string } | null;
    alternatives?: {
      productName?: string;
      switchReasonVerified?: boolean;
      brand?: string;
    };
    switchReason?: string;
  } | string | null;
  monthlyTaskId?: string;
  dimCategoryTags?: DimCategoryTags | null;
  dimProductSolution?: DimProductSolution | null;
  dimEvidenceItems?: DimEvidenceItem[] | null;
  recommendationSourceCount?: number;
  dimKeyHypothesis?: DimKeyHypothesis | null;
  dimInitialScreening?: DimInitialScreening | null;
  dimHealthTarget?: string | null;
  dimRegulatoryCheck?: {
    overallStatus?: string;
    claims?: { status: string; description?: string }[];
  } | string | null;
  combinationLogic?: string | null;
  logicGraph?: LogicGraph | null;
  isPlatformConcept?: boolean;
  demandEvidence?: string;
  productBase?: string;
  flavorTexturePortion?: string;
  weilongFit?: string;
  differentiation?: string;
  redLinesAndUncertainty?: string;
  sourcesAndCheckDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ConceptListQuery {
  page?: number;
  pageSize?: number;
  screeningResult?: string;
  search?: string;
  monthlyTaskId?: string;
  category?: string;
  audienceKeyword?: string;
  timeWindow?: string;
  sortBy?: string;
  includeArchived?: boolean;
  includeDemo?: boolean;
}

export interface ConceptListResponse {
  items: ConceptCard[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listConcepts(
  query: ConceptListQuery = {},
): Promise<ConceptListResponse> {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.screeningResult) params.set('screeningResult', query.screeningResult);
  if (query.search) params.set('search', query.search);
  if (query.monthlyTaskId) params.set('monthlyTaskId', query.monthlyTaskId);
  if (query.category) params.set('category', query.category);
  if (query.audienceKeyword) params.set('audienceKeyword', query.audienceKeyword);
  if (query.timeWindow) params.set('timeWindow', query.timeWindow);
  if (query.sortBy) params.set('sortBy', query.sortBy);
  if (query.includeArchived) params.set('includeArchived', 'true');
  if (query.includeDemo) params.set('includeDemo', 'true');

  const { data } = await axiosForBackend.get<ConceptListResponse>(
    `/concepts?${params.toString()}`,
  );
  return data;
}

export async function listCategories(): Promise<string[]> {
  const { data } = await axiosForBackend.get<string[]>('/concepts/categories');
  return data;
}

export async function getConcept(id: string): Promise<ConceptCard> {
  logger.info('获取概念详情', { id });
  const { data } = await axiosForBackend.get<ConceptCard>(`/concepts/${id}`);
  return data;
}

export async function createConcept(
  concept: Partial<ConceptCard>,
): Promise<ConceptCard> {
  const { data } = await axiosForBackend.post<ConceptCard>('/concepts', concept);
  return data;
}

export async function updateConcept(
  id: string,
  updates: Partial<ConceptCard>,
): Promise<ConceptCard> {
  const { data } = await axiosForBackend.patch<ConceptCard>(`/concepts/${id}`, updates);
  return data;
}

export async function deleteConcept(id: string): Promise<void> {
  await axiosForBackend.delete(`/concepts/${id}`);
}

export interface RegulatoryReview {
  status: 'issues_found' | 'pending'; summary: string;
  findings: Array<{ field: string; quote: string; reason: string }>;
  sources: Array<{ title: string; url: string }>; checkedAt: string | null; limitations: string;
}
export async function getRegulatoryReview(id: string): Promise<RegulatoryReview> {
  const { data } = await axiosForBackend.get<RegulatoryReview>(`/concepts/${id}/regulatory-check`); return data;
}
export async function updateScreeningDecision(input: { conceptId: string; screeningResult: 'deep_research' | 'more_evidence' | 'hold' }): Promise<ConceptCard> {
  const { data } = await axiosForBackend.post<ConceptCard>('/concepts/screening-decision', input); return data;
}

export async function startBenchmarkResearch(id: string): Promise<void> { await axiosForBackend.post(`/concepts/${id}/research-benchmarks`); }
export async function getBenchmarkStatus(id: string): Promise<{ status: 'running' | 'failed' | 'idle'; error: string | null }> { const { data } = await axiosForBackend.get(`/concepts/${id}/benchmark-status`); return data; }

export async function getBenchmarkBackfillStatus(): Promise<{ total: number; pending: number; failed: number; failures: Array<{ id: string; error: string }> }> { const { data } = await axiosForBackend.get('/concepts/benchmark-backfill/status'); return data; }
export async function startBenchmarkBackfill(): Promise<{ queued: number }> { const { data } = await axiosForBackend.post('/concepts/benchmark-backfill'); return data; }
