import { useEffect,useRef,useState } from 'react';
import { Link,useNavigate,useParams,useSearchParams } from 'react-router-dom';
import { axiosForBackend } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { WukanPackage } from '@shared/wukan/types';
import { DirectionMatrix } from './WukanPlanning';
import { Findings,ResearchWarnings,type Action } from './WukanRecords';
import { RecordEditor,Select,entityIds,label,path,rowClass,type Entity } from './wukan-ui';
import { message } from './WukanListPage';

type View={data:WukanPackage;change:number;readOnly:boolean;history:{id:string;revision_number:number;finalized_at:string|null}[];
  warnings:{key:string;message:string;id:string;evidence:string[]}[];feishu:string;
  attachmentImport?:{status:'filled'|'stored'|'duplicate'|'irrelevant'|'failed';limited?:boolean}};
const tabs = [['five','五看看板'],['matrix','方向与定义']] as const;
type Tab = typeof tabs[number][0];
const collections={finding:'findings',evidence:'evidence_refs',evidence_link:'evidence_links',metric:'metrics',benchmark:'benchmarks',survey:'surveys',direction:'directions',gap:'gaps'};

export default function WukanDetailPage() {
  const {id}=useParams(),[query]=useSearchParams(),navigate=useNavigate(),revision=query.get('revision') ?? '';
  const [view,setView]=useState<View|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),inFlight=useRef(false);
  const [tab,setTab]=useState<Tab>('five'),[editor,setEditor]=useState<{entity:Entity;initial?:Record<string,any>}|null>(null);
  const [attachmentNotice,setAttachmentNotice]=useState('');
  const [assetPreview,setAssetPreview]=useState<{id:string;name:string;text:string}|null>(null);
  const url=path+'/'+id;
  const reload=()=>axiosForBackend.get<View>(url,{params:revision?{revision}:{}}).then(r=>setView(r.data));
  useEffect(()=>{
    let active=true;setError('');setEditor(null);setAttachmentNotice('');setAssetPreview(null);
    void axiosForBackend.get<View>(url,{params:revision?{revision}:{}}).then(r=>{if(active)setView(r.data);}).catch(e=>{if(active)setError(message(e));});
    return()=>{active=false;};
  },[url,revision]);
  const operate=async(fn:()=>Promise<void>)=>{
    if(inFlight.current)return false;
    inFlight.current=true;setBusy(true);setError('');
    try {await fn();return true;}catch(e){setError(message(e));return false;}finally{inFlight.current=false;setBusy(false);}
  };
  const run:Action=command=>operate(async()=>{
    if(!view)return;
    const {data}=await axiosForBackend.post<View>(url+'/actions',{change:view.change,command:{...command,revisionId:view.data.project.revision_id}});
    setView(data);if(command.type==='revision')navigate(url+'?revision='+data.data.project.revision_id,{replace:true});
  });
  if(!view)return <p role={error?'alert':undefined}>{error || '正在加载五看研究…'}</p>;
  const p=view.data.project;
  const loadAsset=(asset:string)=>axiosForBackend.get<Blob>(
    url+'/versions/'+p.revision_id+'/assets/'+encodeURIComponent(asset),{responseType:'blob'},
  ).then(response=>response.data);
  const saveAsset=async(asset:string)=>{
    const data=await loadAsset(asset);
    const href=URL.createObjectURL(data), link=document.createElement('a');
    link.href=href;
    link.download=view.data.assets.find(item=>item.asset_id===asset)?.file_name ?? '研究原件';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(href),3000);
  };
  const downloadAsset=(asset:string)=>void operate(()=>saveAsset(asset));
  const openAsset=(asset:string,locator?:string)=>{
    const record=view.data.assets.find(item=>item.asset_id===asset);
    if(record && /\.(docx|xlsx)$/i.test(record.file_name)){
      setAssetPreview({id:asset,name:record.file_name,text:view.data.evidence_refs.find(item=>item.file_asset_id===asset)?.excerpt ?? ''});
      return;
    }
    const tab=window.open('about:blank','_blank');
    if(tab)tab.opener=null;
    void operate(async()=>{try{
      const data=await loadAsset(asset);
      const blob=URL.createObjectURL(data);
      const page=locator?.match(/第\s*(\d+)\s*页/)?.[1];
      if(tab)tab.location.href=blob+(page?'#page='+page:'');
      else{const a=document.createElement('a');a.href=blob;a.download=view.data.assets.find(a=>a.asset_id===asset)?.file_name ?? '研究原件';a.click();}
      setTimeout(()=>URL.revokeObjectURL(blob),60000);
    }catch(e){tab?.close();throw e;}});
  };
  const download=(type:'export'|'word')=>void operate(async()=>{
    const {data}=await axiosForBackend.get<Blob>(url+'/'+type,{params:{revision:p.revision_id},responseType:'blob'});
    const href=URL.createObjectURL(data),a=document.createElement('a');a.href=href;a.download=p.title+(type==='word'?'.docx':'.json');a.click();
    setTimeout(()=>URL.revokeObjectURL(href),3000);
  });
  const attach=(file:File,options?:{assetId?:string;section?:string})=>void operate(async()=>{
    setAttachmentNotice(options?.section?'正在解析证据并生成所选板块的研究判断…':'正在保存附件…');
    const form=new FormData();form.append('file',file);form.append('change',String(view.change));form.append('revision',p.revision_id);
    if(options?.assetId)form.append('assetId',options.assetId);
    if(options?.section)form.append('section',options.section);
    const {data}=await axiosForBackend.post<View>(url+'/assets',form,{headers:{'Content-Type':'multipart/form-data'},timeout:150000})
      .catch(error=>{setAttachmentNotice('');throw error;});
    setView(data);
    const outcome=data.attachmentImport;
    setAttachmentNotice(outcome?.status==='filled'
      ? (outcome.limited?'已根据可提取的部分内容生成板块判断，待复核。':'已生成板块研究判断，待复核。')
      : outcome?.status==='duplicate'?'此附件已生成该板块的研究判断。'
      : outcome?.status==='irrelevant'?'附件已保存，内容不足以支撑所选板块的研究判断。'
      : outcome?.status==='failed'?'附件已保存，本次研判生成未完成。再次上传同一文件可重试。'
      : outcome?.status==='stored'?'附件已保存，暂未识别出可分析内容。':'附件已保存。');
  });
  const edit=(entity:Entity,initial?:Record<string,any>)=>setEditor({entity,initial});
  const props={data:view.data,locked:view.readOnly,run,edit};
  return <main className="mx-auto max-w-7xl space-y-5" aria-busy={busy}>
    <header className="space-y-3"><Link className="text-sm underline" to={path}>返回五看研究</Link>
      <div className={rowClass}><div className="grow"><h1 className="text-2xl font-bold">{p.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{p.category_label} · V{p.revision_number} · {label(p.status)} · {p.finalized_at?'已定稿':'编辑中'}</p></div>
        <div className="w-40"><Select value={p.revision_id} onChange={v=>navigate(url+'?revision='+v)} placeholder=""
          options={view.history.map(h=>[h.id,'V'+h.revision_number+(h.finalized_at?' · 已定稿':'')])}/></div>
        <Button disabled={busy} variant="outline" size="sm" onClick={()=>download('export')}>导出 JSON</Button>
        <Button disabled={busy} variant="outline" size="sm" onClick={()=>download('word')}>导出 Word</Button>
        {!view.readOnly&&<Button size="sm" variant="outline" disabled={busy} onClick={()=>void run({type:'finalize'})}>定稿当前版本</Button>}
        {p.finalized_at&&view.history[0]?.id===p.revision_id&&<Button size="sm" disabled={busy} onClick={()=>void run({type:'revision'})}>继续下一版</Button>}
      </div>
      <p className="text-xs text-muted-foreground">{view.feishu}</p>
    </header>
    {error&&<div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{error}
      <Button size="sm" variant="ghost" onClick={()=>void operate(async()=>{await reload();})}>重新加载</Button></div>}
    {attachmentNotice&&<p className="text-sm text-muted-foreground" role="status">{attachmentNotice}</p>}
    <div className={rowClass}>{tabs.map(([key,title])=>
      <Button key={key} variant={tab===key?'default':'outline'} size="sm" onClick={()=>{setTab(key);setEditor(null);}}>{title}</Button>)}</div>
    {editor?<RecordEditor key={editor.entity+String(editor.initial?.[entityIds[editor.entity]])} entity={editor.entity} initial={editor.initial} data={view.data} busy={busy} cancel={()=>setEditor(null)}
      save={async(value,reason)=>{if(await run({type:'item',collection:collections[editor.entity],id:editor.initial?.[entityIds[editor.entity]],value,overrideReason:reason}))setEditor(null);}}/>:
      tab==='five'?<div className="space-y-5">
        <Findings {...props} attach={attach} busy={busy} openAsset={openAsset} downloadAsset={downloadAsset}/>
        <ResearchWarnings data={view.data} locked={view.readOnly} run={run} warningList={view.warnings}/>
      </div>:
      <DirectionMatrix {...props} openAsset={openAsset}/>}
    <Dialog open={Boolean(assetPreview)} onOpenChange={open=>{if(!open)setAssetPreview(null);}}>
      <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{assetPreview?.name}</DialogTitle></DialogHeader>
        <p className="whitespace-pre-wrap break-words text-sm">{assetPreview?.text || '暂无文本预览，可下载原件查看。'}</p>
        {assetPreview&&<Button variant="outline" onClick={()=>downloadAsset(assetPreview.id)}>下载附件</Button>}
      </DialogContent>
    </Dialog>
  </main>;
}
