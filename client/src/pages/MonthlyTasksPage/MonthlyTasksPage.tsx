import GenerationPanel from './GenerationPanel';
import { conceptDestination } from './concept-destination';
import type { MonthlyRunProgress } from '@shared/monthly-research';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Button } from '@/components/ui/button';
import { FileText, ChevronRight, Trash2 } from 'lucide-react';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { monthlyTasksApi } from '@/api';
import type { MonthlyTask } from '@shared/api.interface';
import ResearchDossier from './ResearchDossier';
import {axiosForBackend} from '@/api/client';
import MonthlyTaskDialog from './MonthlyTaskDialog';
import { logger } from '@/utils/logger';

const statusVariant: Record<
  string,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  draft: 'secondary',
  generating_concepts: 'secondary',
  concept_ready: 'default',
  screening_done: 'default',
  deep_research_done: 'default',
  reported: 'default',
};

const statusLabels: Record<string, string> = {
  draft: '草稿',
  generating_concepts: '生成概念中',
  concept_ready: '概念已就绪',
  screening_done: '初筛完成',
  deep_research_done: '深研完成',
  reported: '已汇报',
};

type TaskRow = MonthlyTask;
const pendingRedirectKey = 'monthly-task:pending-concepts';

const MonthlyTasksPage = () => {
  const navigate = useNavigate();
  const [followTask, setFollowTask] = useState(() => sessionStorage.getItem(pendingRedirectKey) || '');
  function followGeneration(id: string) {
    sessionStorage.setItem(pendingRedirectKey, id);
    setFollowTask(id);
  }
  const [researchId,setResearchId]=useState('');
  const [counts,setCounts]=useState<{id:string;target:number;generated:number;selected:number;run_status?:string;run?:MonthlyRunProgress}[]>([]);
  const refreshCounts=()=>{void axiosForBackend.get('/concepts/research/progress').then(r=>setCounts(r.data)).catch(e=>logger.error('交付进度加载失败',e))};
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MonthlyTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const saveTask = (task: MonthlyTask) => {
    refreshCounts();
    setTasks(current => current.some(item => item.id === task.id) ? current.map(item => item.id === task.id ? task : item) : [task, ...current]);
  };

  async function deleteTask() {
    if (!deleteTarget || deleting) return;
    const id = deleteTarget.id;
    setDeleting(true);
    setDeleteError('');
    try {
      await monthlyTasksApi.deleteMonthlyTask(id);
      if (id === followTask) { sessionStorage.removeItem(pendingRedirectKey); setFollowTask(''); }
      setTasks(current => current.filter(task => task.id !== id));
      setCounts(current=>current.filter(c=>c.id!==id));
      if (editingTaskId === id) setEditingTaskId(null);
      setDeleteTarget(null);
      toast.success('月度任务已删除，列表和统计已更新');
      // Refill a paginated list after removing an item.
      void Promise.all([
        monthlyTasksApi.getMonthlyTasks({ page: 1, pageSize: 50 }),
        axiosForBackend.get('/concepts/research/progress'),
      ]).then(([taskRes, conceptRes]) => {
        setTasks(taskRes.items);
        setCounts(conceptRes.data);
      }).catch(cause => logger.error('删除后刷新月度任务失败', cause));
    } catch (cause) {
      const payload = isAxiosError(cause) ? cause.response?.data : undefined;
      const message = payload?.error?.message ?? payload?.message;
      setDeleteError(Array.isArray(message) ? message.join('；') : typeof message === 'string' ? message : '删除失败，请稍后重试。');
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [taskRes, conceptRes] = await Promise.all([
          monthlyTasksApi.getMonthlyTasks({ page: 1, pageSize: 50 }),
          axiosForBackend.get('/concepts/research/progress'),
        ]);
        if (!cancelled) {
          setTasks(taskRes.items as unknown as TaskRow[]);
          setCounts(conceptRes.data);
        }
      } catch (err) {
        logger.error('加载月度任务失败', err);
        if (!cancelled) setError('加载月度任务失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const followedRun = counts.find(c => c.id === followTask)?.run;
  useEffect(() => {
    if (!followTask || !followedRun || sessionStorage.getItem(pendingRedirectKey) !== followTask) return;
    if (!['complete', 'awaiting_confirmation', 'failed', 'search_failed'].includes(followedRun.status)) return;
    sessionStorage.removeItem(pendingRedirectKey);
    setFollowTask('');
    if (followedRun.status === 'complete') {
      navigate(conceptDestination(followTask, followedRun.cardIds));
    } else if (followedRun.status === 'awaiting_confirmation') {
      toast.info('可用候选少于目标，请在月度任务中确认生成数量');
    } else {
      toast.error('概念生成中断，可在研究底稿继续。' + (followedRun.error || ''));
    }
  }, [followTask, followedRun, navigate]);
  const pending = Boolean(followTask || editingTaskId || researchId) || tasks.some(t => {
    const status = counts.find(c => c.id === t.id)?.run_status;
    return status ? !['complete','failed','search_failed'].includes(status) : t.status === 'generating_concepts';
  });
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) refreshCounts(); }, pending ? 1500 : 10000);
    return () => clearInterval(timer);
  }, [pending]);

  const reportedCount = useMemo(
    () => tasks.filter((t) => t.status === 'reported').length,
    [tasks],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Spinner className="size-5 mr-2" />
        加载中…
      </div>
    );
  }

  if (error) {
    return (
      <Card className="max-w-5xl mx-auto">
        <CardContent className="p-10 text-center text-sm text-muted-foreground">
          {error}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            月度任务
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            管理每月新品概念生成与深研任务
          </p>
        </div>
        <MonthlyTaskDialog onSaved={saveTask} onGenerationStarted={followGeneration} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8" data-ai-section-type="card-list">
        <Card>
          <CardContent className="p-5">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
              有效月度任务
            </div>
            <div className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              {tasks.length}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              已汇报 {reportedCount} 个
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
              已生成概念
            </div>
            <div className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              {counts.reduce((sum,r)=>sum+r.generated,0)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              分布在 {counts.filter(r=>r.generated>0).length} 个任务
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
              目标深研数
            </div>
            <div className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
              {tasks.reduce((sum, t) => sum + (t.targetDeepResearchCount ?? 0), 0)}
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              各任务目标合计
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3" data-ai-section-type="card-list">
        {tasks.map((task) => {
          const totals=counts.find(c=>c.id===task.id); const realConceptCount=totals?.generated??0;
          return (
            <Card
              key={task.id}
              className="cursor-pointer hover-elevate"
              role="button"
              tabIndex={0}
              aria-label={`查看和编辑${task.monthLabel}月度任务`}
              onClick={() => setEditingTaskId(task.id)}
              onKeyDown={event => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setEditingTaskId(task.id); }
              }}
            >
              <CardContent className="p-5 flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-md bg-border flex items-center justify-center shrink-0">
                    <FileText className="size-5 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="text-[15px] font-medium text-foreground">
                      {task.taskName || `${task.monthLabel} 月度任务`}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      交付 {totals?.selected??"—"}/{task.targetConceptCount} · 已生成 {realConceptCount} 张 · 目标深研{' '}
                      {task.targetDeepResearchCount}
                    </p>
                    {totals?.run && task.id !== editingTaskId && task.id !== researchId && <GenerationPanel run={totals.run} taskId={task.id} refresh={refreshCounts}/>}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Button variant="outline" size="sm" onClick={e=>{e.stopPropagation();navigate('/research-projects?taskId='+task.id)}}>五看研究</Button>
                  <Button variant="outline" size="sm" onClick={e=>{e.stopPropagation();setResearchId(task.id)}}>研究底稿</Button>
                  <Badge variant={statusVariant[task.status] ?? 'secondary'}>
                    {totals?.run_status === 'awaiting_confirmation' ? '待确认生成数量' : task.status === 'generating_concepts' && totals?.run_status === 'complete' ? '概念已就绪' : ['failed','search_failed'].includes(totals?.run_status || '') ? '生成中断 · 可在底稿继续' : statusLabels[task.status] ?? task.status}
                  </Badge>
                  <Button type="button" variant="outline" size="sm" disabled={deleting}
                    aria-label={`删除${task.monthLabel}月度任务`}
                    onKeyDown={event => event.stopPropagation()}
                    onClick={event => { event.stopPropagation(); setDeleteError(''); setDeleteTarget(task); }}>
                    <Trash2 className="size-4" />删除
                  </Button>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {researchId && <ResearchDossier id={researchId} liveRun={counts.find(c=>c.id===researchId)?.run} close={()=>setResearchId("")} refresh={refreshCounts}/>}
      {editingTaskId && <MonthlyTaskDialog key={editingTaskId} taskId={editingTaskId} run={counts.find(c=>c.id===editingTaskId)?.run} refresh={refreshCounts} onSaved={saveTask} onClose={() => setEditingTaskId(null)} />}
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={value => { if (!value && !deleting) { setDeleteTarget(null); setDeleteError(''); } }}>
        <AlertDialogContent onEscapeKeyDown={event => { if (deleting) event.preventDefault(); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除月度任务？</AlertDialogTitle>
            <AlertDialogDescription>将删除“{deleteTarget?.monthLabel}”月度任务，删除后无法恢复。有关联概念或正在生成概念的任务会保留，并提示原因。</AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={event => { event.preventDefault(); void deleteTask(); }}>
              {deleting && <Spinner className="size-4 mr-2" />}{deleting ? '删除中…' : '确认删除'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default MonthlyTasksPage;
