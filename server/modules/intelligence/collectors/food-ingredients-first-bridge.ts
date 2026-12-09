import { Logger } from '@nestjs/common';
import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';

export async function fetchFoodIngredientsFirst(date?: string, lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> {
  const scanner = require(join(process.cwd(), 'tools', 'food-ingredients-first-collector.cjs')) as {
    run(options: { from?: string; to?: string; lookbackDays?: number }): Promise<{ complete: boolean; items: CollectedItem[]; from: string; to: string; failures: string[] }>;
  };
  const result = await scanner.run(date ? { from: date, to: date } : range || { lookbackDays });
  if (!result.complete) throw new Error('Food Ingredients First 新闻列表检查未完成：' + result.failures.join('；'));
  Logger.log(`Food Ingredients First ${result.from} 至 ${result.to}：${result.items.length} 篇（新闻列表去重）`, 'Food Ingredients First');
  return result.items;
}
