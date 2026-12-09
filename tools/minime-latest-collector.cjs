const { days: lookbackDays } = require('./website-lookback.cjs');
'use strict';
const cheerio = require('cheerio');
const base = 'https://www.minimeinsights.com';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
const shift = (day,n) => new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
async function run(options = {}) {
 const to=options.to||today(), from=options.from||shift(to,1-lookbackDays(options.lookbackDays)), request=async(url,opts={})=>{const r=await fetch(url,{...opts,signal:AbortSignal.timeout(25000)});if(!r.ok)throw Error('HTTP '+r.status);return r.text()};
 const html=await request(base+'/'), $=cheerio.load(html), blocks=$('h4').filter((_,e)=>$(e).text().trim()==='LATEST STORIES').closest('.td_block_wrap');
 if(blocks.length!==1)throw Error('LATEST STORIES 模块未匹配');
 const block=blocks.first(), id=block.find('.td_block_inner').attr('id'), script=block.find('script').text(), atts=script.match(/\.atts = '([^']+)'/)?.[1], nonce=html.match(/var tdBlockNonce="([^"]+)"/)?.[1], encoded=html.match(/var td_ajax_url="([^"]+)"/)?.[1];
 if(!id||!atts||!nonce||!encoded)throw Error('分页参数缺失');
 const ajax=JSON.parse('"'+encoded+'"'); if(new URL(ajax).origin!==base)throw Error('分页地址异常');
 let fragment=block.find('.td_block_inner').html(), seen=new Set(), items=[], pages=[];
 for(let page=1;page<=100;page++) {
  const x=cheerio.load(fragment), rows=x('.td_module_wrap').toArray(); if(!rows.length||rows.length>6)throw Error('列表不完整'); let days=[];
  for(const el of rows){let item=x(el),a=item.find('h3.entry-title a'),link=a.attr('href'),date=item.find('time').attr('datetime')?.slice(0,10),title=a.attr('title')||a.text().trim();
   if(!link||new URL(link).origin!==base||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!title||seen.has(link))throw Error('文章信息缺失或重复'); seen.add(link);days.push(date);
   if(date>=from&&date<=to)items.push({title,link,summary:item.find('.td-excerpt').text().trim(),publishDate:date,sourceName:'Mini Me Insights',rawFingerprint:link});
  }
  pages.push({page,days}); if(days.every(d=>d<from)) {
   for(const item of items) { await new Promise(r=>setTimeout(r,1000)); const article=cheerio.load(await request(item.link)); const body=article('.td-post-content p').toArray().map(e=>article(e).text().trim()).filter(Boolean).join(' '); item.summary=(body||article('meta[property="og:description"]').attr('content')||item.summary).slice(0,3000); if(!item.summary)throw Error('文章正文缺失：'+item.link); }
   return {from,to,items,pages};
  }
  if(rows.length!==6)throw Error('未到日期边界但列表不足六条');
  const body=new URLSearchParams({action:'td_ajax_block',td_atts:atts,td_block_id:id,td_column_number:'2',td_current_page:String(page+1),block_type:'td_block_2',td_filter_value:'',td_user_action:'',td_magic_token:nonce});
  await new Promise(r=>setTimeout(r,1500)); const result=JSON.parse(await request(ajax,{method:'POST',body})); if(!result.td_data)throw Error('分页返回缺失');fragment=result.td_data;
 }
 throw Error('超过分页上限');
}
module.exports={run};
if(require.main===module)run().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=1});
