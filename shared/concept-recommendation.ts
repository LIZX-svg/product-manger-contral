/** Count distinct usable original links shown in section 6. */
export function countEvidenceLinks(items: unknown): number {
  if (!Array.isArray(items)) return 0;
  const links = new Set<string>();
  for (const item of items) {
    const url = item && typeof item === 'object' && typeof item.sourceUrl === 'string' ? item.sourceUrl.trim() : '';
    if (/^https?:\/\/[^/\s?#]+/i.test(url)) links.add(url);
  }
  return links.size;
}
export function recommendationLabel(count: number): string {
  return count >= 5 ? '很高' : count >= 3 ? '高' : count === 2 ? '中' : count === 1 ? '低' : '暂无推荐度';
}
