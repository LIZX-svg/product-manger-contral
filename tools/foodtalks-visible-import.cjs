const fs = require('fs');
const path = require('path');
const {CollectorService}=require('../dist/server/server/modules/intelligence/collector.service.js');
process.loadEnvFile(path.join(__dirname,'..','.env'));
const dburl=new URL(process.env.DATABASE_URL);
if(dburl.hostname!=='127.0.0.1'||dburl.port!=='55432'||dburl.pathname!=='/fmcg_local') throw Error('非本地数据库，停止');
const sql=require('postgres')(process.env.DATABASE_URL);
const records=[
 ['63356','对话Shake Shack中国总经理陈影宏 ：模型已跑通将重回扩张轨道，明年计划新开约15家店，干餐饮不能闭门造车','我们需要持续观察、留意赛道变化，这样会更清楚自己处在什么位置。'],
 ['63355','明治“败走”中国','在华业务连续亏损。'],
 ['63354','卡夫亨氏拟以6.5亿美元价格剥离北美咖啡业务','推进公司扭亏转型，加大内部投资，聚焦核心品牌，本次交易正是转型举措之一。'],
 ['63353','给爸妈买点心的年轻人，撑起一个30亿的桃酥品牌','把桃酥放到年轻人的日常动线里。'],
 ['63352','上海高管辞职创业，做最有腔调的包子，年销4亿','不靠低价换市场。'],
 ['63351','从这30个细节，看Costco的能力自信','真正的能力，不在招式之中，而在持续坚持的长期重复里。'],
 ['63350','瑞幸同店销售额连续三季度下滑','单店销售额指标开始下行。']
];
(async()=>{
 const tz='Asia/Shanghai'; const day=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(day!=='2026-11-05') throw Error('页面观察日期已过，停止导入');
 const [src]=await sql`select source_name,region,source_nature from intelligence_sources where source_id=${'foodtalks_cn'}`;
 if(!src || src.source_name!=='FoodTalks') throw Error('未找到 FoodTalks 来源');
 const source={sourceName:src.source_name,region:src.region,sourceNature:src.source_nature};
 const info=fs.readFileSync(path.join(__dirname,'..','..','本地登录信息.txt'),'utf8'); const password=info.match(/密码：([^\r\n]+)/)?.[1]; if(!password) throw Error('未找到本地登录信息');
 const login=await fetch('http://127.0.0.1:3000/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.com',password})}); if(!login.ok)throw Error('本地登录失败'); const {token}=await login.json();
 const classifier=Object.create(CollectorService.prototype); let created=0,skipped=0;
 for(const [id,title,summary] of records){
  const link='https://www.foodtalks.cn/news/'+id; const item={title,summary,link,publishDate:day,sourceName:'FoodTalks',rawFingerprint:link};
  const fp=classifier.buildEventFingerprint(item); const existing=await sql`select id from opportunity_items where event_fingerprint=${fp} limit 1`; if(existing.length){skipped++;continue}
  const dto=classifier.buildUpsertDto(item,source,fp,classifier.classifyItem(item,source));
  dto.verificationStatus='unverified'; dto.unconfirmedItems='本次仅查看资讯列表标题和摘要；发布日期依据页面相对时间判断，正文和原始来源尚未核验。'; dto.changeSummary='人工核对公开列表后导入（非自动采集）';
  const res=await fetch('http://127.0.0.1:3000/api/opportunity-items/upsert',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(dto)}); if(!res.ok)throw Error('导入 '+id+' 失败 HTTP '+res.status+' '+await res.text());
  const result=await res.json(); if(result.action==='created')created++;else skipped++;
 }
 console.log(JSON.stringify({created,skipped,day,scope:'资讯全部列表第一页可见条目；非完整采集'}));
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>sql.end());
