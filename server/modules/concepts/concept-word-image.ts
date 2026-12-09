import { renderAsync } from '@resvg/resvg-js';
import type { LogicGraph } from '@shared/api.interface';
import { visibleOpportunityGraph } from '@shared/opportunity-graph';
import { escapeXml } from './concept-word-xml';

export interface GraphPng {
  buffer: Buffer;
  width: number;
  height: number;
}

const font = process.platform === 'win32' ? 'Microsoft YaHei'
  : process.platform === 'darwin' ? 'PingFang SC' : 'Noto Sans CJK SC';
const pageWidth = 980;

function wrap(value: string, width: number, maxLines: number): string[] {
  const lines = [''];
  let units = 0;
  for (const char of (value || '').replace(/\s+/g, ' ').trim()) {
    const size = /^[\x20-\x7e]$/.test(char) ? 0.55 : 1;
    if (units + size > width) {
      if (lines.length === maxLines) {
        lines[lines.length - 1] += '…';
        break;
      }
      lines.push('');
      units = 0;
    }
    lines[lines.length - 1] += char;
    units += size;
  }
  return lines;
}

function graphSvg(graph: LogicGraph) {
  const signal = { x: 14, w: 292 };
  const judgment = { x: 366, w: 270 };
  const result = { x: 746, w: 220 };
  const height = Math.max(132, Math.max(graph.signalNodes.length, graph.judgmentNodes.length) * 86 + 22);
  const row = (index: number, total: number) => (height - (total - 1) * 86) / 2 + index * 86;
  const centers = new Map<string, { x: number; w: number; y: number }>();
  graph.signalNodes.forEach((node, index) => centers.set(node.id, { ...signal, y: row(index, graph.signalNodes.length) }));
  graph.judgmentNodes.forEach((node, index) => centers.set(node.id, { ...judgment, y: row(index, graph.judgmentNodes.length) }));
  centers.set(graph.hypothesisNode.id, { ...result, y: height / 2 });

  const lines = graph.edges.flatMap(edge => {
    const from = centers.get(edge.from), to = centers.get(edge.to);
    if (!from || !to) return [];
    const start = from.x + from.w, mid = (start + to.x) / 2;
    const dash = edge.isDashed ? ' stroke-dasharray="6 4"' : '';
    return [`<path d="M ${start} ${from.y} C ${mid} ${from.y}, ${mid} ${to.y}, ${to.x-5} ${to.y}" fill="none" stroke="#a8a29e" stroke-width="2"${dash} marker-end="url(#arrow)"/>`];
  });
  function box(id: string, labels: string[], accent = false) {
    const { x, y, w } = centers.get(id)!;
    const fill = accent ? '#a96b4d' : '#fff';
    const stroke = accent ? fill : '#d6d3d1';
    const text = labels.map((label, index) =>
      `<text x="${x + w/2}" y="${y - (labels.length-1)*10 + 5 + index*20}" text-anchor="middle" font-size="16" fill="${accent ? '#fff' : '#292524'}">${escapeXml(label)}</text>`).join('');
    return `<rect x="${x}" y="${y-36}" width="${w}" height="72" rx="8" fill="${fill}" stroke="${stroke}"/>${text}`;
  }
  const nodes = [
    ...graph.signalNodes.map(node => box(node.id, [node.code, ...wrap(node.title, 16, 2)].filter(Boolean))),
    ...graph.judgmentNodes.map(node => box(node.id, wrap(node.label, 15, 3))),
    box(graph.hypothesisNode.id, wrap(graph.hypothesisNode.label, 12, 3), true),
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${height}" font-family="${font}">
    <rect width="100%" height="100%" fill="white"/>
    <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#a8a29e"/></marker></defs>
    ${lines.join('')}${nodes.join('')}</svg>`;
}

export async function renderConceptGraph(graph: LogicGraph | null): Promise<GraphPng[]> {
  if (!graph) return [];
  const images: GraphPng[] = [];
  for (let index = 0; index < graph.signalNodes.length; index += 8) {
    const portion = visibleOpportunityGraph({ ...graph, signalNodes: graph.signalNodes.slice(index, index + 8) });
    if (!portion) continue;
    const result = await renderAsync(graphSvg(portion), {
      font: { defaultFontFamily: font, sansSerifFamily: font },
      fitTo: { mode: 'zoom', value: 2 },
    });
    images.push({ buffer: result.asPng(), width: result.width, height: result.height });
  }
  return images;
}
