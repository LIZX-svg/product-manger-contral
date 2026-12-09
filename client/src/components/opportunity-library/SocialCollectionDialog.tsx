import { useState, useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@/api/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { errorMessage } from './dashboard-utils';
import { socialCollectionQuery, startSocialCollection } from './social-collection-api';

export default function SocialCollectionDialog({ platform, onClose }: { platform: string; onClose: () => void }) {
  const id = platform.replace(/^social-/, '');
  const client = useQueryClient();
  const [keywords, setKeywords] = useState<string | null>(null);
  const [mode,setMode]=useState<'accounts' | 'keywords' | null>(null);
  const [profiles, setProfiles] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [showLogin,setShowLogin]=useState(false);
  const [loginImage,setLoginImage]=useState('');
  const [error, setError] = useState('');
  const query = useQuery({ ...socialCollectionQuery, refetchInterval: 2500 });
  const completedRef = useRef('');
  const completed = query.data?.jobs.find(j=>j.platform===id && j.status!=='running')?.id;
  useEffect(()=>{ if(completed && completedRef.current!==completed) { completedRef.current=completed; void client.invalidateQueries({queryKey:['opportunity-items']}); void client.invalidateQueries({queryKey:['opportunity-stats']}); } },[completed,client]);
  const p = query.data?.platforms.find(p => p.id === id);
  const screen=useQuery({queryKey:['social-login-screen',id],queryFn:async()=>(await axiosForBackend.get(`/intelligence/social/${id}/login-screenshot`,{responseType:'blob'})).data as Blob,enabled:showLogin && Boolean(p?.loginWindowOpen),refetchInterval:5000,retry:false});
  useEffect(()=>{if(!screen.data)return;const url=URL.createObjectURL(screen.data);setLoginImage(url);return()=>URL.revokeObjectURL(url);},[screen.data]);
  const mutation = useMutation({
    mutationFn: async ({ action, body }: { action: string; body?: unknown }) => {
      if (action === 'collect') return startSocialCollection(id);
      if (action === 'config') return axiosForBackend.patch(`/intelligence/social/${id}/config`, body);
      return axiosForBackend.post(`/intelligence/social/${id}/${action}`, {}, {timeout:60000});
    },
    onSuccess: (_, variables) => { setError(''); if(variables.action==='config'){setMode(null);setProfiles(null);setKeywords(null);setTime(null);} void client.invalidateQueries({queryKey:['social-collection']}); void client.invalidateQueries({queryKey:['intelligence-sources']}); void client.invalidateQueries({queryKey:['opportunity-items']}); void client.invalidateQueries({queryKey:['opportunity-stats']}); },
    onError: e => setError(errorMessage(e, '操作失败，请检查服务状态后重试')),
  });
  const selectedMode=mode ?? p?.mode ?? 'keywords';
  const dirty=Boolean(p && ((mode!==null&&mode!==p.mode)||(profiles!==null&&profiles!==(p.profiles||[]).join('\n'))||(keywords!==null&&keywords!==p.keywords.join('\n'))));
  const busy = mutation.isPending || Boolean(p?.busy);
  function action(name:string) { setError(''); mutation.mutate({action:name}); }
  function save(enabled?:boolean) {
    mutation.mutate({action:'config',body:{mode:selectedMode,...(selectedMode==='accounts' ? {profiles:(profiles ?? p?.profiles?.join('\n') ?? '').split(/\s+/).map(s=>s.trim()).filter(Boolean)} : {keywords:(keywords ?? p?.keywords.join('\n') ?? '').split(/[\n,，、]/).map(s=>s.trim()).filter(Boolean)}),time:time ?? p?.time ?? '08:00', ...(enabled === undefined ? {} : {enabled})}});
  }
  return <Dialog open onOpenChange={open=>{if(!open)onClose();}}><DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{p?.name || '社交平台'} · 登录与采集</DialogTitle><DialogDescription>使用本机专用浏览器读取笔记，无需 AI 模型。不会读取你平常浏览器的登录信息。</DialogDescription></DialogHeader>
    {query.isLoading && <p>正在读取配置…</p>}
    {(error || query.isError) && <p role="alert" className="text-sm text-destructive">{error || '配置读取失败，请关闭后重试。'}</p>}
    {p && <div className="space-y-5">
      <div className="rounded-lg border bg-secondary/40 p-3 text-sm"><strong>{p.validated ? '最近采集验证通过' : '等待登录／采集验证'}</strong><p className="mt-1 break-words">{p.message}</p><p className="mt-2 text-muted-foreground">{p.enabled ? `每日计划：北京时间 ${p.time}；${p.validated ? '已启用' : '等待首次采集验证，暂不执行'}。` : '每日自动采集已暂停。'}电脑和工作台需保持运行。</p></div>
      <div className="flex flex-wrap gap-2"><Button disabled={busy || dirty} onClick={()=>action('login')}>打开扫码登录窗口</Button><Button variant="outline" disabled={busy || dirty || !p.loginWindowOpen} onClick={()=>action('finish-login')}>完成登录并试采集</Button><Button variant="outline" disabled={busy || dirty || p.loginWindowOpen} onClick={()=>action('collect')}>立即采集</Button></div>
      {p.loginWindowOpen && <div className="space-y-2"><Button variant="outline" onClick={()=>setShowLogin(!showLogin)}>{showLogin?'隐藏扫码画面':'查看扫码画面（服务器部署）'}</Button>{showLogin && <><p className="text-xs text-muted-foreground">画面每5秒更新。使用对应手机App扫码；完成后点击“完成登录并试采集”。若需滑块验证或其他操作，请在服务器桌面处理。</p>{screen.isError?<p role="alert">画面读取失败，请稍后重试。</p>:loginImage?<img src={loginImage} alt="专用浏览器扫码登录画面" className="w-full rounded border" />:<p>正在读取扫码画面…</p>}</>}</div>}
      <p className="text-xs text-muted-foreground">在官方窗口选择登录并扫码；完成后回来点击“完成登录并试采集”。只有取得实际搜索内容才判定通过。登录失效或验证码会暂停后续任务，需要你重新处理。</p>
      <fieldset disabled={busy} className="space-y-2"><legend className="text-sm font-medium">采集方式（二选一，每个平台独立配置）</legend><div className="flex flex-wrap gap-4"><label className="flex items-center gap-2 text-sm"><input type="radio" name="collection-mode" checked={selectedMode==='accounts'} onChange={()=>setMode('accounts')} />1、配置账号链接</label><label className="flex items-center gap-2 text-sm"><input type="radio" name="collection-mode" checked={selectedMode==='keywords'} onChange={()=>setMode('keywords')} />2、配置关键词</label></div></fieldset>
      {dirty && <p className="text-sm text-amber-700">配置尚未保存，请先保存后再登录或采集。</p>}
      {selectedMode==='accounts' ? <label className="grid gap-2 text-sm">账号主页链接（每行一个）<Textarea rows={4} value={profiles ?? p.profiles?.join('\n') ?? ''} onChange={e=>setProfiles(e.target.value)} /><span className="text-xs text-muted-foreground">填写本平台完整主页链接，不支持分享短链接。仅采集命中零食、食品词典的内容。保存后点击“立即采集”；旧数据保留。</span></label> : <label className="grid gap-2 text-sm">采集关键词（每行一个）<Textarea rows={5} value={keywords ?? p.keywords.join('\n')} onChange={e=>setKeywords(e.target.value)} /></label>}
      <label className="flex items-center gap-3 text-sm">每天执行时间（北京时间）<Input className="w-32" type="time" value={time ?? p.time} onChange={e=>setTime(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={()=>save()}>保存设置</Button><Button disabled={busy} onClick={()=>save(true)}>保存并启用每天采集</Button><Button variant="outline" disabled={busy || !p.enabled} onClick={()=>save(false)}>暂停每天采集</Button><Button variant="ghost" disabled={busy} onClick={()=>action('disconnect')}>清除登录状态</Button></div>
      <p className="text-xs text-muted-foreground">每天只执行所选的一种方式；每个账号或关键词最多检查页面前20条（可能含置顶），按内容编号去重。小红书读取详情正文；抖音、微博整理页面可见文字，可能只有摘要。按固定词典提取标签、价格和规格；耗时可能数分钟。重新采集会补齐或更新再次命中的旧线索，详情失败时保留已有内容。合集暂不自动拆分。仅保存实际可见文字；不代表全站全量，不自动下载视频、评论或推算销量。缺失日期与互动指标留空。</p>
      <div className="space-y-2"><h3 className="text-sm font-medium">最近采集记录</h3>{query.data?.jobs.filter(j=>j.platform===id).slice(0,5).map(j=><div className="rounded-lg border p-3 text-xs" key={j.id}><div>{new Date(j.startedAt).toLocaleString('zh-CN')} · {j.status==='running'?'运行中':j.status==='completed'?'已完成':j.status==='partial'?'部分完成':'需要处理'}</div><p className="mt-1 break-words">{j.message}</p></div>)}{!query.data?.jobs.some(j=>j.platform===id)&&<p className="text-xs text-muted-foreground">暂无记录，先登录并试采集。</p>}</div>
    </div>}
  </DialogContent></Dialog>;
}
