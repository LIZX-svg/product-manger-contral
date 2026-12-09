import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { and, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import { conceptCards, opportunityItems, opportunityItemVersions, validationTasks } from '../../database/schema';
import { FileStorageService } from '../../file-storage/file-storage.service';
import { ConceptsService } from '../concepts/concepts.service';
import { StructuredParserService } from '../../ai-service/structured-parser.service';
import { completeness, definitionRows, wukanTemplates } from '@shared/wukan/analysis';
import type { WukanPackage } from '@shared/wukan/types';
import { readProductDefinition } from '@shared/product-definition';
import { entityKeys, normalizeEvidenceUrl, uuidPattern, validateWukan, wukanWarnings } from './wukan-validation';
import { boardModule, conceptBoardSections, fillConceptFindings, isBoardSection } from './wukan-board';
import type { WukanGenerationDto } from './wukan-generation.dto';
import { boardAnalysisBytes, extractBoardFile, inspectBoardFile, type BoardFile } from './wukan-attachment';
import { applyManualEdit, clearPrivateScope, logChange, type Command } from './wukan-edit';
import { applyGeneratedDirection, directionOutputSpec } from './wukan-direction-draft';
import { fillDefinitionReferences } from './wukan-definition-reference';
import { analyzeBoardAttachment, legacyAttachmentExcerpt, type AttachmentResult } from './wukan-attachment-analysis';

type Db = Pick<PostgresJsDatabase,'execute'|'select'>;
type Revision = {id:string;project_id:string;revision_number:number;change_number:number;payload:WukanPackage;finalized_at:string | null};
const fail = (message:string): never => { throw new BadRequestException(message); };
const missing = (message:string): never => { throw new NotFoundException(message); };
const now = () => new Date().toISOString();
const str = (value:unknown, field:string) => typeof value==='string' && value.trim() ? value.trim() : fail(field+'必填');
const id = (value:unknown) => typeof value==='string' && uuidPattern.test(value) ? value : fail('工作台记录 ID 无效');
const list = (value:unknown):string[] => Array.isArray(value) && value.every(v=>typeof v==='string') ? [...new Set(value)] : fail('关联记录须为列表');
const hash = (data:Buffer | string) => createHash('sha256').update(data).digest('hex');
const stableJson = (input:unknown):string => JSON.stringify(input,(_, v:unknown)=>
  v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))) : v);
const append = (old:string[]|undefined, value:string) => [...new Set([...(old ?? []),value])];

