import { FOOD_EDITORIAL_SECTIONS, foodEditorialSection } from '@shared/food-editorial-sections';
import { SIAL_SECTORAL_ID } from './collectors/sial-sectoral-innovations.collector';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Inject, BadRequestException } from '@nestjs/common';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'fs';
import { join } from 'path';
import * as cron from 'node-cron';
import { eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import { intelligenceSources } from '../../database/schema';
import { CollectionJobsService } from './collection-jobs.service';

export const WEBSITE_SOURCE_IDS = ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', SIAL_SECTORAL_ID, ...Object.keys(FOOD_EDITORIAL_SECTIONS)];
export interface WebsiteSchedule { startTime: string; endTime: string; intervalMinutes: number; lookbackDays: number; dateFrom?: string | null; dateTo?: string | null }
export const DEFAULT_WEBSITE_SCHEDULE: WebsiteSchedule = { startTime: '01:00', endTime: '21:00', intervalMinutes: 120, lookbackDays: 2 };
function minutes(value: string): number { const [h, m] = value.split(':').map(Number); return h * 60 + m; }
export function validateWebsiteSchedule(value: unknown): WebsiteSchedule {
  const v = value as Record<string, unknown> | null;
  if (!v || typeof v.startTime !== 'string' || typeof v.endTime !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.endTime)) throw new BadRequestException('请选择有效的开始时间和结束时间');
  if (minutes(v.startTime) > minutes(v.endTime)) throw new BadRequestException('结束时间不能早于开始时间');
  if (!Number.isInteger(v.intervalMinutes) || Number(v.intervalMinutes) < 15 || Number(v.intervalMinutes) > 1440) throw new BadRequestException('采集间隔须为 15 至 1440 分钟的整数');
  const lookbackDays = v.lookbackDays === undefined ? 2 : v.lookbackDays;
  if (!Number.isInteger(lookbackDays) || Number(lookbackDays) < 1 || Number(lookbackDays) > 30) throw new BadRequestException('回查范围须为 1 至 30 天');
  const dateFrom = v.dateFrom || null, dateTo = v.dateTo || null;
  if (Boolean(dateFrom) !== Boolean(dateTo)) throw new BadRequestException('请选择完整的开始和结束日期');
  if (dateFrom && dateTo) {
    const valid = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x + 'T00:00:00Z')) && new Date(x + 'T00:00:00Z').toISOString().slice(0, 10) === x;
    if (!valid(dateFrom) || !valid(dateTo) || dateFrom > dateTo) throw new BadRequestException('请选择有效的日期范围');
    if (Date.parse(dateTo) - Date.parse(dateFrom) >= 30 * 86400000) throw new BadRequestException('日期范围最多包含 30 个自然日');
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (dateTo > today) throw new BadRequestException('结束日期不能晚于北京时间今天');
  }
  return { startTime: v.startTime, endTime: v.endTime, intervalMinutes: Number(v.intervalMinutes), lookbackDays: 2, dateFrom: dateFrom as string | null, dateTo: dateTo as string | null };

}
export function nextWebsiteRun(now: number, schedule: WebsiteSchedule = DEFAULT_WEBSITE_SCHEDULE): string {
  const china = new Date(now + 8 * 3600000);
  const start = minutes(schedule.startTime), end = minutes(schedule.endTime);
  for (let day = 0; day <= 1; day++) for (let minute = start; minute <= end; minute += schedule.intervalMinutes) {
    const time = Date.UTC(china.getUTCFullYear(), china.getUTCMonth(), china.getUTCDate() + day, 0, minute - 480);
    if (time > now) return new Date(time).toISOString();
  }
  throw new Error('无法计算下次检查时间');
}
export function isWebsiteRunDue(now: number, schedule: WebsiteSchedule): boolean {
  const china = new Date(now + 8 * 3600000); const current = china.getUTCHours() * 60 + china.getUTCMinutes();
  const start = minutes(schedule.startTime), end = minutes(schedule.endTime);
  return current >= start && current <= end && (current - start) % schedule.intervalMinutes === 0;
}
@Injectable()
export class IntelligenceSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntelligenceSchedulerService.name);
  private task: cron.ScheduledTask | null = null;
  private otherTask: cron.ScheduledTask | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pending = false;
  private schedule: WebsiteSchedule = { ...DEFAULT_WEBSITE_SCHEDULE };
  private readonly scheduleFile = join(process.cwd(), 'runtime', 'intelligence', 'website-schedule.json');
  private readonly requested = process.env.WEBSITE_COLLECTION_SCHEDULER_ENABLED !== 'false';
  constructor(private readonly jobs: CollectionJobsService, @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  onModuleInit(): void {
    try { this.schedule = validateWebsiteSchedule(JSON.parse(readFileSync(this.scheduleFile, 'utf8'))); } catch (error: any) { if (error?.code !== 'ENOENT') this.logger.warn('采集时间配置无法读取，已使用默认配置'); }
    if (!this.requested) return;
    this.task = cron.schedule('* * * * *', () => { if (isWebsiteRunDue(Date.now(), this.schedule)) { this.pending = true; void this.runWebsites(); } }, { timezone: 'Asia/Shanghai' });
    const time = process.env.INTELLIGENCE_DAILY_CHECK_TIME || '08:00';
    if (process.env.INTELLIGENCE_SCHEDULER_ENABLED !== 'false' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      const [hour, minute] = time.split(':').map(Number);
      this.otherTask = cron.schedule(`${minute} ${hour} * * *`, () => { void this.runOtherSources(); }, { timezone: 'Asia/Shanghai' });
    }
    this.logger.log(`网页定时采集已启用：北京时间 ${this.schedule.startTime} 至 ${this.schedule.endTime}，间隔 ${this.schedule.intervalMinutes} 分钟`);
  }
  private async runWebsites(): Promise<void> {
    if (!this.pending) return;
    const nowChina = new Date(Date.now() + 8 * 3600000);
    if (nowChina.getUTCHours() * 60 + nowChina.getUTCMinutes() > minutes(this.schedule.endTime)) { this.pending = false; return; }
    if (this.jobs.getActive()) {
      if (!this.retryTimer) this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.runWebsites(); }, 30000);
      return;
    }
    try {
      const rows = await this.db.select().from(intelligenceSources).where(eq(intelligenceSources.status, 'active'));
      const ids = rows.filter(source => WEBSITE_SOURCE_IDS.includes(source.sourceId ?? '') && source.accessMethod === 'html_list' && source.technicalStatus !== 'rate_limited' && !/429|限流/.test(source.lastFailureReason || '')
        && !((source.sourceId === SIAL_SECTORAL_ID || foodEditorialSection(source.sourceId)) && source.technicalStatus === 'forbidden')).map(source => source.id);
      if (this.jobs.getActive()) { if (!this.retryTimer) this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.runWebsites(); }, 30000); return; }
      this.pending = false;
      if (ids.length) this.jobs.start(ids, undefined, 'daily_increment');
      else this.logger.warn('没有可运行的网页采集来源，请检查启用和限流状态。');
    } catch (e) { this.pending = false; this.logger.error('网页定时任务启动失败：' + (e instanceof Error ? e.message : String(e))); }
  }
  private async runOtherSources(): Promise<void> {
    if (this.jobs.getActive()) { this.logger.warn('其他来源每日检查时已有任务运行，本次跳过。'); return; }
    try {
      const rows = await this.db.select().from(intelligenceSources).where(eq(intelligenceSources.status, 'active'));
      const ids = rows.filter(s => !WEBSITE_SOURCE_IDS.includes(s.sourceId ?? '') && s.accessMethod !== 'manual').map(s => s.id);
      if (ids.length) this.jobs.start(ids, undefined, 'daily_increment');
    } catch (e) { this.logger.error('其他来源每日检查启动失败：' + (e instanceof Error ? e.message : String(e))); }
  }
  updateWebsiteSchedule(input: unknown): void {
    const next = validateWebsiteSchedule(input);
    mkdirSync(join(process.cwd(), 'runtime', 'intelligence'), { recursive: true });
    const temp = this.scheduleFile + '.tmp';
    writeFileSync(temp, JSON.stringify(next), { mode: 0o600 });
    renameSync(temp, this.scheduleFile);
    this.schedule = next;
    this.pending = false;
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
  }
  getConfig(): { dailyCheckTime: string; timezone: string; nextRunAt: string | null; enabled: boolean; websiteSchedule: WebsiteSchedule } {
    const v = this.schedule;
    return { dailyCheckTime: `${v.startTime}—${v.endTime}，每 ${v.intervalMinutes} 分钟`, timezone: 'Asia/Shanghai', nextRunAt: this.task ? nextWebsiteRun(Date.now(), v) : null, enabled: Boolean(this.task), websiteSchedule: { ...v } };
  }
  onModuleDestroy(): void { this.task?.stop(); this.otherTask?.stop(); if (this.retryTimer) clearTimeout(this.retryTimer); }
}
