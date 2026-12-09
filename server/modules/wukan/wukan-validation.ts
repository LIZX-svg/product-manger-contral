import { BadRequestException } from '@nestjs/common';
import Ajv from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import schema from '@shared/wukan/exchange.schema.json';
import { completeness, findingSummary, metricScope, metricValue, pricePer100g, wukanTemplates } from '@shared/wukan/analysis';
import type { WukanEvidence, WukanPackage, WukanPrice, WukanTargetKind } from '@shared/wukan/types';

const ajv = new Ajv({ allErrors:true, strict:false });
addFormats(ajv);
const validate = ajv.compile<WukanPackage>(schema);
const uri = ajv.compile<string>({type:'string',format:'uri'});

export function normalizeEvidenceUrl(raw:string) {
  try {
    const url=new URL(raw.trim());
    if(!['http:','https:'].includes(url.protocol) || url.username || url.password) return null;
    if(uri(url.href)) return url.href;
    // Older captures may append an invalid browser fragment; preserve the source record and the article URL.
    url.hash='';
    return uri(url.href)?url.href:null;
  } catch { return null; }
}
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rowIds = new Set(wukanTemplates.rows.map(row=>row.id));
export const entityKeys = {
  findings:'finding_id', evidence_refs:'evidence_id', evidence_links:'link_id', metrics:'metric_id',
  benchmarks:'benchmark_id', surveys:'survey_id', directions:'direction_id', gaps:'gap_id', decisions:'decision_id', assets:'asset_id',
} as const;

export function wukanContract(input: unknown): WukanPackage {
  if (!validate(input)) {
    const details = validate.errors?.slice(0,20).map(error=>{
      const prop = error.params.missingProperty ?? error.params.additionalProperty;
      return (error.instancePath || '/') + (prop ? '/' + prop : '') + ' ' + error.message;
    });
    throw new BadRequestException('JSON 交换格式错误：' + details?.join('；'));
  }
  return input;
}

export const isQualified = (e?: WukanEvidence) => Boolean(e?.verification_status === 'verified' && e.verified_by && e.verified_at &&
  (e.opportunity_item_id || e.file_asset_id || e.url) && e.locator && e.excerpt);

