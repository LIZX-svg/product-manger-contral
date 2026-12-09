import { BadRequestException, ConflictException, Injectable, OnModuleInit, OnModuleDestroy, Inject } from '@nestjs/common';
import { chromium, BrowserContext, Page } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { organizeSocialText } from './social-organizer';
import { intelligenceSources, opportunityItems } from '../../database/schema';
import { eq } from 'drizzle-orm';
import { OpportunityItemsService } from '../opportunity-items/opportunity-items.service';
import { UpsertOpportunityItemDto } from '../opportunity-items/dto/upsert-opportunity-item.dto';

export const PLATFORMS = {
  xiaohongshu: { name: '小红书', home: 'https://www.xiaohongshu.com/', search: (q: string) => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(q)}&source=web_search_result_notes` },
  douyin: { name: '抖音', home: 'https://www.douyin.com/', search: (q: string) => `https://www.douyin.com/search/${encodeURIComponent(q)}?type=video` },
  weibo: { name: '微博', home: 'https://weibo.com/', search: (q: string) => `https://s.weibo.com/weibo?q=${encodeURIComponent(q)}` },
};
export type Platform = keyof typeof PLATFORMS;
const KEYWORDS = ['零食新品', '山姆新品零食', '盒马新品零食', '沃尔玛新品零食', '开市客新品零食'];
type Config = { mode?: 'accounts' | 'keywords'; profiles?: string[]; keywords: string[]; time: string; enabled: boolean; validated: boolean; lastScheduledDay?: string; message: string; lastSuccessAt?: string };
type Job = { mode?: 'accounts' | 'keywords'; profiles?: string[]; skipped?: number; profilesDone?: number; id: string; platform: Platform; trigger: string; status: string; startedAt: string; finishedAt?: string; created: number; existing: number; fetched: number; message: string; keywordsDone: number; keywords: string[]; detailed?: number; detailFailed?: number };
type Store = { version: number; platforms: Record<Platform, Config>; jobs: Job[] };
type Item = { title: string; text: string; url: string };

class PlatformRestriction extends Error {}

function checkPlatformRestriction(text: string, address: string, stage: string) {
  const url = new URL(address);
  const errorCode = url.searchParams.get('error_code') ?? url.searchParams.get('errorCode');
  const codeShown = errorCode === '300012' || /\b300012\b/.test(text);
  const ipRisk = /IP at risk/i.test(text) || /IP at risk/i.test(url.searchParams.get('error_msg') ?? '');
  if (!codeShown && !ipRisk && !/安全限制|300012/.test(text)) return;
  const observed = [codeShown && '300012', ipRisk && 'IP at risk'].filter(Boolean).join(' / ');
  const reason = ipRisk ? '平台提示当前网络受限' : '平台显示安全限制';
  throw new PlatformRestriction(`${stage}：${reason}${observed ? '（' + observed + '）' : ''}。请按平台页面提示处理，恢复后再试采。`);
}

export function canonicalSocialUrl(platform: Platform, input: string): string | null {
  try {
    const u = new URL(input); if (u.protocol !== 'https:') return null;
    const host = u.hostname;
    if (platform === 'xiaohongshu' && (host === 'www.xiaohongshu.com' || host === 'xiaohongshu.com')) {
      const match = u.pathname.match(/^\/(?:explore|search_result|user\/profile\/[a-f0-9]{24})\/([a-f0-9]{24})\/?$/i);
      return match ? `https://www.xiaohongshu.com/explore/${match[1]}` : null;
    }
    if (platform === 'douyin' && host === 'www.douyin.com') {
      const match = u.pathname.match(/^\/video\/(\d+)\/?$/); return match ? `https://www.douyin.com/video/${match[1]}` : null;
    }
    if (platform === 'weibo' && (host === 'weibo.com' || host === 'www.weibo.com')) {
      const match = u.pathname.match(/^\/(?:\d+|status)\/([a-zA-Z0-9]+)\/?$/); return match ? `https://weibo.com${u.pathname}` : null;
    }
  } catch {}
  return null;
}

