'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const {createServer}=require('node:http');
const postgres=require('postgres'),{drizzle}=require('drizzle-orm/postgres-js'),JSZip=require('jszip');
process.loadEnvFile('.env');
const folder=process.argv[2];
const fixturePath=prefix=>path.join(folder,fs.readdirSync(folder).find(f=>f.startsWith(prefix)));
const fixture=prefix=>JSON.parse(fs.readFileSync(fixturePath(prefix),'utf8').replace(/^\uFEFF/,''));
const meat=fixture('05_'),awake=fixture('06_');
const source=new URL(process.env.DATABASE_URL);
assert.equal(source.hostname,'127.0.0.1');
const database='fmcg_wukan_test_'+randomUUID().replaceAll('-','');
const pgBin=process.env.WUKAN_TEST_PG_BIN || 'C:\\Users\\admin\\.codex\\visualizations\\2026\\11\\03\\01a1a0b1-f216-7d00-b891-82b24ed25cde\\fmcg-local\\postgresql\\pgsql\\bin';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wukan-acceptance-'));
const admin=postgres(source.href,{max:1,onnotice(){}});
const compiled=path.resolve('dist/server/server/modules');
const {WukanService}=require(compiled+'/wukan/wukan.service');
const {MonthlyTasksService}=require(compiled+'/monthly-tasks/monthly-tasks.service');
const {ConceptsService}=require(compiled+'/concepts/concepts.service');
const {DeepResearchService}=require(compiled+'/deep-research/deep-research.service');
const {wukanWord}=require(compiled+'/wukan/wukan-word');
const core=require(path.resolve('dist/server/shared/wukan/analysis'));
const actor='fixture-pm',views={};
let connection,web,model,isolatedUrl,failures=0;
function attachmentOpinion(input){
  const evidence=JSON.parse(typeof input==='string'?input:input[0].text);
  const source=evidence.sourceText;
  if(!source)return {relevant:false};
  const copied=source.includes('原文复制拒绝样例');
  return {relevant:true,heading:'证据解析 · '+evidence.sectionLabel,
    body:copied?source:'研判：根据'+evidence.sectionLabel+'资料建立可对照的验证条件。',
    implication:'将相关线索带入下一轮方案对比。',
    sourceQuote:source.slice(0,16),boundary:'样例只支持选定板块，不能外推。'};
}
async function check(test,fn) {
  try{console.log(test,'PASS',await fn() ?? '');}
  catch(e){failures++;console.error(test,'FAIL',e.stack);}
}
function pg(name,args,dbname=decodeURIComponent(source.pathname.slice(1))) {
  const result=spawnSync(path.join(pgBin,name+(process.platform==='win32'?'.exe':'')),args,{encoding:'utf8',
    env:{...process.env,PGHOST:source.hostname,PGPORT:source.port,PGUSER:decodeURIComponent(source.username),PGPASSWORD:decodeURIComponent(source.password),PGDATABASE:dbname}});
  assert.equal(result.status,0,result.error?.message || result.stderr);
}
async function fingerprints(conn) {
  return Promise.all(['opportunity_items','opportunity_item_sources','opportunity_item_versions','monthly_tasks','monthly_research_runs','concept_cards','decision_records','deep_research_reports'].map(async table=>{
    const [r]=await conn.unsafe("SELECT count(*)::int AS n, md5(coalesce(string_agg(md5(t::text),'' ORDER BY id),'')) AS digest FROM "+table+" t");
    return [table,r.n,r.digest];
  }));
}
async function setup() {
  const dump=path.join(tmp,'upgrade.dump');
  await admin.unsafe('CREATE DATABASE '+database);
  pg('pg_dump',['--format=custom','--no-owner','--no-privileges','--exclude-table=wukan_*','--file',dump]);
  pg('pg_restore',['--exit-on-error','--no-owner','--no-privileges','--dbname',database,dump],database);
  const url=new URL(source.href);url.pathname='/'+database;isolatedUrl=url.href;
  connection=postgres(isolatedUrl,{max:4,onnotice(){}});
  const db=drizzle(connection),monthly=new MonthlyTasksService(db);
  const concepts=new ConceptsService(db,{isConfigured:()=>false},{},monthly);
  concepts.enqueueBenchmarkResearch=()=>{};
  return {db,monthly,concepts,deep:new DeepResearchService(db,monthly),
    service:new WukanService(db,concepts,{getUploadDir:()=>path.join(tmp,'uploads')},{parseToJson:attachmentOpinion})};
}
function update(service,key,command) {
  const view=views[key],p=view.data.project;
  return service.command(p.project_id,view.change,{...command,revisionId:p.revision_id},actor).then(result=>(views[key]=result));
}
const put=(collection,value)=>({type:'item',collection,value});
const context={title:'隔离验收五看',category_label:'米饼',entry_type:'market_opportunity'};
const card=(task,name,channelAndPrice)=>({monthlyTaskId:task,name,oneLiner:'薄脆米饼研究隔离样例',category:'米饼',targetAudience:'通勤人群',scenarioAndTask:'办公室加餐',
  demandEvidence:'探索性需求',alternativesAndSwitch:'同类薄脆',productBase:'米',flavorTexturePortion:'烤香',channelAndPrice,
  differentiation:'小尺寸',redLinesAndUncertainty:'购买待验证',sourcesAndCheckDate:'隔离资料',
  dimCategoryTags:{mainCategory:'米饼',base:'米',nutritionAttributes:[],trendBackgrounds:['宏观趋势隔离样例']},
  dimProductSolution:{definition:{'风味1/滋味':{design:'原有滋味'},'包装/规格及材质':{design:'20g/袋复合膜'}}}});
