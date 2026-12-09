const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const cheerio=require('cheerio'); const base='https://www.ssnp.co.jp';
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
async function run(options = {}){const to=options.to||today(),from=options.from||shift(to,1-lookbackDays(options.lookbackDays)),items=new Map(),pages=[],seen=new Set();let url=base+'/news/',last='9999-99-99';
 const get=async u=>{const r=await fetch(u,{signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('食品産業新聞社 HTTP '+r.status);return r.text()};
 for(let page=1;page<=100;page++){const $=cheerio.load(await get(url)),lists=$('.news-article-list.article-container');if(lists.length!==1)throw Error('ニュース一覧構造が不正');const rows=lists.find('article.news-article-item');if(!rows.length)throw Error('記事一覧が空');let dates=[];
  rows.each((_,el)=>{const x=$(el),a=x.find('.article-text > a'),link=a.attr('href'),title=x.find('.article-title').text().trim(),raw=x.find('.article-date').text().trim(),m=raw.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);if(a.length!==1||!link||new URL(link).origin!==base||!/^\/[a-z]+\/\d+\/$/.test(new URL(link).pathname)||!title||!m||seen.has(link))throw Error('記事情報または重複が不正');const d=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;if(d>last)throw Error('記事日付順が不正');last=d;dates.push(d);seen.add(link);if(d>=from&&d<=to)items.set(link,{title,link,publishDate:d,summary:x.find('.article-excerpt').text().trim(),sourceName:'食品産業新聞社',rawFingerprint:link})});
  pages.push({page,count:rows.length,matched:dates.filter(d=>d>=from&&d<=to).length,first:dates[0],last:dates.at(-1)});
  const links=$('a').filter((_,e)=>$(e).text().includes('次ページへ'));if(links.length>1)throw Error('次ページ複数');const next=links.attr('href');
  if(!next||dates.some(d=>d<from)){for(const item of items.values()){if(!item.summary){await new Promise(r=>setTimeout(r,900));const a=cheerio.load(await get(item.link));item.summary=a('.entry-content p').toArray().map(e=>a(e).text().trim()).filter(Boolean).slice(0,3).join(' ').slice(0,1200);if(!item.summary)throw Error('公開本文が空: '+item.link)}}return {from,to,items:[...items.values()],pages}}
  let n=new URL(next,base);if(n.origin!==base||n.pathname!==`/news/page/${page+1}/`)throw Error('次ページの URL が不正');url=n.href;await new Promise(r=>setTimeout(r,1200));
 }throw Error('ページ数上限');}
module.exports={run};if(require.main===module)run().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
