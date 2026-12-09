import { opportunityJudgments, visibleOpportunityGraph } from '@shared/opportunity-graph';
import type { LogicGraph } from '@shared/api.interface';
import { useNavigate } from 'react-router-dom';

export default function OpportunityGraph({ graph: saved, evidence = [], showEvidenceLabels = false }: { graph?: LogicGraph | null; showEvidenceLabels?: boolean; evidence?: { code: string; itemId?: string }[] }) {
  const navigate = useNavigate();
  const graph = visibleOpportunityGraph(saved);
  if (!graph) {
    return <p className="py-8 text-center text-sm text-muted-foreground">暂无与判断主张关联的机会资料。</p>;
  }
  const height = Math.max(200, graph.signalNodes.length * 90 + 30, graph.judgmentNodes.length * 80 + 30);
  const position = (index: number, total: number) => (height - (total - 1) * 80) / 2 + index * 80;
  const nodes = new Map<string, { x: number; y: number; w: number }>();
  graph.signalNodes.forEach((n, i) => nodes.set(n.id, { x: 10, y: position(i, graph.signalNodes.length), w: 270 }));
  graph.judgmentNodes.forEach((n, i) => nodes.set(n.id, { x: 400, y: position(i, graph.judgmentNodes.length), w: 185 }));
  nodes.set(graph.hypothesisNode.id, { x: 730, y: height / 2, w: 230 });
  const short = (text: string, max: number) => text.length > max ? text.slice(0, max) + '…' : text;
  return <div className="overflow-x-auto"><svg role="img" aria-label="机会资料通过判断推导至概念的逻辑图" viewBox={`0 0 980 ${height}`} style={{ width: '100%', minWidth: 760 }}>
    <defs><marker id="opportunity-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#a8a29e" /></marker></defs>
    {graph.edges.map((edge, i) => { const from = nodes.get(edge.from), to = nodes.get(edge.to); if (!from || !to) return null; const start = from.x + from.w; const mid = (start + to.x) / 2; return <path key={`${edge.from}-${edge.to}-${i}`} d={`M ${start} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${to.x} ${to.y}`} fill="none" stroke="#a8a29e" strokeWidth="2" strokeDasharray={edge.isDashed ? '6 4' : undefined} markerEnd="url(#opportunity-arrow)">{edge.label && <title>{edge.label}</title>}</path>; })}
    {graph.signalNodes.map(n => { const p = nodes.get(n.id)!; const itemId = n.itemId || evidence.find(ev => ev.code === n.code)?.itemId; return <g key={n.id} role={itemId ? 'link' : undefined} tabIndex={itemId ? 0 : undefined} style={itemId ? { cursor: 'pointer' } : undefined} onClick={() => { if (itemId) navigate(`/opportunity-library/${itemId}`); }} onKeyDown={e => { if (itemId && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); navigate(`/opportunity-library/${itemId}`); } }}><rect x={p.x} y={p.y-31} width={p.w} height="62" rx="8" fill="#fff" stroke="#d6d3d1"/><text x={p.x+12} y={p.y-5} fontSize="13" fill="#78716c">{short(n.code || '', 22)}</text><text x={p.x+12} y={p.y+16} fontSize="14" fill="#292524">{short(n.title || '', 19)}</text><title>{n.title}</title></g>; })}
    {graph.judgmentNodes.map(n => { const p = nodes.get(n.id)!; const value = n.label || ''; const lines = (value.match(/.{1,12}/gu) || ['']).slice(0, 3); return <g key={n.id}><rect x={p.x} y={p.y-31} width={p.w} height="62" rx="8" fill="#fff" stroke="#d6d3d1"/><text x={p.x+p.w/2} y={p.y-(lines.length-1)*9+5} textAnchor="middle" fontSize="13" fill="#292524">{lines.map((line, index) => <tspan key={index} x={p.x+p.w/2} dy={index ? 18 : 0}>{index === 2 && value.length > 36 ? line + '…' : line}</tspan>)}</text><title>{value}</title></g>; })}
    <g><rect x="730" y={height/2-28} width="230" height="56" rx="8" fill="#b9704e"/><text x="845" y={height/2+5} textAnchor="middle" fontSize="15" fontWeight="600" fill="white">{short(graph.hypothesisNode.label || '', 14)}</text><title>{graph.hypothesisNode.label}</title></g>
  </svg><div className="mt-3 space-y-1 text-sm"><p className="font-medium">判断依据</p>{opportunityJudgments(graph, showEvidenceLabels).map(node => <p key={node.id} className="text-muted-foreground">{node.text}</p>)}</div><p className="mt-2 text-xs text-muted-foreground">{graph.signalNodes.some(n => n.itemId) && '点击带链接的资料可查看储备库详情。'}{graph.signalNodes.some(n => !n.itemId) && '历史资料快照保留了当时的判断依据，暂无对应的储备库详情链接。'}{graph.signalNodes.length > 0 && '虚线表示关联资料尚未核验。'}</p></div>;
}
