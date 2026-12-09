import type { ConceptCard } from '@shared/api.interface';

const SOURCE = { title: '中华人民共和国食品安全法（2025年修正，国家市场监督管理总局）', url: 'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/fgs/art/2023/art_6bff4ef87291497fa72949e1fc88efb5.html' };
let verifiedUntil = 0;
let verifiedAt = '';

export async function regulatorySourceCheckedAt(): Promise<string | null> {
  if (Date.now() < verifiedUntil) return verifiedAt;
  try {
    const response = await fetch(SOURCE.url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) return null;
    const text = await response.text();
    if (!text.includes('疾病预防') || !text.includes('保健功能')) return null;
    verifiedAt = new Date().toISOString();
    verifiedUntil = Date.now() + 6 * 60 * 60 * 1000;
    return verifiedAt;
  } catch { return null; }
}

export async function regulatoryReview(concept: ConceptCard) {
  return reviewAgainstRegulatorySource(concept, await regulatorySourceCheckedAt());
}

/** This limited screening does not replace a review of the recipe, classification and final label. */
export function reviewAgainstRegulatorySource(concept: ConceptCard, checkedAt: string | null) {
  const sourceAvailable = Boolean(checkedAt);
  const fields = [
    ['概念名称', concept.name], ['一句话描述', concept.oneLiner],
    ['核心利益点', concept.dimProductSolution?.coreBenefit], ['营养目标', concept.dimProductSolution?.nutritionTarget],
  ] as const;
  const findings: Array<{ field: string; quote: string; reason: string }> = [];
  if (sourceAvailable) for (const [field, value] of fields) {
    if (!value) continue;
    const patterns = [
      { re: /治疗|治愈|预防癌症|预防疾病|预防感染/g, reason: '拟用语涉及疾病预防或治疗。《食品安全法》第七十一条、第七十三条规定食品标签、说明书和广告不得涉及疾病预防、治疗功能；如用于产品名称、标签或宣传，应删除并核对具体表述。' },
      { re: /抗炎|消炎|降血糖|降血压|改善睡眠|提高免疫力|减肥/g, reason: '拟用语可能涉及疾病防治或保健功能。普通食品不得宣称保健功能；应结合产品类别、资质及最终标签与宣传语逐项复核。' },
    ];
    for (const {re, reason} of patterns) for (const match of value.matchAll(re)) {
      const before = value.slice(Math.max(0, (match.index ?? 0) - 5), match.index);
      if (/(不宣称|不具备|不具有|不能|不可|不得|无|非)$/.test(before)) continue;
      if (!findings.some(item => item.field === field && item.quote === match[0])) findings.push({field, quote: match[0], reason});
    }
  }
  return {
    status: sourceAvailable && findings.length ? 'issues_found' : 'pending',
    summary: !sourceAvailable ? '官方法规暂时无法访问，无法完成初步核验，请稍后重试。' : findings.length ? '发现拟用描述存在合规风险，需整改或进一步确认。' : '未发现本次规则覆盖的明显宣传风险；资料不足，暂不能判定整体合规。',
    findings, sources: sourceAvailable ? [SOURCE] : [], checkedAt,
    limitations: '本次检查仅覆盖概念名称、描述、核心利益点和营养目标中的部分宣称，未核验完整配方、原料使用量、产品类别、营养数据及最终标签；上市前须由法规专业人员复核。',
  };
}