export function validateWukan(input: unknown, mode: 'edit' | 'import' = 'edit') {
  const packet = wukanContract(input);
  const fail = (path: string, reason: string): never => { throw new BadRequestException(path + '：' + reason); };
  const collect = (ids: string[], path: string) => {
    const result = new Set(ids);
    if (result.size !== ids.length) fail(path, '有重复 ID');
    return result;
  };
  const refs = (set: Set<string>, ids: (string | null | undefined)[], path: string) => {
    const unknown = ids.filter((id): id is string => Boolean(id) && !set.has(id!));
    if (unknown.length) fail(path, '引用不存在 ' + unknown.join('、'));
  };
  const assetIDs = collect(packet.assets.map(a=>a.asset_id), 'assets');
  const evidenceIDs = collect(packet.evidence_refs.map(e=>e.evidence_id), 'evidence_refs');
  const metricIDs = collect(packet.metrics.map(m=>m.metric_id), 'metrics');
  const surveyIDs = collect(packet.surveys.map(s=>s.survey_id), 'surveys');
  const benchmarkIDs = collect(packet.benchmarks.map(b=>b.benchmark_id), 'benchmarks');
  const directionIDs = collect(packet.directions.map(d=>d.direction_id), 'directions');
  const findingIDs = collect(packet.findings.map(f=>f.finding_id), 'findings');
  const definitionIDs = collect(packet.directions.flatMap(d=>d.definition_items?.map(i=>i.definition_item_id) ?? []), 'definition_item');
  const targetIds: Record<WukanTargetKind,Set<string>> = {
    project:new Set([packet.project.project_id]), finding:findingIDs, metric:metricIDs, survey:surveyIDs,
    benchmark:benchmarkIDs, concept:directionIDs, definition_item:definitionIDs,
  };
  collect(packet.gaps.map(g=>g.gap_id), 'gaps');
  collect(packet.decisions.map(d=>d.decision_id), 'decisions');
  collect(packet.evidence_links.map(l=>l.link_id), 'evidence_links');
  collect(packet.directions.flatMap(d=>d.concept_id?[d.concept_id]:[]),'directions.concept_id');
  const dateRange = (start: string | null | undefined, end: string | null | undefined, path: string) => {
    if (start && end && start > end) fail(path, '统计起始日期晚于结束日期');
  };
  const priceRange = (price: WukanPrice, path: string) => {
    const {amount_min:min,amount_max:max,target_per_100g_min:tmin,target_per_100g_max:tmax} = price;
    if ((min!=null && max!=null && min>max) || (tmin!=null && tmax!=null && tmin>tmax)) fail(path,'价格区间下限大于上限');
    if (price.net_weight != null && !price.weight_basis) fail(path,'已给出净重时须选择整包或单单位净重');
  };
  const sharedRefs = packet.project.shared_design?.evidence_ids;
  if (sharedRefs !== undefined) refs(evidenceIDs, Array.isArray(sharedRefs) ? sharedRefs : fail('shared_design.evidence_ids','须为数组'), 'shared_design');
  const custom = packet.project.scope?.custom_modules;
  const customList = Array.isArray(custom) ? custom : [];
  collect(customList.map(c=>String(c?.id)), 'custom_modules');
  for(const c of customList) if (!/^custom\.[a-z0-9-]+$/i.test(c?.id) || !c?.label?.trim?.() || !wukanTemplates.sections.some(s=>s.id===c.section_id)) fail('custom_modules','子模块编号、名称和所属章节必填');
  for (const f of packet.findings) {
    const section = wukanTemplates.sections.find(s=>s.id===f.section_id);
    if (!section?.modules.includes(f.module_id) && !customList.some(c=>c.id===f.module_id && c.section_id===f.section_id)) fail('findings/'+f.finding_id+'/module_id','未知章节下的子模块');
    refs(metricIDs, f.metric_ids ?? [], 'findings/'+f.finding_id+'/metric_ids');
    refs(assetIDs, f.asset_refs ?? [], 'findings/'+f.finding_id+'/asset_refs');
  }
  for (const e of packet.evidence_refs) {
    refs(assetIDs, [e.file_asset_id], 'evidence_refs/'+e.evidence_id+'/file_asset_id');
    refs(evidenceIDs, [e.parent_evidence_id], 'evidence_refs/'+e.evidence_id+'/parent_evidence_id');
    if (e.parent_evidence_id === e.evidence_id) fail('evidence_refs/'+e.evidence_id+'/parent_evidence_id','不能引用自己');
    if (e.source_type === 'opportunity_library' && (!e.opportunity_item_id || !e.opportunity_version)) fail('evidence_refs/'+e.evidence_id,'机会库证据必须保留原资料 ID 和版本');
    if (e.url) {
      const url = new URL(e.url);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) fail('evidence_refs/'+e.evidence_id+'/url','仅支持公开网站链接');
    }
    if (e.internal_access && e.url) fail('evidence_refs/'+e.evidence_id+'/url','内部附件请用已授权文件引用');
    if (e.verification_status==='verified' && !isQualified(e)) fail('evidence_refs/'+e.evidence_id,'核验须有可回查来源、核验人和时间');
    dateRange(e.period_start,e.period_end,'evidence_refs/'+e.evidence_id);
  }
  for(const l of packet.evidence_links) {
    refs(evidenceIDs,[l.evidence_id], 'evidence_links/'+l.link_id);
    refs(targetIds[l.target_kind],[l.target_id], 'evidence_links/'+l.link_id);
  }
  for(const m of packet.metrics) {
    const at = 'metrics/'+m.metric_id;
    refs(evidenceIDs,m.evidence_ids ?? [],at+'/evidence_ids');
    refs(surveyIDs,[m.survey_id],at+'/survey_id');
    refs(directionIDs,[m.direction_id],at+'/direction_id');
    refs(benchmarkIDs,[m.benchmark_id],at+'/benchmark_id');
    dateRange(m.period_start,m.period_end,at);
    if (m.value_min!=null && m.value_max!=null && m.value_min>m.value_max) fail(at,'数值下限大于上限');
    if (m.numerator!=null && m.denominator!=null && m.numerator>m.denominator && m.unit==='%') fail(at,'分子大于题目有效分母');
    if(m.question_id && !packet.surveys.some(s=>s.survey_id===m.survey_id && s.questions?.some(q=>q.question_id===m.question_id))) fail(at+'/question_id','题目不属于该问卷');
    const survey = packet.surveys.find(s=>s.survey_id===m.survey_id);
    const question = survey?.questions?.find(q=>q.question_id===m.question_id);
    if(survey?.method==='concept_test' && m.metric_kind==='actual') fail(at+'/metric_kind','概念测试结果应使用调查意向，实际交易另录');
    if(m.verification_status==='verified' && !m.evidence_ids?.some(id=>isQualified(packet.evidence_refs.find(e=>e.evidence_id===id)))) fail(at,'已核验指标必须关联已核验原始依据');
    if (m.verification_status==='verified' && m.metric_kind==='survey_intent' && (!survey?.direction_id || !survey.concept_revision || !question?.valid_n || !question.score_definition)) fail(at,'已核验概念测试须绑定具体方向、版本、题号、有效N和评分规则');
  }
  for(const s of packet.surveys) {
    const at='surveys/'+s.survey_id;
    refs(directionIDs,[s.direction_id],at+'/direction_id');
    refs(evidenceIDs,s.evidence_ids ?? [],at+'/evidence_ids');
    collect((s.questions ?? []).map(q=>q.question_id),at+'/questions');
    if(s.sample_valid!=null && s.sample_total!=null && s.sample_valid>s.sample_total) fail(at,'有效样本不能超过该批次总样本');
    for(const q of s.questions ?? []) {
      refs(metricIDs,q.metric_ids ?? [],at+'/questions/'+q.question_id);
      if (q.valid_n!=null && s.sample_total!=null && q.valid_n>s.sample_total) fail(at+'/questions/'+q.question_id,'题目有效样本超过同批总样本');
    }
  }
  for(const b of packet.benchmarks) {
    const at='benchmarks/'+b.benchmark_id;
    refs(metricIDs,b.performance_metric_ids ?? [],at+'/performance_metric_ids');
    refs(assetIDs,b.asset_refs ?? [],at+'/asset_refs'); refs(evidenceIDs,b.evidence_ids ?? [],at+'/evidence_ids');
    if(b.price) priceRange(b.price,at+'/price');
  }
  for(const d of packet.directions) {
    const at='directions/'+d.direction_id;
    refs(benchmarkIDs,d.benchmark_ids ?? [],at+'/benchmark_ids'); refs(assetIDs,d.asset_refs ?? [],at+'/asset_refs');
    collect((d.definition_items ?? []).map(item=>item.row_id),at+'/definition_items.row_id');
    for(const [index,price] of (d.price_options ?? []).entries()) priceRange(price,at+'/price_options/'+index);
    for(const item of d.definition_items ?? []) {
      if(!rowIds.has(item.row_id)) fail(at+'/definition_items/'+item.definition_item_id+'/row_id','未知稳定行 ID '+item.row_id);
      refs(evidenceIDs,item.evidence_ids ?? [],at+'/'+item.row_id+'/evidence_ids');
      refs(assetIDs,item.asset_refs ?? [],at+'/'+item.row_id+'/asset_refs');
      if(item.row_id==='promotion.claim' && item.fill_status==='confirmed') {
        const review=d.regulatory_review;
        if(!review || review.status!=='approved' || !review.market || !review.category || !review.standard)
          fail(at+'/'+item.row_id,'对外传播宣称须经人工合规审查，记录市场、品类及标准');
      }
      if(item.fill_status==='confirmed' && (!item.value?.trim() || !item.evidence_ids?.some(id=>isQualified(packet.evidence_refs.find(e=>e.evidence_id===id))))) fail(at+'/'+item.row_id,'确认设计须有具体设计和已核验证据');
    }
  }
  for(const g of packet.gaps) {
    const at='gaps/'+g.gap_id;
    refs(targetIds[g.target_kind],[g.target_id],at+'/target_id'); refs(evidenceIDs,g.evidence_ids ?? [],at+'/evidence_ids');
    refs(metricIDs,g.filled_metric_ids ?? [],at+'/filled_metric_ids');
    const validMetric = packet.metrics.some(m=>g.filled_metric_ids?.includes(m.metric_id) &&
      [m.value,m.value_min,m.value_max].some(n=>typeof n==='number' && Number.isFinite(n)));
    if(g.status==='confirmed' && ((!g.filled_value?.trim() && !validMetric) || !g.reviewed_by || !g.reviewed_at ||
      !g.evidence_ids?.some(id=>isQualified(packet.evidence_refs.find(e=>e.evidence_id===id))))) fail(at,'先回填，再由评审人用已核验证据确认');
    if(['deferred','not_applicable'].includes(g.status) && (!g.reviewed_by || !g.defer_reason?.trim())) fail(at,'延期或不适用需复核人和理由');
  }
  for(const s of packet.project.required_slots ?? []) {
    refs(targetIds[s.target_kind],[s.target_id],'project.required_slots/'+s.field_key);
    if(!s.applicable && (!s.defer_reason?.trim() || !s.reviewed_by)) fail('project.required_slots/'+s.field_key,'不适用须有评审人及原因');
  }
  for(const d of packet.decisions) {
    refs(targetIds[d.target_kind],[d.target_id],'decisions/'+d.decision_id);
    refs(evidenceIDs,d.evidence_ids ?? [],'decisions/'+d.decision_id+'/evidence_ids');
  }
  for(const {finding,links} of findingSummary(packet)) {
    if(finding.claim_type==='fact' && finding.fill_status==='confirmed' && !links.some(l=>l.relation==='supports' && isQualified(l.evidence))) fail('findings/'+finding.finding_id,'事实确认须有直接支持且已核验的原始证据');
  }
  if(mode==='import' && packet.project.status==='completed' && completeness(packet).blocked) fail('project.status','存在关键阻断项');
  return packet;
}

