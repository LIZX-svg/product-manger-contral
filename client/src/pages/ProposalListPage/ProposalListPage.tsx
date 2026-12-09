import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { Search, FileText } from 'lucide-react';
import { proposalsApi } from '@/api';
import type { Proposal } from '@/api/types-shared';
import { logger } from '@/utils/logger';

const statusLabels: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  pending: { label: '待评审', variant: 'secondary' },
  first_tier: { label: '初筛通过', variant: 'default' },
  deep_research: { label: '深研中', variant: 'default' },
  shelved: { label: '已搁置', variant: 'outline' },
  sampled: { label: '已打样', variant: 'outline' },
};

const categoryLabels: Record<string, string> = {
  snacks: '零食',
  supplements: '补剂',
  tonics: '滋补',
  beverages: '饮料',
  other: '其他',
};

const ProposalListPage = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await proposalsApi.listProposals({
          page: 1,
          pageSize: 50,
        });
        if (!cancelled) setProposals(res.items);
      } catch (err) {
        logger.error('加载历史提案失败', err);
        if (!cancelled) setError('加载提案失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(
    () =>
      proposals.filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (search && !p.name.includes(search.trim())) return false;
        return true;
      }),
    [proposals, search, statusFilter],
  );

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-6">
        <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
          历史提案
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          共 {proposals.length} 条历史提案记录
        </p>
      </div>

      <div className="flex items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索提案名称"
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="pending">待评审</SelectItem>
            <SelectItem value="first_tier">初筛通过</SelectItem>
            <SelectItem value="deep_research">深研中</SelectItem>
            <SelectItem value="shelved">已搁置</SelectItem>
          </SelectContent>
        </Select>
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
            没有符合条件的提案
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3" data-ai-section-type="card-list">
          {filtered.map((proposal) => {
            const status = statusLabels[proposal.status] ?? statusLabels.pending;
            return (
              <Card
                key={proposal.id}
                className="cursor-pointer hover-elevate"
                onClick={() => navigate(`/proposals/${proposal.id}`)}
              >
                <CardContent className="p-5 flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-md bg-border flex items-center justify-center shrink-0">
                      <FileText className="size-5 text-muted-foreground" />
                    </div>
                    <div>
                      <h3 className="text-[15px] font-medium text-foreground">
                        {proposal.name}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {categoryLabels[proposal.category] ?? proposal.category}
                        {proposal.createdAt
                          ? ` · 创建于 ${proposal.createdAt.slice(0, 10)}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProposalListPage;
