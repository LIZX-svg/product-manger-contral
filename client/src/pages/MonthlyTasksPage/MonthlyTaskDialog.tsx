import { MONTHLY_CONCEPT_PROMPT, MONTHLY_CONCEPT_PROMPT_LIMIT } from '@shared/monthly-concept-prompt';
import GenerationPanel from './GenerationPanel';
import { conceptDestination } from './concept-destination';
import type { MonthlyRunProgress } from '@shared/monthly-research';
import { axiosForBackend } from '@/api/client';
import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { monthlyTasksApi } from '@/api';
import type { CreateMonthlyTaskRequest, MonthlyTask } from '@shared/api.interface';
import { currentTaskMonth, parseTaskMonth, formatTaskMonth, taskMonthYears } from '@shared/monthly-task-month';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

const emptyForm = { segments:'', growthBasis:'', explicit:'', taskName: '', growthProblem: '', targetAudience: '', scenarios: '', conceptCount: '10' };

export default function MonthlyTaskDialog({ taskId, onSaved, onClose, run, refresh, onGenerationStarted }: {
  onGenerationStarted?: (taskId: string) => void;
  run?: MonthlyRunProgress; refresh?: () => void;
  taskId?: string; onSaved: (task: MonthlyTask) => void; onClose?: () => void;
}) {
  const navigate = useNavigate();
  const editing = Boolean(taskId);
  const [createOpen, setCreateOpen] = useState(false);
  const open = editing || createOpen;
  const submission=useRef({fingerprint:'',id:''});
  const [mode,setMode]=useState('known');
  const [direction,setDirection]=useState('');
  const [observations,setObservations]=useState<{code:string;title:string;market:string;channel:string;period:string;metric:string;quote:string}[]|null>(null);
  const [suggested,setSuggested]=useState<string[]>([]);
  const [looking,setLooking]=useState(false);
  const split=(s:string)=>s.split(/[,，、;；\n]+/).map(v=>v.trim()).filter(Boolean);
  async function discover(){
    setLooking(true);setError('');
    try{const {data}=await axiosForBackend.post('/concepts/research/discover',{direction});setSuggested(data.segments);setObservations(data.observations)}
    catch{setError('读取市场资料失败，请重试')}finally{setLooking(false)}
  }
  async function defaults(){
    try {
      const { data } = await axiosForBackend.get('/concepts/research/settings');
      setForm(current => ({
        ...current,
        growthBasis: current.growthBasis || data.growthBasis || '',
        segments: current.segments || data.segments.join('、'),
        explicit: current.explicit || data.explicit.join('、'),
        conceptCount: current.conceptCount === emptyForm.conceptCount ? String(data.count) : current.conceptCount,
      }));
    }
    catch{setError('长期设置读取失败')}
  }
  async function saveDefaults(){
    try{await axiosForBackend.post('/concepts/research/settings',{segments:split(form.segments),explicit:split(form.explicit),growthBasis:form.growthBasis.trim(),count:Number(form.conceptCount)});toast.success('长期跟踪设置已保存')}
    catch{setError('请核对跟踪品类和数量后重试')}
  }
  const [form, setForm] = useState(emptyForm);
  const [monthSelection, setMonthSelection] = useState(currentTaskMonth);
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [originalCount, setOriginalCount] = useState<number | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [generationPrompt, setGenerationPrompt] = useState(MONTHLY_CONCEPT_PROMPT);
  const [image, setImage] = useState<File | null>(null);
  const [draftingFocus, setDraftingFocus] = useState(false);
  const [focusSuggestion, setFocusSuggestion] = useState('');
  const [focusError, setFocusError] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<{ generated: number; target: number } | null>(null);
  const [error, setError] = useState('');
  const field = (name: keyof typeof form, value: string) => setForm(current => ({ ...current, [name]: value }));
  const close = () => { if (editing) onClose?.(); else setCreateOpen(false); };

  useEffect(() => {
    if (!taskId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    void monthlyTasksApi.getMonthlyTask(taskId).then(task => {
      if (!cancelled) {
        setForm({ ...emptyForm,segments:task.priorityCategories||'', taskName: task.taskName ?? '', growthProblem: task.growthProblem ?? '', targetAudience: task.targetAudience ?? '',
          scenarios: task.scenarios ?? '', conceptCount: String(task.targetConceptCount ?? 10) });
        setMonthSelection(parseTaskMonth(task.monthLabel ?? ''));
        setOriginalCount(task.targetConceptCount ?? 0);
      }
    }).catch(() => {
      if (!cancelled) setLoadError('任务详情加载失败，请重试。');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [taskId, reload]);

  async function suggestFocus() {
    if (!image || draftingFocus) return;
    setDraftingFocus(true);
    setFocusError('');
    setFocusSuggestion('');
    try {
      const data = new FormData();
      data.append('image', image);
      data.append('categories', form.segments);
      data.append('focus', form.growthProblem);
      const response = await axiosForBackend.post<{ focus: string }>('/concepts/research/focus-from-image', data, { timeout: 135_000, headers: { 'Content-Type': 'multipart/form-data' } });
      setFocusSuggestion(response.data.focus);
    } catch (cause) {
      const payload = isAxiosError(cause) ? cause.response?.data : undefined;
      const message = payload?.error?.message ?? payload?.message;
      setFocusError(typeof message === 'string' ? message : '商品图识别失败，请重试。');
    } finally {
      setDraftingFocus(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save();
  }

  async function save(confirmedPrompt?: string) {
    if (saving || draftingFocus || loading || loadError) return;
    setError('');
    const monthLabel = formatTaskMonth(monthSelection);
    if (!monthLabel || (!editing && !split(form.segments).length)) {
      setError('请选择交付月份和跟踪品类。');
      return;
    }
    if (monthLabel.length > 20) {
      setError('月份与原有备注合计不能超过 20 个字符。');
      return;
    }
    const conceptCount = Number(form.conceptCount);
    if (!Number.isInteger(conceptCount) || conceptCount < 1 || conceptCount > 30) {
      setError('请输入 1 至 30 之间的整数作为概念卡数量。');
      return;
    }
    if (editing && originalCount !== null && conceptCount < originalCount) {
      setError(`概念卡数量不能少于当前任务目标 ${originalCount} 张，无法保存修改。`);
      return;
    }
    if (!editing && !confirmedPrompt) {
      setPromptOpen(true);
      return;
    }
    setPromptOpen(false);
    const fields = {
      priorityCategories:form.segments.trim(),monthLabel, taskName: form.taskName.trim(), growthProblem: form.growthProblem.trim(),
      targetAudience: form.targetAudience.trim(), scenarios: form.scenarios.trim(), targetConceptCount: conceptCount,
    };
    const body: CreateMonthlyTaskRequest = {
      ...fields, generationPrompt: confirmedPrompt,
      growthBasis:form.growthBasis.trim(), ...(split(form.explicit).length?{reviewedEvidenceCodes:split(form.explicit)}:{}), priorityChannels: '', priceRange: '', availableResources: '', investmentLimit: '',
      businessRedLines: '', explorationType: 'category_upgrade', timeWindow: '', targetDeepResearchCount: 3,
    };
    if(!editing){const fingerprint=JSON.stringify(body);if(submission.current.fingerprint!==fingerprint)submission.current={fingerprint,id:crypto.randomUUID()};body.submissionId=submission.current.id}
    setSaving(true);
    try {
      let task: MonthlyTask;
      let generatedIds: string[] | undefined;
      if (!taskId) {
        const job = await monthlyTasksApi.startTaskGeneration(body);
        if (!job.task) throw new Error('未收到任务保存结果，请刷新列表核对');
        onGenerationStarted?.(job.task.id);
        onSaved(job.task);
        close();
        setForm(emptyForm);
        toast.success('月度任务已创建，概念卡正在后台生成');
        return;
      }
      if (conceptCount === originalCount) task = await monthlyTasksApi.updateMonthlyTask(taskId, fields);
      else {
        let job = await monthlyTasksApi.startTaskIncrease(taskId, { ...fields, expectedTargetConceptCount: originalCount! });
        setProgress({ generated: job.generated, target: job.target });
        let pollFailures = 0;
        while (job.status === 'running') {
          await new Promise(resolve => setTimeout(resolve, 1500));
          try { job = await monthlyTasksApi.getTaskGeneration(job.id); pollFailures = 0; }
          catch {
            if (++pollFailures < 3) continue;
            throw new Error('无法读取生成进度，任务可能仍在后台运行；请先查看月度任务和概念池，避免重复创建。');
          }
          setProgress({ generated: job.generated, target: job.target });
        }
        if (job.status === 'awaiting_confirmation') { refresh?.(); return; }
        if (job.status === 'failed') {
          if (job.taskId) {
            try { const current = await monthlyTasksApi.getMonthlyTask(job.taskId); onSaved(current); if (editing) setOriginalCount(current.targetConceptCount ?? 0); } catch { /* 列表可刷新重试 */ }
          }
          throw new Error(job.error || '概念生成失败');
        }
        if (!job.task) throw new Error('生成任务已完成，但任务信息缺失，请刷新页面查看。');
        task = job.task;
        generatedIds = job.conceptIds || [];
      }
      onSaved(task);
      close();
      setForm(emptyForm);
      toast.success(editing ? (conceptCount > (originalCount ?? conceptCount) ? `月度任务已更新，已补充 ${conceptCount - (originalCount ?? conceptCount)} 张概念卡` : '月度任务已更新') : `月度任务已创建，已生成 ${conceptCount} 张概念卡`);
      if (generatedIds) navigate(conceptDestination(task.id, generatedIds));
    } catch (cause) {
      const payload = isAxiosError(cause) ? cause.response?.data : undefined;
      const message = payload?.error?.message ?? payload?.message;
      setError(Array.isArray(message) ? message.join('；') : typeof message === 'string' ? message : cause instanceof Error ? cause.message : '保存失败，请稍后重试。');
    } finally {
      setSaving(false);
      setProgress(null);
    }
  }

  return <>
    {!editing && <Button onClick={() => { setForm(emptyForm); setMonthSelection(currentTaskMonth()); setError(''); submission.current={fingerprint:'',id:''};setMode("known");setDirection("");setObservations(null);setImage(null);setFocusError('');setFocusSuggestion('');setGenerationPrompt(MONTHLY_CONCEPT_PROMPT);setCreateOpen(true);void defaults(); }}>
      <Plus className="size-4" />新建月度任务
    </Button>}
    <Dialog open={open} onOpenChange={value => { if (!saving && !draftingFocus && !value) close(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? '月度任务详情' : '新建月度任务'}</DialogTitle>
          <DialogDescription>{editing ? '查看和修改任务简报，保存后同步更新任务信息' : '配置本月新品探索的任务简报和目标'}</DialogDescription>
        </DialogHeader>
        {loading ? <div role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Spinner className="size-4" />正在读取任务详情…</div>
          : loadError ? <div role="alert" className="space-y-3 py-6 text-sm"><p>{loadError}</p><Button variant="outline" onClick={() => setReload(current => current + 1)}>重新加载</Button></div>
          : <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {taskId && run && refresh && <GenerationPanel run={run} taskId={taskId} refresh={refresh}/>}
          {saving && progress && (!run || ['complete','failed','search_failed'].includes(run.status)) && <p role="status">正在检索本批资料…</p>}
          <label className="grid gap-2 text-sm font-medium">任务名称<Input aria-label="任务名称" maxLength={120} placeholder="请输入任务名称" value={form.taskName} disabled={saving} onChange={event => field('taskName', event.target.value)} /></label>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">月份 <span className="text-destructive" aria-hidden="true">*</span></legend>
            <div className="grid grid-cols-2 gap-3">
              <select autoFocus aria-label="年份" className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                required={!monthSelection.legacyLabel || Boolean(monthSelection.year || monthSelection.month)}
                value={monthSelection.year} disabled={saving}
                onChange={event => setMonthSelection(current => ({ ...current, year: event.target.value }))}>
                <option value="">请选择年份</option>
                {taskMonthYears(monthSelection.year).map(year => <option key={year} value={year}>{year}年</option>)}
              </select>
              <select aria-label="月份" className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                required={!monthSelection.legacyLabel || Boolean(monthSelection.year || monthSelection.month)}
                value={monthSelection.month} disabled={saving}
                onChange={event => setMonthSelection(current => ({ ...current, month: event.target.value }))}>
                <option value="">请选择月份</option>
                {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}月</option>)}
              </select>
            </div>
            {monthSelection.suffix && <p className="text-xs text-muted-foreground">原有备注：{monthSelection.suffix}</p>}
            {monthSelection.legacyLabel && <p className="text-xs text-muted-foreground">原月份：{monthSelection.legacyLabel}。选择年月后可更新。</p>}
          </fieldset>
          {!editing && <label className="grid gap-2 text-sm">研究入口<select className="rounded-md border p-2" value={mode} onChange={e=>setMode(e.target.value)}><option value="known">已知细分，直接研究</option><option value="discover">从大盘发现细分</option></select></label>}
          {mode==='discover' && <div className="space-y-2"><label>大盘研究方向<Input value={direction} onChange={e=>setDirection(e.target.value)}/></label><Button type="button" variant="outline" disabled={looking||!direction.trim()} onClick={discover}>查看市场资料</Button>{suggested.map(s=><Button key={s} type="button" size="sm" variant="outline" onClick={()=>field("segments",[...new Set([...split(form.segments),s])].join("、"))}>{s}</Button>)}{observations&&<div className="max-h-56 overflow-y-auto text-sm"><p>{observations.length} 条观察。请按市场、渠道、时期、指标和对照期逐项核对后选择细分。</p>{observations.map(o=><details key={o.code+o.metric}><summary>{o.title} · {o.metric}</summary><p>{o.market} / {o.channel} / {o.period}</p><p>{o.quote}</p></details>)}</div>}</div>}
          <label className="grid gap-2 text-sm font-medium">跟踪品类<Input list="tracked-segments" required={!editing} placeholder="可选择或输入多个细分，用顿号隔开" value={form.segments} onChange={e=>field('segments',e.target.value)} /></label>
          <datalist id="tracked-segments">{['豆类零食','膨化零食','果冻','烘焙','肉制零食','坚果','乳制零食','软糖','酱'].map(s=><option key={s}>{s}</option>)}</datalist>
          <label className="grid gap-2 text-sm">本月侧重（选填）<Textarea value={form.growthProblem} onChange={e=>field('growthProblem',e.target.value)} placeholder="渠道、价位、指定标杆、已有增长依据或希望探索的问题" /></label>
          {!editing && <div className="space-y-2">
            <label className="grid gap-1 text-sm">商品参考图
              <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={draftingFocus || saving} onChange={event => {
                const file = event.target.files?.[0] ?? null;
                setFocusSuggestion('');
                if (file && file.size > 8 * 1024 * 1024) {
                  setImage(null);
                  event.target.value = '';
                  setFocusError('图片大小不能超过 8 MB。');
                  return;
                }
                setFocusError('');
                setImage(file);
              }} />
            </label>
            <Button type="button" variant="outline" size="sm" disabled={!image || draftingFocus || saving} onClick={() => void suggestFocus()}>
              {draftingFocus && <Spinner className="size-4" />}根据图片生成侧重
            </Button>
            {focusError && <p role="alert" className="text-sm text-destructive">{focusError}</p>}
            {focusSuggestion && <div className="space-y-2 rounded-md border p-3 text-sm">
              <p className="whitespace-pre-wrap">{focusSuggestion}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => { field('growthProblem', focusSuggestion); setFocusSuggestion(''); }}>填入本月侧重</Button>
            </div>}
          </div>}
          {!editing&&<label className="grid gap-2 text-sm">用户提供的增长依据（选填）<Textarea value={form.growthBasis} onChange={e=>field("growthBasis",e.target.value)} placeholder="说明观察范围、时期和指标"/></label>}
          {!editing&&<label className="grid gap-2 text-sm">指定资料编号（选填）<Input value={form.explicit} onChange={e=>field('explicit',e.target.value)} placeholder="例如 OPP-2026-1355，多个编号用顿号隔开"/></label>}
          <label className="grid gap-2 text-sm font-medium"><span>生成新品概念卡数量 <span id="concept-count-hint" className="font-normal text-muted-foreground">（可填写 1—30 张）</span></span>
            <Input aria-label="生成新品概念卡数量" aria-describedby="concept-count-hint" type="number" min={1} max={30} step={1} required value={form.conceptCount}
              disabled={saving} onChange={event => field('conceptCount', event.target.value)} />
          </label>
          {editing && <p className="text-xs text-muted-foreground">数量增加时自动补充生成差额；不能减少当前目标数量。</p>}
          {!editing&&<Button type="button" variant="outline" onClick={saveDefaults}>将品类、资料编号和提案数保存为长期设置</Button>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving || draftingFocus} onClick={close}>取消</Button>
            <Button type="submit" disabled={saving || draftingFocus}>{saving && <Spinner className="size-4" />}{saving ? (editing ? '保存中…' : '正在生成概念，请稍候…') : editing ? '保存修改' : '创建月度任务'}</Button>
          </DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
    {!editing && <Dialog open={promptOpen} onOpenChange={setPromptOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>确认概念卡生成提示词</DialogTitle>
          <DialogDescription>可调整本次选题、优先级和产品设计要求。保存后，AI 会在筛选候选和撰写概念卡时使用这段提示词。</DialogDescription>
        </DialogHeader>
        <label className="grid gap-2 text-sm">生成提示词
          <Textarea rows={13} value={generationPrompt} maxLength={MONTHLY_CONCEPT_PROMPT_LIMIT}
            onChange={event => setGenerationPrompt(event.target.value)} />
        </label>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setGenerationPrompt(MONTHLY_CONCEPT_PROMPT)}>恢复默认</Button>
          <Button type="button" variant="outline" onClick={() => setPromptOpen(false)}>返回任务</Button>
          <Button type="button" disabled={!generationPrompt.trim() || saving} onClick={() => void save(generationPrompt.trim())}>保存提示词并生成</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
  </>;
}
