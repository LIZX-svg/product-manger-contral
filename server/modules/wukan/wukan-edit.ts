import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { completeness, definitionRows, findingSummary, metricScope, metricValue, wukanTemplates } from '@shared/wukan/analysis';
import type { WukanDefinitionItem, WukanGap, WukanMetric, WukanPackage, WukanPrice, WukanProject } from '@shared/wukan/types';
import { entityKeys, validateWukan, wukanWarnings } from './wukan-validation';

export type Command = {type:string; [key:string]:any};
const fail = (message:string): never => { throw new BadRequestException(message); };
const now = () => new Date().toISOString();
const required = (v:unknown, label:string) => typeof v==='string' && v.trim()?v.trim():fail(label+'必填');
const list = (v:unknown):string[] => Array.isArray(v) && v.every(x=>typeof x==='string')?[...new Set(v)]:fail('引用须为 ID 列表');

export function clearPrivateScope(scope: WukanProject['scope']) {
  const copy={...scope};
  for(const key of ['stored_assets','review_history','legacy_definitions']) delete copy[key];
  return copy;
}
export function logChange(data:WukanPackage,target:string,action:string,user:string,detail:unknown) {
  const history=Array.isArray(data.project.scope?.review_history)?data.project.scope.review_history:[];
  data.project.scope={...data.project.scope,review_history:[...history,{target,action,user,at:now(),detail}]};
}
function saveItem(data:WukanPackage,c:Command,user:string) {
  const collection=c.collection as keyof typeof entityKeys;
  if(!Object.hasOwn(entityKeys,collection) || ['assets','decisions'].includes(collection)) return fail('请选择可编辑对象');
  const key=entityKeys[collection],items=data[collection] as unknown as Record<string,any>[];
  if(!c.value || typeof c.value!=='object' || Array.isArray(c.value)) return fail('缺少记录字段');
  const value={...c.value,[key]:c.id || randomUUID()} as Record<string,any>;
  const old=items.find(x=>x[key]===c.id);
  if(c.id && !old) fail('编辑目标不存在');
  if(collection==='evidence_refs') {
    if(value.verification_status==='verified' && (!old || old.verification_status!=='verified' ||
      ['excerpt','locator','url','source_type','file_asset_id','opportunity_item_id','opportunity_version'].some(k=>old[k]!==value[k])))
      fail('修改证据后须重新核验');
    value.verified_by=value.verification_status==='verified'?old?.verified_by:null;
    value.verified_at=value.verification_status==='verified'?old?.verified_at:null;
  }
  if(collection==='gaps' && (old || value.status!=='pending')) fail('请使用待补任务的回填或复核操作');
  if(collection==='directions') {
    if(value.concept_id && value.concept_id!==old?.concept_id) fail('通过关联现有概念绑定概念卡');
    if(old?.concept_id) value.concept_id=old.concept_id;
    for(const field of ['purpose','position_people','position_market','position_track']) {
      const inherited=data.project.shared_design?.[field];
      if(value[field] && inherited && value[field]!==inherited && value[field]!==old?.[field] && !c.overrideReason?.trim()) fail('覆盖共享定位须填写理由');
    }
    if(c.overrideReason?.trim()) logChange(data,value[key],'design-override',user,c.overrideReason);
  }
  if(collection==='metrics' && !old) {
    const m=value as WukanMetric;
    const duplicate=data.metrics.find(m0=>metricScope(m0)===metricScope(m) && metricValue(m0)===metricValue(m));
    if(duplicate) {
      duplicate.evidence_ids=[...new Set([...(duplicate.evidence_ids ?? []),...list(m.evidence_ids ?? [])])];
      return;
    }
  }
  if(old) items.splice(items.indexOf(old),1,value);
  else items.push(value);
  validateWukan(data);
  if(collection==='metrics') for(const w of wukanWarnings(data)) if(w.key.startsWith('metric:') && !data.gaps.some(g=>g.field_key===w.key))
    data.gaps.push({gap_id:randomUUID(),target_kind:'metric',target_id:w.id,field_key:w.key,metric_name:'同口径指标冲突复核',
      required_caliber:'核对原表、样本、单位和统计窗口',judgment_to_verify:w.message,required_stage:data.project.stage,
      blocking:false,status:'pending',evidence_ids:w.evidence});
}
function instantiate(data:WukanPackage,c:Command) {
  const t=wukanTemplates.templates.find(t=>t.template_id===c.templateId) ?? fail('待补模板不存在');
  let target=t.target_kind==='project'?data.project.project_id:required(c.targetId,'关联目标');
  if(t.target_kind==='definition_item' && !data.directions.some(d=>d.definition_items?.some(i=>i.definition_item_id===target && i.row_id===t.field_key))) {
    const direction=data.directions.find(d=>d.direction_id===target) ?? fail('请选择方向或适用定义行');
    const rows=direction.definition_items ?? (direction.definition_items=[]);
    let item=rows.find(i=>i.row_id===t.field_key);
    if(!item){item={definition_item_id:randomUUID(),row_id:t.field_key as WukanDefinitionItem['row_id'],fill_status:'missing'};rows.push(item);}
    target=item.definition_item_id;
  }
  if(data.gaps.some(g=>g.template_id===t.template_id && g.target_id===target)) return;
  data.gaps.push({gap_id:randomUUID(),template_id:t.template_id,target_kind:t.target_kind as WukanGap['target_kind'],target_id:target,
    field_key:t.field_key,metric_name:t.metric_name,suggested_source:t.suggested_source,required_caliber:t.required_caliber,
    judgment_to_verify:t.judgment_to_verify,required_stage:t.required_stage as WukanGap['required_stage'],blocking:t.default_blocking==='true',
    status:'pending',owner_id:c.owner || null,due_date:c.dueDate || null});
}
function updateGap(data:WukanPackage,c:Command,user:string) {
  const g=data.gaps.find(g=>g.gap_id===c.id) ?? fail('待补任务不存在');
  const previous=structuredClone(g);
  if(c.action==='assign') {
    g.owner_id=c.owner || null;g.due_date=c.dueDate || null;
    if(g.status==='pending')g.status='in_progress';
  } else if(c.action==='fill') {
    if(!['pending','in_progress','filled_pending_review'].includes(g.status)) fail('当前状态不能回填');
    g.filled_value=typeof c.value==='string'?c.value.trim() || null:null;
    g.filled_metric_ids=list(c.metricIds ?? []);g.evidence_ids=list(c.evidenceIds ?? []);
    if(!g.filled_value && !g.filled_metric_ids.length) fail('请填写内容或关联指标');
    g.status='filled_pending_review';g.reviewed_by=null;g.reviewed_at=null;
  } else {
    if(data.project.reviewer_id && data.project.reviewer_id!==user) fail('由指定评审人复核');
    if(!['confirm','reject','deferred','not_applicable','closed_unresolved'].includes(c.action)) fail('未知复核操作');
    if(['confirm','reject'].includes(c.action) && g.status!=='filled_pending_review') fail('先回填再复核');
    const reason=required(c.reason,'复核理由');
    g.status=c.action==='confirm'?'confirmed':c.action==='reject'?'in_progress':c.action;
    g.reviewed_by=user;g.reviewed_at=now();g.defer_reason=['deferred','not_applicable','closed_unresolved'].includes(c.action)?reason:null;
  }
  logChange(data,g.gap_id,c.action,user,{previous,note:c.reason ?? null});
}
export function applyManualEdit(data:WukanPackage,c:Command,user:string) {
  switch(c.type) {
    case 'project': {
      if(!c.value || typeof c.value!=='object') fail('缺少项目字段');
      for(const key of ['title','category_label','owner_id','reviewer_id','theme','current_state','goal','preface','structure_variant','stage','shared_design'] as const)
        if(Object.hasOwn(c.value,key)) Object.assign(data.project,{[key]:c.value[key]});
      if(c.value.scope?.sku_threshold!=null && (!Number.isInteger(c.value.scope.sku_threshold) || c.value.scope.sku_threshold<1)) fail('SKU 样本计划须为正整数');
      if(c.value.scope) data.project.scope={...data.project.scope,...clearPrivateScope(c.value.scope)};
      if(c.value.required_slots) {
        if(!Array.isArray(c.value.required_slots)) fail('必填项须为列表');
        data.project.required_slots=c.value.required_slots.map(s=>({...s,reviewed_by:s.applicable?null:user}));
      }
      return;
    }
    case 'custom-module': {
      const section=wukanTemplates.sections.find(section=>section.id===c.section) ?? fail('请选择规范章节');
      const custom=Array.isArray(data.project.scope?.custom_modules)?data.project.scope.custom_modules:[];
      data.project.scope={...data.project.scope,custom_modules:[...custom,{id:'custom.'+randomUUID(),section_id:section.id,label:required(c.title,'模块名称')}]};
      return;
    }
    case 'synthesis': {
      const findings=findingSummary(data);
      if(!findings.length) fail('先保存至少一条研究判断');
      data.project.scope={...data.project.scope,synthesis:findings.map(s=>({findingId:s.finding.finding_id,heading:s.finding.heading,
        implication:s.finding.implication ?? null,linkCount:s.links.length,claimType:s.finding.claim_type,strength:s.finding.strength,
        evidenceIDs:s.links.map(l=>l.evidence_id),counterevidence:s.links.filter(l=>l.relation==='contradicts').map(l=>l.link_id),
        metricIDs:s.metrics.map(m=>m.metric_id),gapIDs:s.gaps.map(g=>g.gap_id)}))};
      return;
    }
    case 'item': return saveItem(data,c,user);
    case 'template': return instantiate(data,c);
    case 'gap': return updateGap(data,c,user);
    case 'conflict': {
      const item=wukanWarnings(data).find(w=>w.key===c.key) ?? fail('复核项不存在');
      logChange(data,item.key,'conflict',user,required(c.reason,'复核理由'));
      return;
    }
    case 'evidence-review': {
      const e=data.evidence_refs.find(e=>e.evidence_id===c.id) ?? fail('证据不存在');
      if(c.status==='verified' && (!c.original || (e.file_asset_id && !(data.project.scope?.stored_assets as Record<string,string> | undefined)?.[e.file_asset_id])))
        fail('请上传原件并确认原始证据已经核对');
      logChange(data,e.evidence_id,c.type,user,{previous:e.verification_status,reason:required(c.reason,'核验说明')});
      e.verification_status=c.status;e.verified_by=c.status==='verified'?user:null;e.verified_at=c.status==='verified'?now():null;
      return;
    }
    case 'direction-value': {
      const direction=data.directions.find(d=>d.direction_id===c.directionId) ?? fail('方向不存在');
      const key=c.field as unknown;
      if(key!=='name' && key!=='one_liner' && key!=='purpose' && key!=='position_people' && key!=='position_market' && key!=='position_track')
        return fail('请选择可编辑的方向字段');
      if(typeof c.value!=='string') return fail('方向字段须为文字');
      const value=c.value.trim();
      if((key==='name'||key==='one_liner')&&!value) return fail('方向名称和说明必填');
      const previous=direction[key] ?? data.project.shared_design?.[key] ?? '';
      if(previous===value) return;
      direction[key]=value;
      logChange(data,direction.direction_id,c.type,user,{field:key,previousValue:previous});
      return;
    }
    case 'direction-prices': {
      const direction=data.directions.find(d=>d.direction_id===c.directionId) ?? fail('方向不存在');
      if(!Array.isArray(c.value) || c.value.some(price=>!price || typeof price!=='object' || Array.isArray(price)))
        return fail('规格价格须为列表');
      const previous=direction.price_options ?? [];
      if(JSON.stringify(previous)===JSON.stringify(c.value)) return;
      direction.price_options=c.value.map(({calculated_per_100g,calculated_per_100g_min,calculated_per_100g_max,...price}:WukanPrice)=>price);
      logChange(data,direction.direction_id,c.type,user,{previous});
      return;
    }
    case 'design-value': {
      const direction=data.directions.find(d=>d.direction_id===c.directionId) ?? fail('方向不存在');
      const row=definitionRows(direction,data).find(item=>item.id===c.rowId) ?? fail('定义行不存在');
      if(typeof c.value!=='string') return fail('具体要求须为文字');
      const value=c.value.trim();
      if(row.value===value) return;
      const status=value?'draft':'missing';
      const entry=row.item;
      const itemId=entry?.definition_item_id ?? randomUUID();
      if(entry) Object.assign(entry,{value,fill_status:status});
      else (direction.definition_items ??= []).push({definition_item_id:itemId,row_id:row.id as WukanDefinitionItem['row_id'],value,fill_status:status});
      logChange(data,itemId,c.type,user,{rowId:row.id,previousValue:row.value,previousStatus:row.status});
      return;
    }
    case 'design': {
      const d=data.directions.find(d=>d.direction_id===c.directionId) ?? fail('方向不存在');
      const items=d.definition_items ?? (d.definition_items=[]);
      const existing=items.find(item=>item.row_id===c.rowId);
      const findingIds=list(c.findingIds ?? []);
      if(findingIds.some(id=>!data.findings.some(f=>f.finding_id===id))) fail('所选启示不存在');
      const itemId=existing?.definition_item_id ?? randomUUID();
      const carried=data.evidence_links.filter(l=>l.target_kind==='finding' && findingIds.includes(l.target_id) && l.relation!=='contradicts');
      const update={row_id:c.rowId,value:c.value || null,design_basis:c.basis || null,fill_status:c.status ?? 'draft',
        evidence_ids:[...new Set([...list(c.evidenceIds ?? []),...carried.map(l=>l.evidence_id)])],asset_refs:list(c.assetIds ?? [])};
      if(existing) Object.assign(existing,update);
      else items.push({...update,definition_item_id:itemId});
      data.project.scope={...data.project.scope,design_findings:{...data.project.scope?.design_findings as object,[itemId]:findingIds}};
      for(const link of carried) if(!data.evidence_links.some(l=>l.target_kind==='definition_item' && l.target_id===itemId && l.evidence_id===link.evidence_id))
        data.evidence_links.push({...link,link_id:randomUUID(),target_kind:'definition_item',target_id:itemId,field_key:c.rowId,
          relation:'partial',boundary:'启示用于该设计方向。原引用边界：'+link.boundary});
      logChange(data,itemId,'design',user,{rowId:c.rowId,findingIds});
      return;
    }
    case 'decision': {
      if(data.project.reviewer_id && data.project.reviewer_id!==user) fail('由指定评审人登记决定');
      const stage=c.stage ?? data.project.stage,targetKind=c.targetKind ?? 'project';
      const status=completeness(data,stage),direction=data.directions.find(d=>d.direction_id===c.targetId);
      if(c.decision==='proceed_validation') {
        if(status.blocked) fail('存在关键证据阻断项');
        if(status.exploratory) fail('大部分必填项待核验，可登记补证、调整或暂缓');
        if(targetKind==='concept' && stage!=='exploration') fail('概念级继续验证请通过原概念初筛与深研');
      }
      data.decisions.push({decision_id:randomUUID(),target_kind:targetKind,target_id:targetKind==='project'?data.project.project_id:direction?.direction_id ?? fail('方向不存在'),
        stage,decision:c.decision,reason:required(c.reason,'评审理由'),next_steps:c.nextSteps || null,
        evidence_ids:list(c.evidenceIds ?? []),reviewer_id:user,decided_at:now()});
      logChange(data,data.project.project_id,'decision',user,{revision:data.project.revision_id,stage,targetKind});
      if(targetKind==='project') data.project.status=c.decision==='more_evidence'?'more_evidence':c.decision==='hold'?'on_hold':
        c.decision==='adjust'?'researching':stage==='product_validation'?'completed':'deep_research';
      return;
    }
    default: return fail('未知研究操作');
  }
}
