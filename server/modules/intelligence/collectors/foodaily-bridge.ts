import { Logger } from '@nestjs/common';
import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';

export async function fetchFoodaily(date?: string, lookbackDays = 2, range?: { from: string; to: string }, includeFullText = false): Promise<CollectedItem[]> {
  const scanner = require(join(process.cwd(), 'tools', 'foodaily-collector.cjs')) as {
    run(options: { from?: string; to?: string; lookbackDays?: number; includeFullText?: boolean }): Promise<{ complete: boolean; items: CollectedItem[]; from: string; to: string; failures: string[] }>;
  };
  const result = await scanner.run({ ...(date ? { from: date, to: date } : range || { lookbackDays }), includeFullText });
  if (!result.complete) throw new Error('Foodaily每日食品 资讯列表检查未完成：' + result.failures.join('；'));
  Logger.log(`Foodaily每日食品 ${result.from} 至 ${result.to}：${result.items.length} 篇（资讯列表去重）`, 'Foodaily每日食品');
  return result.items;
}
