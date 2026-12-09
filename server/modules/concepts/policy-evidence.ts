export interface PolicyEvidence {
  title?: string | null; coreFacts?: string | null; sourceUrl?: string | null; controlledTagging?: unknown;
  supportsClaim?: string | null; supportsJudgment?: string | null; summary?: string | null;
}
// Jurisdiction is about the rule itself, not the media source's location.
export function allowsPolicyEvidence(item: PolicyEvidence): boolean {
  const title = item.title || '';
  const claim = [item.supportsClaim, item.supportsJudgment, item.summary].filter(Boolean).join(' ');
  const body = item.coreFacts || '';
  const tags = item.controlledTagging as { primaryMaterialType?: string; groups?: Record<string, string[]>; markets?: Array<{role?: string; region?: string; country?: string}> } | null;
  const policy = /(?:法规|监管|政策|法案|条例|食品安全标准|食品标准|国家标准|法律|立法|合规|食品禁令|食品限量|regulat(?:ion|ory)|legislation|\blaws?\b|\bFDA\b|\bEFSA\b|\bFSMA\b|\bGRAS\b|food safety act|compliance)/i;
  const subjectIsPolicy = policy.test(title) || policy.test(claim) || tags?.primaryMaterialType === '法规动态';
  if (!subjectIsPolicy) return true;
  const focus = `${title} ${claim}`;
  const foreign = /美国|欧盟|欧洲|英国|日本|韩国|澳大利亚|澳洲|新西兰|加拿大|印度|新加坡|海外|境外|\bUS\b|\bUSA\b|United States|European Union|\bEU\b|\bFDA\b|\bEFSA\b|\bFSMA\b|\bGRAS\b|\bUSDA\b|\bUK\b|Japan|Korea|Australia|Canada|Singapore/i;
  if (foreign.test(focus)) return false;
  const jurisdiction = (tags?.markets || []).filter(m => m.role === '法规适用地区');
  if (jurisdiction.length) return jurisdiction.every(m => m.region === '中国' && !/香港|澳门|台湾|Hong Kong|Macau|Taiwan/i.test(m.country || ''));
  if (/香港|澳门|台湾|Hong Kong|Macau|Taiwan/i.test(focus)) return false;
  if (/(中国|国内|大陆|中华人民共和国|国家市场监督管理总局|国家卫生健康委员会|国家卫健委|国家食品安全风险评估中心|食品安全国家标准|\bGB\s*(?:\d|[\/ＴT]))/i.test(focus)) return true;
  try { const h=new URL(item.sourceUrl || '').hostname.toLowerCase(); if ((h==='gov.cn'||h.endsWith('.gov.cn')) && !foreign.test(`${focus} ${body.slice(0,1200)}`)) return true; } catch { /* no authoritative URL */ }
  return false;
}
