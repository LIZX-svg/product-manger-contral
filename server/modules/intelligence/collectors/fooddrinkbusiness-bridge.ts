import { join } from 'node:path';
import type { CollectedItem } from './feed.collector';
export async function fetchFoodDrinkBusiness(lookbackDays = 2, range?: { from: string; to: string }): Promise<CollectedItem[]> { const scanner = require(join(process.cwd(), 'tools', 'fooddrinkbusiness-collector.cjs')) as { run(options: { lookbackDays?: number; from?: string; to?: string }): Promise<{items: CollectedItem[]}> }; return (await scanner.run(range || { lookbackDays })).items; }