export function wukanWarnings(data: WukanPackage) {
  const out: Array<{ key:string; message:string; target:'project'|'metric'|'survey'|'concept'; id:string; evidence:string[] }> = [];
  const metrics = new Map<string, typeof data.metrics>();
  for(const m of data.metrics) {
    const scope = metricScope(m);
    const group=metrics.get(scope) ?? [];
    group.push(m); metrics.set(scope,group);
    if(m.unit==='%' && m.denominator && m.numerator!=null && m.value!=null && Math.abs(m.value-m.numerator/m.denominator*100)>0.11)
      out.push({key:'math:'+m.metric_id,message:'百分比和分子分母不一致：'+m.name,target:'metric',id:m.metric_id,evidence:m.evidence_ids ?? []});
    const q = data.surveys.find(s=>s.survey_id===m.survey_id)?.questions?.find(q=>q.question_id===m.question_id);
    if(q?.valid_n!=null && m.denominator!=null && q.valid_n!==m.denominator)
      out.push({key:'denominator:'+m.metric_id,message:'指标分母与题目有效N不同，核对是否为子样本：'+m.name,target:'metric',id:m.metric_id,evidence:m.evidence_ids ?? []});
  }
  for(const group of metrics.values()) if(new Set(group.map(metricValue)).size>1) {
    const m=group[0];
    out.push({key:'metric:'+group.map(x=>x.metric_id).sort().join(','),message:'同口径原值待复核：'+m.name+' · '+group.map(x=>x.value ?? x.raw_text ?? [x.value_min,x.value_max].join('–')).join(' / ')+m.unit,
      target:'metric',id:m.metric_id,evidence:[...new Set(group.flatMap(x=>x.evidence_ids ?? []))]});
  }
  for(const s of data.surveys) if(s.method==='concept_test' && (!s.direction_id || !s.concept_revision))
    out.push({key:'survey:'+s.survey_id,message:'概念测试版本待确认：'+s.title,target:'survey',id:s.survey_id,evidence:s.evidence_ids ?? []});
  for(const d of data.directions) for(const [idx,price] of (d.price_options ?? []).entries()) if(pricePer100g(price).outsideTarget)
    out.push({key:'price:'+d.direction_id+':'+idx,message:d.name+' · '+(price.sku_or_spec ?? '规格 '+(idx+1))+' 的换算百克价超出原目标区间',
      target:'concept',id:d.direction_id,evidence:d.definition_items?.find(item=>item.row_id==='profit.retail_price')?.evidence_ids ?? []});
  const levelA = data.evidence_refs.filter(e=>/干态.*湿态.*膨化/.test(e.excerpt) && /百克价/.test(e.excerpt));
  const levelB = data.evidence_refs.filter(e=>/小肉条.*果蔬鸡肉棒.*膨化鸡肉脆/.test(e.excerpt) && /百克价/.test(e.excerpt));
  if(levelA.length && levelB.length) out.push({key:'price-level:'+levelA[0].evidence_id,message:'原建议与方向矩阵的湿态、膨化百克价区间可能不一致，请核对方案版本及方向对应关系',
    target:'project',id:data.project.project_id,evidence:[...levelA,...levelB].map(e=>e.evidence_id)});
  return out;
}
