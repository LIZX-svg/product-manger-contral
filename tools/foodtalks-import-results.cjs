'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {CollectorService}=require('../dist/server/server/modules/intelligence/collector.service.js');
async function importItems(result) {
 if(!result?.complete || !Array.isArray(result.items)) throw Error('采集不完整，禁止导入');
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(result.date!==day) throw Error('采集日期不是今天，禁止导入');
 const from=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 process.loadEnvFile(path.join(__dirname,'..','.env'));
 const url=new URL(process.env.DATABASE_URL);
 if(url.hostname!=='127.0.0.1'||url.port!=='55432'||url.pathname!=='/fmcg_local')throw Error('目标不是本地数据库');
 const sql=require('postgres')(process.env.DATABASE_URL); let created=0, skipped=0;
 try {
  const [src]=await sql`select source_name,region,source_nature from intelligence_sources where source_id=${'foodtalks_cn'}`;
  if(!src||src.source_name!=='FoodTalks')throw Error('没有找到本地 FoodTalks 来源');
  const source={sourceName:src.source_name,region:src.region,sourceNature:src.source_nature};
  const info=fs.readFileSync(path.join(__dirname,'..','..','本地登录信息.txt'),'utf8');
  const password=info.match(/密码：([^\r\n]+)/)?.[1];if(!password)throw Error('未找到本地登录信息');
  const login=await fetch('http://127.0.0.1:3000/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.com',password})});
  if(!login.ok)throw Error('本地工作台登录失败');const {token}=await login.json();if(!token)throw Error('未取得登录凭证');
  const collector=Object.create(CollectorService.prototype);
  for(const item of result.items){
   const link=new URL(item.link);
   if(link.hostname!=='www.foodtalks.cn'||link.protocol!=='https:'||!/^\/news\/\d+$/.test(link.pathname)||(item.publishDate<from||item.publishDate>day)||!item.title)throw Error('条目地址、日期或标题不符合要求');
   const normalized={title:item.title,summary:item.summary||'',link:link.href,publishDate:item.publishDate,sourceName:'FoodTalks',rawFingerprint:link.href};
   const fingerprint=collector.buildEventFingerprint(normalized);
   const existing=await sql`select id from opportunity_items where event_fingerprint=${fingerprint} limit 1`;
   if(existing.length){skipped++;continue}
   const dto=collector.buildUpsertDto(normalized,source,fingerprint,collector.classifyItem(normalized,source));
   dto.verificationStatus='unverified';dto.unconfirmedItems='仅采集公开资讯列表标题与摘要；相对时间换算为日期，正文与原始来源尚未核验。';dto.changeSummary='FoodTalks 浏览器采集（标题和摘要）';
   const res=await fetch('http://127.0.0.1:3000/api/opportunity-items/upsert',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(dto)});
   if(!res.ok)throw Error('文章 '+link.pathname+' 导入失败 HTTP '+res.status);const data=await res.json();if(data.action==='created')created++;else skipped++;
  }
  return {created,skipped};
 } finally {await sql.end()}
}
module.exports={importItems};
