import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { findingSummary, wukanTemplates } from '@shared/wukan/analysis';
import type { WukanPackage } from '@shared/wukan/types';
import { display,label,Field,panelClass,rowClass,type Entity,inputClass } from './wukan-ui';

export type EditRecord=(entity:Entity,initial?:Record<string,any>)=>void;
export type Action=(command:Record<string,unknown>)=>Promise<boolean>;
type Props={data:WukanPackage;edit:EditRecord;locked:boolean;run:Action};
type AttachmentActions={
  attach:(file:File,options?:{assetId?:string;section?:string})=>void;
  openAsset:(asset:string,locator?:string)=>void;
  downloadAsset:(asset:string)=>void;
  busy:boolean;
};
const attachmentTypes='.pdf,.docx,.xlsx,.txt,.md,.csv,.tsv,.png,.jpg,.jpeg,.webp';
function AttachmentInput({name,label,busy,onFile}:{name:string;label?:string;busy:boolean;onFile:(file:File)=>void}) {
  return <label className="cursor-pointer rounded-md border px-3 py-2 text-sm focus-within:outline focus-within:outline-primary">
    {name}<input aria-label={label ?? name} className="sr-only" type="file" accept={attachmentTypes} disabled={busy}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)onFile(file);}}/>
  </label>;
}

