'use strict';
const cheerio=require('cheerio');
const allowed=new Set(['www.ssnp.co.jp','shokuhin.net','www.foodnavigator.com','www.foodaily.com','www.nutraingredients.com','prtimes.jp','www.foodtalks.cn','www.minimeinsights.com','www.fooddive.com','www.foodingredientsfirst.com','www.foodanddrinkbusiness.com.au','www.snackandbakery.com','fei-online.com','www.foodbusinessmea.com','ift.onlinelibrary.wiley.com','www.foodnavigator-asia.com','www.prnewswire.com','www.ift.org','www.foodbev.com','www.xiaohongshu.com','app.neweekly.com.cn','fbic.foodaily.com','finance.sina.com.cn','foods-ch.infomart.co.jp','isee.foodaily.com','m.huxiu.com','m.thepaper.cn','m.toutiao.com','m.zqrb.cn','news.nissyoku.co.jp','shop.joinmidi.com','wellbeingmagazine.com','www.beyondmeat.com','www.greenqueen.com.hk','www.issuewire.com','www.morningstar.com','www.nutritioninsight.com','www.ourvita.com','www.pepsico.com','www.sensilab.ie','www.woshipm.com']);
function getText(html, host, pathname) {
 const $=cheerio.load(html);
 if (/(?:\"isAccessibleForFree\"\s*:\s*false|\"isAccessibleForFree\"\s*:\s*\"false\")/i.test(html)) throw Error('文章标记需要订阅');
 let el;
 if(host==='www.ift.org') el=$('.article-body .article-main-content > .rich-text.prose');
 else if(host==='www.foodaily.com' && pathname.startsWith('/newsflashes/')) el=$('.item-main .message');
 else if(host==='www.foodaily.com') el=$('.article-content');
 else if(host==='www.ssnp.co.jp') el=$('article.single-post .entry-content');
 else if(host==='www.foodingredientsfirst.com') el=$('.news-text .content');
 else if(host==='www.snackandbakery.com') el=$('article.page-article-show > .content');
 else if(host==='www.foodbev.com' && pathname.startsWith('/news/')) el=$('main .wixui-rich-content-viewer');
 else if(host==='www.nutritioninsight.com' && pathname.startsWith('/news/')) el=$('.news-text > .content.newsotherlinksection');
 else if(host==='www.prnewswire.com' && /^\/news-releases\/[^/]+\.html$/.test(pathname)) el=$('article .release-body .release-content');
 else if(host==='www.foodbusinessmea.com') el=$('.entry__content--full');
 else { for(const sel of ['[itemprop="articleBody"]','.article-content','.article-body','.post-content','.entry-content','.article-main-content','.td-post-content','.story-body','article']) { const candidate=$(sel); if(candidate.length===1 && candidate.text().trim().length>=250){el=candidate;break;} } }
 if(!el || el.length!==1) throw Error('未找到可核对的正文');
 el=el.clone();el.find('script,style,nav,footer,aside,form,.related,.recommend,.recommended,.advertisement,.ads,.share,.social,.comments,.ctablock,.ctablock-full,.paywall').remove();
 const blocks=el.find('p,pre').toArray().filter(x=>!$(x).parents('p,pre').length).map(x=>$(x).text().replace(/\s+/g,' ').trim()).filter(Boolean);
 const text=(blocks.length?blocks.join('\n'):el.text().replace(/\s+/g,' ').trim());
 if(text.length<250)throw Error('正文内容不足或需要登录');
 if(text.length>200000)throw Error('正文过长，需要人工核对');
 if(/(?:subscribe to continue reading|sign in to continue reading|log in to access this article|请登录后阅读全文|订阅后阅读全文)/i.test(text))throw Error('正文需要登录或订阅');
 return text;
}
let browserPromise, browserIdleTimer, activeBrowserPages=0;
async function closeBrowser(){if(browserIdleTimer){clearTimeout(browserIdleTimer);browserIdleTimer=undefined;}if(browserPromise){const browser=await browserPromise.catch(()=>null);browserPromise=undefined;if(browser)await browser.close();}}
async function fetchFoodTalks(url){
 const {chromium}=require('playwright-core');
 if(!browserPromise)browserPromise=(async()=>{try{return await chromium.launch({channel:'msedge',headless:true});}catch{return chromium.launch({channel:'chrome',headless:true});}})();
 let browser;try{browser=await browserPromise;}catch(e){browserPromise=undefined;throw Error('浏览器不可用');}
 if(browserIdleTimer){clearTimeout(browserIdleTimer);browserIdleTimer=undefined;}
 activeBrowserPages++;
 let page;
 try{page=await browser.newPage();const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:25000});if(!response?.ok())throw Error('HTTP '+(response?.status()||'无响应'));const body=page.locator('article.news-container .con-content.article-content');await body.waitFor({state:'visible',timeout:15000});const text=(await body.innerText()).trim();if(text.length<250)throw Error('正文内容不足或需要登录');if(text.length>200000)throw Error('正文过长，需要人工核对');if(/(?:请登录后阅读全文|订阅后阅读全文)/.test(text))throw Error('正文需要登录或订阅');return text;}
 finally{if(page)await page.close();activeBrowserPages--;if(activeBrowserPages===0){browserIdleTimer=setTimeout(()=>{void closeBrowser()},30000);browserIdleTimer.unref?.();}}
}
async function fetchBody(raw,request=fetch){let u;try{u=new URL(raw)}catch{throw Error('原文链接无效')};if(u.protocol!=='https:'||u.username||u.password||u.port||!allowed.has(u.hostname.toLowerCase()))throw Error('来源暂不支持正文读取');
 if(u.hostname.toLowerCase()==='www.foodtalks.cn' && /^\/news\/\d+\/?$/.test(u.pathname))return fetchFoodTalks(u.href);
 const r=await request(u.href,{redirect:'error',signal:AbortSignal.timeout(18000),headers:{Accept:'text/html','User-Agent':'FMCG-Workbench/1.0'}});if(!r.ok)throw Error('HTTP '+r.status);const type=r.headers?.get?.('content-type')||'';
 if (/application\/pdf/i.test(type)) { const data=Buffer.from(await r.arrayBuffer()); if(data.length>6000000)throw Error('论文 PDF 过大'); const parsed=await require('pdf-parse')(data); const text=(parsed.text||'').trim(); if(text.length<250)throw Error('PDF 无法提取正文或需要登录'); if(text.length>200000)throw Error('论文正文过长，需要人工核对'); return text; }
 if(type&&!/html/i.test(type))throw Error('来源不是网页或 PDF 正文');const text=await r.text();if(text.length>6000000)throw Error('网页过大');return getText(text,u.hostname.toLowerCase(),u.pathname);}
module.exports={fetchBody,getText,closeBrowser};
