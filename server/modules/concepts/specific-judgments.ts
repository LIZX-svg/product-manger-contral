import type { LogicGraph, ConceptEvidenceItem, ReferencedOpportunityItem } from '@shared/api.interface';
const GENERIC = /^(?:综合判断支撑|综合判断|综合支撑|综合分析|综合依据)[。:：\s]*$/;
function useful(value?: string | null): string {
  const text=(value || '').replace(/\s+/g,' ').trim();
  return text && !GENERIC.test(text) && !/^(?:无|未知|待补充|待核实|待验证|暂无|未提供)[。:：\s]*$/.test(text) ? text : '';
}
/** Replace a generic catch-all with an evidence-specific judgment for each incoming source. */
export function expandGenericJudgments(graph: LogicGraph | null, evidence: ConceptEvidenceItem[], refs: ReferencedOpportunityItem[]): LogicGraph | null {
  if (!graph) return graph;
  const generic = new Set((graph.judgmentNodes || []).filter(n => GENERIC.test((n.label || '').trim())).map(n => n.id));
  if (!generic.size) return graph;
  const judgments=(graph.judgmentNodes || []).filter(n => !generic.has(n.id));
  const edges=(graph.edges || []).filter(e => !generic.has(e.to) && !generic.has(e.from));
  let sequence=0;
  for (const node of graph.judgmentNodes || []) {
    if (!generic.has(node.id)) continue;
    for (const incoming of (graph.edges || []).filter(e => e.to === node.id)) {
      const signal=(graph.signalNodes || []).find(s => s.id===incoming.from);
      if (!signal) continue;
      const ev=evidence.find(e => (signal.itemId && e.itemId===signal.itemId) || (signal.code && e.code===signal.code));
      const ref=refs.find(r => signal.itemId && r.itemId===signal.itemId);
      const specific=useful(ev?.supportsClaim) || useful(ref?.supportsJudgment) || useful(incoming.label);
      const fallback=useful(signal.summary) || useful(ev?.title) || useful(signal.title);
      const label=specific || (fallback ? `资料提及：${fallback}（与概念关系待核实）` : '缺少具体判断依据，待核实');
      const id=`specific_${node.id}_${++sequence}`;
      judgments.push({id,label});
      edges.push({ ...incoming, to:id });
      const outgoing=(graph.edges || []).filter(e => e.from===node.id);
      for (const edge of outgoing) edges.push({ ...edge, from:id });
    }
  }
  return {...graph, judgmentNodes:judgments, edges};
}