export function parseProfile(input: string, platform: Platform = 'xiaohongshu') {
  try {
    const u = new URL(input.trim().replace(/\\&/g, '&'));
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
    let id: string | undefined;
    if (platform === 'xiaohongshu' && ['www.xiaohongshu.com','xiaohongshu.com'].includes(u.hostname)) id=u.pathname.match(/^\/user\/profile\/([a-f0-9]{24})\/?$/i)?.[1]?.toLowerCase();
    if (platform === 'douyin' && u.hostname==='www.douyin.com') id=u.pathname.match(/^\/user\/([A-Za-z0-9_-]{8,200})\/?$/)?.[1];
    if (platform === 'weibo' && ['weibo.com','www.weibo.com'].includes(u.hostname)) id=u.pathname.match(/^\/(?:u\/)?(\d{5,20})\/?$/)?.[1] || u.pathname.match(/^\/n\/([^/]+)\/?$/)?.[1];
    if (!id) return null;
    const canonical = platform==='xiaohongshu' ? 'https://www.xiaohongshu.com/user/profile/'+id : platform==='douyin' ? 'https://www.douyin.com/user/'+id : /^\d+$/.test(id) ? 'https://weibo.com/u/'+id : 'https://weibo.com/n/'+id;
    return {id,url:u.href,canonical};
  } catch { return null; }
}
export function selectedTargets(config: Config) {
  const mode=config.mode || (config.profiles?.length ? 'accounts' : 'keywords');
  return {mode, targets: mode==='accounts' ? [...(config.profiles || [])] : [...config.keywords]};
}
export function relevantSnack(text: string) {
  // Food/snack vocabulary, not the generic word “new” (which also matches cosmetics).
  return /零食|薯片|饼干|巧克力|糖果|软糖|果冻|辣条|豆干|肉干|坚果|麻薯|蛋糕|面包|甜品|甜点|糕点|蛋挞|威化|海苔|爆米花|冰淇淋|雪糕|蛋白棒|果脯|果干|肉脯|香肠|烘焙|烘培|曲奇|米饼|锅巴|小吃|饮料|酸奶|牛奶|新品.{0,12}(食品|美食|试吃)|(?:食品|美食).{0,12}新品/i.test(text);
}

