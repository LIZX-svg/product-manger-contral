import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import {
  Clock,
  CheckCircle,
  AlertCircle,
  Loader,
  SkipForward,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { autoGenerationApi } from '@/api';
import { logger } from '@/utils/logger';

type RunStatus =
  | 'pending'
  | 'running'
  | 'success'
  | 'failed'
  | 'skipped'
  | 'retry_pending';

interface ReadinessDetails {
  passed: boolean;
  reasons: string[];
  signalTotal: number;
  targetConceptCount: number;
  missingCategories: string[];
}

interface GenerationRun {
  id: string;
  monthlyTaskId: string;
  runType: string;
  status: RunStatus;
  triggeredBy: 'scheduler' | 'manual';
  readinessPassed: boolean;
  readinessDetails: ReadinessDetails | null;
  targetConceptCount: number;
  actualConceptCount: number;
  itemCountUsed: number;
  errorType: string | null;
  errorMessage: string | null;
  retryCount: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

const statusConfig: Record<
  RunStatus,
  { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: React.ReactNode }
> = {
  pending: {
    label: '待执行',
    variant: 'secondary',
    icon: <Clock className="size-4" />,
  },
  running: {
    label: '执行中',
    variant: 'secondary',
    icon: <Loader className="size-4 animate-spin" />,
  },
  success: {
    label: '成功',
    variant: 'default',
    icon: <CheckCircle className="size-4" />,
  },
  failed: {
    label: '失败',
    variant: 'destructive',
    icon: <AlertCircle className="size-4" />,
  },
  skipped: {
    label: '已跳过',
    variant: 'outline',
    icon: <SkipForward className="size-4" />,
  },
  retry_pending: {
    label: '待重试',
    variant: 'outline',
    icon: <RotateCcw className="size-4" />,
  },
};

function formatTime(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-CN', { hour12: false });
}

const AutoGenerationLogsPage = () => {
  const [runs, setRuns] = useState<GenerationRun[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await autoGenerationApi.fetchRuns({ pageSize: 50 });
      setRuns((res.items as unknown as GenerationRun[]) ?? []);
    } catch (err) {
      logger.error('加载自动生成日志失败', err);
      setLoadError('加载运行记录失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleRetry = async (runId: string) => {
    setRetryingId(runId);
    try {
      await autoGenerationApi.retryRun(runId);
      await loadRuns();
    } catch (err) {
      logger.error('重试自动生成失败', err);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            自动生成日志
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            查看每日概念自动生成的真实执行记录、就绪校验与失败原因
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadRuns()}
          disabled={isLoading}
          className="flex items-center gap-1.5"
        >
          <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} />
          刷新
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Spinner className="size-5 mr-2" />
          加载中…
        </div>
      ) : loadError ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {loadError}
          </CardContent>
        </Card>
      ) : runs.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            暂无自动生成运行记录
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => {
            const cfg = statusConfig[run.status] ?? statusConfig.pending;
            const canRetry =
              run.status === 'failed' || run.status === 'retry_pending';
            return (
              <Card key={run.id}>
                <CardContent className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-10 h-10 shrink-0 rounded-md bg-border flex items-center justify-center">
                        <Clock className="size-5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[15px] font-medium text-foreground">
                          概念自动生成
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {run.triggeredBy === 'scheduler' ? '定时触发' : '手动触发'}
                            · 已重试 {run.retryCount} 次
                          </span>
                        </h3>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          开始：{formatTime(run.startedAt)} · 完成：
                          {formatTime(run.completedAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {canRetry && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleRetry(run.id)}
                          disabled={retryingId === run.id}
                          className="flex items-center gap-1.5"
                        >
                          {retryingId === run.id ? (
                            <Loader className="size-4 animate-spin" />
                          ) : (
                            <RotateCcw className="size-4" />
                          )}
                          重试
                        </Button>
                      )}
                      <Badge
                        variant={cfg.variant}
                        className="flex items-center gap-1"
                      >
                        {cfg.icon}
                        {cfg.label}
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
                    <span>目标概念数：{run.targetConceptCount}</span>
                    <span>实际入库：{run.actualConceptCount}</span>
                    <span>采用信号数：{run.itemCountUsed}</span>
                  </div>

                  {run.status === 'skipped' && run.readinessDetails ? (
                    <div className="mt-3 rounded-md bg-secondary/50 p-3 text-sm">
                      <p className="font-medium text-foreground">
                        就绪校验未通过，未执行生成：
                      </p>
                      <ul className="mt-1 list-disc pl-5 space-y-0.5 text-muted-foreground">
                        {run.readinessDetails.reasons.map((reason, i) => (
                          <li key={i}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {run.status === 'failed' && run.errorMessage ? (
                    <p className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                      失败原因：{run.errorMessage}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AutoGenerationLogsPage;
