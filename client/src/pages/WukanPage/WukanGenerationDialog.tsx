import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { v4 as uuid } from 'uuid';
import { listConcepts, type ConceptCard } from '@/api/concepts';
import { axiosForBackend } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DEFAULT_WUKAN_PROMPT, WUKAN_PROMPT_LIMIT } from '@shared/wukan/generation';

type ConceptChoice = Pick<ConceptCard, 'id' | 'name' | 'category'>;
const pageSize = 15;

export function WukanGenerationDialog({concept,taskId,onClose}:{
  concept?: ConceptChoice; taskId?: string; onClose: () => void;
}) {
  const navigate = useNavigate();
  const [selected,setSelected] = useState<ConceptChoice | undefined>(concept);
  const [editingPrompt,setEditingPrompt] = useState(Boolean(concept));
  const [keyword,setKeyword] = useState('');
  const [search,setSearch] = useState('');
  const [page,setPage] = useState(1);
  const [prompt,setPrompt] = useState(DEFAULT_WUKAN_PROMPT);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const request = useRef<{conceptId:string; prompt:string; id:string} | undefined>(undefined);
  const {data,isFetching,isError} = useQuery({
    queryKey:['wukan-concept-picker',taskId ?? '',search,page],
    queryFn:()=>listConcepts({page,pageSize,search,monthlyTaskId:taskId}),
    enabled:!editingPrompt,
  });
  useEffect(()=>{
    const timer=window.setTimeout(()=>{setSearch(keyword.trim());setPage(1);},250);
    return()=>window.clearTimeout(timer);
  },[keyword]);

  async function generate() {
    const instructions=prompt.trim();
    if(!selected || !instructions || busy) return;
    if(request.current?.conceptId!==selected.id || request.current?.prompt!==instructions) {
      request.current={conceptId:selected.id,prompt:instructions,id:uuid()};
    }
    setBusy(true);setError('');
    try {
      const {data}=await axiosForBackend.post<{projectId:string}>('/research-projects/generate',{
        conceptId:selected.id,prompt:instructions,requestId:request.current.id,
      },{timeout:150000});
      onClose();
      navigate('/research-projects/'+data.projectId);
    } catch (e) {
      const detail=(e as {response?:{data?:{error?:{message?:string};message?:string|string[]}}}).response?.data;
      const reason=detail?.error?.message ?? detail?.message;
      setError(Array.isArray(reason)?reason.join('；'):reason || '生成未完成，请重试。');
    } finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={open=>{if(!open&&!busy)onClose();}}>
    <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-2xl" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>{editingPrompt?'五看研究生成提示词':'选择一张概念卡'}</DialogTitle>
        <DialogDescription>{editingPrompt
          ? '确认后，工作台将使用已配置的模型，按下方提示词和当前概念卡内容生成研究草稿。'
          : '选择要进入深研的概念卡。'}</DialogDescription>
      </DialogHeader>
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {editingPrompt?<div className="space-y-3">
        <p className="text-sm font-medium">{selected?.name} · {selected?.category}</p>
        <div>
          <label htmlFor="wukan-generation-prompt" className="block text-sm font-medium">生成提示词</label>
          <Textarea id="wukan-generation-prompt" className="mt-2 min-h-52" value={prompt} maxLength={WUKAN_PROMPT_LIMIT} disabled={busy} onChange={event=>setPrompt(event.target.value)}/>
        </div>
        {busy&&<p role="status" className="text-sm text-muted-foreground">正在生成五看研究卡，请稍候…</p>}
      </div>:<div className="space-y-3">
        <Input type="search" aria-label="搜索概念卡" placeholder="按名称或关键词搜索" value={keyword} onChange={event=>setKeyword(event.target.value)}/>
        {isFetching?<p className="text-sm text-muted-foreground">正在读取概念卡…</p>
          :isError?<p role="alert" className="text-sm text-destructive">概念卡读取失败。</p>
          :(data?.items.length ?? 0)===0?<p className="text-sm text-muted-foreground">暂无匹配概念卡。</p>
          :<fieldset className="max-h-64 space-y-2 overflow-y-auto" aria-label="选择概念卡">
            {data?.items.map(item=><label key={item.id} className="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm">
              <input type="radio" name="wukan-concept" checked={selected?.id===item.id} onChange={()=>setSelected(item)}/>
              <span className="grow">{item.name}</span><span className="text-muted-foreground">{item.category}</span>
            </label>)}
          </fieldset>}
        {(data?.total ?? 0)>pageSize&&<div className="flex items-center justify-between text-sm">
          <Button variant="outline" size="sm" disabled={page<=1} onClick={()=>setPage(page-1)}>上一页</Button>
          <span>{page} / {Math.ceil((data?.total ?? 0)/pageSize)}</span>
          <Button variant="outline" size="sm" disabled={page*pageSize>=(data?.total ?? 0)} onClick={()=>setPage(page+1)}>下一页</Button>
        </div>}
        {selected&&<p className="text-sm">已选 {selected.name}</p>}
      </div>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={onClose}>取消</Button>
        {editingPrompt?<>
          {!concept&&<Button variant="outline" disabled={busy} onClick={()=>{setError('');setEditingPrompt(false);}}>返回选卡</Button>}
          <Button disabled={busy||!prompt.trim()} onClick={()=>void generate()}>{busy?'生成中…':'确认生成'}</Button>
        </>:<Button disabled={!selected} onClick={()=>setEditingPrompt(true)}>查看生成提示词</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
