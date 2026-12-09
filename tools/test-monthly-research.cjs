'use strict';
// Isolated integration harness. Only schema definitions are copied from the configured local database.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const postgres=require('postgres'),{drizzle}=require('drizzle-orm/postgres-js');
process.loadEnvFile('.env');
const root=path.resolve(__dirname,'../dist/server/server');
const {ConceptsService}=require(root+'/modules/concepts/concepts.service'),{MonthlyTasksService}=require(root+'/modules/monthly-tasks/monthly-tasks.service');
const {CreateMonthlyTaskDto}=require(root+'/modules/monthly-tasks/dto/create-monthly-task.dto');
const {AutoGenerationService}=require(root+'/modules/auto-generation/auto-generation.service');
const {investigate,summarize,plan}=require(root+'/modules/concepts/segment-research');
const {plainToInstance}=require('class-transformer'),{validateOrReject}=require('class-validator');
const {AiService}=require(root+'/ai-service/ai.service'),{StructuredParserService}=require(root+'/ai-service/structured-parser.service');
process.env.RESEARCH_ARCHIVE_DIR=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'research-test-'));
const tables=require(root+'/database/schema');
const live=process.argv.includes('--live'), ui=process.argv.includes('--ui');
const schema='research_test_'+randomUUID().replaceAll('-','');
if(!['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname))throw Error('此脚本仅使用本地测试库');
const admin=postgres(process.env.DATABASE_URL,{max:1,onnotice(){}}), conn=postgres(process.env.DATABASE_URL,{connection:{search_path:schema},onnotice(){}}), db=drizzle(conn);
const taskService=new MonthlyTasksService(db);
const growth='OPP-2099-0001',overseas='OPP-2099-0002';
const names=['海苔夹心米饼','番茄谷物卷','芝麻薄脆','糙米方糕','柑橘米酥球','烤米沙拉杯','紫米夹心棒','玉米叠片','南瓜米糕条','山药薄饼','紫菜米圈','海盐米角'];
let cursor=0,failOnce=false,expanded=0;
let releaseLastBatch;
const calls=[];
const editedPrompt='优先探索便携小包装，按咬感区分方向。';
const focusFromFixture='围绕独立小袋米饼，对比单手取食和包装份量。';
const fixture={async parseToJson(context,spec){
  calls.push({context,spec});
  if(spec.includes('返回 {candidates:')){
    const {count,brief,themes}=JSON.parse(context);assert.ok(JSON.stringify(themes).includes(overseas));assert.ok(JSON.stringify(themes).includes(growth));
    return {candidates:Array.from({length:count},()=>{
      const name=names[cursor++];assert.ok(name);return {name,segment:brief.segments[0],entry:'试验市场中观察到米饼销量增幅，值得验证新品',reference:'日本样例原味米饼',familiar:'米饼的烤米香',change:name+'的结构带来不同咬感',occasion:'下午加餐',purchase:'顾客可能因'+name+'的层次感改选',unknown:'目标价格下是否愿意改选',test:'盲品和货架选择测试',previous:'结合往期验证结果重新比较体验',edges:[{code:growth,claim:'growth',relation:'支持',basis:'样例期线上米饼销量同比增长12%',boundary:'只限该渠道和时期'},{code:overseas,claim:'difference',relation:'部分支持',basis:'日本上市案例采用分层烘烤',boundary:'上市不能证明销量或本地购买意愿'}]};
    })};
  }
  if(spec.includes('只展开输入中唯一的候选方向')){
    expanded++;if(failOnce&&expanded===1){failOnce=false;throw Error('模拟第一批中断')}
    const c=JSON.parse(context).candidate;
    return {name:c.name,oneLiner:c.change,dimProductSolution:{base:'米',texture:'酥脆',rdHypothesis:'可购置分层烘烤设备后测试质构'},dimKeyHypothesis:{lowCostValidation:c.test}};

  }
  const codes=[...new Set(context.match(/OPP-2099-\d+/g)||[])];
  return {summary:codes.join(' ')+' 样例资料；上市依据限于上市，销量依据限于对应市场、渠道和观察期。'};
}};
const ai=new AiService({get:key=>process.env[key]});
const service=new ConceptsService(db,live?ai:{isConfigured:()=>true},live?new StructuredParserService(ai):fixture,taskService);
const queuedBenchmarks = [];
const benchmarkCalls = new Map();
let holdFirstBenchmark;
service.enqueueBenchmarkResearch=id=>queuedBenchmarks.push(id);
if (!live) service.lookupBenchmarks=async (concept, old, signal)=>{
  assert.ok(signal instanceof AbortSignal);
  benchmarkCalls.set(concept.name,(benchmarkCalls.get(concept.name)||0)+1);
  if (concept.name===names[0] && holdFirstBenchmark) await holdFirstBenchmark;
  const missingGlobal=concept.name==='番茄谷物卷';
  return {
    alternatives:{
      ...old, domesticCompetitors:'样例国内米饼', domesticCompetitorSourceUrl:'https://fixture.invalid/domestic',
      globalBenchmark:missingGlobal?null:{brandAndProduct:'Sample rice crisp',sourceUrl:'https://fixture.invalid/global'},
    },
    summary:{checkedAt:new Date().toISOString(),issue:missingGlobal?'全球标杆暂无可核实的具体产品。可重新检索缺失资料。':null},
  };
};
const getTask=(count,month='2099-01')=>plainToInstance(CreateMonthlyTaskDto,{monthLabel:month,priorityCategories:'米饼',targetConceptCount:count});
async function setup(){
  await admin.unsafe('CREATE SCHEMA '+schema);
  for(const t of ['monthly_tasks','concept_cards','decision_records','opportunity_items','opportunity_item_sources','trend_signals','auto_generation_runs','validation_tasks','deep_research_reports','proposals','intelligence_sources'])
    await admin.unsafe('CREATE TABLE '+schema+'.'+t+' (LIKE public.'+t+' INCLUDING ALL)');
  for(const ddl of fs.readFileSync('database/monthly-research.sql','utf8').split(';').filter(s=>s.trim()))await conn.unsafe(ddl);
  const values=Array.from({length:86},(_,i)=>{
    const ko=i===0,international=i===1,related=i<42,code='OPP-2099-'+String(i+1).padStart(4,'0'),cn=related?'米饼':'厨房水槽';
    return {stableCode:code,title:ko?'线上米饼样本销量同比增长12%':international?'日本米饼品牌推出分层烘烤米饼':cn+'观察'+i,
      coreFacts:ko?'2025年中国线上渠道米饼销量112万包，上年同期100万包，同比增长12%。此为固定验收样例。':international?'日本样例品牌推出原味分层米饼，保留烤米香。报道仅确认上市，未披露销售额。':cn+'研究样本 '+i+'。'+(related?'不同厚度影响咬感和风味释放。'.repeat(8):'水槽材质反馈。'),
      region:international?'日本':'中国',eventRegion:international?'日本':'中国',sourceName:'验收样例',sourceUrl:'https://fixture.invalid/'+i,contentType:'industry_media',objectName:cn,unconfirmedItems:'',weilongImplication:'',deletedCode:'',dataStatisticalPeriod:ko?'2025全年对2024全年':'未披露',createdAt:new Date(Date.UTC(2025,0,i+1)),publishDate:'2025-12-31',channelTags:ko?['线上']:[],isDemo:i===84,deletedAt:i===85?new Date():null};
  });await db.insert(tables.opportunityItems).values(values);
  await db.insert(tables.trendSignals).values([{title:'米饼风味研究',source:'样例研究',coreData:'烤米香',implication:'质构待验证',category:'米饼'},{title:'米饼预置示例',source:'系统',coreData:'预置',implication:'',category:'米饼',isPreset:true}]);
}
async function jobDone(job){job=await job;while(job.status==='running')await new Promise(ok=>setTimeout(ok,30));return job}
async function browserProof(taskId,cardId,create=false){
  const {ConceptsController}=require(root+'/modules/concepts/concepts.controller');
  const imageAi = {async chatCompletion(messages) {
    assert.equal(messages[1].type, 'image_url');
    assert.match(messages[1].image_url.url, /^data:image\/png;base64,/);
    assert.ok(messages[0].text.includes('米饼'));
    return focusFromFixture;
  }};
  const controller = new ConceptsController(service, imageAi);
  let submitted;
  const express=require('express'),app=express(); app.use(express.json());
  app.get('/api/concepts/research/settings',async(q,r)=>r.json(await service.trackingDefaults()));
  app.post('/api/concepts/task-generation-jobs',async(q,r)=>{try{
    const body=plainToInstance(CreateMonthlyTaskDto,q.body);await validateOrReject(body);
    submitted=await controller.startTaskGeneration(body);r.json(submitted);
  }catch(e){r.status(400).json({message:String(e)})}});
  const upload = require('multer')();
  app.post('/api/concepts/research/focus-from-image', upload.single('image'), async(q,r,next) => {
    try { r.json(await controller.focusFromImage(q.file,q.body.categories,q.body.focus)); }
    catch (err) { next(err); }
  });
  app.post('/api/concepts/export-word', async(q,r,next) => {
    try {
      const result = await controller.exportWord(q.body,r);
      r.setHeader('Content-Type', result.getHeaders().type);
      r.setHeader('Content-Disposition', result.getHeaders().disposition);
      result.getStream().pipe(r);
    } catch (err) { next(err); }
  });
  app.patch('/api/concepts/:id/sections/:section', async(q,r,next) => {
    try { r.json(await controller.updateSection(q.params.id,q.params.section,q.body.fields,{user:{id:'fixture'}})); }
    catch (err) { next(err); }
  });
  app.get('/api/concepts/task-generation-jobs/:id',(q,r)=>r.json(service.getTaskGeneration(q.params.id)));
  app.get('/api/auth/me',(q,r)=>r.json({id:'fixture',name:'验收用户'}));
  app.post('/api/concepts/research/runs/:id/confirm-candidates',async(q,r)=>{try {
    r.json(await service.confirmCandidates(q.params.id,q.body.count));
  } catch(e){r.status(409).json({message:e.message})}});
  app.get('/api/concepts/research/progress',async(q,r)=>r.json(await service.researchProgress()));
  app.get('/api/concepts/research/task/:id',async(q,r)=>r.json(await service.researchRuns(q.params.id)));
  app.get('/api/concepts/:id/benchmark-status',async(q,r)=>r.json(await service.benchmarkStatus(q.params.id)));
  app.get('/api/concepts/:id/regulatory-check',(q,r)=>r.json({findings:[],sources:[],status:'pending'}));
  app.get('/api/concepts/categories',async(q,r)=>r.json(await service.listCategories()));
  app.delete('/api/concepts/:id',async(q,r)=>r.json(await service.remove(q.params.id)));
  app.get('/api/concepts/:id',async(q,r)=>r.json(await service.findOne(q.params.id)));
  app.get('/api/monthly-tasks/:id',async(q,r)=>r.json(await taskService.findOne(q.params.id)));
  app.get('/api/monthly-tasks',async(q,r)=>r.json(await taskService.findAll({page:1,pageSize:50})));
  const {ConceptListQueryDto}=require(root+'/modules/concepts/dto/concept-list-query.dto');
  app.get('/api/concepts',async(q,r)=>r.json(await service.findAll(plainToInstance(ConceptListQueryDto,q.query))));
  app.get('/api/*',(q,r)=>r.json({}));
  app.use(express.static('dist/client'));app.get('*',(q,r)=>r.sendFile(path.resolve('dist/client/index.html')));
  const server=await new Promise(ok=>{const srv=app.listen(0,'127.0.0.1',()=>ok(srv))});
  let b;try{
    b=await require('playwright-core').chromium.launch({channel:'msedge',headless:true});
    const page=await b.newPage();
    await page.addInitScript(()=>{
      localStorage.setItem('auth_token','fixture');
      Object.defineProperty(document,'hidden',{get:()=>false});
    });
    const base='http://127.0.0.1:'+server.address().port;
    if(create === 'delete' || create === 'delete-detail'){
      const card = await service.findOne(cardId);
      const button = page.getByRole('button', { name: '删除概念卡“' + card.name + '”', exact: true });
      const href=create === 'delete-detail' ? '/concepts/'+cardId : '/concepts?taskId='+taskId;
      await page.goto(base+href);
      page.once('dialog',dialog=>dialog.dismiss());
      await button.click();
      assert.equal(page.url(),base+href);
      await button.waitFor();
      page.once('dialog',dialog=>dialog.accept());
      await button.click();
      await page.getByText('概念卡已删除',{exact:true}).waitFor();
      await button.waitFor({state:'detached'});
      await page.reload();
      await page.getByRole('main').getByRole('heading',{name:'概念池',exact:true}).waitFor();
      assert.equal((await service.findByIds([cardId])).length,0);
      return;
    }
    if(create === 'confirm'){
      await page.goto(base+'/monthly-tasks');
      await page.getByRole('button',{name:'确定生成 4 张概念卡'}).waitFor();
      await page.getByRole('button',{name:/查看和编辑2099-05/}).click();
      await page.getByRole('dialog').getByRole('button',{name:'确定生成 4 张概念卡'}).click();
      await page.getByText(/3 \/ 4 张草稿/).waitFor();
      releaseLastBatch();
      await page.waitForURL('**/concepts?taskId=*');
      return;
    }
    if(create){
      const originalParse=fixture.parseToJson;
      let release, finishBenchmark;
      const gate=new Promise(resolve=>{release=resolve});
      holdFirstBenchmark=new Promise(resolve=>{finishBenchmark=resolve});
      fixture.parseToJson=async (...args)=>{await gate;return originalParse(...args)};
      try {
      await page.goto(base+'/monthly-tasks');
      await page.getByRole('button',{name:'新建月度任务'}).click();
      await page.getByLabel('跟踪品类').fill('米饼');await page.getByLabel('生成新品概念卡数量').fill('6');
      await page.getByLabel('商品参考图').setInputFiles({
        name:'fixture.png', mimeType:'image/png',
        buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z21sAAAAASUVORK5CYII=','base64'),
      });
      await page.getByRole('button',{name:'根据图片生成侧重'}).click();
      await page.getByText(focusFromFixture,{exact:true}).waitFor();
      await page.getByRole('button',{name:'填入本月侧重'}).click();
      assert.equal(await page.getByLabel('本月侧重（选填）').inputValue(),focusFromFixture);
      await page.getByRole('button',{name:'创建月度任务'}).click();
      const prompt = page.getByRole('dialog',{name:'确认概念卡生成提示词'});
      assert.match(await prompt.getByLabel('生成提示词').inputValue(), /机会储备库/);
      assert.equal(submitted,undefined,'提示词确认前不创建任务');
      await prompt.getByLabel('生成提示词').fill(editedPrompt);
      await prompt.getByRole('button',{name:'返回任务'}).click();
      await page.getByRole('button',{name:'创建月度任务'}).click();
      assert.equal(await prompt.getByLabel('生成提示词').inputValue(),editedPrompt);
      await prompt.getByRole('button',{name:'保存提示词并生成'}).click();
      await page.waitForFunction(()=>Boolean(sessionStorage.getItem('monthly-task:pending-concepts')));
      await page.reload();
      await page.getByRole('button',{name:/查看和编辑/}).first().click();
      await page.getByRole('dialog').waitFor();
      release();
      await page.getByRole('dialog').getByText(/联网检索国内竞品与全球标杆.*5 \/ 6/).waitFor();
      assert.equal(submitted.status,'running');
      assert.equal((await service.findAll({monthlyTaskId:submitted.task.id})).total,0,'联网检索完成前不发布草稿');
      finishBenchmark();
      await page.waitForURL('**/concepts?taskId=*').catch(async e => {throw Error(e.message+'; job='+submitted?.status+' '+(submitted?.error||'')+'; UI='+ (await page.locator('body').innerText()).slice(-900))});
      assert.ok(submitted);
      const job = await jobDone(submitted);
      const id = job.conceptIds[0];
      const firstSaved = await service.findOne(id);
      assert.equal(firstSaved.dimAlternativesAndSwitch.domesticCompetitors,'样例国内米饼');
      assert.equal(firstSaved.dimAlternativesAndSwitch.globalBenchmark.brandAndProduct,'Sample rice crisp');
      assert.equal((await service.benchmarkStatus(id)).status,'idle');
      const partial = await service.findOne(job.conceptIds[1]);
      assert.ok(partial.dimAlternativesAndSwitch.domesticCompetitorSourceUrl);
      assert.match((await service.benchmarkStatus(partial.id)).error,/全球标杆暂无可核实/);
      assert.ok(!job.conceptIds.some(id=>queuedBenchmarks.includes(id)),'发布后不再加入竞品队列');
      const edited = '改为海苔夹心与清淡烤米香。';
      await page.goto(base+'/concepts/'+id);
      await page.getByRole('button',{name:'编辑概念名称与一句话描述'}).waitFor();
      assert.equal(await page.getByRole('button',{name:/^编辑/}).count(),10);
      await page.getByRole('button',{name:'编辑概念名称与一句话描述'}).click();
      await page.getByRole('dialog').getByLabel('一句话描述').fill(edited);
      await page.getByRole('button',{name:'保存板块'}).click();
      await page.getByText('板块已保存',{exact:true}).waitFor();
      assert.equal((await service.findOne(id)).oneLiner,edited);
      await page.getByRole('button',{name:'编辑产品定义'}).click();
      const productEditor = page.getByRole('dialog',{name:'编辑产品定义'});
      await productEditor.getByLabel('胚体 · 质构').fill('两层薄脆');
      await productEditor.getByRole('button',{name:'保存板块'}).click();
      await productEditor.waitFor({state:'hidden'});
      const changed = await service.findOne(id);
      assert.equal(changed.dimProductSolution.definition['胚体/质构'].design,'两层薄脆');
      assert.equal(changed.dimProductSolution.texture,'酥脆');
      assert.equal(changed.generationQuality.research.facts.length,2);
      await assert.rejects(service.updateSection(id,'name',{oneLiner:{previous:'过时草稿',value:'覆盖'}}),
        error=>error.getStatus()===409);
      await assert.rejects(service.updateSection(id,'name',{screeningResult:{previous:'',value:'hold'}}),
        error=>error.getStatus()===400);
      await page.reload();
      await page.getByText(edited,{exact:true}).first().waitFor();
      const poolUrl = base+'/concepts?taskId='+job.task.id;
      await page.goto(poolUrl);
      const rename = page.getByRole('dialog',{name:'修改概念卡名称'});
      await page.getByRole('button',{name:'修改概念卡名称「'+changed.name+'」',exact:true}).click();
      assert.equal(page.url(),poolUrl,'列表改名不跳详情');
      assert.equal(await rename.getByLabel('概念名称').inputValue(),changed.name);
      assert.equal(await rename.getByLabel('一句话描述').count(),0);
      await rename.getByLabel('概念名称').fill('   ');
      assert.equal(await rename.getByRole('button',{name:'保存名称'}).isDisabled(),true);
      await rename.getByRole('button',{name:'取消'}).click();
      assert.equal((await service.findOne(id)).name,changed.name);
      await page.getByRole('button',{name:'修改概念卡名称「'+changed.name+'」',exact:true}).click();
      const listName = changed.name+'（列表改名）';
      await rename.getByLabel('概念名称').fill('  '+listName+'  ');
      await rename.getByRole('button',{name:'保存名称'}).click();
      await rename.waitFor({state:'hidden'});
      await page.getByRole('heading',{name:listName,exact:true}).click();
      await page.getByRole('heading',{name:listName,level:1,exact:true}).waitFor();
      await page.getByRole('button',{name:'修改概念卡名称',exact:true}).click();
      const detailName = changed.name+'（详情改名）';
      await rename.getByLabel('概念名称').fill(detailName);
      await rename.getByRole('button',{name:'保存名称'}).click();
      await page.getByRole('heading',{name:detailName,level:1,exact:true}).waitFor();
      const renamed = await service.findOne(id);
      assert.equal(renamed.name,detailName);
      assert.equal(renamed.oneLiner,edited);
      await page.goto(poolUrl);
      const first = page.getByRole('checkbox',{name:'选择导出 '+detailName,exact:true});
      await first.check();
      const one = page.waitForEvent('download');
      await page.getByRole('button',{name:/导出 Word/}).click();
      const single = await one;
      assert.equal(single.suggestedFilename(),detailName+'.docx');
      const word = await require('jszip').loadAsync(fs.readFileSync(await single.path()));
      const document = await word.file('word/document.xml').async('string');
      assert.ok(document.includes(detailName));
      assert.match(document,/8 机会逻辑图与证据边界/);
      assert.match(document,/判断依据/);
      assert.match(document,/适用边界：上市不能证明销量或本地购买意愿/);
      assert.match(document,/来源事实摘录：/);
      assert.match(document,/r:embed="rIdGraph1"/);
      assert.match(await word.file('word/_rels/document.xml.rels').async('string'),/media\/opportunity-graph-1\.png/);
      const png = await word.file('word/media/opportunity-graph-1.png').async('nodebuffer');
      assert.equal(png.toString('ascii',1,4),'PNG');
      const other = await service.findOne(job.conceptIds[1]);
      await page.getByRole('checkbox',{name:'选择导出 '+other.name,exact:true}).check();
      const batch = page.waitForEvent('download');
      await page.getByRole('button',{name:/导出 Word/}).click();
      const downloaded = await batch;
      assert.match(downloaded.suggestedFilename(), /\.zip$/);
      const archive = await require('jszip').loadAsync(fs.readFileSync(await downloaded.path()));
      const docs = Object.values(archive.files).filter(file => file.name.endsWith('.docx'));
      assert.equal(docs.length,2);
      const rawText = await Promise.all(docs.map(async file =>
        (await require('mammoth').extractRawText({buffer:await file.async('nodebuffer')})).value));
      assert.ok(rawText.some(text => text.includes(edited) && text.includes('机会逻辑图与证据边界')));

      const allTask = await taskService.create(getTask(16,'2098-02'));
      const seeds = Array.from({length:16},(_,index)=>({
        monthlyTaskId:allTask.id, name:'全选样本 '+String(index+1).padStart(2,'0'),
        category:index<14?'筛选命中':'筛选排除', oneLiner:'用于回归筛选跨页批量导出',
      }));
      await service.batchCreate(seeds);
      await page.goto(base+'/concepts?taskId='+allTask.id);
      const category = page.getByRole('combobox',{name:'品类',exact:true});
      await category.selectOption('筛选命中');
      await page.getByText(/共 14 个概念/).waitFor();
      await page.getByRole('button',{name:'全选筛选结果'}).click();
      await page.getByRole('button',{name:'导出 Word（14）',exact:true}).waitFor();
      await page.getByRole('button',{name:'下一页'}).click();
      await page.waitForFunction(()=>document.querySelectorAll('input[aria-label^="选择导出"]').length===2);
      const later = page.getByRole('checkbox',{name:/^选择导出/});
      assert.equal(await later.count(),2);
      assert.equal(await later.nth(0).isChecked(),true);
      assert.equal(await later.nth(1).isChecked(),true);
      const excluded = (await later.first().getAttribute('aria-label')).replace('选择导出 ','');
      await later.first().uncheck();
      const allDownload = page.waitForEvent('download');
      await page.getByRole('button',{name:'导出 Word（13）',exact:true}).click();
      const totalZip = await require('jszip').loadAsync(fs.readFileSync(await (await allDownload).path()));
      const filenames=Object.keys(totalZip.files).filter(name=>name.endsWith('.docx'));
      assert.equal(filenames.length,13);
      assert.ok(!filenames.some(name=>[excluded,'全选样本 15','全选样本 16'].some(title=>name.includes(title))));
      await category.selectOption('筛选排除');
      await page.getByText(/共 2 个概念/).waitFor();
      assert.equal(await page.getByRole('button',{name:'导出 Word',exact:true}).isDisabled(),true);
      console.log('Pre-publication benchmarks PASS: 5/6 progress, unpublished while waiting, verified results and partial status included at publish');
      console.log('Concept rename and Word export PASS: evidence and graph PNG embedded, all matching pages, one opted out, new filters clear selection');
      return job;
      } finally {release();finishBenchmark();holdFirstBenchmark=undefined;fixture.parseToJson=originalParse}
    }
    await page.goto(base+'/concepts/'+cardId);await page.getByText('本期提案依据',{exact:true}).waitFor();const graph = page.getByRole('img', {name:'机会资料通过判断推导至概念的逻辑图'});
    await graph.waitFor();
    assert.equal(await graph.locator('g[role="link"]').filter({hasText:overseas}).count(),1);
    assert.ok(await graph.locator('path title').filter({hasText:'反证 · 购买测试方向相反'}).count());
    assert.equal(await graph.locator('g title').filter({hasText:'评审决定：纳入本月交付'}).count(),0);
    assert.equal(await graph.locator('g title').filter({hasText:'目标价下改选偏弱'}).count(),0);
    assert.equal(await page.getByText(/评审与验证记录|修正证据或登记评审/).count(),0);
    await page.getByText('查看关联资料的支持与边界',{exact:true}).click();
    await page.getByText('适用边界：仅适用于样本',{exact:true}).waitFor();
    assert.equal(await page.getByRole('columnheader',{name:'技术可行性'}).count(),0);
    await page.route('**/api/concepts/'+cardId, async route=>{
      const data=await service.findOne(cardId), r=data.generationQuality.research;
      r.events=[];
      r.candidate.edges=[{...r.candidate.edges[0],claim:'entry'}];
      await route.fulfill({json:data});
    });
    await page.reload();
    await graph.waitFor();
    assert.equal(await graph.locator('g').count(),3,'one source, one matching claim, one concept');
    assert.equal(await graph.locator('g title').filter({hasText:'细分进入主张'}).count(),1);
    assert.equal(await graph.locator('path[marker-end]').count(),2);
    await page.goto(base+'/monthly-tasks');
    const task = page.getByRole('button',{name:/查看和编辑/}).filter({hasText:/交付 2\/6/});
    await task.getByRole('button',{name:'研究底稿',exact:true}).click();
    await page.getByText('候选产品比较',{exact:true}).waitFor();
    console.log('UI PASS: first-fold, judgment chain, product definition, 2/6 and dossier');
  }finally{await b?.close();server.close()}
}
async function main(){
  await setup();const dto=getTask(live?1:6);await validateOrReject(dto);
  if(live){
    if(!ai.isConfigured())throw Error('没有真实模型配置');
    const result=await service.createTaskAndGenerate(dto);
    const card=await service.findOne(result.conceptIds[0]);
    console.log(JSON.stringify({live:true,name:card.name,candidate:card.generationQuality.research.candidate},null,2));return;
  }
  // A slow provider must not delay the saved-task acknowledgement.
  let unblock;
  const gate = new Promise(resolve => { unblock = resolve; });
  const probeDto = getTask(1,'2099-04');
  probeDto.submissionId = randomUUID();
  const parseFixture = fixture.parseToJson;
  fixture.parseToJson = async () => { await gate; return { summary: '' }; };
  const begin = performance.now();
  const accepted = await service.startTaskGeneration(probeDto);
  assert.ok(accepted.task.id);
  assert.equal(accepted.status,'running');
  assert.equal((await service.startTaskGeneration(probeDto)).id,accepted.id);
  console.log('Saved-task acknowledgement (model held open):', Math.round(performance.now()-begin),'ms');
  unblock();
  await jobDone(accepted);
  fixture.parseToJson = parseFixture;
  const [probeRun] = await service.researchRuns(accepted.taskId);
  assert.ok(probeRun.summaries.every(g => g.text.includes('资料摘录')));
  const long = await summarize(probeRun.dossier, async () => ({summary: '有效摘要。'.repeat(2000)}));
  assert.ok(long.length && long.every(g => g.text.length <= 2400));
  // Large dossiers retain every source without sending recursive summary requests.
  const featured = probeRun.dossier.facts.find(f=>f.code===growth);
  const patent = { ...featured, code:'OPP-2099-0301', id:randomUUID(), title:'指定早期米饼调研', published:'2010-01-01',
    topics:['增长依据'], source:'样例调研', quote:'米饼在指定渠道的销量同比增长12%。' };
  const large = { ...probeRun.dossier, brief:{...probeRun.dossier.brief,explicit:[patent.code]},
    facts:[...Array.from({length:760},(_,i)=>({...featured,id:randomUUID(),code:'LARGE-'+i,topics:['增长依据'],
      title:'米饼零售跟踪样例'+i,source:'主要媒体', published:'2025-01-01'})),patent] };
  const fast = await summarize(large, async () => {throw Error('大资料库无需逐批请求模型');});
  assert.equal(fast.length,1);
  assert.equal(fast[0].codes.length,761);
  assert.ok(fast[0].text.length <= 2400);
  assert.match(fast[0].text,/OPP-2099-0301.*销量同比增长12%/);
  const reusedLarge = await summarize(large, async () => {throw Error('大资料库应复用已保存摘录');},
    fast.map(g=>({...g,reusedFrom:'earlier-run'})));
  assert.equal(reusedLarge[0].reusedFrom,'earlier-run');
  await plan(large,fast,1,[],async(context,spec)=>{
    assert.ok(spec.startsWith('返回 {candidates:'));
    const parsed=JSON.parse(context);
    assert.ok(parsed.specifiedEvidence.some(f=>f.code===patent.code));
    return {candidates:[{name:'米饼样品',segment:'米饼',entry:'例',reference:'例',familiar:'例',change:'例',occasion:'例',purchase:'例',
      unknown:'例',test:'例',edges:[{code:patent.code,claim:'entry',relation:'部分支持',basis:'指定早期资料',boundary:'指定渠道'}]}]};
  });
  console.log('Large dossier PASS: 761 sources retained, user-selected evidence in planning, zero model summary requests');
  const start=ui?await browserProof(null,null,true):await jobDone(service.startTaskGeneration(dto));assert.equal(start.status,'completed',start.error);
  const taskId=start.taskId, ids=start.conceptIds, [run]=await service.researchRuns(taskId);
  if (ui) {
    assert.equal(run.dossier.brief.focus,focusFromFixture);
    const [storedRun] = await conn`select request from monthly_research_runs where id=${run.id}`;
    assert.equal(storedRun.request.generationPrompt,editedPrompt);
    const relevant = calls.filter(call => call.spec.includes('返回 {candidates:') || call.spec.includes('只展开输入中唯一的候选方向'));
    assert.equal(relevant.filter(call => call.context.includes(editedPrompt)).length,7);
  }
  assert.equal(ids.length,6);assert.equal(run.dossier.scanned,85);assert.equal(run.dossier.facts.length,43);
  assert.equal(run.dossier.facts.some(f=>f.title.includes('水槽')),false);
  const ranked=await conn`select stable_code,row_number() over(order by _created_at desc) as rank from opportunity_items where not is_demo and deleted_at is null`;
  console.log('A/B', {total:run.dossier.scanned,hits:run.dossier.facts.length,growthRank:ranked.find(r=>r.stable_code===growth).rank,overseasRank:ranked.find(r=>r.stable_code===overseas).rank,batches:expanded});
  assert.ok(run.summaries.find(g=>g.topic==='海外标杆').codes.includes(overseas));
  assert.ok(run.candidates.every(c=>c.edges.some(e=>e.code===growth)));
  assert.ok(run.dossier.facts.filter(f=>f.kind==='opportunity').every(f=>calls.some(c=>c.context.includes(f.code))));
  assert.ok(calls.filter(c=>c.spec.includes('只展开输入中唯一的候选方向')).every(c=>c.context.includes(overseas)));
  // Reproduce 1204 at planning time, including a wrong category, a malformed edge list, and a valid peer.
  const seed=run.candidates[0];
  const sample=(name,segment,edges)=>({...seed,name,segment,edges,change:name+'的体验差异'});
  const inputs=[sample('原样保留',seed.segment,seed.edges),sample('修复品类',seed.segment+'细分',seed.edges),sample('无效引用',seed.segment,{})];
  let correctionCalls=0;
  const repaired=await plan(run.dossier,run.summaries,3,[],async(context,spec)=>{
    if(spec.startsWith('返回 {repairs:')){
      correctionCalls++;
      assert.deepEqual(JSON.parse(context).invalid.map(i=>i.index),[1,2]);
      return {repairs:[{index:1,candidate:{...inputs[1],segment:seed.segment}},{index:2,candidate:{...inputs[2],edges:[]}}]};
    }
    return {candidates:inputs};
  });
  assert.equal(correctionCalls,1);
  assert.deepEqual(repaired.candidates.map(c=>c.name),['原样保留','修复品类']);
  assert.ok(repaired.compared.some(c=>c.name==='无效引用' && c.reason.includes('edges')));
  console.log('1204 planning PASS: repaired one category, kept valid peer, rejected unsubstantiated repair and recorded the shortfall');
  const explicit=await investigate(db,{segments:['米饼'],focus:'',explicit:['OPP-2099-0045']});
  assert.ok(explicit.facts.some(f=>f.code==='OPP-2099-0045'));
  await assert.rejects(investigate(db,{segments:['米饼'],focus:'',explicit:['OPP-2099-0085']}));
  await assert.rejects(investigate(db,{segments:['米饼'],focus:'',explicit:['OPP-2099-0086']}));
  const discovery=await service.discover('米饼');assert.ok(discovery.gap);assert.ok(!discovery.ranking);
  const o=run.dossier.facts.find(f=>f.code===overseas);assert.ok(o.marketStage.includes('上市'));assert.ok(!o.marketStage.includes('商业表现数字'));
  for(const [i,id] of ids.entries()){
    const c=await service.findOne(id);assert.equal(c.generationQuality.research.candidate.id,'C'+(i+1));assert.ok(c.dimProductSolution.rdHypothesis.includes('购置'));assert.ok(!/\d/.test(c.dimProductSolution.nutritionTarget));
  }
  for(const id of ids.slice(0,2))await service.recordReview(id,{type:'评审决定',claim:'decision',text:'交付并测试',delivery:'纳入本月交付',action:'继续验证'},'fixture');
  for(const [claim,text] of [['difference','盲测咬感获得认可'],['purchase','目标价下改选偏弱']])await service.recordReview(ids[0],{type:'验证结果',claim,text},'fixture');
  await service.recordReview(ids[0],{type:'证据归因',claim:'purchase',text:'用户更偏好原产品',edge:{claim:'purchase',code:overseas,relation:'反证',basis:'购买测试方向相反',boundary:'仅适用于样本'}},'fixture');
  const untouched=await service.findOne(ids[0]);await service.regenerateLogicGraph(ids[0]);assert.deepEqual((await service.findOne(ids[0])).generationQuality.research,untouched.generationQuality.research);
  const p=(await service.researchProgress()).find(p=>p.id===taskId);assert.deepEqual([p.selected,p.generated,p.target],[2,6,6]);console.log('C/D/E/F/G PASS: 6 assigned directions, 2/6 delivered, opposing outcomes retained');
  if(ui)await browserProof(taskId,ids[0]);
  await service.replaceOne(ids[5]);assert.deepEqual((await service.findOne(ids[0])).generationQuality.research,untouched.generationQuality.research);
  const increase=await jobDone(await service.startTaskIncrease(taskId,{expectedTargetConceptCount:6,targetConceptCount:7}));assert.equal(increase.status,'completed',increase.error);
  assert.ok((await service.researchRuns(taskId)).every(r=>r.dossier.facts.some(f=>f.code===overseas)));
  const next=await taskService.create(getTask(1,'2099-02'));const auto=new AutoGenerationService(db,taskService,service);
  const autoResult=await auto.runAutoGeneration(next.id,'manual');assert.equal(autoResult.status,'success',autoResult.errorMessage);assert.ok(calls.some(c=>c.context.includes('目标价下改选偏弱')));const [reuse]=await service.researchRuns(next.id);assert.ok(reuse.dossier.priorRuns.includes(run.id));assert.ok(reuse.summaries.some(g=>g.reusedFrom));
  const legacy=await taskService.create(getTask(2,'2098-01'));const [legacyCard]=await service.batchCreate([{monthlyTaskId:legacy.id,name:'历史米糕',category:'米饼'}]);assert.equal((await service.findOne(legacyCard.id)).name,'历史米糕');
  await service.createDecision({conceptId:legacyCard.id,stage:'screening',decision:'保留',reason:'旧记录',nextSteps:'',reEvaluateCondition:''},randomUUID());assert.equal((await service.getDecisions(legacyCard.id)).length,1);
  cursor=0;const oldNames=names.splice(0,names.length,'黑米酥糖','花椒锅巴','紫薯米丸','荞麦饼干','葱香脆筒','苹果酥挞');expanded=0;failOnce=true;
  const failed=await jobDone(service.startTaskGeneration(Object.assign(getTask(6,'2099-03'),{generationPrompt:editedPrompt})));assert.equal(failed.status,'failed');const [retry]=await service.researchRuns(failed.taskId);
  const [checkpoint]=await conn`select drafts from monthly_research_runs where id=${retry.id}`;
  assert.ok(checkpoint.drafts.length>0 && checkpoint.drafts.every(c=>c.generationQuality.research.candidate.id!=='C1'));
  const completedBenchmarkCalls = new Map(checkpoint.drafts.map(card=>[card.name,benchmarkCalls.get(card.name)]));
  assert.ok(checkpoint.drafts.every(card=>card.generationQuality.benchmarkResearch?.checkedAt));
  const beforeResume=expanded;
  assert.equal((await conn`select count(*)::int as n from concept_cards where monthly_task_id=${failed.taskId}`)[0].n,0);
  const beforeRetryCalls = calls.length;
  const concurrent=await Promise.allSettled([service.resumeRun(retry.id),service.resumeRun(retry.id)]);assert.ok(concurrent.some(x=>x.status==='fulfilled'));await service.resumeRun(retry.id);
  assert.equal(expanded-beforeResume,6-checkpoint.drafts.length,'恢复时只重做缺失单卡');
  for(const [name,count] of completedBenchmarkCalls) assert.equal(benchmarkCalls.get(name),count,'续跑复用已保存的竞品检索');
  assert.ok(calls.slice(beforeRetryCalls).filter(call=>call.spec.includes('只展开输入中唯一的候选方向')).every(call=>call.context.includes(editedPrompt)));
  assert.equal((await conn`select count(*)::int as n from concept_cards where monthly_task_id=${failed.taskId}`)[0].n,6);console.log('E/G/H PASS: isolated replacement, append, automatic, historical decision, second batch resume and concurrent retry');
  const distinct = ['山楂果丹皮','蜂蜜面包干','椰子蛋卷','芋泥夹心糕','陈皮梅饼','桂圆酥条','紫苏姜片','芝士玉米球'];
  let offered = 0, planningCalls=0;
  const savedParse = fixture.parseToJson;
  const gateLast = new Promise(ok=>{releaseLastBatch=ok});
  fixture.parseToJson = async (context,spec) => {
    if(spec.includes('返回 {candidates:')){
      planningCalls++;
      const input=JSON.parse(context);input.count=4;
      names.splice(cursor,0,...distinct.slice(offered,offered+4));offered+=4;
      return {...await savedParse(JSON.stringify(input),spec),shortfallReason:'仅有四个具备依据的不同方向'};
    }
    if(ui && spec.includes('只展开输入中唯一的候选方向') && JSON.parse(context).candidate.id==='C4')await gateLast;
    return savedParse(context,spec);
  };
  const partialTask=await taskService.create(getTask(10,'2099-05'));
  const beforePartial=await service.batchCreate(['乌梅山药泥','海带丝','糯米藕','奶酪棒','八宝粥','绿豆糕','盐焗花生','玉竹茶','芝麻汤圆','黑糖年糕'].map(name=>({monthlyTaskId:partialTask.id,name})));
  assert.equal(beforePartial.length,10);
  const partial=await jobDone(service.startTaskIncrease(partialTask.id,{expectedTargetConceptCount:10,targetConceptCount:15}));
  assert.equal(partial.status,'awaiting_confirmation',partial.error);
  const [offer]=await service.researchRuns(partialTask.id);
  assert.equal(offer.candidates.length,4);assert.equal(offer.status,'awaiting_confirmation');
  assert.equal((await taskService.findOne(partialTask.id)).targetConceptCount,10);
  assert.equal(offer.card_ids.length,0);
  await assert.rejects(service.resumeRun(offer.id));await assert.rejects(service.confirmCandidates(offer.id,3));
  if(ui)await browserProof(partialTask.id,null,'confirm');else await service.confirmCandidates(offer.id,4);
  const cards=(await service.confirmCandidates(offer.id,4)).concepts;
  assert.equal(cards.length,4);assert.equal(planningCalls,1);
  assert.deepEqual(cards.map(c=>c.name).sort(), offer.candidates.map(c=>c.name).sort());
  assert.equal((await taskService.findOne(partialTask.id)).targetConceptCount,14);
  assert.equal((await service.researchProgress()).find(p=>p.id===partialTask.id).generated,14);
  const initial=await jobDone(service.startTaskGeneration(getTask(5,'2099-06')));
  assert.equal(initial.status,'awaiting_confirmation',initial.error);
  const [initialRun]=await service.researchRuns(initial.taskId);
  await service.confirmCandidates(initialRun.id,4);
  assert.equal((await taskService.findOne(initial.taskId)).targetConceptCount,4);
  console.log('Partial confirmation PASS: original 4 proposals reused, append 10+4=14, initial 5→4, repeated confirmation idempotent, intermediate 3/4 shown');

  names.splice(cursor,0,'藕片卷','莓果冻干粒','南瓜籽软棒','酸奶山楂糕','玉米蒸饺','腰果薄瓦片','山药蔬菜饼','竹笋脆丁','芒果糯米糍','菌菇米线');
  let active=0,peak=0,wrongName=true;
  fixture.parseToJson=async (context,spec)=>{
    if(!spec.includes('只展开输入中唯一的候选方向')) return savedParse(context,spec);
    const id=JSON.parse(context).candidate.id;
    if(id==='C2' && wrongName){wrongName=false;return {name:'错误的方向',oneLiner:'不应保存',dimProductSolution:{base:'不应保存'}};}
    peak=Math.max(peak,++active);
    try { await new Promise(resolve=>setTimeout(resolve,id==='C1'?200:25)); return await savedParse(context,spec); }
    finally { active--; }
  };
  const ten=await jobDone(service.startTaskGeneration(getTask(10,'2099-07')));
  assert.equal(ten.status,'completed',ten.error);
  assert.equal(peak,5);
  const stored=await service.findByIds(ten.conceptIds);
  assert.ok(stored.every(c=>c.oneLiner===c.generationQuality.research.candidate.change));
  assert.deepEqual(stored.map(c=>c.generationQuality.research.candidate.id),Array.from({length:10},(_,i)=>'C'+(i+1)));
  // Exercise the same deletion used by the pool and detail, with an existing decision and a shared opportunity.
  const target=legacyCard.id, keep=ten.conceptIds[0];
  await conn`update opportunity_items set linked_concept_ids=array[${target}::uuid,${keep}::uuid] where stable_code=${growth}`;
  if(ui) await browserProof(legacy.id,target,'delete'); else await service.remove(target);
  await service.remove(target);
  await assert.rejects(service.findOne(target),e=>e.getStatus()===404);
  assert.equal((await service.getDecisions(target)).length,1);
  assert.deepEqual((await conn`select linked_concept_ids from opportunity_items where stable_code=${growth}`)[0].linked_concept_ids,[keep]);
  assert.equal((await service.researchProgress()).find(p=>p.id===legacy.id).generated,0);
  if(ui) await browserProof(ten.taskId,ten.conceptIds[1],'delete-detail'); else await service.remove(ten.conceptIds[1]);
  const [afterDelete]=await service.researchRuns(ten.taskId);
  assert.equal(afterDelete.card_ids[1],null);
  assert.equal(afterDelete.card_ids[2],ten.conceptIds[2]);
  assert.equal((await service.researchProgress()).find(p=>p.id===ten.taskId).run.cardIds.length,9);
  console.log('Deletion PASS: linked card removed, decision and unrelated opportunity link retained, repeated delete succeeds');
  console.log('10 cards PASS: five concurrent single-card requests without echoed IDs, mismatched product retried, candidate order preserved after out-of-order completion');

}
main().catch(e=>{console.error(e.message,e.cause?.message||'',e.stack?.split('\n').slice(1,4).join('\n'));process.exitCode=1}).finally(async()=>{await conn.end();if(/^research_test_[a-f0-9]{32}$/.test(schema))await admin.unsafe('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();fs.rmdirSync(process.env.RESEARCH_ARCHIVE_DIR)});
