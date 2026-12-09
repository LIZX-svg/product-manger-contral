const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
// Experimental, read-only FoodTalks scanner. It never writes the workbench database.
// Do not use a personal browser profile, cookies, stealth settings or network retries.
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const { URL } = require('node:url');
const base = 'https://www.foodtalks.cn';
const groups = [
  ['全部','/news'], ['食品新闻','/news/foodnews'], ['独家专栏','/news/exclusives'],
  ['品类动态','/news/category'], ['行业观点','/news/views']
];
function dayAt(ms) {
  return new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date(ms));
}
function parseDay(raw, now = Date.now()) {
  const s = String(raw || '').trim(); const today = dayAt(now);
  if (/^(刚刚|刚才)$/.test(s)) return today;
  if (/^今天/.test(s)) return today;
  if (/^昨天/.test(s)) return dayAt(now - 86400000);
  const absolute = s.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (absolute) {
    const y=+absolute[1],m=+absolute[2],d=+absolute[3];
    const date=new Date(Date.UTC(y,m-1,d));
    if(date.getUTCFullYear()!==y || date.getUTCMonth()!==m-1 || date.getUTCDate()!==d) throw Error('无效日期：'+s);
    return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }
  const rel=s.match(/^(\d+)\s*(分钟|小时)前$/);
  if (rel) {
    const unit=rel[2]==='小时'?3600000:60000; const n=Number(rel[1]);
    const newest=dayAt(now-n*unit),oldest=dayAt(now-(n+1)*unit);
    if(newest!==oldest) throw Error('相对时间跨越日期边界，须查看准确发布日期：'+s);
    return newest;
  }
  throw Error('无法识别发布日期：'+s);
}
async function scan(page, category, pathname, today, from, to, results, coverage) {
  for(let n=1;n<=50;n++) {
    let throttled=false;
    const onResponse=r=>{ if (r.status()===429) throttled=true; };
    page.on('response',onResponse);
    try {
      const u=new URL(pathname,base); if(n>1)u.searchParams.set('page',String(n));
      const res=await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:30000});
      if(res?.status()===429)throw Error('网站返回 HTTP 429，请按限流提示稍后再试');
      try { await page.locator('.info-list li.news').first().waitFor({state:'visible',timeout:20000}); }
      catch(e) { if(throttled)throw Error('网站返回 HTTP 429，请按限流提示稍后再试'); throw e; }
      if(throttled)throw Error('网站返回 HTTP 429，请按限流提示稍后再试');
      const rows=await page.locator('.info-list li.news').evaluateAll(els=>els.map(el=>({
        title:el.querySelector('.title-link')?.textContent?.trim()||'',
        link:el.querySelector('.title-link')?.href||'',
        summary:el.querySelector('.summary')?.textContent?.trim()||'',
        time:el.querySelector('.time')?.textContent?.trim()||''
      })));
      if(!rows.length)throw Error(category+'第'+n+'页无可验证列表');
      coverage.pages[category]=(coverage.pages[category]||0)+1;
      let hasRecent=false;
      for(const r of rows){
        const u=new URL(r.link); if(u.hostname!=='www.foodtalks.cn'||!/^\/news\/\d+$/.test(u.pathname)||!r.title)throw Error('文章链接或标题异常');
        const day=parseDay(r.time); if(day>today)throw Error('文章日期晚于当前日期');
        if(day>=from)hasRecent=true;
        if(day>=from && day<=to){ let prev=results.get(u.pathname); if(!prev){prev={title:r.title,link:u.href,summary:r.summary,publishDate:day,sourceName:'FoodTalks',rawFingerprint:u.href,categories:[]};results.set(u.pathname,prev)}; if(!prev.categories.includes(category))prev.categories.push(category)}
      }
      if(!hasRecent) return;
      const next=page.locator('.info-list .el-pagination .btn-next');
      if(await next.count()===0) throw Error(category+'分页控件不可用');
      if(await next.isDisabled()) return;
      await new Promise(resolve=>setTimeout(resolve,3000));
    } catch(e) { if(throttled)throw Error('网站返回 HTTP 429，请按限流提示稍后再试');throw e }
    finally {page.off('response',onResponse)}
  }
  throw Error(category+'超过 50 页，停止以避免声称已完整采集');
}
async function scanTopics(page, today, from, to, results, coverage) {
  const links = new Set();
  for (let n=1; n<=50; n++) {
    const u=new URL('/news/hottopics',base); if(n>1)u.searchParams.set('page',String(n));
    const response=await page.goto(u.href,{waitUntil:'domcontentloaded',timeout:30000});
    if(response?.status()===429)throw Error('专题列表返回 HTTP 429');
    await page.locator('.info-list .topic-item').first().waitFor({state:'visible',timeout:20000});
    const current=await page.locator('.info-list .topic-item').evaluateAll(els=>els.map(el=>el.href));
    if(!current.length)throw Error('专题列表为空或未加载');
    coverage.topicListPages++;
    for(const href of current){const u=new URL(href);if(u.hostname!=='www.foodtalks.cn'||!/^\/topic\/\d+$/.test(u.pathname))throw Error('专题链接异常');links.add(u.href)}
    const next=page.locator('.info-list .el-pagination .btn-next');
    if(await next.count()===0) throw Error('专题分页控件不可用');
    if(await next.isDisabled()) break;
    if(n===50) throw Error('专题列表超过 50 页');
    await new Promise(resolve=>setTimeout(resolve,3000));
  }
  const failures=[];
  coverage.topicCount=links.size;
  for(const url of links){
    let throttled=false;
    const onResponse=r=>{if(r.status()===429)throttled=true};
    page.on('response',onResponse);
    try {
      const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
      if(response?.status()===429)throw Error('网站返回 HTTP 429');
      try {await page.locator('li.news').first().waitFor({state:'visible',timeout:20000})}
      catch(e){if(throttled)throw Error('网站返回 HTTP 429');throw e}
      if(throttled)throw Error('网站返回 HTTP 429');
      const rows=await page.locator('li.news').evaluateAll(els=>els.map(el=>({
        title:el.querySelector('.title-link')?.textContent?.trim()||'',link:el.querySelector('.title-link')?.href||'',
        summary:el.querySelector('.summary')?.textContent?.trim()||'',time:el.querySelector('.time')?.textContent?.trim()||''
      })));
      if(!rows.length)throw Error('专题文章未加载');
      if(await page.locator('.el-pagination').count())throw Error('专题存在分页，须验证分页方式');
      coverage.topicDetails++;
      for(const r of rows){
        const u=new URL(r.link);if(u.hostname!=='www.foodtalks.cn'||!/^\/news\/\d+$/.test(u.pathname)||!r.title)throw Error('专题文章链接或标题异常');
        const day=parseDay(r.time);if(day>today)throw Error('文章日期晚于当前日期');
        if(day>=from && day<=to){let prev=results.get(u.pathname);if(!prev){prev={title:r.title,link:u.href,summary:r.summary,publishDate:day,sourceName:'FoodTalks',rawFingerprint:u.href,categories:[]};results.set(u.pathname,prev)};if(!prev.categories.includes('热点专题'))prev.categories.push('热点专题')}
      }
    } catch(e){failures.push(url+'：'+e.message);if(/429|限流/.test(e.message))break}
    finally {page.off('response',onResponse)}
    await new Promise(resolve=>setTimeout(resolve,3000));
  }
  return failures;
}
async function run(options = {}) {
  const candidates=[process.env.SOCIAL_BROWSER_EXECUTABLE,'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
  const executablePath=candidates.find(fs.existsSync); if(!executablePath)throw Error('未找到本机 Edge 或 Chrome');
  const browser=await chromium.launch({executablePath,headless:true});
  try {
    const context=await browser.newContext({locale:'zh-CN',timezoneId:'Asia/Shanghai',viewport:{width:1440,height:900}});
    const page=await context.newPage();const today=dayAt(Date.now());const from=options.from||new Date(Date.parse(today+'T00:00:00Z')-(lookbackDays(options.lookbackDays)-1)*86400000).toISOString().slice(0,10);const to=options.to||today;const items=new Map();const failures=[];
    let rateLimited=false;
    page.on('response',response=>{if(response.status()===429)rateLimited=true});
    const coverage={pages:{},topicListPages:0,topicCount:0,topicDetails:0};
    for(const [name,url] of groups){
      let error;
      for(let attempt=0;attempt<2;attempt++){
        try {await scan(page,name,url,today,from,to,items,coverage);error=null;break}
        catch(e){error=e;if(rateLimited||/429|限流/.test(e.message))break;if(attempt===0)await new Promise(resolve=>setTimeout(resolve,5000))}
      }
      if(error)failures.push(name+'：'+(rateLimited?'网站返回 HTTP 429':error.message));
      if(rateLimited)break;
    }
    if(!failures.some(e=>/429|限流/.test(e))) {
      try { failures.push(...await scanTopics(page,today,from,to,items,coverage)) }
      catch(e) { failures.push('热点专题：'+(rateLimited?'网站返回 HTTP 429':e.message)) }
    }
    if(rateLimited && !failures.some(e=>/429|限流/.test(e))) failures.push('网站返回 HTTP 429，停止本次采集');
    return {date:today,from,items:[...items.values()],complete:failures.length===0,coverage,failures};
  } finally {await browser.close()}
}
if(require.main===module)run().then(async r=>{
  if(process.argv.includes('--import') && r.complete) r.importResult=await require('./foodtalks-import-results.cjs').importItems(r);
  else if(process.argv.includes('--import')) r.importResult={skipped:true,reason:'栏目扫描不完整，未写入数据'};
  console.log(JSON.stringify(r,null,2));if(!r.complete)process.exitCode=2;
}).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={parseDay,dayAt,run};
