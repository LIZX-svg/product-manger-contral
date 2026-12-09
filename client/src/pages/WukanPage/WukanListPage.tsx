import { useEffect,useState } from 'react';
import { Link,useNavigate,useSearchParams } from 'react-router-dom';
import { axiosForBackend } from '@/api/client';
import { Button } from '@/components/ui/button';
import type { WukanPackage,WukanProject } from '@shared/wukan/types';
import { panelClass,rowClass,path,label } from './wukan-ui';
import { WukanGenerationDialog } from './WukanGenerationDialog';

export function message(e:unknown) {
  const error=e as {message?:string;response?:{data?:{message?:string|string[];error?:{message?:string}}}};
  const detail=error.response?.data?.error?.message ?? error.response?.data?.message;
  return Array.isArray(detail)?detail.join('；'):detail ?? error.message ?? '操作失败';
}
export type ListItem={project:WukanProject;pending:number;critical:string[]};
type Preview={project:WukanProject;counts:Record<string,number>;warnings:{message:string}[];idempotent:boolean;requiresNewRevision:boolean;conflictingPackage:boolean;missingAssets:string[]};
export default function WukanListPage() {
  const [query]=useSearchParams(),nav=useNavigate(),taskId=query.get('taskId') ?? '',conceptId=query.get('conceptId') ?? '';
  const [items,setItems]=useState<ListItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [pickerOpen,setPickerOpen]=useState(false);
  const [packet,setPacket]=useState<unknown>(null),[preview,setPreview]=useState<Preview|null>(null),[confirm,setConfirm]=useState(false);
  async function run(action:()=>Promise<void>) {setBusy(true);setError('');try{await action();}catch(err){setError(message(err));}finally{setBusy(false);}}
  useEffect(()=>{
    let live=true;setLoading(true);
    const params=Object.fromEntries(Object.entries({taskId,conceptId}).filter(([,v])=>v));
    void axiosForBackend.get<ListItem[]>(path,{params}).then(r=>{if(live)setItems(r.data);}).catch(e=>{if(live)setError(message(e));}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[taskId,conceptId]);
  return <div className="mx-auto max-w-6xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3"><h1 className="text-2xl font-bold">五看研究</h1>
      <div className={rowClass}><Button type="button" onClick={()=>setPickerOpen(true)}>选择概念卡</Button>
      <label className="cursor-pointer rounded-md border px-3 py-2 text-sm">导入 JSON<input type="file" aria-label="导入 JSON" accept=".json,application/json" className="sr-only" onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';if(!f)return;setConfirm(false);setPreview(null);
        void run(async()=>{const p=JSON.parse(await f.text());const {data}=await axiosForBackend.post<Preview>(path+'/import-preview',{packet:p});setPacket(p);setPreview(data);});
      }}/></label></div>
    </header>
    {error && <p role="alert" className="rounded-md border p-3 text-sm text-destructive">{error}</p>}
    {pickerOpen&&<WukanGenerationDialog taskId={taskId||undefined} onClose={()=>setPickerOpen(false)}/>}
    {preview && <section className={panelClass}><h2 className="font-semibold">导入预览 · {preview.project.title}</h2>
      <p className="text-sm">{Object.values(preview.counts).reduce((n,v)=>n+v,0)} 条结构化记录 · {preview.project.category_label}</p>
      {preview.missingAssets.length>0&&<p className="text-muted-foreground text-sm">需要另外上传原件：{preview.missingAssets.join('、')}</p>}
      <ul className="list-disc pl-5 text-sm">{preview.warnings.map((w,i)=><li key={i}>{w.message}</li>)}</ul>
      {preview.requiresNewRevision&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>确认导入为新版本，保留当前定稿</label>}
      {preview.conflictingPackage&&<p className="text-destructive">包 ID 已使用且内容不同。</p>}
      <div className={rowClass}><Button disabled={busy||preview.conflictingPackage||(preview.requiresNewRevision&&!confirm)} onClick={()=>void run(async()=>{
        const {data}=await axiosForBackend.post<{data:WukanPackage}>(path+'/import',{packet,allowNewRevision:confirm});nav(path+'/'+data.data.project.project_id+'?revision='+data.data.project.revision_id);
      })}>{preview.idempotent?'查看已导入版本':'确认导入'}</Button><Button variant="outline" onClick={()=>setPreview(null)}>取消</Button></div>
    </section>}
    {loading?<p>正在读取研究项目…</p>:!items.length?<p className="text-sm text-muted-foreground">当前范围内暂无研究项目。</p>:
      <div className="grid gap-4 md:grid-cols-2">{items.map(({project:p,pending,critical})=><Link to={path+'/'+p.project_id+'?revision='+p.revision_id} className={panelClass+' block hover:border-primary'} key={p.revision_id}>
        <div className="flex justify-between gap-2"><h2 className="font-semibold">{p.title}</h2><span className="text-sm">V{p.revision_number}</span></div>
        <p className="text-sm">{p.category_label} · {label(p.stage)} · {label(p.status)} · {pending} 项待补</p>
        {critical.length>0&&<p className="text-destructive text-sm">{critical.join('、')}</p>}</Link>)}</div>}
  </div>;
}
