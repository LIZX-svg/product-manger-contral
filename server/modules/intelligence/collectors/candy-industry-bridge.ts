import { Logger } from '@nestjs/common';
import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';

export async function fetchCandyIndustry(date?: string, lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> {
  const scanner = require(join(process.cwd(), 'tools', 'candy-industry-rpa.cjs')) as {
    run(options: { date?: string; from?: string; to?: string; lookbackDays?: number }): Promise<{ complete: boolean; date: string; items: CollectedItem[]; coverage: unknown; failures: string[] }>;
  };
  const result = await scanner.run(date ? { date } : range || { lookbackDays });
  if (!result.complete) throw new Error('Candy Industry 栏目检查未完成：' + result.failures.join('；'));
  Logger.log(`Candy Industry ${result.date}：${result.items.length} 篇；覆盖：${JSON.stringify(result.coverage)}`, 'CandyIndustry');
  return result.items;
}
