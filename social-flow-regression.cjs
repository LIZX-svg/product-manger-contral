const assert=require('node:assert/strict');
const {SocialCollectionService:S}=require('./dist/server/server/modules/intelligence/social-collection.service');
async function run(detail,existing){
const service=Object.create(S.prototype),writes=[];
const page={setDefaultTimeout(){},goto:async()=>{},waitForTimeout:async()=>{},locator:()=>({innerText:async()=>''}),url:()=> 'https://www.xiaohongshu.com/search_result'};
service.state={platforms:{xiaohongshu:{keywords:['零食新品']}},jobs:[]};service.busy=new Set();service.save=()=>{};
service.browser=async()=>({pages:()=>[page],newPage:async()=>page,close:async()=>{}});
service.extract=async()=>[{title:'搜索标题',text:'搜索标题',url:'https://www.xiaohongshu.com/explore/1234567890abcdef12345678?xsec_token=test'}];
service.detail=async()=>detail;
service.db={select:()=>({from:()=>({where:()=>({limit:async()=>existing?[existing]:[]})})})};
service.items={upsertByFingerprint:async dto=>{writes.push(dto);return {action:'updated'}}};
const job={platform:'xiaohongshu',keywords:['零食新品'],created:0,existing:0,fetched:0,keywordsDone:0};await service.execute(job);return {writes,job};
}
(async()=>{
let result=await run(null,{coreFacts:'已有完整正文'});assert.equal(result.writes.length,0);assert.equal(result.job.detailFailed,1);
result=await run({text:'山姆售价29.9元，产品介绍是一款燕麦饼干。',dateText:'10-20'},{});
assert.equal(result.writes.length,1);const dto=result.writes[0];assert.ok(dto.sourceUrl.includes('xsec_token='));assert.ok(!dto.canonicalUrl.includes('?'));assert.ok(dto.eventFingerprint.endsWith('1234567890abcdef12345678'));assert.equal(dto.publishDate,undefined);assert.equal(dto.weilongImplication,undefined);assert.equal(dto.verificationStatus,undefined);
console.log('PASS: detail failure preserves saved data; stable dedup and signed source URL; existing dates/status not cleared');
})().catch(e=>{console.error(e);process.exitCode=1});
