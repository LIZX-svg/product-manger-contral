import { Logger } from '@nestjs/common';
import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';

export async function fetchSnackAndBakery(date?: string, lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> {
  const scanner = require(join(process.cwd(), 'tools', 'snackandbakery-collector.cjs')) as {
    run(options: { from?: string; to?: string; lookbackDays?: number }): Promise<{ complete: boolean; items: CollectedItem[]; from: string; to: string; failures: string[] }>;
  };
  const result = await scanner.run(date ? { from: date, to: date } : range || { lookbackDays });
  if (!result.complete) throw new Error('Snack Food & Wholesale Bakery 6000 栏目检查未完成：' + result.failures.join('；'));
  Logger.log(`Snack Food & Wholesale Bakery ${result.from} 至 ${result.to}：${result.items.length} 篇（6000 栏目去重）`, 'Snack Food & Wholesale Bakery');
  return result.items;
}
