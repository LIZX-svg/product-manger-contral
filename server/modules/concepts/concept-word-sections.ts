import type { ConceptCard } from '@shared/api.interface';
import { isSignalVerifyStatus, SCREENING_RESULT_LABELS, SIGNAL_VERIFY_STATUS_LABELS } from '@shared/api.interface';
import { conceptSections, readSectionField, type ConceptSectionId } from '@shared/concept-sections';
import { conceptLaunchChannel } from '@shared/concept-launch-channel';
import { availabilitySummary } from '@shared/benchmark-display';
import { claimLabels } from '@shared/monthly-research';
import { opportunityJudgments, researchOpportunityGraph, visibleOpportunityGraph } from '@shared/opportunity-graph';
import { reviewAgainstRegulatorySource } from './regulatory-review';

const ratingLabels: Record<string, string> = { high: '高', medium: '中', low: '低' };
const order: ConceptSectionId[] = ['proposal', 'name', 'product', 'audience', 'channels', 'alternatives', 'hypotheses', 'screening', 'evidence', 'regulatory'];
const verifyLabel = (status: string) => isSignalVerifyStatus(status) ? SIGNAL_VERIFY_STATUS_LABELS[status] : status;

function evidenceSection(card: ConceptCard) {
  const research = card.generationQuality?.research;
  const view = research ? researchOpportunityGraph(card.name, research) : null;
  const graph = visibleOpportunityGraph(view?.graph ?? card.logicGraph);
  const fields = (graph ? opportunityJudgments(graph, Boolean(view)) : [])
    .map(({ text }) => ({ label: '判断依据', value: text }));

  if (view) {
    for (const edge of view.relations) {
      const fact = view.factsByCode.get(edge.code)!;
      fields.push({ label: edge.relation + ' · ' + claimLabels[edge.claim] + ' · ' + edge.code, value: [
        fact.title,
        edge.basis && '依据：' + edge.basis,
        edge.boundary && '适用边界：' + edge.boundary,
        '来源核验：' + (verifyLabel(fact.verified) || '未知'),
        fact.source && '来源：' + fact.source,
        fact.published && '发布时间：' + fact.published,
        fact.quote && '来源事实摘录：' + fact.quote,
        fact.url,
      ].filter(Boolean).join('\n') });
    }
  } else {
    const evidence = card.dimEvidenceItems ?? [];
    for (const source of evidence) fields.push({ label: source.code || '关联资料',
      value: [source.title, source.supportsClaim && '支持：' + source.supportsClaim,
        source.cannotClaim && '边界：' + source.cannotClaim,
        source.verifyStatus && '来源核验：' + verifyLabel(source.verifyStatus),
        source.publishDate && '发布时间：' + source.publishDate, source.excerpt && '来源事实摘录：' + source.excerpt,
        source.sourceUrl].filter(Boolean).join('\n') });
    for (const source of graph?.signalNodes ?? []) {
      if (evidence.some(item => item.code === source.code)) continue;
      fields.push({ label: source.code || '关联资料', value: [source.title, source.summary,
        source.verifyStatus && '来源核验：' + verifyLabel(source.verifyStatus)].filter(Boolean).join('\n') });
    }
  }
  if (!graph) fields.unshift({ label: '', value: '暂无与判断主张关联的机会资料。' });
  return { graph, fields };
}

export function conceptsWordSections(card: ConceptCard, regulatoryCheckedAt: string | null) {
  const evidence = evidenceSection(card);
  const sections = order.flatMap((id, index) => {
    const section = conceptSections[id];
    if (id === 'proposal' && !card.generationQuality?.research) return [];
    const fields = section.fields.flatMap(field => {
      const value = readSectionField(card, field);
      return value ? [{ label: field.label.replace('（每行一项）', ''), value: field.kind === 'rating' ? ratingLabels[value] || value : value }] : [];
    });
    if (id === 'channels') {
      const channel = conceptLaunchChannel(card);
      fields.splice(0, fields.length, { label: '建议首发渠道', value: channel.value }, { label: '渠道说明', value: channel.note });
    }
    if (id === 'alternatives') {
      const alternatives = card.dimAlternativesAndSwitch;
      const benchmark = alternatives?.globalBenchmark;
      for (const [group, status, basis] of [
        ['国内竞品', alternatives?.domesticLaunchStatus, alternatives?.domesticBrandBasis],
        ['全球标杆', benchmark?.launchStatus, benchmark?.brandBasis],
      ] as const) {
        const statusField = fields.find(field => field.label === group + ' · 上市及在售状态');
        if (!statusField) fields.push({ label: group + ' · 上市及在售状态', value: availabilitySummary(status) });
        if (basis?.sourceUrl) fields.push({ label: group + ' · 品牌依据', value: [basis.tier, basis.reason, basis.sourceUrl].filter(Boolean).join('\n') });
      }
    }
    if (id === 'screening') {
      if (card.screeningResult && SCREENING_RESULT_LABELS[card.screeningResult]) fields.push({ label: '筛选状态', value: SCREENING_RESULT_LABELS[card.screeningResult] });
      if (card.screeningReason) fields.push({ label: '状态更新理由', value: card.screeningReason });
    }
    if (id === 'evidence') fields.unshift(...evidence.fields);
    if (id === 'regulatory') {
      const legal = reviewAgainstRegulatorySource(card, regulatoryCheckedAt);
      fields.unshift({ label: '', value: legal.summary });
      for (const finding of legal.findings) fields.push({ label: finding.field, value: finding.quote + '\n' + finding.reason });
      for (const source of legal.sources) fields.push({ label: '法规依据', value: source.title + '\n' + source.url });
      if (legal.checkedAt) fields.push({ label: '法规查阅时间', value: new Date(legal.checkedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }) });
      fields.push({ label: '核验范围', value: legal.limitations });
    }
    if (!fields.length) fields.push({ label: '', value: '待补充' });
    return [{ id, title: index >= 1 && index <= 8 ? index + ' ' + section.title : section.title, fields }];
  });
  return { sections, graph: evidence.graph };
}