@Injectable()
export class SocialCollectionService implements OnModuleInit, OnModuleDestroy {
  private dir = join(process.cwd(), 'runtime', 'social');
  private file = join(this.dir, 'state.json');
  private state!: Store;
  private contexts = new Map<Platform, BrowserContext>();
  private busy = new Set<Platform>();
  private timer?: ReturnType<typeof setInterval>;
  private ticking = false;
  constructor(@Inject(DRIZZLE_DATABASE) private db: PostgresJsDatabase, private items: OpportunityItemsService) {}
  onModuleInit() {
    mkdirSync(this.dir, { recursive: true });
    if (existsSync(this.file)) this.state = JSON.parse(readFileSync(this.file, 'utf8'));
    else this.state = { version: 1, platforms: Object.fromEntries(Object.keys(PLATFORMS).map(p => [p, { keywords: KEYWORDS, time: '08:00', enabled: false, validated: false, message: '请扫码登录，再执行首次采集验证。' }])) as Record<Platform, Config>, jobs: [] };
    for (const c of Object.values(this.state.platforms)) c.mode ??= c.profiles?.length ? 'accounts' : 'keywords';
    for (const j of this.state.jobs) if (j.status === 'running') { j.status = 'interrupted'; j.message = '服务重启，上一任务中断；已保存内容保留，下次采集会去重。'; j.finishedAt = new Date().toISOString(); }
    this.save();
    this.timer = setInterval(() => { void this.tick(); }, 30000);
  }
  async onModuleDestroy() { if (this.timer) clearInterval(this.timer); for (const c of this.contexts.values()) await c.close().catch(() => {}); }
  private save() { const tmp = this.file + '.tmp'; writeFileSync(tmp, JSON.stringify(this.state, null, 2), { mode: 0o600 }); renameSync(tmp, this.file); }
  private platform(key: string): Platform { if (!Object.hasOwn(PLATFORMS, key)) throw new BadRequestException('不支持的平台'); return key as Platform; }
  snapshot() { return { platforms: Object.entries(this.state.platforms).map(([id, c]) => ({ id, name: PLATFORMS[id as Platform].name, ...c, loginWindowOpen: this.contexts.has(id as Platform), busy: this.busy.has(id as Platform) })), jobs: this.state.jobs.slice(0, 30), timezone: 'Asia/Shanghai', usesAI: false }; }
  async configure(key: string, body: { mode?: 'accounts' | 'keywords'; keywords?: string[]; profiles?: string[]; time?: string; enabled?: boolean }) {
    const p=this.platform(key), previous=this.state.platforms[p], c={...previous};
    if(this.busy.has(p)) throw new ConflictException('采集中，请结束后再修改配置');
    if(body.mode !== undefined) {if(!['accounts','keywords'].includes(body.mode)) throw new BadRequestException('请选择账号链接或关键词'); c.mode=body.mode;}
    if(body.profiles !== undefined) {
      if(!Array.isArray(body.profiles) || body.profiles.length>20 || body.profiles.some(x=>typeof x!=='string'||x.length>2000||!parseProfile(x,p))) throw new BadRequestException('请输入本平台的完整账号主页链接，最多20个；不支持分享短链接');
      c.profiles=[...new Map(body.profiles.map(url=>{const profile=parseProfile(url,p)!;return [profile.id,profile.url];})).values()];
    }
    if(body.keywords !== undefined) {
      if(!Array.isArray(body.keywords)||body.keywords.length>20||body.keywords.some(k=>typeof k!=='string'||!k.trim()||k.length>80)) throw new BadRequestException('关键词最多20个，每个1–80字');
      c.keywords=[...new Set(body.keywords.map(k=>k.trim()))];
    }
    if(!selectedTargets(c).targets.length) throw new BadRequestException('请填写所选方式的账号链接或关键词');
    if(JSON.stringify(selectedTargets(c))!==JSON.stringify(selectedTargets(previous))) {c.validated=false; c.message='采集方式已保存，请登录并试采集验证；验证通过后按每日计划执行。';}
    if(body.time !== undefined) {if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) throw new BadRequestException('时间格式应为 HH:mm');c.time=body.time;}
    if(body.enabled !== undefined) {if(typeof body.enabled!=='boolean') throw new BadRequestException('每日开关必须为布尔值');c.enabled=body.enabled;}
    await this.db.update(intelligenceSources).set({status:c.enabled?'active':'paused',updatedAt:new Date()}).where(eq(intelligenceSources.sourceId,'social-'+p));
    this.state.platforms[p]=c;this.save();return this.snapshot();
  }
  private async browser(p: Platform, visible: boolean) {
    const paths = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'];
    const candidates = [process.env.SOCIAL_BROWSER_EXECUTABLE, ...paths, chromium.executablePath(), '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'].filter((path): path is string => Boolean(path));
    const executablePath = candidates.find(existsSync); if (!executablePath) throw new BadRequestException('未找到采集浏览器，请安装 Chromium 或设置 SOCIAL_BROWSER_EXECUTABLE');
    return chromium.launchPersistentContext(join(this.dir, 'profiles', p), { executablePath, headless: !visible || process.env.SOCIAL_HEADLESS_LOGIN === 'true', viewport: { width: 1280, height: 900 }, timeout: 30000, args: ['--no-first-run'] });
  }
  async login(key: string) {
    const p = this.platform(key); if (this.busy.has(p)) throw new ConflictException('该平台正在采集，请稍后登录');
    if (this.contexts.has(p)) { const c = this.contexts.get(p)!; await c.pages()[0]?.bringToFront(); return { message: '请在已打开的专用窗口完成扫码。' }; }
    this.busy.add(p);
    try {
      const c = await this.browser(p, true); this.contexts.set(p, c); c.on('close', () => { this.contexts.delete(p); });
      const page = c.pages()[0] || await c.newPage(); await page.goto((selectedTargets(this.state.platforms[p]).mode==='accounts' ? this.state.platforms[p].profiles![0] : PLATFORMS[p].search(this.state.platforms[p].keywords[0])), { waitUntil: 'domcontentloaded', timeout: 30000 });
      const loginText=await page.locator('body').innerText({timeout:10000});
      try {
        checkPlatformRestriction(loginText, page.url(), '登录页');
      } catch (error) {
        if (!(error instanceof PlatformRestriction)) throw error;
        this.state.platforms[p].validated = false;
        this.state.platforms[p].message = error.message;
        this.save();
        await c.close();
        throw new BadRequestException(error.message);
      }
      if(process.platform !== 'win32') { const loginButton=page.getByText('登录',{exact:true}).first(); if(await loginButton.isVisible().catch(()=>false)) await loginButton.click({timeout:5000}).catch(()=>{}); }
      this.state.platforms[p].message = '登录窗口已打开。请扫码并确认，再点击“完成登录并试采集”；窗口打开不代表已登录。'; this.save();
      return { message: this.state.platforms[p].message };
    } catch(e) { if(e instanceof BadRequestException) throw e; throw new BadRequestException('登录页面未能打开，请检查网络后重试。'); } finally { this.busy.delete(p); }
  }
  async loginScreenshot(key: string) {
    const p=this.platform(key), context=this.contexts.get(p);
    if(!context) throw new BadRequestException('请先打开扫码登录窗口');
    const page=context.pages()[0]; if(!page) throw new BadRequestException('登录窗口已关闭');
    return page.screenshot({type:'png',timeout:10000});
  }
  async finish(key: string) { const p = this.platform(key); if (this.busy.has(p)) throw new ConflictException('正在处理，请稍后'); const c = this.contexts.get(p); if (c) { await c.close(); this.contexts.delete(p); } return this.start(p, 'manual'); }
  async disconnect(key: string) {
    const p = this.platform(key); if (this.busy.has(p)) throw new ConflictException('请等待采集完成');
    this.busy.add(p); try { const c = this.contexts.get(p) || await this.browser(p, false); try { await c.clearCookies(); for (const page of c.pages()) { if (page.url().startsWith(PLATFORMS[p].home)) await page.evaluate('localStorage.clear();sessionStorage.clear()').catch(() => {}); } } finally { await c.close(); this.contexts.delete(p); }
      this.state.platforms[p].enabled = false; this.state.platforms[p].validated = false; this.state.platforms[p].message = '已暂停并清除登录 Cookie。'; this.save(); return this.snapshot();
    } finally { this.busy.delete(p); }
  }
  start(key: string, trigger = 'manual') {
    const p = this.platform(key);
    if (this.busy.size) throw new ConflictException('已有登录或采集操作进行中，请稍后重试');
    if (this.contexts.has(p)) throw new ConflictException('请先点击“完成登录并试采集”关闭登录窗口');
    const selection=selectedTargets(this.state.platforms[p]);
    if(!selection.targets.length) throw new BadRequestException('请先保存账号链接或关键词');
    const job: Job = { id: randomUUID(), platform: p, trigger, status: 'running', startedAt: new Date().toISOString(), created: 0, existing: 0, fetched: 0, keywordsDone: 0, keywords: [...this.state.platforms[p].keywords], mode:selection.mode, profiles:selection.mode==='accounts' ? selection.targets : undefined, message: selection.mode==='accounts' ? '正在打开博主主页' : '正在打开关键词搜索页' };
    this.busy.add(p); this.state.jobs.unshift(job); this.state.jobs = this.state.jobs.slice(0, 100); this.save();
    void this.execute(job); return job;
  }
  private async tick() {
    if (this.ticking || this.busy.size) return; this.ticking = true;
    try {
      const local = new Date(Date.now() + 8 * 3600000).toISOString(), day = local.slice(0, 10), time = local.slice(11, 16);
      for (const p of Object.keys(PLATFORMS) as Platform[]) {
        const c = this.state.platforms[p]; if (!c.enabled || !c.validated || c.lastScheduledDay === day || time < c.time || this.contexts.has(p)) continue;
        const rows = await this.db.select().from(intelligenceSources).where(eq(intelligenceSources.sourceId, 'social-' + p));
        if (rows[0]?.status !== 'active') continue;
        this.start(p, 'scheduled'); c.lastScheduledDay = day; this.save(); break;
      }
    } catch { /* Persisted jobs retain individual errors; retry scheduler next tick. */ } finally { this.ticking = false; }
  }
  private async extract(page: Page, p: Platform, accountMode = false): Promise<Item[]> {
    // Read visible cards only. No private APIs, anti-bot bypass, inferred counts or model calls.
    const raw: Item[] = await page.evaluate(`(() => {
      const platform=${JSON.stringify(p)}, accountMode=${JSON.stringify(accountMode)};
      const selector=platform==='xiaohongshu'?'a[href*="/explore/"],a[href*="/search_result/"],a[href*="/user/profile/"]':platform==='douyin'?'a[href*="/video/"]':accountMode?'article a[href]':'.card-wrap a[href]';
      return Array.from(document.querySelectorAll(selector)).filter(a=>a.getClientRects().length).map(a=>{
        const card=platform==='xiaohongshu'?a.closest('section')||a.parentElement:platform==='weibo'?(accountMode?a.closest('article'):a.closest('.card-wrap')):a.closest('li')||a.parentElement;
        const content=platform==='weibo'?(card?.querySelector('[node-type="feed_list_content"]')?.innerText || card?.querySelector('[class*="detail_wbtext"]')?.innerText):platform==='xiaohongshu'?card?.querySelector('.title')?.innerText:a.innerText||a.getAttribute('title');
        const text=(content||a.innerText||'').trim();
        return {title:text.split('\\n')[0].slice(0,500),text:text.slice(0,1500),url:a.href};
      }).filter(x=>x.title.length>=4);
    })()`);
    if (!Array.isArray(raw)) throw new Error('页面提取结果格式异常，请重试；若持续发生，需要检查采集规则');
    const unique = new Map<string, Item>();
    for (const r of raw) { if (!r || typeof r.url !== 'string' || typeof r.title !== 'string' || typeof r.text !== 'string') continue; const canonical = canonicalSocialUrl(p, r.url); if (canonical && !unique.has(canonical)) unique.set(canonical, { ...r, url: p === 'xiaohongshu' ? r.url : canonical }); }
    return [...unique.values()].slice(0, 20);
  }
  private async detail(page: Page, item: Item): Promise<{text:string;dateText:string} | null> {
    await page.goto(item.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForTimeout(2000);
    const body = await page.locator('body').innerText({timeout:10000});
    checkPlatformRestriction(body, page.url(), '笔记详情页');
    if (/安全验证|访问频繁|异常访问|拖动滑块|完成验证|验证你是真人/.test(body)) throw new Error('需要人工验证，已停止详情采集');
    if (/登录后查看|登录后继续/.test(body)) throw new Error('需要登录，已停止详情采集');
    if (canonicalSocialUrl('xiaohongshu', page.url()) !== canonicalSocialUrl('xiaohongshu', item.url)) return null;
    return page.evaluate(`(() => {
      const visible = selector => Array.from(document.querySelectorAll(selector)).find(e => e.getClientRects().length);
      const description = visible('#detail-desc') || visible('.note-content .desc');
      const text = description?.innerText?.trim() || '';
      const date = visible('.note-content .date') || visible('.bottom-container .date');
      return text.length >= 20 ? {text:text.slice(0,20000),dateText:date?.innerText || ''} : null;
    })()`);
  }
  private async execute(job: Job) {
    const p = job.platform, config = this.state.platforms[p], keywords = [...job.keywords]; let browser: BrowserContext | undefined;
    let insertedOrSeen = 0; job.skipped=0; job.profilesDone=0; const seen = new Set<string>(); job.detailed = 0; job.detailFailed = 0;
    try {
      browser = await this.browser(p, false); const page = browser.pages()[0] || await browser.newPage();
      page.setDefaultTimeout(15000);
      const detailPage = p === 'xiaohongshu' ? await browser.newPage() : undefined;
      const targets = job.profiles?.length ? job.profiles : keywords;
      for (const keyword of targets) {
        const profile = job.profiles?.length ? parseProfile(keyword,p)! : null;
        job.message = '正在读取：' + (profile ? '博主 '+profile.id : keyword); this.save();
        await page.goto(profile ? profile.url : PLATFORMS[p].search(keyword), { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(3500);
        const text: string = await page.locator('body').innerText({ timeout: 10000 });
        checkPlatformRestriction(text, page.url(), profile ? '博主主页' : '搜索页');
        if (/安全验证|访问频繁|异常访问|拖动滑块|完成验证|验证你是真人/.test(text)) throw new Error('需要人工验证，请打开登录窗口处理后重试');
        if (/登录后查看搜索结果|登录后即可搜索|登录后查看更多搜索|passport\.weibo|login\.sina/.test(text + page.url())) throw new Error('需要登录，请打开专用窗口扫码后重试');
        if (profile ? parseProfile(page.url(),p)?.canonical !== profile.canonical : ((p==='xiaohongshu'&&!page.url().includes('/search_result')) || (p==='douyin'&&!page.url().includes('/search/')) || (p==='weibo'&&!page.url().startsWith('https://s.weibo.com/weibo')))) throw new Error('未进入所选账号或搜索页面，需要登录或重新验证');
        let authorName = '';
        if(profile && p==='xiaohongshu') authorName = await page.evaluate(`(() => document.querySelector('.user-name')?.textContent?.trim() || '')()`);
        const items = await this.extract(page, p, Boolean(profile));
        if (!items.length) throw new Error('没有提取到可验证的内容：可能未登录、页面规则变化或确无结果；本次不计为成功，请打开登录窗口检查');
        for (const item of items) {
          const canonical = canonicalSocialUrl(p, item.url)!;
          if (seen.has(canonical)) continue; seen.add(canonical);
          const fingerprint = 'social:' + p + ':' + canonical.split('/').pop();
          let detailText = item.text;
          let organized: ReturnType<typeof organizeSocialText> | undefined;
          if (detailPage) {
            job.message = `正在整理正文：${item.title.slice(0,50)}（已整理 ${job.detailed} 条）`; this.save();
            try {
              const detail = await this.detail(detailPage, item);
              if (detail?.text) { detailText=detail.text; organized = organizeSocialText(item.title, detail.text, detail.dateText); job.detailed!++; }
              else job.detailFailed!++;
            } catch (e) {
              if (e instanceof PlatformRestriction || (e instanceof Error && /需要人工验证|需要登录/.test(e.message))) throw e;
              job.detailFailed!++;
            }
            await page.waitForTimeout(1500);
          }
          if(p!=='xiaohongshu' && item.text.trim().length>=4) { organized=organizeSocialText(item.title,item.text); job.detailed!++; organized.unconfirmedItems+='仅整理页面可见文字，可能为截断摘要，非完整文章或视频内容。'; }
          if (profile && (!organized || !relevantSnack(item.title+' '+detailText))) { job.skipped!++; this.save(); continue; }
          // Never replace an existing richer record with search-only data on a detail failure.
          const [existing] = await this.db.select().from(opportunityItems).where(eq(opportunityItems.eventFingerprint, fingerprint)).limit(1);
          if (existing && !organized) { job.existing++; job.fetched++; insertedOrSeen++; this.save(); continue; }

          const dto = new UpsertOpportunityItemDto(); Object.assign(dto, { title: item.title, objectName: item.title.slice(0,255), coreFacts: item.text, contentType: 'product_concept', sourceName: PLATFORMS[p].name, sourceUrl: item.url, canonicalUrl: canonical, eventFingerprint: fingerprint, sourceNature: 'social_signal', verificationStatus: 'unverified', isLead: true, region: '中国', publishDate: null, unconfirmedItems: '社交平台搜索结果线索；仅保存可见文字，作者、发布时间、互动指标及事实尚未核验。', weilongImplication: '', categoryTags: [], changeSummary: '社交平台可见搜索内容（无 AI）' });
          if (organized) {
            Object.assign(dto, organized, {changeSummary:PLATFORMS[p].name+'可见文字及词典规则整理（无 AI，未核验）'});
            // Keep previous dates and non-empty tags when this reading has no evidence for them.
            if (!organized.publishDate) delete dto.publishDate;
            if (existing) {
              for (const field of ['categoryTags','flavorTags','ingredientTags','channelTags'] as const) {
                if (!(dto[field]?.length)) delete dto[field];
              }
              delete dto.weilongImplication;
              delete dto.verificationStatus;
              delete dto.isLead;
            }
          }
          if(profile) {
            dto.sourceName=PLATFORMS[p].name+' · '+(authorName || profile.id);
            dto.unconfirmedItems=(dto.unconfirmedItems || '')+'\n采集博主：'+(authorName || '昵称未取得')+'\n博主主页：'+profile.canonical+'\n筛选依据：标题或正文命中零食、食品词典；需人工复核。';
          }
          const result = await this.items.upsertByFingerprint(dto); job.fetched++; if (result.action === 'created') job.created++; else job.existing++; insertedOrSeen++;
        }
        if(profile) job.profilesDone!++; else job.keywordsDone++; this.save(); await page.waitForTimeout(2500);
      }
      job.status = 'completed'; job.message = `已检查 ${job.profiles?.length ? job.profilesDone+' 个博主' : job.keywordsDone+' 个关键词'}；新增 ${job.created} 条，已有 ${job.existing} 条；文字读取 ${job.detailed} 条，详情未取得 ${job.detailFailed} 条。跳过不相关或缺少正文 ${job.skipped} 条。每个账号或关键词仅检查页面前20条（可能含置顶），不代表全量。`;
      config.validated = true; config.lastSuccessAt = new Date().toISOString(); config.lastScheduledDay = new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    } catch (e) { job.status = insertedOrSeen ? 'partial' : 'needs_attention'; job.message = e instanceof Error ? e.message.replace(/https?:\/\/[^\s]+/g, '[页面链接]').slice(0,500) : '采集失败，请检查登录和网络'; config.validated = false; }
    finally { if (browser) await browser.close().catch(() => {}); job.finishedAt = new Date().toISOString(); config.message = job.message; this.busy.delete(p); this.save(); }
  }
}
