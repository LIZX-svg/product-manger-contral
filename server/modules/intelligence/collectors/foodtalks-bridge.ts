import { join } from 'path';
import type { CollectedItem } from './feed.collector';
import { Logger } from '@nestjs/common';

interface FoodTalksResult {
  complete: boolean;
  date: string;
  items: CollectedItem[];
  failures: string[];
  coverage?: { pages: Record<string, number>; topicListPages: number; topicCount: number; topicDetails: number };
}

export async function fetchFoodTalks(lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> {
  // The scanner uses the public website UI and stops on 429 or incomplete coverage.
  const scanner = require(join(process.cwd(), 'tools', 'foodtalks-rpa.cjs')) as {
    run: (options: { lookbackDays?: number; from?: string; to?: string }) => Promise<FoodTalksResult>;
  };
  const result = await scanner.run(range || { lookbackDays });
  if (!result.complete) {
    throw new Error(`FoodTalks 栏目覆盖不完整：${result.failures.join('；')}`);
  }
  Logger.log(`FoodTalks 覆盖：${JSON.stringify(result.coverage ?? {})}；近 ${lookbackDays} 天 ${result.items.length} 条`, 'FoodTalks');
  return result.items;
}