async function main(){
 const {service,monthly,concepts,deep,db}=await setup();
 await check('T01',async()=>{
   const before=await fingerprints(connection);await service.onModuleInit();await service.onModuleInit();assert.deepEqual(await fingerprints(connection),before);
   return '复制当前数据库，迁移两次；8 张历史表的行数、ID与全行业务摘要相同';
 });
 const task=await monthly.create({monthLabel:'2099年12月',taskName:'五看隔离验收',priorityCategories:'米饼',growthProblem:'',targetAudience:'',scenarios:'',
   timeWindow:'',priorityChannels:'',priceRange:'',availableResources:'',investmentLimit:'',businessRedLines:'',explorationType:'category_upgrade',targetConceptCount:2,targetDeepResearchCount:1},db);
 const one=await concepts.create(card(task.id,'隔离米饼方向一','便利店，拟售 19.9—24.9元/袋'),db);
 const two=await concepts.create({...card(task.id,'隔离米饼方向二','便利店，拟售 19.9元/盒'),
   dimCategoryTags:{mainCategory:'米饼',trendBackgrounds:[]}},db);
 await check('T02',async()=>{
   views.market=await service.create({...context,monthly_task_ids:[task.id],concept_ids:[one.id]},actor);
   const runId=randomUUID();
   await connection`insert into monthly_research_runs(id,task_id,request_key,request,dossier,card_ids,status)
     values (${runId},${task.id},'wukan-acceptance','{}'::jsonb,'{}'::jsonb,${JSON.stringify([two.id])}::jsonb,'complete')`;
   await update(service,'market',{type:'run',runId,includeCards:true});
   await update(service,'market',{type:'concept',conceptId:one.id});
   assert.deepEqual(views.market.data.project.research_run_ids,[runId]);
   assert.deepEqual(views.market.data.directions.map(d=>d.concept_id),[one.id,two.id]);
   assert.equal((await connection`select count(*)::int n from concept_cards where monthly_task_id=${task.id}`)[0].n,2);
   return '关联两张原卡，重复关联未复制';
 });
 await check('T03/T05',async()=>{
   views.existing=await service.create({...context,title:'已有概念验收',entry_type:'existing_concept',concept_ids:[one.id]},actor);
   assert.equal(views.existing.data.directions[0].concept_id,one.id);
   await update(service,'existing',put('evidence_refs',{source_type:'official_document',source_name:'隔离验收公开资料',locator:'表1 · SKU',
     excerpt:'测试原始内容',url:'https://example.invalid/source',verification_status:'reported'}));
   const e=views.existing.data.evidence_refs[0],f={section_id:'consumer',module_id:'consumer.switch',heading:'选择理由',body:'研究样例',claim_type:'fact',strength:'low',fill_status:'draft'};
   await assert.rejects(update(service,'existing',put('findings',{...f,fill_status:'confirmed'})),/直接支持/);
   for(const claim_type of ['fact','inference','hypothesis'])await update(service,'existing',put('findings',{...f,claim_type}));
   for(const relation of ['supports','partial','contradicts'])await update(service,'existing',put('evidence_links',{evidence_id:e.evidence_id,target_kind:'finding',
     target_id:views.existing.data.findings.find(item=>item.heading==='选择理由').finding_id,relation,basis:'区分样本',boundary:'仅适用样例',strength:'low'}));
   assert.equal(views.existing.data.evidence_links.length,3);
   return '三种引用及边界；无直接核验依据的正式事实被拒绝';
 });
 await check('五看看板 · 概念带入与旧项目补齐',async()=>{
   views.board=await service.create({...context,title:'看板验收项目',entry_type:'existing_concept',concept_ids:[one.id]},actor);
   const p=views.board.data.project;
   assert.deepEqual(new Set(views.board.data.findings.map(f=>f.section_id)),
     new Set(['macro','industry','competition','product','consumer','opportunity']));
   assert.ok(views.board.data.findings.every(f=>f.heading===one.name));
   await update(service,'board',put('findings',{section_id:'consumer',module_id:'consumer.profile',heading:'旧人工结论',
     body:'保留旧版人工内容',claim_type:'hypothesis',strength:'low',fill_status:'draft'}));
   const legacy=structuredClone(views.board.data);
   legacy.findings=legacy.findings.filter(f=>f.heading==='旧人工结论');
   delete legacy.project.scope.concept_finding_sources;
   await connection`update wukan_revisions set payload=${JSON.stringify(legacy)}::jsonb where id=${p.revision_id}`;
   views.board=await service.get(p.project_id);
   assert.equal(views.board.data.findings.length,7);
   assert.equal(views.board.data.findings.find(f=>f.heading==='旧人工结论').body,'保留旧版人工内容');
   const repeat=await service.get(p.project_id);
   assert.equal(repeat.change,views.board.change);
   assert.deepEqual(repeat.data.findings,views.board.data.findings);
   return '覆盖五组板块；保留人工结论，重复打开无重复写入';
 });
 await check('五看看板 · DOCX、XLSX 和图片原件',async()=>{
   const XLSX=require('xlsx');
   const wordSource=structuredClone(views.board.data);
   wordSource.project.title='Word 证据原文隔离样例';
   const word=await wukanWord(wordSource);
   const workbook=XLSX.utils.book_new();
   XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['样品','口感'],['A','薄脆']]),'试吃');
   const sheet=XLSX.write(workbook,{type:'buffer',bookType:'xlsx'});
   const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XnucAAAAASUVORK5CYII=','base64');
   const upload=async(originalname,buffer,section)=>{
     const v=views.board,p=v.data.project;
     views.board=await service.upload(p.project_id,v.change,p.revision_id,{originalname,buffer},'other',undefined,actor,section);
     const asset=views.board.data.assets.find(a=>a.file_name===originalname);
     assert.ok(views.board.data.project.scope.board_assets[section].includes(asset.asset_id));
     assert.ok((await service.readAsset(p.project_id,p.revision_id,asset.asset_id)).buffer.equals(buffer));
     return views.board.attachmentImport.status;
   };
   assert.equal(await upload('报告.docx',word,'competition'),'filled');
   const migrated=views.board.data.findings.find(f=>f.heading==='证据解析 · 看竞争');
   const raw=views.board.data.evidence_refs.find(e=>e.source_name==='报告.docx');
   const legacy=structuredClone(views.board.data);
   Object.assign(legacy.findings.find(f=>f.finding_id===migrated.finding_id),{
     heading:'报告.docx · 附件摘录',body:raw.excerpt,implication:null,claim_type:'fact',
   });
   legacy.evidence_links.find(l=>l.target_id===migrated.finding_id).basis='附件原文摘录';
   await connection`update wukan_revisions set payload=${JSON.stringify(legacy)}::jsonb where id=${legacy.project.revision_id}`;
   assert.equal(await upload('报告.docx',word,'competition'),'filled');
   assert.equal(views.board.data.findings.find(f=>f.finding_id===migrated.finding_id).heading,migrated.heading);
   assert.equal(views.board.data.evidence_refs.find(e=>e.source_name==='报告.docx').evidence_id,raw.evidence_id);
   const change=views.board.change;
   assert.equal(await upload('报告.docx',word,'competition'),'duplicate');
   assert.equal(views.board.change,change);
   assert.equal(await upload('调研.xlsx',sheet,'consumer'),'filled');
   assert.equal(await upload('截图.png',image,'product'),'irrelevant');
   assert.equal(await upload('拒绝照抄.txt',Buffer.from('原文复制拒绝样例，原句足够长以验证系统不会直接使用整段附件正文。'),'industry'),'failed');
   assert.ok(views.board.data.findings.some(f=>f.section_id==='consumer'&&f.body?.includes('验证条件')&&f.fill_status==='filled_pending_review'));
   const failedAsset=views.board.data.assets.find(a=>a.file_name==='拒绝照抄.txt');
   assert.ok(!views.board.data.findings.some(f=>f.asset_refs?.includes(failedAsset.asset_id)));
   assert.ok(views.board.data.evidence_refs.some(e=>e.excerpt.includes('Word 证据原文')&&e.verification_status==='unverified'));
   const board=views.board,p=board.data.project;
   views.board=await service.upload(p.project_id,board.change,p.revision_id,{
     originalname:'legacy-unassigned.txt',buffer:Buffer.from('旧附件隔离样例'),
   },'other',undefined,actor);
   return '按板块研究判断、旧摘录原位替换、拒绝照抄、图片无关处理及重复上传去重';
 });
 await check('T04',async()=>{
   for(const [key,packet] of [['meat',meat],['awake',awake]]) {
     assert.ok((await service.preview(packet)).missingAssets.length);
     views[key]=await service.import(packet,actor);
     const before=views[key].data.evidence_links.map(x=>x.link_id);
     await update(service,key,{type:'project',value:{structure_variant:packet.project.structure_variant==='A'?'B':'A',preface:'可选大盘概览'}});
     assert.deepEqual(views[key].data.evidence_links.map(x=>x.link_id),before);
     assert.equal(core.wukanTemplates.variants[views[key].data.project.structure_variant].length,5);
   }
   return '两份 JSON 实导、双样例切换 A/B、五章与引用保留；PDF 原件另验';
 });
 await check('T06',async()=>{
   const [item]=await connection`select i.id,i.stable_code,v.version from opportunity_items i join opportunity_item_versions v on i.id=v.item_id
     where i.deleted_at is null order by v.version desc limit 1`;
   await update(service,'existing',{type:'opportunity',itemId:item.id});
   const e=views.existing.data.evidence_refs.find(x=>x.opportunity_item_id===item.id);
   assert.equal(e.opportunity_code,item.stable_code);assert.ok(e.opportunity_version>=item.version);
   const p=views.meat.data.project;
   await assert.rejects(service.readAsset(p.project_id,p.revision_id,'meat-pdf'),/尚未上传/);
   const pixels=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XnucAAAAASUVORK5CYII=','base64');
   const v=views.existing,q=v.data.project;
   views.existing=await service.upload(q.project_id,v.change,q.revision_id,{buffer:pixels,mimetype:'image/png',originalname:'验收截图.png'},'source_image',undefined,actor);
   assert.deepEqual((await service.readAsset(q.project_id,q.revision_id,views.existing.data.assets[0].asset_id)).buffer,pixels);
   assert.ok(!JSON.stringify(await service.export(q.project_id)).includes('stored_assets'));
   return '机会库原 ID/历史版本和私有截图原件可访问；无伪造网址';
 });
 await check('T07',async()=>{
   const m={name:'复测销量',unit:'万袋',value:12,metric_kind:'actual',period_applicable:true,period_label:'3月',market:'中国',category_scope:'米饼',channel_scope:'零售',verification_status:'reported'};
   for(const each of [m,m,{...m,value:13},{...m,value:22,period_label:'4月'}])await update(service,'market',put('metrics',each));
   assert.equal(views.market.data.metrics.length,3);assert.equal(views.market.warnings.length,1);
   assert.equal(views.market.data.gaps.filter(g=>g.field_key.startsWith('metric:')).length,1);
   return '相同数据去重，同口径冲突生单，异期不合计';
 });
 await check('T08/S01/S02',async()=>{
   const [a,b]=views.meat.data.directions[0].price_options.map(core.pricePer100g);
   assert.equal(a.value.toFixed(4),'14.2857');assert.equal(a.outsideTarget,true);assert.equal(b.value,10);assert.equal(b.outsideTarget,false);
   assert.ok(views.meat.warnings.some(w=>w.key.startsWith('price-level:')&&w.evidence.includes('meat-e45')));
   assert.equal(core.pricePer100g({currency:'USD',price_type:'target',amount:2,weight_basis:'whole_pack'}).value,null);
   assert.equal(core.pricePer100g({currency:'CNY',price_type:'retail',amount:9,net_weight:.025,net_weight_unit:'kg',weight_basis:'one_unit',units_per_pack:3}).value,12);
   return '规格分别换算，P45/P46 差异保留，未知重量不计算';
 });
 await check('T09/S03/S05/S06',async()=>{
   assert.ok(views.meat.warnings.some(w=>/56 \/ 53/.test(w.message)));
   assert.deepEqual(views.awake.data.surveys.map(s=>[s.sample_total,s.questions?.[0]?.valid_n]),[[262,undefined],[undefined,255]]);
   const [intent,six]=views.awake.data.metrics;assert.equal((100*intent.numerator/intent.denominator).toFixed(1),'86.3');assert.equal(intent.metric_kind,'survey_intent');
   assert.equal(six.value_min,94);assert.equal(six.value,undefined);
   await update(service,'market',put('surveys',{title:'隔离开放题',method:'qualitative',sample_total:10,questions:[{question_id:'OPEN',question_text:'试吃顾虑',
     valid_n:9,response_type:'开放题编码',score_definition:'按提及人数计'}]}));
   assert.equal(views.market.data.surveys[0].questions[0].valid_n,9);
   return '56/53%、N=262 与 255、86.3% 意向和 ≥94% 下界，另验开放题；S04 缺源页';
 });
 await check('T10/S07-模拟',async()=>{
   for(const [sku,prod,channel,shape] of [['A','P1','便利店','条'],['A','P1','线上','条'],['B','P1','便利店','片'],['C',null,'线上','条']])
     await update(service,'market',put('benchmarks',{sku_key:sku,product_key:prod,channel,product_name:sku,shape}));
   const a=core.productMap(views.market.data.benchmarks),b=core.productMap(views.market.data.benchmarks,{unit:'product',channel:'便利店'});
   assert.deepEqual([a.skuCount,a.productCount,a.observationCount,a.threshold,a.smallSample],[3,1,4,30,true]);
   assert.equal(b.size,1);assert.equal(b.distribution[0].label,'存在多种观察');
   return '按渠道/SKU/商品/观察次数切换，样本不足提示；S07 缺原页';
 });
 await check('T11/T12',async()=>{
   assert.equal(core.wukanTemplates.templates.length,20);
   await update(service,'existing',{type:'template',templateId:'G004',owner:'测试负责人',dueDate:'2099-12-30'});
   await update(service,'existing',{type:'template',templateId:'G004'});assert.equal(views.existing.data.gaps.length,1);
   const g=views.existing.data.gaps[0],e=views.existing.data.evidence_refs[0];
   const fill={type:'gap',id:g.gap_id,action:'fill',value:'隔离回填数据',evidenceIds:[e.evidence_id]};
   await update(service,'existing',fill);
   await assert.rejects(update(service,'existing',{type:'gap',id:g.gap_id,action:'confirm',reason:'未经核验'}),/已核验证据/);
   await update(service,'existing',{type:'gap',id:g.gap_id,action:'reject',reason:'需核原件'});
   await update(service,'existing',{type:'evidence-review',id:e.evidence_id,status:'verified',reason:'隔离人工核验',original:true});
   await update(service,'existing',fill);await update(service,'existing',{type:'gap',id:g.gap_id,action:'confirm',reason:'口径核对通过'});
   assert.equal(views.existing.data.gaps[0].status,'confirmed');assert.ok(views.existing.data.project.scope.review_history.some(h=>h.action==='reject'));
   assert.equal((await concepts.findOne(one.id)).name,one.name);
   const d=views.existing.data.directions[0];
   await update(service,'existing', {type:'item',collection:'directions',id:d.direction_id,value:{...d,one_liner:'人工确认的新描述'}});
   assert.equal((await concepts.findOne(one.id)).oneLiner,one.oneLiner);
   await assert.rejects(update(service,'existing',{type:'concept-design',directionId:d.direction_id,field:'oneLiner',previous:one.oneLiner,reason:'已核对版本'}),/请确认/);
   await update(service,'existing',{type:'concept-design',directionId:d.direction_id,field:'oneLiner',previous:one.oneLiner,reason:'已核对版本',confirm:true});
   assert.equal((await concepts.findOne(one.id)).oneLiner,'人工确认的新描述');
   await update(service,'existing',{type:'template',templateId:'G017',targetId:d.direction_id});
   const trial=views.existing.data.gaps.find(g=>g.template_id==='G017');
   await update(service,'existing',{type:'validation-task',gapId:trial.gap_id,method:'感官小样',sample:'三份',sampleBasis:'匹配任务范围',passCondition:'完成评价',stopCondition:'发现样品异常'});
   assert.ok(views.existing.data.gaps.find(g=>g.gap_id===trial.gap_id).existing_validation_task_id);
   return '20 模板，指派/截止、幂等、驳回重填、核验证据后确认、显式同步概念设计及创建验证任务';
 });
 await check('T13',async()=>{
   const p=views.market.data.project,slot=(field_key,applicable,blocking)=>({target_kind:'project',target_id:p.project_id,field_key,
     required_stage:p.stage,required:true,applicable,blocking,defer_reason:applicable?null:'本阶段延期'});
   await update(service,'market',{type:'project',value:{required_slots:[slot('profit.margin',false,false),slot('place.channel',false,false),slot('promotion.claim',false,false),slot('sample',true,true)]}});
   assert.deepEqual([views.market.completeness.required,views.market.completeness.blocked],[1,true]);
   await assert.rejects(update(service,'market',{type:'decision',decision:'proceed_validation',reason:'阻断测试'}),/关键证据阻断/);
   await update(service,'market',{type:'decision',decision:'more_evidence',reason:'人工讨论并补证'});
   return '批准延期排除分母；关键项未满足只允许补证、调整或暂缓';
 });
 await check('T14/T15/S09',async()=>{
   const p=views.meat.data,untouched=JSON.stringify(p.directions.slice(1));
   assert.equal(p.directions.length,3);assert.ok(p.project.shared_design.purpose);
   const directionId=p.directions[0].direction_id;
   const finding=p.findings.find(f=>f.implication);
   await update(service,'meat',{type:'design',directionId,rowId:'p.pack.spec',value:'验收规格',status:'draft',
     basis:'隔离原设计依据',evidenceIds:[p.evidence_refs[0].evidence_id],assetIds:[p.assets[0].asset_id],
     findingIds:finding?[finding.finding_id]:[]});
   const original=views.meat.data.directions[0].definition_items.find(item=>item.row_id==='p.pack.spec');
   const oldLinks=views.meat.data.evidence_links;
   const oldFindings=views.meat.data.project.scope.design_findings;
   await update(service,'meat',{type:'design-value',directionId,rowId:'p.pack.spec',value:'仅更新规格值'});
   assert.deepEqual(views.meat.data.directions[0].definition_items.find(item=>item.row_id==='p.pack.spec'),{...original,value:'仅更新规格值'});
   assert.deepEqual(views.meat.data.evidence_links,oldLinks);
   assert.deepEqual(views.meat.data.project.scope.design_findings,oldFindings);
   assert.equal(JSON.stringify(views.meat.data.directions.slice(1)),untouched);
   assert.equal(new Set(core.wukanTemplates.rows.map(r=>r.id)).size,27);
   assert.deepEqual(['Product','Profit','Position','Place','Promotion'].map(k=>core.wukanTemplates.rows.filter(r=>r.dimension===k).length),[17,4,3,1,2]);
   const local=views.market.designs[0].legacy;assert.ok(local['风味1/滋味']);assert.ok(local['包装/规格及材质']);
   return '共享/独立字段，稳定行和旧滋味、包装保留；列数另作浏览器验证';
 });
 await check('T16/S08-节选',async()=>{
   assert.ok(views.awake.data.directions.every(d=>d.regulatory_review.status==='pending'));
   await assert.rejects(update(service,'awake',put('metrics',{name:'实际购买',unit:'%',value:86.3,metric_kind:'actual',
     period_applicable:false,verification_status:'unverified',survey_id:'awake-s-concept',question_id:'Q24'})),/调查意向/);
   return '拟议宣称待复核，概念意向拒绝被存为实际成交';
 });
 await check('T17',async()=>{
   await update(service,'existing',{type:'synthesis'});
   assert.equal(views.existing.data.project.scope.synthesis.length,views.existing.data.findings.length);
   await update(service,'market',{type:'decision',decision:'adjust',reason:'项目定稿前意见'});await update(service,'market',{type:'finalize'});
   const p=views.market.data.project;const old=await service.get(p.project_id,p.revision_id);
   await assert.rejects(update(service,'market',{type:'project',value:{title:'改写定稿'}}),/只读/);
   await update(service,'market',{type:'revision'});assert.equal(views.market.data.project.parent_revision_id,p.revision_id);
   assert.deepEqual((await service.get(p.project_id,p.revision_id)).data,old.data);
   assert.ok((await monthly.buildReportSnapshot(task.id)).researchProjects.some(r=>r.revisionId===p.revision_id));
   return '收敛、定稿只读、续版，月报引用原定稿版本';
 });
 await check('T18',async()=>{
   const p=views.awake.data.project,packet=await service.export(p.project_id);
   assert.equal((await service.preview(packet)).idempotent,true);
   for(let i=0;i<2;i++)assert.equal((await service.import(packet,actor)).data.project.revision_id,p.revision_id);
   const count=async()=>(await connection`select count(*)::int n from wukan_projects`)[0].n;
   const before=await count(),bad=structuredClone(awake);bad.package_id='invalid-ref';bad.evidence_links[0].evidence_id='orphan';
   await assert.rejects(service.import(bad,actor),/引用不存在/);
   const badRow=structuredClone(meat);badRow.directions[0].definition_items[0].row_id='not-a-row';
   await assert.rejects(service.preview(badRow),/row_id/);await assert.rejects(service.preview({...meat,schema_version:'1.0'}),/schema_version/);
   assert.equal(await count(),before);
   return '双次往返无重复，坏版本/行号/孤儿引用拒绝且无部分写入';
 });
 await check('T19',async()=>{
   await update(service,'awake',{type:'decision',decision:'more_evidence',reason:'PDF 原页待补'});await update(service,'awake',{type:'finalize'});
   for(const key of ['meat','awake']){
     const zip=await JSZip.loadAsync(await wukanWord(views[key].data)),xml=await zip.file('word/document.xml').async('string');
     for(const word of ['方向矩阵及单品定义','PDF第','待补','阶段评审'])assert.ok(xml.includes(word));
   }
   assert.match(views.awake.feishu,/未配置/);
   return '草稿与定稿 DOCX 均有来源页、定义、占位和评审，飞书未配置状态';
 });
 await check('T20-已存数据与初筛',async()=>{
   const historical=await connection`select id from deep_research_reports where deleted_at is null order by _created_at desc limit 1`;
   if(historical.length) assert.equal((await deep.findOne(historical[0].id)).id,historical[0].id);
   await concepts.screeningDecision({conceptId:one.id,screeningResult:'more_evidence',screeningReason:'测试补证',screeningQuestions:'测试口感'},actor);
   assert.equal((await concepts.findOne(one.id)).screeningResult,'more_evidence');
   await assert.rejects(deep.createWukansanding({conceptId:one.id}),/尚未通过/);
   await concepts.screeningDecision({conceptId:one.id,screeningResult:'deep_research',screeningReason:'测试通过',screeningQuestions:'测试口感'},actor);
   const report=await deep.createWukansanding({conceptId:one.id});assert.equal(report.conceptId,one.id);assert.equal(report.version,1);
   assert.equal((await monthly.buildReportSnapshot(task.id)).conceptSummary.total,2);
   return '旧深研读取、初筛门槛、首次专项深研版本及月报；生成和采集另验';
 });
 if(process.argv.includes('--http'))await httpProof({one,two,task});
 if(failures)process.exitCode=1;
}
async function httpProof({one,two,task}){
 const port=32167,base='http://127.0.0.1:'+port;
 const password=fs.readFileSync('../本地登录信息.txt','utf8').match(/密码：([^\r\n]+)/)?.[1]?.trim();
 assert.ok(password);
 const modelCalls=[];
 model=createServer(async (request,response)=>{
   const chunks=[];
   for await(const chunk of request) chunks.push(chunk);
   const {messages}=JSON.parse(Buffer.concat(chunks));
   const input=messages.find(message=>message.role==='user').content;
   if(typeof input!=='string' || input.startsWith('{"task":"生成五看附件研究判断"')){
     response.setHeader('content-type','application/json');
     response.end(JSON.stringify({choices:[{message:{content:JSON.stringify(attachmentOpinion(input))}}]}));
     return;
   }
   modelCalls.push(input);
   const sections=input.includes('模拟无效草稿') ? [] :
     ['macro','industry','competition','product','consumer','opportunity'].map(sectionId=>({
       sectionId,heading:'独立模型验证 · '+sectionId,body:sectionId==='macro'&&input.includes('优先验证口感与消费场景')?'':'按操作人指令生成的隔离草稿 · '+sectionId,
     }));
   const direction={purpose:'验证便携加餐机会',position_people:'模型改写人群',position_market:'通勤便携零食',position_track:'烘烤米饼小包装'};
   const definition={
     'p.name':{value:'模型改写产品名称'}, 'p.pack.form':{value:'独立密封袋'},
     'p.pack.material':{value:'复合膜'}, 'place.channel':{value:'首发便利店'},
     'p.standard':{value:'GB TEST',sourceQuote:'GB TEST'},
     'profit.margin':{value:'65%',sourceQuote:'65%'},
   };
   response.setHeader('content-type','application/json');
   response.end(JSON.stringify({choices:[{message:{content:JSON.stringify({sections,direction,definition})}}]}));
 });
 await new Promise((resolve,reject)=>model.once('error',reject).listen(0,'127.0.0.1',resolve));
 const modelBase='http://127.0.0.1:'+model.address().port+'/v1';
 web=spawn(process.execPath,['dist/server/server/main.js'],{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,
   DATABASE_URL:isolatedUrl,PORT:String(port),HOST:'127.0.0.1',UPLOAD_DIR:path.join(tmp,'uploads'),
   OPENAI_API_KEY:'isolated-wukan-model',OPENAI_BASE_URL:modelBase,
   INTELLIGENCE_SCHEDULER_ENABLED:'false',WEBSITE_COLLECTION_SCHEDULER_ENABLED:'false',INTELLIGENCE_AUTO_TRANSLATE:'false'}});
 const logs=[];web.stdout.on('data',c=>logs.push(String(c)));web.stderr.on('data',c=>logs.push(String(c)));
 await check('HTTP/UI',async()=>{
   let ready=false;
   for(let i=0;i<30 && web.exitCode===null;i++){try{ready=(await fetch(base+'/login')).ok;if(ready)break;}catch{}await new Promise(ok=>setTimeout(ok,500));}
   if(!ready)throw Error(logs.join('').split('\n').slice(-15).join('\n'));
   assert.equal((await fetch(base+'/api/research-projects')).status,401);
   const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'admin@example.com',password})});
   assert.ok(login.ok,'HTTP 本机测试账户');const token=(await login.json()).token,headers={authorization:'Bearer '+token};
   assert.equal((await fetch(base+'/api/intelligence/collection-jobs/active',{headers})).status,200);
   assert.equal((await fetch(base+'/api/research-projects/'+views.meat.data.project.project_id,{headers})).status,200);
   const {chromium}=require('playwright-core');
   const executablePath=['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(x=>fs.existsSync(x));
   assert.ok(executablePath);
   const browser=await chromium.launch({executablePath,headless:true});
   try {
     const page=await browser.newPage({acceptDownloads:true,viewport:{width:1360,height:960}});
     page.setDefaultTimeout(12000);
     await page.goto(base+'/login');
     await page.locator('input[type=email]').fill('admin@example.com');await page.locator('input[type=password]').fill(password);
     await Promise.all([page.waitForURL(url=>!url.pathname.endsWith('/login')),page.locator('button[type=submit]').click()]);
     await page.goto(base+'/research-projects');
     await page.getByRole('main').getByRole('heading',{name:'五看研究',exact:true}).waitFor();
     await page.getByLabel('导入 JSON').setInputFiles(fixturePath('05_'));
     await page.getByRole('heading',{name:/导入预览/}).waitFor();
     await page.getByRole('button',{name:'查看已导入版本'}).click();
     await page.getByRole('button',{name:'方向与定义'}).click();
     await page.getByRole('heading',{name:/27 行单品定义/}).waitFor();
     await page.getByRole('button',{name:'查看果蔬鸡肉棒的单品定义',exact:true}).click();
     const singleProduct=page.getByRole('region',{name:'27 行单品定义 · 果蔬鸡肉棒',exact:true});
     await singleProduct.waitFor();
     assert.equal(await singleProduct.getByRole('combobox').count(),0);
     const matrix=page.getByRole('table').first();
     assert.equal(await matrix.getByRole('columnheader').count(),4);
     await page.getByRole('checkbox',{name:'小肉条',exact:true}).uncheck();assert.equal(await matrix.getByRole('columnheader').count(),3);
     await page.getByRole('checkbox',{name:'果蔬鸡肉棒',exact:true}).uncheck();assert.equal(await matrix.getByRole('columnheader').count(),2);
     for(const name of ['新增方向','编辑共享默认值','查看单品定义','编辑方向','应用名称','应用一句话']) {
       assert.equal(await page.getByRole('button',{name,exact:true}).count(),0);
     }
     assert.equal(await page.getByRole('link',{name:'概念卡及初筛',exact:true}).count(),0);
     const projectApi=base+'/api'+new URL(page.url()).pathname;
     const detail=await fetch(projectApi,{headers}).then(response=>response.json());
     const add=await fetch(projectApi+'/actions',{method:'POST',headers:{...headers,'content-type':'application/json'},
       body:JSON.stringify({change:detail.change,command:{type:'item',collection:'directions',
         revisionId:detail.data.project.revision_id,value:{name:'第四个隔离方向',one_liner:'矩阵第 4 列隔离样例'}}})});
     assert.equal(add.status,201);
     await page.reload();
     await page.getByRole('button',{name:'方向与定义'}).click();
     await page.getByRole('checkbox',{name:'第四个隔离方向',exact:true}).waitFor();
     assert.equal(await matrix.getByRole('columnheader').count(),5);
     const file=page.waitForEvent('download');await page.getByRole('button',{name:'导出 Word'}).click();assert.match((await file).suggestedFilename(),/\.docx$/);
     const legacyBoard=structuredClone(views.board.data);
     const oldFinding=legacyBoard.findings.find(f=>legacyBoard.project.scope.concept_finding_sources[f.finding_id]);
     oldFinding.heading+=' · 概念卡带入';
     legacyBoard.project.scope.synthesis=[{findingId:oldFinding.finding_id,heading:oldFinding.heading,linkCount:0}];
     await connection`update wukan_revisions set payload=${JSON.stringify(legacyBoard)}::jsonb where id=${legacyBoard.project.revision_id}`;
     await page.goto(base+'/research-projects/'+legacyBoard.project.project_id);
     await page.getByRole('heading',{name:'五看看板',exact:true}).waitFor();
     assert.equal(await page.getByRole('heading',{name:'证据与附件',exact:true}).count(),0);
     for(const name of ['生成收敛草稿','自定义子模块','新增研究判断']){
       assert.equal(await page.getByRole('button',{name,exact:true}).count(),0);
     }
     assert.equal(await page.getByRole('heading',{name:'最近保存的五看收敛',exact:true}).count(),0);
     assert.ok(await page.getByRole('button',{name:'新增条目',exact:true}).count());
     assert.equal(await page.getByLabel('上传原件',{exact:true}).count(),0);
     assert.equal(await page.getByText(/概念卡带入/).count(),0);
     const cardLink=page.getByRole('link',{name:'查看来源概念卡',exact:true}).first();
     await cardLink.waitFor();
     assert.match(await cardLink.getAttribute('href'),/\/concepts\//);
     await page.getByText('未归入板块的附件（1）',{exact:true}).click();
     const legacyDownload=page.waitForEvent('download');
     await page.getByText('legacy-unassigned.txt',{exact:true}).locator('..').getByRole('button',{name:'下载附件'}).click();
     assert.equal((await legacyDownload).suggestedFilename(),'legacy-unassigned.txt');
     assert.equal(await page.getByRole('button',{name:'证据与产品 MAP',exact:true}).count(),0);
     assert.equal(await page.getByText('市场指标、消费者研究与产品 MAP',{exact:true}).count(),0);
     await page.getByLabel('看机会上传证据',{exact:true}).setInputFiles({name:'browser-evidence.txt',
       mimeType:'text/plain',buffer:Buffer.from('浏览器上传证据回填样例')});
     const finding=page.getByRole('heading',{name:'证据解析 · 看机会',exact:true});
     await finding.waitFor();
     const analysisCard=finding.locator('../..');
     await analysisCard.getByText('研判：根据看机会资料建立可对照的验证条件。',{exact:true}).waitFor();
     assert.equal(await page.getByText('浏览器上传证据回填样例',{exact:true}).count(),0);
     assert.equal(await page.getByRole('heading',{name:/附件摘录/}).count(),0);
     const row=page.getByText('browser-evidence.txt',{exact:true}).first().locator('..');
     const download=page.waitForEvent('download');
     await row.getByRole('button',{name:'下载附件'}).click();
     assert.equal((await download).suggestedFilename(),'browser-evidence.txt');
     const wordRow=page.getByText('报告.docx',{exact:true}).first().locator('..');
     await wordRow.getByRole('button',{name:'查看附件'}).click();
     await page.getByRole('dialog').getByText(/Word 证据原文隔离样例/).waitFor();
     await page.keyboard.press('Escape');
     await page.getByRole('button',{name:'方向与定义',exact:true}).click();
     const definition=page.getByRole('table').filter({has:page.getByRole('columnheader',{name:'具体要求',exact:true})});
     await definition.waitFor();
     assert.deepEqual(await definition.getByRole('columnheader').allTextContents(),['维度','具体元素','具体要求','操作']);
     assert.equal(await definition.locator('tbody tr').count(),27);
     assert.equal(await definition.getByText(/旧定义/).count(),0);
     assert.equal(await definition.getByRole('button',{name:'编辑',exact:true}).count(),27);
     await page.goto(base+'/monthly-tasks');await page.getByRole('button',{name:'五看研究',exact:true}).first().waitFor();
     await page.goto(base+'/deep-research');await page.waitForURL(base+'/research-projects');
     await check('HTTP/UI · 单卡五看生成',async()=>{
       const screening=async id=>(await connection`select screening_result from concept_cards where id=${id}`)[0].screening_result;
       const submit=body=>fetch(base+'/api/research-projects/generate',{
         method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body),
       });
       const openPrompt=async()=>{
         await page.getByRole('button',{name:'更新状态',exact:true}).click();
         const dialog=page.getByRole('dialog');
         await dialog.getByLabel('状态',{exact:true}).selectOption({label:'生成五看研究'});
         await dialog.getByRole('button',{name:'查看生成提示词'}).click();
         await dialog.getByRole('heading',{name:'五看研究生成提示词'}).waitFor();
         return dialog;
       };
       const before=await screening(two.id);
       await page.goto(base+'/concepts/'+two.id);
       let dialog=await openPrompt();
       assert.equal(await page.getByRole('button',{name:'启动五看验证',exact:true}).count(),0);
       assert.match(await dialog.getByLabel('生成提示词',{exact:true}).inputValue(),/看宏观/);
       await dialog.getByRole('button',{name:'取消',exact:true}).click();
       assert.equal(await screening(two.id),before);
       assert.equal(modelCalls.length,0);

       const failedId=randomUUID();
       const failed=await submit({conceptId:two.id,requestId:failedId,prompt:'模拟无效草稿'});
       assert.equal(failed.status,400);
       assert.match(await failed.text(),/五看内容不完整/);
       assert.equal(await screening(two.id),before);
       assert.equal((await connection`select count(*)::int n from wukan_projects where id=${failedId}`)[0].n,0);

       async function generate(dialog,concept,editedPrompt) {
         await dialog.getByLabel('生成提示词',{exact:true}).fill(editedPrompt);
         const request=page.waitForRequest(req=>req.method()==='POST' && req.url().endsWith('/api/research-projects/generate'));
         await dialog.getByRole('button',{name:'确认生成',exact:true}).click();
         const body=(await request).postDataJSON();
         assert.equal(body.conceptId,concept.id);
         const retry=submit(body);
         await page.waitForURL(base+'/research-projects/'+body.requestId,{timeout:15000});
         await page.getByRole('heading',{name:'五看看板',exact:true}).waitFor();
         await page.getByRole('heading',{name:'独立模型验证 · consumer',exact:true}).waitFor();
         assert.equal((await retry).status,201);
         assert.equal(await screening(concept.id),'deep_research');
         const sent=modelCalls.filter(call=>call.includes(editedPrompt));
         assert.equal(sent.length,1);
         const details=JSON.parse(sent[0].split('\n\n所选概念卡资料\n')[1]);
         assert.equal(details.name,concept.name);
         const view=await fetch(base+'/api/research-projects/'+body.requestId,{headers}).then(result=>result.json());
         assert.deepEqual(view.data.project.existing_concept_ids,[concept.id]);
         assert.equal(view.data.project.scope.wukan_generation.prompt,editedPrompt);
         assert.equal(view.data.findings.filter(f=>f.heading.startsWith('独立模型验证')).length,concept.id===two.id?5:6);
         if(concept.id===two.id){
           assert.ok(view.data.findings.some(f=>f.section_id==='macro' && f.body.includes('宏观假设，待核验')));
           await page.getByText(/宏观假设，待核验/).waitFor();
         }
         const [direction]=view.data.directions;
         assert.equal(direction.purpose,'验证便携加餐机会');
         assert.equal(direction.position_people,'通勤人群');
         assert.equal(direction.position_market,'通勤便携零食');
         assert.equal(direction.position_track,'烘烤米饼小包装');
         assert.equal(direction.product_name,concept.name);
         const design=Object.fromEntries(direction.definition_items.map(item=>[item.row_id,item]));
         assert.equal(design['p.pack.form'].value,'独立密封袋');
         assert.equal(design['p.pack.material'].fill_status,'draft');
         assert.match(design['p.standard'].value,/^业务参考：(?!.*GB TEST)/);
         assert.match(design['profit.margin'].value,/^业务参考：(?!.*65%)/);
         assert.equal(core.definitionRows(direction,view.data).filter(row=>row.value).length,27);
         assert.equal(design['p.pack.spec'].value,'20g/袋');
         assert.ok(design['profit.retail_price'].value.includes('19.9'));
         const knownWeight=concept.id===one.id;
         const [price]=direction.price_options;
         assert.equal(price.net_weight,knownWeight?20:undefined);
         assert.equal(core.pricePer100g(price).min?.toFixed(2) ?? null,knownWeight?'99.50':null);
         await page.getByRole('button',{name:'方向与定义',exact:true}).click();
         await page.getByRole('heading',{name:'27 行单品定义',exact:true}).waitFor();
         await page.getByRole('cell',{name:/验证便携加餐机会/}).waitFor();
         await page.getByRole('cell',{name:'独立密封袋',exact:true}).waitFor();
         assert.equal(await page.getByRole('region',{name:'27 行单品定义',exact:true}).getByRole('combobox').count(),0);
         const priceRow=page.getByRole('row',{name:/规格与百克价/});
         const priceCell=await priceRow.innerText();
         assert.match(priceCell,knownWeight?/99\.50–124\.50 \/ 100g/:/百克价待补/);
         await page.getByRole('button',{name:'编辑战略目的',exact:true}).click();
         const matrixEditor=page.getByRole('form',{name:'编辑方向字段'});
         assert.equal(await matrixEditor.getByRole('textbox').count(),1);
         await matrixEditor.getByRole('textbox').fill('隔离环境修改战略目的');
         await matrixEditor.getByRole('button',{name:'保存',exact:true}).click();
         await page.getByRole('cell',{name:/隔离环境修改战略目的/}).waitFor();
         const changed=await fetch(base+'/api/research-projects/'+body.requestId,{headers}).then(result=>result.json());
         assert.deepEqual(changed.data.directions[0],{...direction,purpose:'隔离环境修改战略目的'});
         const row=page.getByRole('row').filter({has:page.getByRole('cell',{name:'包装 形式',exact:true})});
         await row.getByRole('button',{name:'编辑',exact:true}).click();
         const definitionEditor=page.getByRole('form',{name:'编辑单品定义'});
         assert.equal(await definitionEditor.getByRole('textbox').count(),1);
         assert.equal(await definitionEditor.getByRole('combobox').count(),0);
         await definitionEditor.getByRole('textbox').fill('独立密封袋，便于分食');
         await definitionEditor.getByRole('button',{name:'保存',exact:true}).click();
         await row.getByRole('cell',{name:'独立密封袋，便于分食',exact:true}).waitFor();
         const saved=await fetch(base+'/api/research-projects/'+body.requestId,{headers}).then(result=>result.json());
         const updated=saved.data.directions[0].definition_items.find(item=>item.row_id==='p.pack.form');
         assert.deepEqual(updated,{...design['p.pack.form'],value:'独立密封袋，便于分食'});
         await priceRow.getByRole('button',{name:'编辑规格与百克价',exact:true}).click();
         const priceEditor=page.getByRole('form',{name:'编辑规格与百克价',exact:true});
         await priceEditor.getByRole('textbox',{name:'规格名称'}).fill('隔离验收规格');
         await priceEditor.getByRole('spinbutton',{name:'净重',exact:true}).fill(knownWeight?'40':'20');
         if(!knownWeight){
           await priceEditor.locator('label').filter({hasText:'净重口径'}).locator('select').selectOption('one_unit');
           await priceEditor.getByRole('spinbutton',{name:'每包装件数',exact:true}).fill('4');
           await priceEditor.getByRole('spinbutton',{name:'价格',exact:true}).fill('21.2');
         }
         await priceEditor.getByRole('button',{name:'保存',exact:true}).click();
         const expectedPrice=knownWeight?/49\.75–62\.25 \/ 100g/:/26\.5000 \/ 100g/;
         await priceRow.getByText(expectedPrice).waitFor();
         await page.reload();
         await page.getByRole('button',{name:'方向与定义',exact:true}).click();
         await priceRow.getByText(expectedPrice).waitFor();
         assert.match(await priceRow.innerText(),/隔离验收规格/);
       }
       await generate(await openPrompt(),two,'优先验证口感与消费场景。');

       await page.goto(base+'/research-projects?taskId='+task.id);
       const main=page.getByRole('main');
       await main.getByRole('button',{name:'选择概念卡'}).waitFor();
       for(const label of ['研究入口','项目标题','跟踪品类','品类','负责人','状态','版本号']) {
         assert.equal(await main.getByLabel(label,{exact:true}).count(),0);
       }
       assert.equal(await page.getByRole('link',{name:/自动生成/}).count(),0);
       await main.getByRole('button',{name:'选择概念卡'}).click();
       dialog=page.getByRole('dialog');
       await dialog.getByRole('radio',{name:new RegExp(two.name)}).check();
       await dialog.getByRole('radio',{name:new RegExp(one.name)}).check();
       assert.equal(await dialog.locator('input[type="radio"]:checked').count(),1);
       await dialog.getByRole('button',{name:'查看生成提示词'}).click();
       await generate(dialog,one,'优先比较参考产品与小规格。');
       await page.goto(base+'/auto-generation');
       await page.waitForURL(base+'/monthly-tasks');
       return '两处入口、方向矩阵、27 行定义、规格与百克价、拒绝无依据数据、失败和取消无写入、重试不重复生成';
     });
   } finally {await browser.close();}
   return '认证接口、采集状态、样例预览/导入、浏览器矩阵、Word 下载和原有两个入口';
 });
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{
 if(web && web.exitCode===null){web.kill();await new Promise(resolve=>{web.once('exit',resolve);setTimeout(resolve,2500).unref();});}
 if(model)await new Promise(resolve=>model.close(resolve));
 if(connection)await connection.end();
 if(/^fmcg_wukan_test_[a-f0-9]{32}$/.test(database))await admin.unsafe('DROP DATABASE IF EXISTS '+database+' WITH (FORCE)');
 await admin.end();
 // Only this test's OS-generated directory contains the temporary database dump and upload.
 const resolved=path.resolve(tmp);
 if(path.dirname(resolved)===path.resolve(os.tmpdir()) && path.basename(resolved).startsWith('wukan-acceptance-'))fs.rmSync(resolved,{recursive:true,force:true});
});
