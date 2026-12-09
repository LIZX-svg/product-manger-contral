import { useState } from 'react';
import { conceptDestination } from './concept-destination';
import { useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import type { MonthlyRunProgress } from '@shared/monthly-research';
import { axiosForBackend } from '@/api/client';
import { Button } from '@/components/ui/button';

const stages = [
  ['search', '检索资料'], ['research', '整理研究主题'], ['planning', '筛选候选方向'],
  ['expanding', '展开概念卡'], ['benchmarking', '联网检索国内竞品与全球标杆'], ['saving', '校验并保存'],
] as const;

export default function GenerationPanel({run, taskId, refresh}: {
  run: MonthlyRunProgress; taskId: string; refresh: () => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const waiting = run.status === 'awaiting_confirmation';
  const legacy = run.status === 'failed' && !run.available && /本次返回 [1-9]\d* 个候选，目标/.test(run.error || '');
  if (run.status === 'complete' || run.status === 'search_failed' || (run.status === 'failed' && !legacy)) return null;
  const progress = run.progress;
  const stage = progress?.stage || run.status;
  const index = Math.max(0, stages.findIndex(([key]) => key === stage));
  const completed = progress?.completed ?? 0;
  const total = progress?.total ?? 0;
  const value = index + (total > 0 ? Math.min(completed / total, 1) : 0);
  async function proceed() {
    if (busy) return;
    setBusy(true);
    try {
      const action = waiting ? 'confirm-candidates' : 'resume';
      const {data} = await axiosForBackend.post('/concepts/research/runs/' + run.id + '/' + action,
        waiting ? {count:run.available} : {}, {timeout:0});
      toast.success(`已保存 ${data.concepts.length} 张概念卡`);
      navigate(conceptDestination(taskId, data.concepts.map((card: {id: string}) => card.id)));
    } catch (err) {
      const message = isAxiosError(err) ? err.response?.data?.message : undefined;
      toast.info(typeof message === 'string' ? message : '请查看本批生成状态');
    } finally {
      setBusy(false);
      refresh();
    }
  }
  return <div className="my-2 grid gap-2 text-sm" role="status" aria-live="polite">
    {waiting || legacy ? <>
      <span>{waiting ? `本批目标 ${run.requested} 张，可生成 ${run.available} 张` : '上次候选不足，需从已保存的研究底稿重新筛选。'}</span>
      {waiting && run.error && <span className="text-muted-foreground">{run.error}</span>}
      <Button className="justify-self-start" size="sm" type="button" disabled={busy} onClick={e=>{e.stopPropagation();void proceed();}}>
        {busy ? '正在处理…' : waiting ? `确定生成 ${run.available} 张概念卡` : '重新获取可用候选'}
      </Button>
    </> : <>
      <span>第 {index + 1} / {stages.length} 步 · {stages[index][1]}{total > 0 && `（${completed} / ${total} ${stage === 'expanding' ? '张草稿' : stage === 'benchmarking' ? '张概念卡' : '个主题'}）`}</span>
      <progress aria-label="概念卡生成进度" className="h-2 w-full accent-primary" max={stages.length} value={index === 0 ? undefined : value}/>
    </>}
  </div>;
}
