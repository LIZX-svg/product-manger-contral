import { deriveControlledTags, legacyTagProjection } from '../opportunity-items/controlled-tagging';
// Deterministic extraction. Tags describe words in the post, not verified product claims.
export function organizeSocialText(title: string, body: string, dateText = '') {
  const text = body.trim();
  const tags = legacyTagProjection(deriveControlledTags({ title, coreFacts: text }));
  const prices = [...new Set(text.match(/(?:[¥￥]\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?\s*元)/g) || [])];
  const specs = [...new Set(text.match(/\d+(?:\.\d+)?\s*(?:kg|ml|g|克|千克|毫升|升)(?:\s*[×x*]\s*\d+)?/gi) || [])];
  const named = [...text.matchAll(/(?:^|\n)\s*(?:产品|商品|品名)[：:]\s*([^\n]{2,60})/g)].map(m => m[1].trim());
  const uniqueNames = [...new Set(named)];
  const dateMatch = dateText.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  let publishDate: Date | undefined;
  if (dateMatch && !/编辑|修改/.test(dateText)) {
    const value = `${dateMatch[1]}-${dateMatch[2].padStart(2,'0')}-${dateMatch[3].padStart(2,'0')}`;
    const parsed = new Date(value+'T00:00:00Z');
    if (!isNaN(parsed.getTime()) && parsed.toISOString().slice(0,10) === value && parsed.getTime() <= Date.now()) publishDate = parsed;
  }
  const lines = ['【正文规则整理 · 未核验】',
    uniqueNames.length ? `明确标注的产品：${uniqueNames.join('；')}` : '产品名称：待人工确认',

    `价格原文：${prices.join('、') || '未披露'}`,
    `规格原文：${specs.join('、') || '未披露'}`,
    '以上是笔记文字提及，不代表已核实，价格和规格不可跨产品对应。',
    '【原文正文】', text];
  return { ...tags, ...(publishDate ? {publishDate} : {}),
    ...(uniqueNames.length === 1 ? {objectName: uniqueNames[0]} : {}),
    coreFacts: lines.join('\n'),
    unconfirmedItems: `社交笔记未核验；标签仅为正文命中。${publishDate ? '' : '发布时间未取得明确完整日期。'}${uniqueNames.length > 1 || /合集|盘点|推荐|扫货/.test(title) ? '可能包含多个产品，暂保留整篇，需确认产品与段落对应后拆分。' : ''}图片和视频内容未识别，销量、人群、场景与卫龙启示未推断。`,
  };
}
