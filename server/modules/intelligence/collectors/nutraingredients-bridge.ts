import { Logger } from '@nestjs/common';
import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';

export async function fetchNutraIngredients(date?: string, lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> {
  const scanner = require(join(process.cwd(), 'tools', 'nutraingredients-collector.cjs')) as {
    run(options: { from?: string; to?: string; lookbackDays?: number }): Promise<{ complete: boolean; items: CollectedItem[]; from: string; to: string; failures: string[] }>;
  };
  const result = await scanner.run(date ? { from: date, to: date } : range || { lookbackDays });
  if (!result.complete) throw new Error('NutraIngredients 四栏目检查未完成：' + result.failures.join('；'));
  Logger.log(`NutraIngredients ${result.from} 至 ${result.to}：${result.items.length} 篇（四栏目去重）`, 'NutraIngredients');
  return result.items;
}