function FindingBody({body}: {body: string}) {
  const id = useId();
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  useEffect(() => {
    const element = paragraph.current;
    if (!element || expanded) return;

    const measure = () => setHasOverflow(element.scrollHeight > element.clientHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [body, expanded]);

  return <div className="space-y-1">
    <p id={id} ref={paragraph} className={`text-sm whitespace-pre-wrap break-words ${expanded ? '' : 'line-clamp-5'}`}>
      {body}
    </p>
    {(hasOverflow || expanded) && <Button type="button" variant="ghost" size="sm"
      aria-expanded={expanded} aria-controls={id} onClick={event => {
        const button = event.currentTarget;
        setExpanded(!expanded);
        if (expanded) requestAnimationFrame(() => button.scrollIntoView({block: 'nearest'}));
      }}>
      {expanded ? '收起' : '展示全部'}
    </Button>}
  </div>;
}

export function Findings({data,edit,locked,attach,busy,openAsset,downloadAsset}:Omit<Props,'run'>&AttachmentActions) {
  const groups=wukanTemplates.variants[data.project.structure_variant];
  const summaries=findingSummary(data);
  const conceptSources=data.project.scope?.concept_finding_sources as Record<string,string>|undefined;
  const attached=data.project.scope?.board_assets as Record<string,string[]>|undefined;
  const storedAssets=data.project.scope?.stored_assets as Record<string,string>|undefined;
  const assetsBySection=new Map(wukanTemplates.sections.map(({id})=>[id,new Set(attached?.[id] ?? [])]));
  for(const {finding,links} of summaries) {
    const ids=assetsBySection.get(finding.section_id);
    for(const assetId of finding.asset_refs ?? []) ids?.add(assetId);
    for(const {evidence} of links) if(evidence?.file_asset_id) ids?.add(evidence.file_asset_id);
  }
  const assigned=new Set([...assetsBySection.values()].flatMap(ids=>[...ids]));
  const unassigned=data.assets.filter(asset=>!assigned.has(asset.asset_id));
  function attachment(asset:WukanPackage['assets'][number],section?:string) {
    const assetId=asset.asset_id;
    return <div key={assetId} className={rowClass}>
      <span className="text-sm">{asset.file_name}</span>
      {storedAssets?.[assetId] ? <>
        <Button size="sm" variant="outline" onClick={()=>openAsset(assetId)}>查看附件</Button>
        <Button size="sm" variant="outline" onClick={()=>downloadAsset(assetId)}>下载附件</Button>
      </> : !locked&&<AttachmentInput name="补齐原件" label={'补齐原件 '+asset.file_name} busy={busy}
        onFile={file=>attach(file,{assetId,section})}/>}
    </div>;
  }
  return <div className="space-y-4">
    <h2 className="text-lg font-semibold">五看看板</h2>
    {unassigned.length>0&&<details className="text-sm">
      <summary className="cursor-pointer">未归入板块的附件（{unassigned.length}）</summary>
      <div className="mt-2 space-y-2">{unassigned.map(asset=>attachment(asset))}</div>
    </details>}
    {data.project.preface&&<section className={panelClass}><h3 className="font-semibold">品类及大盘概览</h3><p className="whitespace-pre-wrap">{data.project.preface}</p></section>}
    {groups.map(group=><section key={group.label} className={panelClass}><h3 className="font-semibold">{group.label}</h3>
      {group.section_ids.map(sectionId=>{
        const canonical=wukanTemplates.sections.find(s=>s.id===sectionId)!;
        const custom=Array.isArray(data.project.scope?.custom_modules)?data.project.scope.custom_modules.filter(m=>m.section_id===sectionId):[];
        const entries=summaries.filter(x=>x.finding.section_id===sectionId).sort((a,b)=>(a.finding.sort_order ?? 0)-(b.finding.sort_order ?? 0));
        return <div className="space-y-2 border-t pt-3" key={sectionId}>
          <div className={rowClass}><h4 className="grow text-sm font-medium">{canonical.label}</h4>{!locked&&<>
            <AttachmentInput name="上传证据" label={canonical.label+'上传证据'} busy={busy} onFile={file=>attach(file,{section:sectionId})}/>
            <Button size="sm" variant="outline" onClick={()=>edit('finding',{section_id:sectionId})}>新增条目</Button>
          </>}</div>
          {data.assets.filter(asset=>assetsBySection.get(sectionId)?.has(asset.asset_id)).map(asset=>attachment(asset,sectionId))}
          {custom.length>0&&<p className="text-xs text-muted-foreground">{custom.map((m:any)=>m.label).join('、')}</p>}
          {!entries.length&&<p className="text-sm text-muted-foreground">待补研究判断</p>}
          {entries.map(({finding:f,links,metrics,gaps})=><article key={f.finding_id} className="rounded-md bg-muted/40 p-3 space-y-2">
            <div className={rowClass}><h5 className="grow font-medium">{f.heading}</h5><span className="text-xs">{display(f.claim_type)} · {display(f.fill_status)} · 置信度{display(f.strength)}</span>
              {!locked&&<><Button size="sm" variant="ghost" onClick={()=>edit('finding',f)}>编辑</Button><Button size="sm" variant="ghost" onClick={()=>edit('evidence_link',{target_kind:'finding',target_id:f.finding_id})}>关联证据</Button>
                <Button size="sm" variant="ghost" onClick={()=>edit('gap',{target_kind:'finding',target_id:f.finding_id,required_stage:data.project.stage})}>登记缺口</Button></>}</div>
            {conceptSources?.[f.finding_id]&&<Link className="text-sm underline" to={'/concepts/'+conceptSources[f.finding_id]}>查看来源概念卡</Link>}
            <FindingBody body={f.body || '正文待补'} />
            {f.implication&&<p className="text-sm"><strong>对卫龙的启示</strong>　{f.implication}</p>}
            {metrics.map(m=><p className="text-sm" key={m.metric_id}>{m.name} · {m.value ?? m.raw_text ?? '未披露'} {m.unit} · {label(m.metric_kind)}</p>)}
            {links.map(l=><p key={l.link_id} className="text-sm"><strong>{label(l.relation)}</strong>　{l.basis} · {l.boundary}
              {l.evidence?.url?<>{' · '}<a className="underline" href={l.evidence.url} target="_blank" rel="noreferrer">{l.evidence.source_name}</a></>
                :l.evidence?.file_asset_id?<>{' · '}<button type="button" className="underline"
                  onClick={()=>openAsset(l.evidence!.file_asset_id!,l.evidence!.locator)}>查看原件 · {l.evidence.source_name}</button></>
                :l.evidence?.locator?' · '+l.evidence.locator:''}</p>)}
            {gaps.map(g=><p className="text-sm text-muted-foreground" key={g.gap_id}>待补　{g.metric_name} · {label(g.status)} {g.status==='confirmed'&&g.filled_value}</p>)}
          </article>)}</div>;
      })}</section>)}
  </div>;
}

export function ResearchWarnings({data,run,locked,warningList}:Omit<Props,'edit'>&{
  warningList:{key:string;message:string;id:string;evidence:string[]}[];
}) {
  const [review,setReview]=useState<string|null>(null),[reason,setReason]=useState('');
  const history=Array.isArray(data.project.scope?.review_history)?data.project.scope.review_history:[];
  if(!warningList.length) return null;
  return <section className={panelClass}>
    <h3 className="font-semibold">冲突与待复核</h3>
    {warningList.map(w=><div key={w.key} className="border-t pt-2 text-sm">
      <p>{w.message}</p>
      <p className="text-muted-foreground">{data.evidence_refs.filter(e=>w.evidence.includes(e.evidence_id)).map(e=>e.locator).join(' / ')}</p>
      {history.filter(h=>h.action==='conflict'&&h.target===w.key).map((h,i)=><p key={i}>复核意见　{h.detail}</p>)}
      {!locked&&<Button size="sm" variant="outline" onClick={()=>{setReview(w.key);setReason('');}}>登记复核意见</Button>}
    </div>)}
    {review&&!locked&&<form className="space-y-2 border-t pt-3" onSubmit={e=>{
      e.preventDefault();void run({type:'conflict',key:review,reason}).then(ok=>{if(ok)setReview(null);});
    }}>
      <Field name="冲突说明"><textarea rows={2} className={inputClass} value={reason} onChange={e=>setReason(e.target.value)} required/></Field>
      <div className={rowClass}><Button size="sm" type="submit">保存复核</Button><Button variant="outline" size="sm" type="button" onClick={()=>setReview(null)}>取消</Button></div>
    </form>}
  </section>;
}
