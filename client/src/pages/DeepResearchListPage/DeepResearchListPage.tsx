import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Search, Filter, FileText } from 'lucide-react';
import { deepResearchApi } from '@/api';
import { logger } from '@/utils/logger';

type ReportStatus = 'draft' | 'completed' | 'pending_generate';
type Conclusion =
  | 'pending'
  | 'proceed_validation'
  | 'more_evidence'
  | 'adjust'
  | 'suspend';

interface DeepResearchListItem {
  conceptId: string;
  conceptName: string;
  oneLiner: string;
  category: string;
  reportId: string | null;
  reportVersion: number | null;
  reportStatus: ReportStatus | null;
  framework: 'nine_module' | 'wukansanding' | null;
  conclusion: Conclusion | null;
  conclusionReason: string | null;
  isFinalized: boolean;
  evidenceCount: number;
  reportUpdatedAt: string | null;
}

interface ListResponse {
  items: DeepResearchListItem[];
  total: number;
  stats: {
    totalInDeepResearch: number;
    completed: number;
    finalized: number;
    pendingDecision: number;
  };
}

const statusMeta: Record<
  ReportStatus,
  { label: string; variant: 'default' | 'secondary' | 'outline' }
> = {
  pending_generate: { label: '待生成', variant: 'outline' },
  draft: { label: '进行中', variant: 'secondary' },
  completed: { label: '已完成', variant: 'default' },
};

const conclusionLabels: Record<Conclusion, string> = {
  pending: '待决策',
  proceed_validation: '建议推进验证',
  more_evidence: '继续补证',
  adjust: '调整方案',
  suspend: '暂缓',
};

const frameworkLabels: Record<string, string> = {
  wukansanding: '五看三定',
  nine_module: '九模块',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('zh-CN');
}

const DeepResearchListPage = () => {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [items, setItems] = useState<DeepResearchListItem[]>([]);
  const [stats, setStats] = useState<ListResponse['stats'] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = (await deepResearchApi.listDeepResearchReports({
          pageSize: 50,
          search: search || undefined,
        })) as unknown as ListResponse;
        if (!cancelled) {
          setItems(res.items);
          setStats(res.stats);
        }
      } catch (err) {
        logger.error('加载深研列表失败', err);
        if (!cancelled) setError('加载深研报告失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [search]);

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((it) =>
      statusFilter === 'pending_generate'
        ? it.reportStatus === 'pending_generate' || it.reportStatus === null
        : it.reportStatus === statusFilter,
    );
  }, [items, statusFilter]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            深研列表
          </h1>
          <Button variant="outline" size="sm" className="mt-2" onClick={()=>navigate('/research-projects')}>五看研究项目</Button>
          <p className="text-sm text-muted-foreground mt-1">
            已进入第二阶段深研的产品，可快速打开报告
          </p>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-4 gap-3 mb-6">
          {[
            { label: '深研中', value: stats.totalInDeepResearch },
            { label: '已完成', value: stats.completed },
            { label: '已定稿', value: stats.finalized },
            { label: '待决策', value: stats.pendingDecision },
          ].map((s) => (
            <Card key={s.label}>
              <CardContent className="p-4 text-center">
                <div className="text-xl font-semibold text-foreground">
                  {s.value}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {s.label}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="搜索概念名称"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="pending_generate">待生成</SelectItem>
              <SelectItem value="draft">进行中</SelectItem>
              <SelectItem value="completed">已完成</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Spinner className="size-5 mr-2" />
          加载中…
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error}
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            暂无深研记录
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const statusKey = item.reportStatus ?? 'pending_generate';
            const meta = statusMeta[statusKey] ?? statusMeta.pending_generate;
            return (
              <Card
                key={item.conceptId}
                className="cursor-pointer hover-elevate"
                onClick={() => navigate(`/deep-research/${item.conceptId}`)}
              >
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 shrink-0 rounded-md bg-border flex items-center justify-center">
                      <FileText className="size-5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-medium text-foreground truncate">
                        {item.conceptName} · 深研报告
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {item.framework
                          ? frameworkLabels[item.framework]
                          : '未选择框架'}
                        {item.reportVersion ? ` · v${item.reportVersion}` : ''}
                        {' · 更新于 '}
                        {formatDate(item.reportUpdatedAt)}
                        {` · 证据 ${item.evidenceCount} 条`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Badge variant="outline">
                      {item.conclusion
                        ? conclusionLabels[item.conclusion]
                        : '待决策'}
                    </Badge>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                    <Button variant="outline" size="sm">
                      查看
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DeepResearchListPage;
