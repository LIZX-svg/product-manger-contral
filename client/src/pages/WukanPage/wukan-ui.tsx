import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import schema from '@shared/wukan/exchange.schema.json';
import { findingHeading,stageLabels,stateLabels,wukanTemplates } from '@shared/wukan/analysis';
import type { WukanPackage } from '@shared/wukan/types';

export const path='/research-projects';
export const inputClass='w-full rounded-md border bg-background px-3 py-2 text-sm';
export const panelClass='rounded-xl border bg-card p-5 space-y-4';
export const rowClass='flex flex-wrap items-center gap-2';
export const label=(key:string)=>stateLabels[key] || stageLabels[key as keyof typeof stageLabels] || key;
const fields:Record<string,string>={
  section_id:'所在章节',module_id:'子模块',heading:'小标题',body:'正文或结论',claim_type:'判断性质',strength:'证据强度',implication:'对卫龙的启示',fill_status:'填充状态',
  metric_ids:'相关指标',asset_refs:'图表和附件',sort_order:'排序',source_type:'来源类型',source_name:'来源名称',source_nature:'来源性质',
  url:'公开原文 URL',file_asset_id:'内部原件',locator:'原文定位（页码、题号或表号）',excerpt:'原文摘录',publish_date:'发布日期',effective_date:'生效日期',collected_at:'采集时间',
  region:'地区',publisher:'发布人或机构',period_label:'统计窗口简称',period_start:'统计起始日',period_end:'统计结束日',comparison_period:'对照期',
  verification_status:'核验状态',internal_access:'内部资料',evidence_id:'证据',evidence_ids:'相关证据',target_kind:'目标类型',target_id:'目标记录',
  field_key:'字段键',relation:'证据关系',basis:'支持依据',boundary:'引用边界',name:'名称',value:'数值／设计值',value_min:'下界',value_max:'上界',raw_text:'原述',
  unit:'单位',metric_kind:'指标性质',category_scope:'品类边界',market:'市场',channel_scope:'渠道边界',period_applicable:'适用统计时间窗',
  denominator:'实际分母',numerator:'分子',denominator_definition:'分母口径',survey_id:'调研批次',question_id:'题号',metric_name:'待补事项',
  sku_key:'SKU 去重键',product_key:'商品去重键',brand:'品牌',product_name:'产品名称',product_category:'产品类别',category:'品类',channel:'渠道',
  observed_date:'观察日期',base:'基底',shape:'形态',texture:'质构',process:'工艺',flavor:'风味',ingredient_list:'配料',selling_points:'卖点',
  price:'价格规格',price_options:'多规格价格',currency:'币种',price_type:'价格类型',amount:'价格',amount_min:'价格下界',amount_max:'价格上界',
  net_weight:'净重',net_weight_unit:'净重单位',units_per_pack:'包装件数',weight_basis:'净重口径',sku_or_spec:'规格名称',
  target_per_100g_min:'目标百克价下界',target_per_100g_max:'目标百克价上界',method:'方法',research_date:'调研日期',sample_total:'总样本 N',
  sample_valid:'有效样本 N',eligible_audience:'纳入人群',recruitment_scope:'招募口径',sampling_method:'抽样方式',direction_id:'具体方向',
  concept_revision:'概念版本',questions:'问卷题目',title:'标题',question_text:'题目正文',valid_n:'题级有效 N',score_definition:'评分规则',
  response_type:'题型／开放题编码方法',one_liner:'一句话描述',purpose:'战略目的',position_people:'人群定位',position_market:'市场定位',position_track:'赛道定位',
  health_target:'研发营养目标',regulatory_review:'拟议表达与合规审查',benefit_hypothesis:'卖点假设',audience:'人群',scenario_task:'场景与任务',
  need_claim:'需求主张',reference_alternatives:'现有替代选择',purchase_hypothesis:'购买假设',differentiation:'差异',risks:'风险',
  validation_plan:'验证方案',status:'状态',notes:'备注',required_stage:'适用阶段',required_caliber:'所需口径',judgment_to_verify:'待验证判断',
  suggested_source:'来源建议',owner_id:'负责人',due_date:'截止日',blocking:'关键阻断项',existing_validation_task_id:'已有验证任务 ID',
  concept_id:'概念卡',project:'项目',finding:'研究判断',metric:'市场指标',survey:'消费者研究',benchmark:'竞品观察',concept:'概念方向',definition_item:'单品定义',
  high:'高',medium:'中',low:'低',insufficient:'不足',opportunity_library:'机会储备库',public_web:'公开网页',official_document:'官方材料',
  internal_report:'内部报告',historical_proposal:'历史提案',attachment:'原始附件',research_paper:'研究论文',sku_audit:'商品盘点',
  whole_pack:'整包',one_unit:'单件',retail:'零售',promotion:'促销',wholesale:'批发',target:'目标',other:'其他',unknown:'未知',
  qualitative:'定性',quantitative:'定量',concept_test:'概念测试',sensory_test:'感官测试',lab_test:'实验室检测',retail_audit:'零售盘点',
};
export const display=(key:string)=>fields[key] || label(key);
export function Field({name,children}:{name:string;children:ReactNode}) {return <label className="grid gap-1 text-sm"><span className="font-medium">{name}</span>{children}</label>}
export type Choice=[string,string];
export function Select({value,onChange,options,placeholder='请选择'}:{value:string;onChange:(value:string)=>void;options:Choice[];placeholder?:string}) {
  return <select className={inputClass} value={value} onChange={e=>onChange(e.target.value)}>{placeholder && <option value="">{placeholder}</option>}{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
}
export function CheckList({options,value,onChange}:{options:Choice[];value:string[];onChange:(v:string[])=>void}) {
  return <div className="max-h-44 overflow-auto rounded-md border p-2 space-y-1">{options.length?options.map(([v,l])=><label key={v} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={value.includes(v)} onChange={e=>onChange(e.target.checked?[...value,v]:value.filter(x=>x!==v))}/>{l}</label>):<p className="text-muted-foreground text-sm">暂无可选记录</p>}</div>
}
export const entityIds={finding:'finding_id',evidence:'evidence_id',evidence_link:'link_id',metric:'metric_id',benchmark:'benchmark_id',survey:'survey_id',direction:'direction_id',gap:'gap_id'} as const;
export type Entity = keyof typeof entityIds;
const hiddenKeys=new Set(['opportunity_item_id','opportunity_code','opportunity_version','verified_by','verified_at','parent_evidence_id','reviewed_by','reviewed_at','filled_value','filled_metric_ids','defer_reason','covered_dimensions','deferred_dimensions','concept_id','calculated_per_100g','calculated_per_100g_min','calculated_per_100g_max','definition_items','screening']);
const commonFields:Record<Entity,string[]>={
  finding:['section_id','module_id','heading','body','claim_type','implication','strength','fill_status','sort_order','metric_ids','asset_refs'],
  evidence:['source_type','source_name','locator','excerpt','verification_status','file_asset_id','url','internal_access'],
  evidence_link:['evidence_id','target_kind','target_id','relation','basis','boundary','strength','field_key'],
  metric:['name','value','unit','metric_kind','period_applicable','verification_status','evidence_ids','raw_text'],
  benchmark:['product_name','sku_key','product_key','market','channel','shape','price','evidence_ids','asset_refs'],
  survey:['title','method','sample_total','direction_id','concept_revision','questions','evidence_ids'],
  direction:['name','one_liner','product_name','product_category','purpose','position_people','position_market','position_track','price_options','asset_refs'],
  gap:['target_kind','target_id','field_key','metric_name','required_caliber','judgment_to_verify','required_stage','blocking','status','suggested_source','owner_id','due_date'],
};
type Def={type?:string|string[];enum?:Array<string|null>; $ref?:string; anyOf?:Def[]; format?:string;required?:string[];items?:Def; properties?:Record<string,Def>};
const defs=schema.$defs as unknown as Record<string,Def>;
function resolved(def:Def):Def {
  if(def.$ref) return resolved(defs[def.$ref.split('/').at(-1)!]);
  if(def.anyOf) return resolved(def.anyOf[0]);
  return def;
}
function EditorField({k,definition,value,onChange,options}:{k:string;definition:Def;value:any;onChange:(value:any)=>void;options?:Choice[]}) {
  const def=resolved(definition),types=Array.isArray(def.type)?def.type:[def.type], fmt=def.format ?? '';
  if(options && types.includes('array')) return <CheckList options={options} value={value ?? []} onChange={onChange}/>;
  if(def.enum || options) return <Select value={value ?? ''} onChange={v=>onChange(v || undefined)} options={options ?? def.enum!.filter(v=>v!=null).map(v=>[v,display(v)])}/>;
  if(types.includes('boolean')) return <input type="checkbox" checked={Boolean(value)} onChange={e=>onChange(e.target.checked)}/>;
  if(types.includes('array') && def.items && resolved(def.items).type==='object') {
    const items=Array.isArray(value)?value:[];
    return <div className="grid gap-2">{items.map((item,i)=><div key={i} className="space-y-2 rounded-md border p-3">
      <Nested definition={resolved(def.items!)} value={item} change={next=>onChange(items.map((v,j)=>j===i?next:v))}/>
      <Button variant="outline" size="sm" type="button" onClick={()=>onChange(items.filter((_,j)=>i!==j))}>移除第 {i+1} 项</Button>
    </div>)}<Button variant="outline" size="sm" type="button" onClick={()=>onChange([...items,{}])}>添加{display(k)}</Button></div>;
  }
  if(types.includes('object') && def.properties)
    return value?<><Nested definition={def} value={value} change={onChange}/><Button type="button" size="sm" variant="outline" onClick={()=>onChange(null)}>清除该组字段</Button></>:
      <Button type="button" variant="outline" size="sm" onClick={()=>onChange({})}>填写{display(k)}</Button>;
  if(types.includes('object') || types.includes('array')) return <textarea className={inputClass} rows={3}
    value={typeof value==='string'?value:value?JSON.stringify(value,null,2):''} placeholder={types.includes('array')?'JSON 数组':'JSON 对象'}
    onChange={e=>onChange(e.target.value)}/>;
  if(['body','excerpt','implication','basis','boundary','notes'].includes(k)) return <textarea className={inputClass} rows={3} value={value ?? ''} onChange={e=>onChange(e.target.value)}/>;
  const numeric=types.some(v=>v==='number'||v==='integer');
  return <input className={inputClass} type={fmt==='date'?'date':numeric?'number':'text'} step={types.includes('number')?'any':undefined}
    value={value ?? ''} onChange={e=>onChange(e.target.value===''?undefined:numeric?Number(e.target.value):e.target.value)}/>;
}
function Nested({definition,value,change}:{definition:Def;value:Record<string,any>;change:(v:Record<string,any>)=>void}) {
  return <div className="grid gap-2 md:grid-cols-2">{Object.entries(definition.properties ?? {}).filter(([k])=>!hiddenKeys.has(k)).map(([k,def])=>
    <Field key={k} name={display(k)+(definition.required?.includes(k)?' *':'')}><EditorField k={k} definition={def}
      value={value[k]} onChange={v=>change({...value,[k]:v})}/></Field>)}</div>;
}
function normalize(d:Def,input:unknown):any {
  const def=resolved(d), types=Array.isArray(def.type)?def.type:[def.type];
  if(input === undefined || input==='') return undefined;
  if(typeof input==='string' && (types.includes('object')||types.includes('array'))) return JSON.parse(input);
  if(Array.isArray(input) && def.items) return input.map(v=>normalize(def.items!,v));
  if(input && typeof input==='object' && def.properties) return Object.fromEntries(Object.entries(input).map(([k,v])=>[k,def.properties![k]?normalize(def.properties![k],v):v]).filter(([,v])=>v!==undefined));
  return input;
}
export const choices = (p:WukanPackage,k:string):Choice[] => {
  switch(k) {
    case 'project': return [[p.project.project_id,p.project.title]];
    case 'finding':return p.findings.map(f=>[f.finding_id,findingHeading(p,f.finding_id,f.heading)]);
    case 'metric':return p.metrics.map(m=>[m.metric_id,m.name]);
    case 'benchmark':return p.benchmarks.map(b=>[b.benchmark_id,b.product_name]);
    case 'survey':return p.surveys.map(s=>[s.survey_id,s.title]);
    case 'concept':return p.directions.map(d=>[d.direction_id,d.name]);
    case 'definition_item':return p.directions.flatMap(d=>d.definition_items?.map(i=>[i.definition_item_id,d.name+' · '+i.row_id] as Choice) ?? []);
    case 'asset':return p.assets.map(a=>[a.asset_id,a.file_name]);
    case 'evidence':return p.evidence_refs.map(e=>[e.evidence_id,e.source_name+' · '+e.locator]);
    default:return [];
  }
};
const defaults:Partial<Record<Entity,Record<string,unknown>>>={finding:{claim_type:'hypothesis',strength:'insufficient',fill_status:'draft'},
  evidence:{source_type:'public_web',verification_status:'unverified'},evidence_link:{relation:'partial',strength:'low'},
  metric:{metric_kind:'actual',period_applicable:true,verification_status:'unverified'},gap:{status:'pending',blocking:false},survey:{method:'unknown'}};
export function RecordEditor({entity,initial,data,save,cancel,busy}:{entity:Entity;initial?:Record<string,any>;data:WukanPackage;save:(v:Record<string,any>,reason:string)=>Promise<void>;cancel:()=>void;busy:boolean}) {
  const def=defs[entity], key=entityIds[entity];
  const [value,setValue]=useState<Record<string,any>>({...defaults[entity],...initial}),[error,setError]=useState(''),[reason,setReason]=useState('');
  const pick=(k:string):Choice[]|undefined=>{
    if(k==='section_id')return wukanTemplates.sections.map(s=>[s.id,s.label]);
    if(k==='module_id')return [...(wukanTemplates.sections.find(s=>s.id===value.section_id)?.modules ?? []).map(k=>[k,k] as Choice),
      ...(Array.isArray(data.project.scope?.custom_modules)?data.project.scope.custom_modules.filter(m=>m.section_id===value.section_id).map(m=>[m.id,m.label] as Choice):[])];
    if(k==='target_id')return choices(data,value.target_kind);
    if(['evidence_ids','evidence_id'].includes(k))return choices(data,'evidence');
    if(['asset_refs','file_asset_id'].includes(k))return choices(data,'asset');
    if(k==='metric_ids' || k==='performance_metric_ids')return choices(data,'metric');
    if(k==='benchmark_ids' || k==='benchmark_id')return choices(data,'benchmark');
    if(k==='survey_id')return choices(data,'survey');
    if(k==='direction_id')return choices(data,'concept');
    return undefined;
  };
  const render=(k:string)=><Field key={k} name={display(k)+(def.required?.includes(k)?' *':'')}><EditorField k={k}
    definition={def.properties![k]} value={value[k]} options={pick(k)} onChange={next=>setValue(prev=>({...prev,[k]:next,...(k==='section_id'?{module_id:undefined}:k==='target_kind'?{target_id:undefined}:{})}))}/></Field>;
  const submit=async(e:FormEvent)=>{
    e.preventDefault();setError('');
    try {await save(normalize(def,value),reason);} catch(error){setError(error instanceof Error?error.message:'保存失败');}
  };
  const main=commonFields[entity].filter(k=>def.properties?.[k]);
  const extra=Object.keys(def.properties ?? {}).filter(k=>k!==key && !main.includes(k) && !hiddenKeys.has(k));
  return <form className={panelClass} onSubmit={submit}><h3 className="font-semibold">{initial?.[key]?'编辑记录':'新增记录'}</h3>
    <div className="grid gap-3 md:grid-cols-2">{main.map(render)}</div>
    {extra.length>0 && <details><summary className="cursor-pointer">其他字段与统计口径</summary><div className="mt-3 grid gap-3 md:grid-cols-2">{extra.map(render)}</div></details>}
    {entity==='direction' && <Field name="覆盖共享默认值的理由"><input className={inputClass} value={reason} onChange={e=>setReason(e.target.value)}/></Field>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <div className={rowClass}><Button disabled={busy} type="submit">保存记录</Button><Button type="button" variant="outline" onClick={cancel}>取消</Button></div>
  </form>;
}
