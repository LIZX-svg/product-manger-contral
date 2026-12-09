import type { LogicGraph } from './api.interface';
import { claimLabels, currentResearchEvents, researchEvidenceEdges, type CardResearch, type Claim } from './monthly-research';

export function visibleOpportunityGraph(saved?: LogicGraph | null): LogicGraph | null {
  if (!saved?.hypothesisNode) return null;
  const sourceIds = new Set(saved.signalNodes?.map(node => node.id));
  const claimIds = new Set(saved.judgmentNodes?.map(node => node.id));
  const matches = (saved.edges || []).filter(edge => sourceIds.has(edge.from) && claimIds.has(edge.to));
  if (!matches.length) return null;
  const usedSources = new Set(matches.map(edge => edge.from));
  const usedClaims = new Set(matches.map(edge => edge.to));
  return {
    ...saved,
    signalNodes: saved.signalNodes.filter(node => usedSources.has(node.id)),
    judgmentNodes: saved.judgmentNodes.filter(node => usedClaims.has(node.id)),
    edges: [...matches, ...saved.edges.filter(edge => usedClaims.has(edge.from) && edge.to === saved.hypothesisNode.id)],
  };
}

export function researchOpportunityGraph(name: string, research: CardResearch) {
  const candidate = research.candidate;
  const factsByCode = new Map(research.facts.map(fact => [fact.code, fact]));
  const edges = [...researchEvidenceEdges(research).values()];
  const relations = edges.filter(edge => factsByCode.has(edge.code));
  const codes = [...new Set(relations.map(edge => edge.code))];
  const claims = (Object.keys(claimLabels) as Claim[]).filter(claim => relations.some(edge => edge.claim === claim));
  const texts: Record<Claim, string> = {
    growth: edges.filter(edge => edge.claim === 'growth').map(edge => edge.basis).join('；') || '目标细分增长尚缺直接依据',
    entry: candidate.entry,
    difference: candidate.change,
    purchase: candidate.purchase,
    validation: currentResearchEvents(research).filter(event => event.type === '验证结果')
      .map(event => claimLabels[event.claim] + ' · ' + event.text).join('；') || '尚无验证结果',
    decision: research.delivery + (research.action ? ' · ' + research.action : ''),
  };
  const graph: LogicGraph = {
    signalNodes: codes.map(code => {
      const fact = factsByCode.get(code)!;
      return {
        id: 'source-' + code, code, title: fact.title || code,
        itemId: fact.kind === 'opportunity' ? fact.id : undefined,
        verifyStatus: fact.verified === 'verified' || fact.verified === 'reported' ? fact.verified : 'unverified',
      };
    }),
    judgmentNodes: claims.map(claim => ({ id: claim, label: claimLabels[claim] + '：' + (texts[claim] || '') })),
    hypothesisNode: { id: 'concept', label: name },
    edges: [
      ...relations.map(edge => ({
        from: 'source-' + edge.code, to: edge.claim,
        label: edge.relation + ' · ' + edge.basis,
        isDashed: factsByCode.get(edge.code)?.verified !== 'verified',
      })),
      ...claims.map(claim => ({ from: claim, to: 'concept' })),
    ],
  };
  return { graph, factsByCode, relations };
}

export function opportunityJudgments(graph: LogicGraph, includeEvidenceLabels = false) {
  const codes = new Map(graph.signalNodes.map(node => [node.id, node.code]));
  return graph.judgmentNodes.map(node => {
    const sources = graph.edges.filter(edge => edge.to === node.id).flatMap(edge => {
      const code = codes.get(edge.from);
      return code ? [includeEvidenceLabels && edge.label ? code + '（' + edge.label + '）' : code] : [];
    });
    return { id: node.id, text: (sources.length ? sources.join('、') + '：' : '') + node.label };
  });
}
