import { completeness, definitionRows, findingSummary, pricePer100g, stateLabels, wukanTemplates } from '@shared/wukan/analysis';
import type { WukanPackage } from '@shared/wukan/types';
import { writeWord } from '../concepts/concept-word';
import { wukanWarnings } from './wukan-validation';

export function wukanWord(data: WukanPackage) {
  const p=data.project, status=completeness(data);
  const fields=(label:string,value:unknown)=>({label,value:typeof value==='string'?value:JSON.stringify(value ?? '待补')});
  const summaries=findingSummary(data);
  const groups=wukanTemplates.variants[p.structure_variant];
  const sections=groups.map(group=>({title:group.label,fields:summaries.filter(s=>group.section_ids.includes(s.finding.section_id)).flatMap(s=>[
    fields(s.finding.heading,(stateLabels[s.finding.claim_type] ?? s.finding.claim_type)+' · '+(stateLabels[s.finding.fill_status] ?? s.finding.fill_status)+'\n'+(s.finding.body || '待补')),
    fields('对卫龙的启示',s.finding.implication || '待补'),
    ...s.metrics.map(m=>fields(m.name,(m.value ?? m.raw_text ?? '未披露')+' '+m.unit+' · '+(stateLabels[m.metric_kind] ?? m.metric_kind)
      +' · '+[m.market,m.category_scope,m.channel_scope,m.period_label,m.period_start,m.period_end].filter(Boolean).join(' / '))),
    ...s.links.map(l=>fields(stateLabels[l.relation] ?? l.relation,l.basis+' · '+l.boundary+' · '+[l.evidence?.source_name,l.evidence?.locator].filter(Boolean).join(' · '))),
  ])}));
  for(const section of sections) if(!section.fields.length) section.fields.push(fields('完成状态','待补'));
  const old=p.scope?.legacy_definitions as Record<string,Record<string,{design:string}>> | undefined;
  const directionFields=data.directions.flatMap(d=>[
    fields(d.name,d.one_liner),
    ...(['purpose','position_people','position_market','position_track'] as const).map(key=>fields(key,d[key] || p.shared_design?.[key] || '待补')),
    fields('人群与场景',[d.audience,d.scenario_task].filter(Boolean).join(' · ') || '待补'),
    fields('研发与法规', [d.health_target,d.regulatory_review].filter(Boolean)), fields('风险与验证',[d.risks,d.validation_plan,d.purchase_hypothesis].filter(Boolean).join('\n') || '待补'),
    ...definitionRows(d,data,old?.[d.direction_id]).map(row=>fields(row.dimension+' · '+row.element+' '+row.sub,
      [row.value || '待补',stateLabels[row.status] ?? row.status,row.item?.design_basis,...data.findings.filter(f=>row.item && (p.scope?.design_findings as Record<string,string[]> | undefined)?.[row.item.definition_item_id]?.includes(f.finding_id)).map(f=>f.implication),...row.history.map(h=>h.field+' '+h.value),
        ...row.gaps.map(g=>(stateLabels[g.status] ?? g.status)+' '+(g.filled_value ?? g.metric_name)),
        ...data.evidence_refs.filter(e=>row.item?.evidence_ids?.includes(e.evidence_id)).map(e=>e.source_name+' '+e.locator)].filter(Boolean).join(' · '))),
    ...(d.price_options ?? []).map(price=>fields(price.sku_or_spec || '规格价格',{...price,...pricePer100g(price)})),
  ]);
  return writeWord(p.title,[
    {title:'项目与阶段',fields:[fields('版本',p.revision_number),fields('状态',stateLabels[p.status] ?? p.status),fields('适用必填',status.filled+' / '+status.required),
      fields('大盘概览',p.preface || '待补'),fields('范围',p.scope?.source_note ?? p.category_label)]},
    ...sections,
    {title:'方向矩阵及单品定义',fields:directionFields.length?directionFields:[fields('方向','待补')]},
    {title:'指标、竞品及消费者研究',fields:[
      ...data.metrics.map(m=>fields(m.name,[m.value ?? m.raw_text ?? '未披露',m.unit,stateLabels[m.metric_kind],m.denominator?('有效N '+m.denominator):'',m.period_label].filter(Boolean).join(' · '))),
      ...data.benchmarks.map(b=>fields(b.product_name,[b.sku_key,b.market,b.channel,b.observed_date,b.shape,b.flavor].filter(Boolean).join(' · '))),
      ...data.surveys.flatMap(s=>[fields(s.title,[s.method,s.sample_total?'N='+s.sample_total:'样本待补',s.concept_revision || '版本待补'].join(' · ')),
        ...(s.questions ?? []).map(q=>fields(q.question_id,q.question_text+' · 有效N '+(q.valid_n ?? '未披露')))]),
    ]},
    {title:'证据、来源与反证',fields:[
      ...data.evidence_refs.map(e=>fields(e.evidence_id,[e.source_name,e.locator,stateLabels[e.verification_status],e.excerpt,e.url].filter(Boolean).join('\n'))),
      ...data.evidence_links.map(l=>fields(stateLabels[l.relation] ?? l.relation,l.target_id+' · '+l.evidence_id+' · '+l.basis+' · '+l.boundary)),
    ]},
    {title:'待补、冲突与阶段评审',fields:[
      ...wukanWarnings(data).map(w=>fields('待复核',w.message)),
      ...data.gaps.map(g=>fields(g.metric_name,[stateLabels[g.status],g.required_caliber,g.owner_id,g.due_date,g.filled_value,g.defer_reason].filter(Boolean).join(' · '))),
      ...data.decisions.map(d=>fields(stateLabels[d.decision] ?? d.decision,[d.stage,d.reason,d.next_steps,d.decided_at,d.reviewer_id].filter(Boolean).join(' · '))),
    ]},
  ]);
}
