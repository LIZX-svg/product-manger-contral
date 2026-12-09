import { SCREENING_RESULT_LABELS } from '@shared/api.interface';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Download, FileCheck, ChevronRight } from 'lucide-react';
import {
  monthlyTasksApi,
  conceptsApi,
} from '@/api';
import type { MonthlyTask } from '@/api/types-shared';
import type { ConceptCard } from '@/api/concepts';
import { logger } from '@/utils/logger';

interface TaskRow extends MonthlyTask {
  monthLabel: string;
  reportFinalizedAt: string | null;
}

interface Snapshot {
  researchProjects?: Array<{projectId:string;revisionId:string;version:number;title:string}>;
  month: string;
  conceptSummary?: {
    total?: number;
    deepResearch?: number;
    moreEvidence?: number;
    hold?: number;
  };
  priorityOpportunities?: { id: string; name: string; reason?: string; oneLiner?: string }[];
  validationConclusions?: unknown;
  topRisks?: unknown[];
  [key: string]: unknown;
}

const MonthlyReportPage = () => {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [allConcepts, setAllConcepts] = useState<ConceptCard[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [taskRes, conceptRes] = await Promise.all([
          monthlyTasksApi.getMonthlyTasks({ page: 1, pageSize: 50 }),
          conceptsApi.listConcepts({ page: 1, pageSize: 100 }),
        ]);
        if (!cancelled) {
          const rows = taskRes.items as unknown as TaskRow[];
          setTasks(rows);
          setAllConcepts(conceptRes.items);
          if (rows.length > 0) setSelectedId(rows[0].id);
        }
      } catch (err) {
        logger.error('加载月报数据失败', err);
        if (!cancelled) setError('加载月报数据失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    const loadSnapshot = async () => {
      setSnapshot(null);
      try {
        const data = await monthlyTasksApi.getReportSnapshot(selectedId);
        if (!cancelled) setSnapshot(data as unknown as Snapshot);
      } catch {
        if (!cancelled) setSnapshot(null);
      }
    };
    void loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const taskConcepts = useMemo(
    () => allConcepts.filter((c) => c.monthlyTaskId === selectedId),
    [allConcepts, selectedId],
  );

  const stats = useMemo(() => {
    const total = taskConcepts.length;
    const deepResearch = taskConcepts.filter(
      (c) => c.screeningResult === 'deep_research',
    ).length;
    const moreEvidence = taskConcepts.filter(
      (c) => c.screeningResult === 'more_evidence',
    ).length;
    const hold = taskConcepts.filter(
      (c) => c.screeningResult === 'hold' || !c.screeningResult,
    ).length;
    return { total, deepResearch, moreEvidence, hold };
  }, [taskConcepts]);

  const selectedTask = tasks.find((t) => t.id === selectedId);
  const isFinalized = Boolean(selectedTask?.reportFinalizedAt);

  const handleFinalize = async () => {
    setBusy(true);
    try {
      const data = await monthlyTasksApi.finalizeReport(selectedId);
      setSnapshot(data as unknown as Snapshot);
      const refreshed = await monthlyTasksApi.getMonthlyTasks({ page: 1, pageSize: 50 });
      setTasks(refreshed.items as unknown as TaskRow[]);
    } catch (err) {
      logger.error('定稿月报失败', err);
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const markdown = await monthlyTasksApi.exportReportMarkdown(selectedId);
      const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedTask?.monthLabel ?? '月报'}.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      logger.error('导出月报失败', err);
    } finally {
      setBusy(false);
    }
  };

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

  const statCards = [
    { label: '生成概念', value: stats.total, hint: '个新品概念' },
    { label: SCREENING_RESULT_LABELS.deep_research, value: stats.deepResearch, hint: '个概念立项' },
    { label: '需补证据', value: stats.moreEvidence, hint: '个待验证' },
    { label: '待初筛/搁置', value: stats.hold, hint: '个暂不推进' },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            月度汇报
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            月度新品工作汇报与决策记录
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedId} onValueChange={setSelectedId}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="选择任务" />
            </SelectTrigger>
            <SelectContent>
              {tasks.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.monthLabel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={handleExport} disabled={busy}>
            <Download className="size-4" />
            导出
          </Button>
        </div>
      </div>

      {selectedId && <div className="mb-4 flex flex-wrap gap-3 text-sm">
        {snapshot?.researchProjects?.map(p=><Link key={p.revisionId} className="underline" to={'/research-projects/'+p.projectId+'?revision='+p.revisionId}>{p.title} · V{p.version}</Link>)}
        <Link className="underline" to={'/research-projects?taskId='+selectedId}>查看关联五看研究</Link>
      </div>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6" data-ai-section-type="card-list">
        {statCards.map((card) => (
          <Card key={card.label}>
            <CardContent className="p-5">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-2">
                {card.label}
              </div>
              <div className="text-[28px] font-semibold tracking-[-0.02em] text-foreground">
                {card.value}
              </div>
              <div className="text-xs text-muted-foreground mt-1">{card.hint}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-[16px] flex items-center gap-2">
            优先机会
            {isFinalized && <Badge>已定稿</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {snapshot?.priorityOpportunities && snapshot.priorityOpportunities.length > 0 ? (
            <div className="space-y-3">
              {snapshot.priorityOpportunities.map((opp) => (
                <div
                  key={opp.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/70 cursor-pointer hover:bg-muted/40"
                  onClick={() => navigate(`/concepts/${opp.id}`)}
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-foreground truncate">{opp.name}</h4>
                    {opp.oneLiner && (
                      <p className="text-sm text-muted-foreground truncate">{opp.oneLiner}</p>
                    )}
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                </div>
              ))}
            </div>
          ) : taskConcepts.length > 0 ? (
            <div className="space-y-3">
              {taskConcepts.slice(0, 8).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border/70 cursor-pointer hover:bg-muted/40"
                  onClick={() => navigate(`/concepts/${c.id}`)}
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-foreground truncate">{c.name}</h4>
                    <p className="text-sm text-muted-foreground truncate">{c.oneLiner}</p>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground shrink-0" />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">该任务暂无概念数据</p>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={handleFinalize} disabled={busy || isFinalized}>
          {busy ? <Spinner className="size-4" /> : <FileCheck className="size-4" />}
          {isFinalized ? '月报已定稿' : '定稿月报'}
        </Button>
      </div>
    </div>
  );
};

export default MonthlyReportPage;
