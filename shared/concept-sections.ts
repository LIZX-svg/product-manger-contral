import { PRODUCT_DEFINITION_ROWS } from './product-definition';
import { BENCHMARK_DIMENSIONS } from './benchmark-comparison';

export interface ConceptSectionField {
  path: string[];
  label: string;
  fallback?: string[];
  mirror?: string[];
  maxLength?: number;
  required?: boolean;
  kind?: 'list' | 'link' | 'rating';
}

function field(label: string, path: string, options: Partial<Omit<ConceptSectionField, 'path' | 'label'>> = {}): ConceptSectionField {
  return { label, path: path.split('.'), ...options };
}

const alt = (label: string, key: string, options?: Partial<ConceptSectionField>) =>
  field(label, 'dimAlternativesAndSwitch.' + key, options);
const link = { kind: 'link' } as const;

const productDesignFallback: Record<string, string> = {
  '产品/宣称（卖点）': 'coreBenefit',
  '胚体/质构': 'texture',
  '风味1/口味': 'flavor',
  '包装/规格及材质': 'portion',
};

export const conceptSections = {
  name: { title: '概念名称与一句话描述', fields: [
    field('概念名称', 'name', { required: true, maxLength: 255 }),
    field('一句话描述', 'oneLiner', { required: true }),
  ] },
  product: { title: '产品定义', fields: [
    ...PRODUCT_DEFINITION_ROWS.map(([group, label]) => {
      const key = group + '/' + label;
      const legacy = productDesignFallback[key];
      return field(group + ' · ' + label, `dimProductSolution.definition.${key}.design`,
        legacy ? { fallback: ['dimProductSolution', legacy] } : {});
    }),
    field('主品类', 'dimCategoryTags.mainCategory', { fallback: ['category'], mirror: ['category'], required: true, maxLength: 100 }),
    field('基底标签', 'dimCategoryTags.base', { fallback: ['productBase'] }),
    field('营养属性（每行一项）', 'dimCategoryTags.nutritionAttributes', { kind: 'list' }),
    field('趋势背景（每行一项）', 'dimCategoryTags.trendBackgrounds', { kind: 'list' }),
    field('产品基底', 'dimProductSolution.base', { fallback: ['productBase'], mirror: ['productBase'] }),
    field('风味', 'dimProductSolution.flavor'),
    field('口感质地', 'dimProductSolution.texture'),
    field('规格份量', 'dimProductSolution.portion'),
    field('核心利益点', 'dimProductSolution.coreBenefit'),
    field('营养目标', 'dimProductSolution.nutritionTarget'),
    field('研发假设', 'dimProductSolution.rdHypothesis'),
    field('历史风味口感与规格', 'flavorTexturePortion'),
  ] },
  audience: { title: '目标人群与场景任务', fields: [
    field('目标人群', 'targetAudience'),
    field('场景与消费任务', 'scenarioAndTask'),
  ] },
  channels: { title: '首发渠道', fields: [
    field('建议首发渠道', 'generationQuality.sectionNotes.launchChannel'),
    field('渠道说明', 'generationQuality.sectionNotes.launchChannelNote'),
  ] },
  alternatives: { title: '国内竞品、全球标杆与选择理由', fields: [
    field('竞品与替代方案概述', 'alternativesAndSwitch'),
    alt('国内主要竞品', 'domesticCompetitors'),
    alt('国内竞品 · 相似卖点', 'domesticCompetitorSimilarity'),
    alt('国内竞品 · 差异与待核实', 'domesticCompetitorDifference'),
    alt('国内竞品 · 来源链接', 'domesticCompetitorSourceUrl', link),
    alt('国内竞品 · 上市及在售状态', 'domesticLaunchStatus'),
    alt('国内竞品 · 商品详情链接', 'domesticStatusSourceUrl', link),
    alt('国内竞品 · 产品介绍链接', 'domesticIntroUrl', link),
    alt('国内竞品 · 公开销量或增长', 'domesticSalesInfo'),
    alt('国内竞品 · 销量来源链接', 'domesticSalesSourceUrl', link),
    ...BENCHMARK_DIMENSIONS.map(label => alt('国内竞品 · ' + label, 'domesticComparison.' + label)),
    alt('全球标杆 · 品牌与产品', 'globalBenchmark.brandAndProduct'),
    alt('全球标杆 · 国家或地区', 'globalBenchmark.country'),
    alt('全球标杆 · 相似卖点', 'globalBenchmark.mostSimilarPoint', { fallback: ['dimAlternativesAndSwitch', 'globalBenchmark', 'whatToLearn'] }),
    alt('全球标杆 · 差异与待核实', 'globalBenchmark.difference'),
    alt('全球标杆 · 来源链接', 'globalBenchmark.sourceUrl', link),
    alt('全球标杆 · 上市及在售状态', 'globalBenchmark.launchStatus'),
    alt('全球标杆 · 商品详情链接', 'globalBenchmark.statusSourceUrl', link),
    alt('全球标杆 · 产品介绍链接', 'globalBenchmark.introUrl', link),
    alt('全球标杆 · 公开销量或增长', 'globalBenchmark.salesInfo'),
    alt('全球标杆 · 销量来源链接', 'globalBenchmark.salesSourceUrl', link),
    ...BENCHMARK_DIMENSIONS.map(label => alt('全球标杆 · ' + label, 'globalBenchmark.comparison.' + label)),
    alt('概念品优势', 'conceptAdvantage'),
    alt('消费者选择理由', 'consumerChoiceReason', { fallback: ['dimAlternativesAndSwitch', 'choiceReason'] }),
  ] },
  hypotheses: { title: '关键假设与最小验证', fields: [
    field('理想假设', 'dimKeyHypothesis.idealHypothesis'),
    field('低成本验证', 'dimKeyHypothesis.lowCostValidation'),
  ] },
  screening: { title: '初筛判断', fields: [
    field('机会吸引力', 'dimInitialScreening.attractiveness', { kind: 'rating' }),
    field('判断理由', 'dimInitialScreening.attractivenessReason'),
  ] },
  evidence: { title: '机会逻辑图与证据边界', fields: [
    field('需求与证据说明', 'demandEvidence'),
    field('证据边界补充', 'generationQuality.sectionNotes.evidenceBoundary'),
    field('卫龙契合度', 'weilongFit'),
    field('差异化', 'differentiation'),
    field('风险红线与不确定性', 'redLinesAndUncertainty'),
    field('来源与核对日期', 'sourcesAndCheckDate'),
  ] },
  regulatory: { title: '国内法规初步核验是否合规', fields: [
    field('人工法规核验备注', 'generationQuality.sectionNotes.regulatory'),
  ] },
  proposal: { title: '本期提案依据', fields: [
    field('细分进入理由', 'generationQuality.research.candidate.entry'),
    field('参照产品或替代选择', 'generationQuality.research.candidate.reference'),
    field('保留的体验', 'generationQuality.research.candidate.familiar'),
    field('核心差异 · 研发目标', 'generationQuality.research.candidate.change'),
    field('改选理由 · 市场假设', 'generationQuality.research.candidate.purchase'),
    field('最先验证', 'generationQuality.research.candidate.test'),
  ] },
} satisfies Record<string, { title: string; fields: ConceptSectionField[] }>;

export type ConceptSectionId = keyof typeof conceptSections;
export interface ConceptFieldEdit { value: string; previous: string }

export function isConceptSection(value: string): value is ConceptSectionId {
  return Object.hasOwn(conceptSections, value);
}

function readPath(value: unknown, path: string[]): unknown {
  for (const key of path) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key)) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

export function readSectionField(concept: unknown, field: ConceptSectionField): string {
  const value = readPath(concept, field.path) ?? (field.fallback && readPath(concept, field.fallback));
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string').join('\n');
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}