@Injectable()
export class WukanService implements OnModuleInit {
  private readonly pendingGenerations = new Map<string, { fingerprint: string; promise: Promise<{projectId:string}> }>();

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db:PostgresJsDatabase,
    private readonly concepts:ConceptsService,private readonly storage:FileStorageService,
    private readonly parser:StructuredParserService) {}

  async onModuleInit() {
    const migration=await readFile(join(process.cwd(),'database','wukan-research.sql'),'utf8');
    await this.db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('fmcg:wukan:migrate'))`);
      for(const statement of migration.split(';').map(s=>s.trim()).filter(Boolean)) await tx.execute(sql.raw(statement));
    });
  }

  private async revision(db:Db, projectId:string, revisionId?:string):Promise<Revision> {
    const where=revisionId?sql` AND id=${id(revisionId)}`:sql``;
    const [row]=await db.execute(sql`SELECT * FROM wukan_revisions WHERE project_id=${id(projectId)}${where} ORDER BY revision_number DESC LIMIT 1`);
    return (row as unknown as Revision) ?? missing('研究项目或版本不存在');
  }
  private async lock(db:Db, projectId:string) {
    const [row]=await db.execute(sql`SELECT id FROM wukan_projects WHERE id=${id(projectId)} FOR UPDATE`);
    if(!row) missing('研究项目不存在');
  }
  private async save(db:Db,current:Revision,data:WukanPackage,finalizedBy?:string) {
    data.project.updated_at=now();
    if(finalizedBy){data.project.finalized_at=data.project.updated_at;data.project.finalized_by=finalizedBy;}
    validateWukan(data);
    await this.external(db,data,current.payload);
    const [row]=await db.execute(sql`UPDATE wukan_revisions SET payload=${JSON.stringify(data)}::jsonb,change_number=change_number+1,
      finalized_at=${data.project.finalized_at ?? null}::timestamptz,updated_at=now() WHERE id=${current.id} RETURNING *`);
    return this.view(db,row as unknown as Revision);
  }

  private async external(db:Db,p:WukanPackage,old?:WukanPackage) {
    const prevConcepts=new Set([...(old?.project.existing_concept_ids ?? []),...(old?.directions.flatMap(d=>d.concept_id?[d.concept_id]:[]) ?? [])]);
    const get=async (table:string,ids:string[],previous:Iterable<string>,label:string)=>{
      const known=new Set(previous), wanted=[...new Set(ids.filter(k=>!known.has(k)).map(id))];
      if(!wanted.length) return;
      const rows=await db.execute(sql`SELECT id::text AS id FROM ${sql.identifier(table)}
        WHERE id::text IN (${sql.join(wanted.map(x=>sql`${x}`),sql`,`)})${table==='concept_cards'?sql` AND deleted_at IS NULL`:sql``}`);
      const absent=wanted.filter(v=>!rows.some(row=>row.id===v));
      if(absent.length) fail(label+'引用不存在：'+absent.join('、'));
    };
    await get('monthly_tasks',p.project.monthly_task_ids ?? [],old?.project.monthly_task_ids ?? [],'月度任务');
    await get('concept_cards',[...(p.project.existing_concept_ids ?? []),...p.directions.flatMap(d=>d.concept_id?[d.concept_id]:[])],prevConcepts,'概念');
    for(const runId of (p.project.research_run_ids ?? []).filter(v=>!old?.project.research_run_ids?.includes(v))) {
      const [row]=await db.execute(sql`SELECT task_id FROM monthly_research_runs WHERE id=${id(runId)}`);
      if(!row || !p.project.monthly_task_ids?.includes(String(row.task_id))) fail('研究批次不属于关联任务');
    }
    for(const e of p.evidence_refs) if(e.opportunity_item_id && !old?.evidence_refs.some(x=>x.evidence_id===e.evidence_id &&
      x.opportunity_item_id===e.opportunity_item_id && x.opportunity_version===e.opportunity_version && x.opportunity_code===e.opportunity_code)) {
      const [row]=await db.select({code:opportunityItems.stableCode}).from(opportunityItemVersions)
        .innerJoin(opportunityItems,eq(opportunityItems.id,opportunityItemVersions.itemId))
        .where(and(eq(opportunityItemVersions.itemId,id(e.opportunity_item_id)),eq(opportunityItemVersions.version,e.opportunity_version ?? 0)));
      if(!row || (e.opportunity_code && e.opportunity_code!==row.code)) fail('机会资料版本无法回查：'+e.evidence_id);
    }
    for(const g of p.gaps) if(g.existing_validation_task_id && !old?.gaps.some(x=>x.existing_validation_task_id===g.existing_validation_task_id && x.target_id===g.target_id)) {
      const [v]=await db.execute(sql`SELECT concept_id FROM validation_tasks WHERE id=${id(g.existing_validation_task_id)}`);
      if(!v || g.target_kind!=='concept' || !p.directions.some(d=>d.direction_id===g.target_id && d.concept_id===v.concept_id))
        fail('验证任务必须属于目标概念');
    }
  }

  async list(query:{category?:string;owner?:string;status?:string;version?:string;taskId?:string;conceptId?:string}) {
    const filters:SQL[]=[];
    if(query.category?.trim()) filters.push(sql`r.payload #>> '{project,category_label}' ILIKE ${'%'+query.category.trim()+'%'}`);
    if(query.owner?.trim()) filters.push(sql`r.payload #>> '{project,owner_id}' ILIKE ${'%'+query.owner.trim()+'%'}`);
    if(query.status) filters.push(sql`r.payload #>> '{project,status}'=${query.status}`);
    if(query.taskId) filters.push(sql`r.payload #> '{project,monthly_task_ids}' ? ${id(query.taskId)}`);
    if(query.conceptId) filters.push(sql`r.payload #> '{project,existing_concept_ids}' ? ${id(query.conceptId)}`);
    const where=filters.length?sql`WHERE ${sql.join(filters,sql` AND `)}`:sql``;
    const versions=query.version?sql`WHERE revision_number::text=${query.version}`:sql``;
    const rows=await this.db.execute(sql`SELECT r.payload->'project' AS project,r.payload->'gaps' AS gaps
      FROM (SELECT DISTINCT ON (project_id) * FROM wukan_revisions ${versions} ORDER BY project_id,revision_number DESC) r ${where}
      ORDER BY r.updated_at DESC LIMIT 250`);
    return rows.map(row=>{const active=(row.gaps as WukanPackage['gaps']).filter(g=>['pending','in_progress','filled_pending_review'].includes(g.status));
      return {project:row.project,pending:active.length,critical:active.filter(g=>g.blocking).map(g=>g.metric_name)};});
  }

  private async fillBoardFromLinkedCards(db: Db, source: WukanPackage) {
    const ids = [...new Set([...(source.project.existing_concept_ids ?? []), ...source.directions.map(d => d.concept_id)]
      .filter((key): key is string => typeof key === 'string' && uuidPattern.test(key)))];
    if (!ids.length) return source;
    const cards = await db.select().from(conceptCards).where(and(inArray(conceptCards.id, ids), isNull(conceptCards.deletedAt)));
    const data = structuredClone(source);
    fillConceptFindings(data, cards);
    return data.findings.length > source.findings.length ? data : source;
  }

  async get(projectId: string, revisionId?: string) {
    const revision = await this.revision(this.db, projectId, revisionId);
    if (revision.finalized_at || await this.fillBoardFromLinkedCards(this.db, revision.payload) === revision.payload) {
      return this.view(this.db, revision);
    }
    return this.db.transaction(async tx => {
      await this.lock(tx, projectId);
      const current = await this.revision(tx, projectId);
      if (current.id !== revision.id || current.finalized_at) {
        return this.view(tx, revisionId ? await this.revision(tx, projectId, revisionId) : current);
      }
      const data = await this.fillBoardFromLinkedCards(tx, current.payload);
      return data === current.payload ? this.view(tx, current) : this.save(tx, current, data);
    });
  }
  private async view(db:Db,revision:Revision) {
    const data=revision.payload;
    const history=await db.execute(sql`SELECT id,revision_number,finalized_at,updated_at FROM wukan_revisions WHERE project_id=${revision.project_id} ORDER BY revision_number DESC`);
    const readOnly=Boolean(revision.finalized_at || history[0]?.id!==revision.id);
    const legacy=data.project.scope?.legacy_definitions as Record<string,Record<string,{design:string}>> | undefined;
    const designs=data.directions.map(d=>{
      const entries=legacy?.[d.direction_id] ?? {};
      return {directionId:d.direction_id,legacy:entries,rows:definitionRows(d,data,entries)};
    });
    return {data,change:revision.change_number,readOnly,history,designs,warnings:wukanWarnings(data),completeness:completeness(data),
      feishu:'飞书接口未配置，可下载 Word 或 JSON'};
  }

  private newProject(body:Command,user:string,projectId:string=randomUUID()): WukanPackage {
    const revisionId=randomUUID(),stamp=now();
    const category=str(body.category_label,'跟踪品类');
    return {schema_version:'2.0',package_id:'workbench-'+revisionId,
      project:{project_id:projectId,revision_id:revisionId,revision_number:1,title:str(body.title,'项目标题'),
        category_key:body.category_key || category,category_label:category,structure_variant:body.structure_variant ?? 'A',
        status:'draft',entry_type:body.entry_type, stage:body.entry_type==='existing_concept'?'concept_screening':'exploration',
        monthly_task_ids:list(body.monthly_task_ids ?? []),research_run_ids:[],existing_concept_ids:[],owner_id:body.owner_id || user,created_at:stamp,updated_at:stamp},
      findings:[],evidence_refs:[],evidence_links:[],metrics:[],benchmarks:[],surveys:[],directions:[],gaps:[],decisions:[],assets:[]};
  }

  async create(body:Command,user:string) {
    const data=this.newProject(body,user);
    return this.db.transaction(async tx=>{
      for(const conceptId of list(body.concept_ids ?? [])) await this.linkConcept(tx,data,conceptId);
      if(body.entry_type==='existing_concept' && !data.directions.length)
        data.directions.push({direction_id:randomUUID(),name:str(body.concept_name,'概念名称'),one_liner:str(body.one_liner,'一句话描述')});
      return this.saveNewProject(tx,data,user);
    });
  }

  private async saveNewProject(db:Db,data:WukanPackage,user:string) {
    validateWukan(data);
    await this.external(db,data);
    await db.execute(sql`INSERT INTO wukan_projects(id,created_by) VALUES (${data.project.project_id},${user})`);
    return this.insert(db,data);
  }

  generate(input:WukanGenerationDto,user:string) {
    const conceptId=id(input.conceptId).toLowerCase(), requestId=id(input.requestId).toLowerCase();
    const prompt=str(input.prompt,'生成提示词');
    const fingerprint=hash(JSON.stringify([user,conceptId,prompt]));
    const pending=this.pendingGenerations.get(requestId);
    if(pending) {
      if(pending.fingerprint!==fingerprint) throw new ConflictException('本次提交的提示词已变化，请重新提交');
      return pending.promise;
    }
    const promise=this.generateProject(conceptId,requestId,prompt,fingerprint,user)
      .finally(()=>this.pendingGenerations.delete(requestId));
    this.pendingGenerations.set(requestId,{fingerprint,promise});
    return promise;
  }

  private async generatedProject(db:Db,requestId:string,fingerprint:string) {
    const [row]=await db.execute(sql`SELECT r.payload #>> '{project,scope,wukan_generation,fingerprint}' AS fingerprint
      FROM wukan_projects p LEFT JOIN wukan_revisions r ON r.project_id=p.id AND r.revision_number=1 WHERE p.id=${requestId}`);
    if(!row) return null;
    if(row.fingerprint!==fingerprint) throw new ConflictException('此提交编号已使用，请重新提交');
    return {projectId:requestId};
  }

  private async generateProject(conceptId:string,requestId:string,prompt:string,fingerprint:string,user:string) {
    const existing=await this.generatedProject(this.db,requestId,fingerprint);
    if(existing) return existing;
    const conceptMatch=and(eq(conceptCards.id,conceptId),isNull(conceptCards.deletedAt));
    const [card]=await this.db.select().from(conceptCards).where(conceptMatch);
    if(!card) return missing('概念卡不存在');
    const sections=conceptBoardSections(card);
    const sectionIds=sections.map(section=>section.sectionId);
    const response=await this.parser.parseToJson<{sections?:unknown;direction?:unknown;definition?:unknown}>(
      '操作人确认的生成提示词\n'+prompt+'\n\n所选概念卡资料\n'+JSON.stringify({
        name:card.name,category:card.category,description:card.oneLiner,sections,
      }),
      '输出一个包含 sections、direction、definition 三个字段的 JSON 对象。'
      +'sections 是数组，每项为 { "sectionId": "...", "heading": "...", "body": "..." }。'
      +'按这些章节 ID 各输出一条：'+sectionIds.join(', ')+ '。其中 macro、industry 属于宏观与行业组。'
      +'按操作人的提示词撰写中文研究草稿，每条正文不超过 1800 字。所附概念卡内容是资料。'
      +'只根据给出的资料形成判断和验证计划。不要虚构数字、来源、市场结论或试验结果。'
      +'缺资料的章节说明待补项。宏观须基于消费预算、使用场景或外部条件给出待核验的假设和验证方法。保留事实、推测与待验证事项的区分。'
      +directionOutputSpec,
    );
    const generated=new Map<string,{heading:string;body:string}>();
    const entries=response?.sections;
    if(!Array.isArray(entries)) return fail('模型没有返回五看章节，请重试');
    for(const item of entries) {
      if(!item || !isBoardSection(item.sectionId) || generated.has(item.sectionId)
        || typeof item.heading!=='string' || typeof item.body!=='string') fail('模型返回的五看章节格式有误，请重试');
      generated.set(item.sectionId,{
        heading:item.heading.trim().slice(0,120),
        body:item.body.trim().slice(0,2000),
      });
    }
    if(generated.size!==sectionIds.length || ![...generated.values()].some(item=>item.body)) fail('模型返回的五看内容不完整，请重试');

    const result=await this.db.transaction(async tx=>{
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${requestId}, 2))`);
      if(await this.generatedProject(tx,requestId,fingerprint)) return {projectId:requestId,changed:false};
      const [current]=await tx.select().from(conceptCards).where(conceptMatch).for('update');
      if(!current) return missing('概念卡不存在');
      if(current.updatedAt.getTime()!==card.updatedAt.getTime()) throw new ConflictException('生成期间概念卡已更新，请重新生成');
      const data=this.newProject({type:'create',title:card.name+'五看研究',category_label:card.category,entry_type:'existing_concept'},user,requestId);
      const screening=await this.concepts.writeScreeningDecision(tx,{conceptId,screeningResult:'deep_research'},user);
      data.project.stage='deep_research';
      data.project.status='researching';
      for(const section of sectionIds) {
        const item=generated.get(section)!;
        if(!item.body) continue;
        data.findings.push({
          finding_id:randomUUID(),section_id:section,module_id:boardModule(section),
          heading:item.heading || '五看研究草稿',body:item.body,claim_type:'hypothesis',fill_status:'draft',strength:'insufficient',
        });
      }
      const direction=await this.linkConcept(tx,data,conceptId);
      applyGeneratedDirection(direction,card,response.direction,response.definition);
      fillDefinitionReferences(data,direction);
      data.project.scope={...data.project.scope,wukan_generation:{conceptId,prompt,fingerprint,generated_at:now()}};
      await this.saveNewProject(tx,data,user);
      return {projectId:requestId,changed:screening.changed};
    });
    if(result.changed) this.concepts.refreshScreeningProgress(card.monthlyTaskId);
    return {projectId:result.projectId};
  }

  private async insert(db:Db,data:WukanPackage) {
    const p=data.project;
    const [row]=await db.execute(sql`INSERT INTO wukan_revisions(id,project_id,revision_number,parent_revision_id,payload)
      VALUES (${p.revision_id},${p.project_id},${p.revision_number},${p.parent_revision_id ?? null},${JSON.stringify(data)}::jsonb) RETURNING *`);
    return this.view(db,row as unknown as Revision);
  }

  private async linkConcept(db:Db,data:WukanPackage,conceptId:string) {
    const [c]=await db.select().from(conceptCards).where(and(eq(conceptCards.id,id(conceptId)),isNull(conceptCards.deletedAt)));
    if(!c) return missing('概念卡不存在');
    fillConceptFindings(data, [c]);
    const existing=data.directions.find(d=>d.concept_id===c.id);
    if(existing) return existing;
    const key=randomUUID();
    const direction:WukanPackage['directions'][number]={direction_id:key,concept_id:c.id,name:c.name,one_liner:c.oneLiner,product_category:c.category,
      audience:c.targetAudience,scenario_task:c.scenarioAndTask,differentiation:c.differentiation,risks:c.redLinesAndUncertainty,
      need_claim:c.demandEvidence,reference_alternatives:c.alternativesAndSwitch,
      health_target:c.dimHealthTarget as Record<string,unknown> | null,regulatory_review:c.dimRegulatoryCheck as Record<string,unknown> | null,
      ...(['deep_research','more_evidence','hold'].includes(c.screeningResult ?? '')?{screening:c.screeningResult as 'deep_research'|'more_evidence'|'hold'}:{})};
    data.directions.push(direction);
    const legacy=readProductDefinition((c.dimProductSolution as {definition?:unknown})?.definition);
    data.project.scope={...data.project.scope,legacy_definitions:{...data.project.scope?.legacy_definitions as object,[key]:legacy}};
    data.project.existing_concept_ids=append(data.project.existing_concept_ids,c.id);
    data.project.monthly_task_ids=append(data.project.monthly_task_ids,c.monthlyTaskId);
    return direction;
  }

  private async opportunity(db:Db,data:WukanPackage,itemId:string) {
    const [item]=await db.select().from(opportunityItems).where(and(eq(opportunityItems.id,id(itemId)),isNull(opportunityItems.deletedAt)));
    if(!item) return missing('机会资料不存在');
    const [r]=await db.execute(sql`SELECT max(version)::int AS version FROM opportunity_item_versions WHERE item_id=${item.id}`);
    const version=Number(r?.version);
    if(!version) fail('机会资料缺少可引用的历史版本');
    if(data.evidence_refs.some(e=>e.opportunity_item_id===item.id && e.opportunity_version===version)) return;
    data.evidence_refs.push({evidence_id:randomUUID(),source_type:'opportunity_library',source_name:item.sourceName,source_nature:item.sourceNature,
      opportunity_item_id:item.id,opportunity_code:item.stableCode,opportunity_version:version,
      url:normalizeEvidenceUrl(item.sourceUrl),locator:item.stableCode+' · '+item.title+' · v'+version,
      excerpt:item.coreFacts || item.title,publish_date:item.publishDate,collected_at:item.firstFoundAt?.toISOString(),region:item.region,
      verification_status:item.verificationStatus==='unverified'?'unverified':'reported'});
  }

  private async linkedEdit(tx:PostgresJsDatabase,data:WukanPackage,c:Command,user:string) {
    switch(c.type) {
      case 'task': data.project.monthly_task_ids=append(data.project.monthly_task_ids,id(c.taskId)); return true;
      case 'concept': await this.linkConcept(tx,data,c.conceptId); return true;
      case 'opportunity': await this.opportunity(tx,data,c.itemId); return true;
      case 'run': {
        const [r]=await tx.execute(sql`SELECT task_id,card_ids FROM monthly_research_runs WHERE id=${id(c.runId)}`);
        if(!r || !data.project.monthly_task_ids?.includes(String(r.task_id))) fail('先关联对应月度任务');
        data.project.research_run_ids=append(data.project.research_run_ids,c.runId);
        if(c.includeCards) for (const cardId of r.card_ids as string[]) {
          const [card]=await tx.select({id:conceptCards.id}).from(conceptCards).where(and(eq(conceptCards.id,cardId),isNull(conceptCards.deletedAt)));
          if(card) await this.linkConcept(tx,data,card.id);
        }
        return true;
      }
      case 'concept-design': {
        const d=data.directions.find(x=>x.direction_id===c.directionId) ?? fail('方向不存在');
        const existing=d.concept_id ?? fail('请先关联或创建概念卡');
        const field=c.field==='name'?'name':c.field==='oneLiner'?'oneLiner':fail('当前可应用概念名称或一句话描述');
        if(c.confirm!==true) fail('请确认将研究设计应用到概念卡');
        const reason=str(c.reason,'应用理由');
        const value=field==='name'?d.name:d.one_liner;
        if(typeof c.previous!=='string') fail('请重新读取当前概念卡');
        await this.concepts.updateSection(existing,'name',{[field]:{previous:c.previous,value}},user,tx);
        logChange(data,d.direction_id,'concept-design',user,{field,previous:c.previous,value,reason,conceptId:existing});
        return true;
      }
      case 'validation-task': {
        const gap=data.gaps.find(g=>g.gap_id===c.gapId) ?? fail('待补任务不存在');
        if(gap.existing_validation_task_id) return true;
        const concept=data.directions.find(d=>d.direction_id===gap.target_id)?.concept_id;
        if(gap.target_kind!=='concept' || !concept) fail('仅可从已关联概念的待补任务转为实验');
        const [validation]=await tx.insert(validationTasks).values({conceptId:concept!,title:gap.metric_name.slice(0,255),
          keyHypothesis:gap.judgment_to_verify,evidenceGap:gap.required_caliber,experimentMethod:'other',
          methodDetail:str(c.method,'实验方法'),sampleDesign:str(c.sample,'样本设计'),sampleBasis:str(c.sampleBasis,'样本依据'),
          passCondition:str(c.passCondition,'通过条件'),stopCondition:str(c.stopCondition,'停止条件'),owner:gap.owner_id?.slice(0,100),
          dueDate:gap.due_date,createdBy:user,updatedBy:user}).returning({id:validationTasks.id});
        gap.existing_validation_task_id=validation.id;
        logChange(data,gap.gap_id,'validation-task',user,validation.id);
        return true;
      }
      case 'materialize': {
        const d=data.directions.find(x=>x.direction_id===c.directionId) ?? fail('方向不存在');
        if(d.concept_id) return true;
        if(!data.project.monthly_task_ids?.includes(id(c.taskId))) fail('请先关联落卡所用的月度任务');
        const card=await this.concepts.create({monthlyTaskId:c.taskId,name:d.name,oneLiner:d.one_liner,category:d.product_category || data.project.category_label,
          targetAudience:d.audience ?? '',scenarioAndTask:d.scenario_task ?? '',demandEvidence:d.need_claim ?? '',alternativesAndSwitch:d.reference_alternatives ?? '',
          productBase:'',flavorTexturePortion:'',channelAndPrice:'',differentiation:d.differentiation ?? '',redLinesAndUncertainty:d.risks ?? '',
          sourcesAndCheckDate:'研究项目 '+data.project.title,dimKeyHypothesis:{idealHypothesis:d.purchase_hypothesis ?? '',lowCostValidation:d.validation_plan ?? ''}},tx);
        d.concept_id=card.id;
        data.project.existing_concept_ids=append(data.project.existing_concept_ids,card.id);
        return true;
      }
      default:return false;
    }
  }

  async command(projectId:string,change:number,c:Command,user:string) {
    if(!c || typeof c.type!=='string') return fail('缺少研究操作');
    return this.db.transaction(async tx=>{
      await this.lock(tx,projectId);
      const row=await this.revision(tx,projectId);
      if(change!==row.change_number || c.revisionId!==row.id) throw new ConflictException('有较新的研究版本，请重新加载');
      const data=structuredClone(row.payload),p=data.project;
      if(c.type==='revision') {
        if(!row.finalized_at) fail('先定稿当前版本，再开启下一版');
        p.parent_revision_id=row.id; p.revision_id=randomUUID();p.revision_number++;
        p.finalized_at=null;p.finalized_by=null;p.updated_at=now();p.status='researching';
        data.package_id='workbench-'+p.revision_id;
        return this.insert(tx,data);
      }
      if(row.finalized_at) throw new ConflictException('定稿版本只读，请开启下一版');
      if(c.type==='finalize') {
        if(!data.decisions.some(d=>d.stage===p.stage && d.target_kind==='project' && d.decided_at>=(p.finalized_at ?? p.updated_at ?? ''))) {
          const recent=Array.isArray(p.scope?.review_history) && p.scope.review_history.some(e=>e.action==='decision' && e.detail?.revision===p.revision_id && e.detail?.stage===p.stage && e.detail?.targetKind==='project');
          if(!recent) fail('先登记本版本当前阶段的项目评审');
        }
        logChange(data,p.project_id,'finalized',user,null);
      } else if(!await this.linkedEdit(tx,data,c,user)) applyManualEdit(data,c,user);
      return this.save(tx,row,data,c.type==='finalize'?user:undefined);
    });
  }

  private assetPath(projectId:string,digest:string) {
    if(!/^[a-f0-9]{64}$/.test(digest)) fail('附件标识无效');
    return join(dirname(resolve(this.storage.getUploadDir())),'wukan-private',id(projectId),digest);
  }
  async upload(projectId: string, change: number, rev: string, file: BoardFile,
    role: string, assetId: string | undefined, user: string, section?: string) {
    const target = isBoardSection(section) ? section : undefined;
    if (section !== undefined && !target) fail('请选择有效的五看板块');
    const info = await inspectBoardFile(file);
    const digest = hash(file.buffer);
    const snapshot = await this.revision(this.db, projectId);
    const checkCurrent = (row:Revision) => {
      if (row.finalized_at || row.id !== rev || change !== row.change_number)
        throw new ConflictException('请在当前未定稿的最新版本上传');
    };
    checkCurrent(snapshot);

    const data = structuredClone(snapshot.payload);
    const previous = data.project.scope?.stored_assets as Record<string,string> | undefined;
    const sectionAssets = data.project.scope?.board_assets as Record<string,string[]> | undefined;
    const existing = assetId ? data.assets.find(asset=>asset.asset_id===assetId)
      : target ? data.assets.find(asset=>previous?.[asset.asset_id]===digest) : undefined;
    if (assetId && !existing) missing('待补齐的附件不存在');
    if (existing?.sha256 && existing.sha256.toLowerCase() !== digest) fail('文件与已登记的 SHA-256 不一致');

    const key = existing?.asset_id ?? randomUUID();
    const alreadyStored = previous?.[key]===digest;
    const alreadyAttached = target && sectionAssets?.[target]?.includes(key);
    const legacy = target && existing ? legacyAttachmentExcerpt(data,target,existing) : undefined;
    const hasFinding = target && data.findings.some(f=>f.section_id===target && f.asset_refs?.includes(key) && f!==legacy);
    if (alreadyStored && alreadyAttached && hasFinding) {
      return {...await this.view(this.db,snapshot),attachmentImport:{status:'duplicate' as const}};
    }

    const parsed = target ? await extractBoardFile(file,info.type).catch(()=>null) : null;
    const imageUrl = target && info.type==='image' && file.buffer.length<=boardAnalysisBytes
      ? 'data:'+info.mimeType+';base64,'+file.buffer.toString('base64') : undefined;
    let draft:Awaited<ReturnType<typeof analyzeBoardAttachment>> = null;
    let status:AttachmentResult['status'] = 'stored';
    if(target && !hasFinding && (parsed?.text||imageUrl)) {
      try {
        draft = await analyzeBoardAttachment(this.parser,data,target,{name:info.name,text:parsed?.text,imageUrl});
        status = draft ? 'filled' : 'irrelevant';
      } catch {
        status = 'failed';
      }
    } else if(hasFinding) status='duplicate';

    const knownEvidence = data.evidence_refs.find(entry=>entry.file_asset_id===key);
    const newEvidence = target && !knownEvidence && (parsed?.text || draft?.sourceQuote)
      ? { evidence_id:randomUUID(), source_type:'attachment' as const, source_name:info.name, file_asset_id:key,
          locator:parsed?.locator ?? '图片可见内容',excerpt:parsed?.text || draft!.sourceQuote,collected_at:now(),
          verification_status:'unverified' as const,internal_access:true } : undefined;
    if (newEvidence) data.evidence_refs.push(newEvidence);

    if (existing) Object.assign(existing,{sha256:digest,mime_type:info.mimeType});
    else data.assets.push({asset_id:key,file_name:info.name,role:role as WukanPackage['assets'][number]['role'],
      mime_type:info.mimeType,sha256:digest,access_scope:'internal'});
    data.project.scope={...data.project.scope,stored_assets:{...previous,[key]:digest}};
    if(target) data.project.scope.board_assets={...sectionAssets,[target]:append(sectionAssets?.[target],key)};

    if(target && draft) {
      const evidence = knownEvidence ?? newEvidence!;
      const finding = {finding_id:legacy?.finding_id ?? randomUUID(),section_id:target,module_id:legacy?.module_id ?? boardModule(target),
        heading:draft.heading,body:draft.body,implication:draft.implication,asset_refs:[key],claim_type:'inference' as const,
        strength:'low' as const,fill_status:'filled_pending_review' as const};
      if(legacy) Object.assign(legacy,finding,{asset_refs:append(legacy.asset_refs,key)});
      else data.findings.push(finding);
      const link = data.evidence_links.find(entry=>entry.target_kind==='finding' && entry.target_id===finding.finding_id &&
        entry.evidence_id===evidence.evidence_id && entry.basis==='附件原文摘录');
      const evidenceLink = {relation:'partial' as const,basis:'附件为本条研判提供参考',boundary:draft.boundary,strength:'low' as const};
      if(link) Object.assign(link,evidenceLink);
      else data.evidence_links.push({link_id:randomUUID(),evidence_id:evidence.evidence_id,target_kind:'finding',
        target_id:finding.finding_id,...evidenceLink});
      logChange(data,finding.finding_id,'attachment-analyzed',user,{section:target,assetId:key});
    }

    return this.db.transaction(async tx => {
      await this.lock(tx,projectId);
      const current = await this.revision(tx,projectId);
      checkCurrent(current);
      const outcome:AttachmentResult={status,limited:parsed?.limited};
      if(alreadyStored && alreadyAttached && !draft && !newEvidence)
        return {...await this.view(tx,current),attachmentImport:outcome};
      if(!alreadyStored) {
        const path = this.assetPath(projectId,digest);
        await mkdir(dirname(path),{recursive:true});
        await writeFile(path,file.buffer,{flag:'wx',mode:0o600}).catch(error=>{
          if(error.code!=='EEXIST') throw error;
        });
      }
      const view = await this.save(tx,current,data);
      return {...view,attachmentImport:target?outcome:undefined};
    });
  }

  async readAsset(projectId:string,rev:string,assetId:string) {
    const {payload:data}=await this.revision(this.db,projectId,rev);
    const asset=data.assets.find(x=>x.asset_id===assetId) ?? missing('附件未登记');
    const digest=(data.project.scope?.stored_assets as Record<string,string> | undefined)?.[assetId] ?? missing('原附件尚未上传');
    return {asset,buffer:await readFile(this.assetPath(projectId,digest)).catch(()=>missing('原附件文件不可用'))};
  }

  private exchange(source:WukanPackage) {
    const p=structuredClone(source);
    p.project.scope={...p.project.scope};
    delete p.project.scope.stored_assets;
    p.exported_at=now();
    p.package_id='workbench-'+p.project.revision_id+'-'+hash(stableJson(source)).slice(0,20);
    return validateWukan(p);
  }
  async export(projectId:string,revisionId?:string) {
    return this.exchange((await this.revision(this.db,projectId,revisionId)).payload);
  }
  private async sameRevision(db:Db,p:WukanPackage) {
    if(!uuidPattern.test(p.project.project_id) || !uuidPattern.test(p.project.revision_id)) return null;
    const [row]=await db.execute(sql`SELECT * FROM wukan_revisions WHERE project_id=${p.project.project_id} AND id=${p.project.revision_id}`);
    const revision=row as unknown as Revision | undefined;
    return revision && this.digest(this.exchange(revision.payload))===this.digest(p) ? revision : null;
  }
  private digest(p:WukanPackage) { return hash(stableJson({...p,exported_at:null})); }
  private async lineage(db:Db,source:string) {
    const [row]=await db.execute(sql`SELECT project_id FROM wukan_imports WHERE external_project_id=${source}
      UNION SELECT id AS project_id FROM wukan_projects WHERE id::text=${source} LIMIT 1`);
    return row ? String(row.project_id) : null;
  }
  async preview(input:unknown) {
    const p=validateWukan(input,'import');
    const exact=await this.sameRevision(this.db,p);
    if(!exact) await this.external(this.db,p);
    const [seen]=await this.db.execute(sql`SELECT digest FROM wukan_imports WHERE package_id=${p.package_id}`);
    return {project:p.project, counts:Object.fromEntries(Object.keys(entityKeys).map(k=>[k,p[k].length])),
      warnings:wukanWarnings(p),idempotent:Boolean(exact || seen?.digest===this.digest(p)),conflictingPackage:Boolean(seen && seen.digest!==this.digest(p)),
      requiresNewRevision:Boolean(!exact && !seen && await this.lineage(this.db,p.project.project_id)),missingAssets:p.assets.map(a=>a.file_name)};
  }
  async import(input:unknown,user:string,allowNewRevision=false) {
    const p=structuredClone(validateWukan(input,'import')),digest=this.digest(p),source=p.project.project_id;
    return this.db.transaction(async tx=>{
      const exact=await this.sameRevision(tx,p);
      if(exact) return this.view(tx,exact);
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${p.package_id},0))`);
      const [seen]=await tx.execute(sql`SELECT * FROM wukan_imports WHERE package_id=${p.package_id}`);
      if(seen) {
        if(seen.digest!==digest) throw new ConflictException('包 ID 已使用且内容不同。请更换包 ID 再预览');
        return this.view(tx,await this.revision(tx,String(seen.project_id),String(seen.revision_id)));
      }
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${source},1))`);
      const matched=await this.lineage(tx,source);
      if(matched && !allowNewRevision) throw new ConflictException('项目已存在，请确认导入为新版本');
      if(matched) await this.lock(tx,matched);
      const previous=matched?await this.revision(tx,matched):null,projectId=matched ?? randomUUID();
      if(previous && !previous.finalized_at) throw new ConflictException('先定稿当前草稿，再导入下一版本');
      await this.external(tx,p);
      p.project={...p.project,project_id:projectId,revision_id:randomUUID(),revision_number:(previous?.revision_number ?? 0)+1,
        parent_revision_id:previous?.id ?? null,reviewer_id:null,status:'draft',finalized_at:null,finalized_by:null,created_at:now(),updated_at:now(),
        scope:{...clearPrivateScope(p.project.scope),import_source:{project_id:source,revision_id:p.project.revision_id}}};
      for(const target of [...p.evidence_links,...p.gaps,...p.decisions,...(p.project.required_slots ?? [])]) if(target.target_kind==='project') target.target_id=projectId;
      for(const e of p.evidence_refs) if(e.verification_status==='verified'){e.verification_status='reported';e.verified_by=null;e.verified_at=null;}
      for(const m of p.metrics) if(m.verification_status==='verified') m.verification_status='reported';
      for(const item of [...p.findings,...p.directions.flatMap(d=>d.definition_items ?? [])]) if(item.fill_status==='confirmed') item.fill_status='filled_pending_review';
      for(const g of p.gaps) if(g.status==='confirmed'){g.status='filled_pending_review';g.reviewed_by=null;g.reviewed_at=null;}
      if(previous) {
        const available=previous.payload.project.scope?.stored_assets as Record<string,string> | undefined;
        const retained=Object.fromEntries(p.assets.flatMap(a=>a.sha256 && available?.[a.asset_id]===a.sha256 ? [[a.asset_id,a.sha256]]:[]));
        if(Object.keys(retained).length) p.project.scope={...p.project.scope,stored_assets:retained};
      }
      logChange(p,projectId,'import',user,{source,packageId:p.package_id,sourceReviewHistory:input && typeof input==='object'?(input as WukanPackage).project.scope?.review_history:undefined});
      validateWukan(p);
      if(!matched) await tx.execute(sql`INSERT INTO wukan_projects(id,created_by) VALUES (${projectId},${user})`);
      const view=await this.insert(tx,p);
      await tx.execute(sql`INSERT INTO wukan_imports(package_id,external_project_id,digest,project_id,revision_id)
        VALUES (${p.package_id},${source},${digest},${projectId},${p.project.revision_id})`);
      return view;
    });
  }
}
