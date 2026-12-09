export const BENCHMARK_DIMENSIONS = ['口味', '口感', '包装', '核心卖点', '使用场景'] as const;
export type BenchmarkComparison = Partial<Record<(typeof BENCHMARK_DIMENSIONS)[number], string>>;
export interface BrandBasis {
  tier: '百年企业' | '品类头部品牌' | '其他品牌';
  reason: string;
  sourceUrl?: string;
}

