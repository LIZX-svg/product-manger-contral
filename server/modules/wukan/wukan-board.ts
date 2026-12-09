import { createHash } from 'node:crypto';
import type { ConceptCard, ConceptEvidenceItem } from '@shared/api.interface';
import { readProductDefinition } from '@shared/product-definition';
import type { WukanFinding, WukanPackage } from '@shared/wukan/types';
import type { conceptCards } from '../../database/schema';

type Card = typeof conceptCards.$inferSelect;
type Section = WukanFinding['section_id'];

const moduleForSection: Record<Section, string> = {
  macro: 'macro.social',
  industry: 'industry.growth',
  competition: 'competition.alternatives',
  product: 'product.form_texture',
  consumer: 'consumer.profile',
  opportunity: 'opportunity.direction',
};

export const isBoardSection = (value: unknown): value is Section =>
  typeof value === 'string' && Object.hasOwn(moduleForSection, value);

export const boardModule = (section: Section) => moduleForSection[section];

type Line = [string, unknown];

function values(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.flatMap(values);
  if (typeof raw !== 'string') return [];
  const value = raw.trim();
  return value && !/^(?:待补(?:充|核验|验证)?|待定|待确认|待核验|待验证|暂无(?:数据|资料|证据)?|未披露|未知|无|N\/A)[。！.]?$/i.test(value) ? [value] : [];
}

function lines(input: Line[]) {
  const seen = new Set<string>();
  return input.flatMap(([label, raw]) => {
    const items = values(raw).filter(value => {
      if (seen.has(value)) return false;
      seen.add(value);
      return true;
    });
    return items.length ? [label + '：' + items.join('；')] : [];
  }).join('\n').slice(0, 7000);
}

function cardSections(card: Card): Record<Section, Line[]> {
  const quality = card.generationQuality as ConceptCard['generationQuality'];
  const research = quality?.research;
  const candidate = research?.candidate;
  const alternatives = card.dimAlternativesAndSwitch as ConceptCard['dimAlternativesAndSwitch'];
  const solution = card.dimProductSolution as ConceptCard['dimProductSolution'];
  const tags = card.dimCategoryTags as ConceptCard['dimCategoryTags'];
  const hypothesis = card.dimKeyHypothesis as ConceptCard['dimKeyHypothesis'];
  const insights = card.dimConsumerInsights as ConceptCard['dimConsumerInsights'] | null;
  const evidence = (Array.isArray(card.dimEvidenceItems) ? card.dimEvidenceItems : []) as ConceptEvidenceItem[];
  const growthFacts = (research?.facts ?? []).filter(fact => fact?.topics?.includes('增长依据'))
    .map(fact => [fact.code, fact.title, fact.quote].filter(Boolean).join(' '));
  const growthEdges = (candidate?.edges ?? []).filter(edge => edge?.claim === 'growth')
    .map(edge => [edge.code, edge.basis, edge.boundary].filter(Boolean).join(' · '));

  return {
    macro: [
      ['趋势背景', tags?.trendBackgrounds],
      ['法规与政策线索', [quality?.sectionNotes?.regulatory, ...evidence.filter(item => item?.sourceNature === 'regulatory').map(item => item.title)]],
    ],
    industry: [
      ['跟踪品类', candidate?.segment ?? tags?.mainCategory ?? card.category],
      ['增长依据', growthEdges], ['行业资料', growthFacts],
      ['需求证据', card.demandEvidence], ['关联资料', evidence.map(item => item && [item.code, item.title].filter(Boolean).join(' '))],
    ],
    competition: [
      ['参考产品', candidate?.reference], ['国内竞品', alternatives?.domesticCompetitors],
      ['全球标杆', alternatives?.globalBenchmark?.brandAndProduct],
      ['替代方案', alternatives?.alternatives?.productName],
      ['竞争差异', [candidate?.change, alternatives?.domesticCompetitorDifference, card.differentiation]],
      ['替代与改选', card.alternativesAndSwitch],
    ],
    product: [
      ['产品概念', card.oneLiner], ['产品基底', [solution?.base, card.productBase]],
      ['口味、质构与份量', [solution?.flavor, solution?.texture, solution?.portion, card.flavorTexturePortion]],
      ['核心卖点', solution?.coreBenefit], ['渠道与价格', card.channelAndPrice],
      ...Object.entries(readProductDefinition(solution?.definition)).map(([key, value]): Line => [key, value.design]),
    ],
    consumer: [
      ['目标人群', card.targetAudience], ['食用场景与任务', [card.scenarioAndTask, candidate?.occasion]],
      ['消费观察', (Array.isArray(insights) ? insights : []).map(item => item && [item.insight, item.actualObservation, item.extrapolationLimit].filter(Boolean).join(' · '))],
      ['购买假设', [candidate?.purchase, alternatives?.consumerChoiceReason, alternatives?.choiceReason]],
    ],
    opportunity: [
      ['进入理由', candidate?.entry], ['适配卫龙', card.weilongFit], ['组合逻辑', card.combinationLogic],
      ['核心差异', [candidate?.change, card.differentiation]],
      ['风险与证据边界', [candidate?.unknown, hypothesis?.riskiestHypothesis, card.redLinesAndUncertainty]],
      ['下一步验证', [candidate?.test, hypothesis?.lowCostValidation]],
    ],
  };
}

export function conceptBoardSections(card: Card) {
  return (Object.entries(cardSections(card)) as [Section, Line[]][])
    .map(([sectionId, content]) => ({ sectionId, body: lines(content) }));
}

function macroReference(card: Card) {
  return lines([
    ['宏观假设，待核验', '在目标人群的同类消费预算内，明确份量与使用场景可能比单独强调新品卖点更能影响选择。'],
    ['概念适用场景', card.scenarioAndTask],
    ['验证建议', '用官方居民消费支出了解预算背景，再在目标渠道调查同规格价格和目标人群的可接受价位。宏观消费总量仅用于背景判断。'],
  ]);
}

export function fillConceptFindings(data: WukanPackage, cards: Card[]) {
  const owned = { ...data.project.scope?.concept_finding_sources as Record<string, string> | undefined };
  const existing = new Set(data.findings.map(finding => finding.finding_id));
  for (const card of cards) {
    for (const {sectionId:section,body:source} of conceptBoardSections(card)) {
      const id = 'concept-' + createHash('sha256').update(card.id + ':' + section).digest('hex').slice(0, 32);
      if (existing.has(id)) continue;
      const fallback = section==='macro' && !source && !data.findings.some(finding=>finding.section_id==='macro' && finding.body?.trim());
      const body = fallback ? macroReference(card) : source;
      if (!body) continue;
      data.findings.push({
        finding_id: id, section_id: section, module_id: boardModule(section),
        heading: fallback ? card.name+' · 宏观研判参考' : card.name, body, claim_type: 'hypothesis', strength: 'insufficient', fill_status: 'draft',
      });
      owned[id] = card.id;
      existing.add(id);
    }
  }
  if (Object.keys(owned).length) data.project.scope = { ...data.project.scope, concept_finding_sources: owned };
}
