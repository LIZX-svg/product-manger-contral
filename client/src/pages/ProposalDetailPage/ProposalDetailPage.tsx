import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft } from 'lucide-react';
import { proposalsApi } from '@/api';
import type { Proposal } from '@/api/types-shared';
import { logger } from '@/utils/logger';

const statusLabels: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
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

const ProposalDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await proposalsApi.getProposal(id);
        if (!cancelled) setProposal(data);
      } catch (err) {
        logger.error('加载提案详情失败', err);
        if (!cancelled) setError('未找到该提案，可能已被删除');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Spinner className="size-5 mr-2" />
        加载中…
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div className="max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error ?? '未找到该提案'}
          </CardContent>
        </Card>
        <div className="mt-4">
          <Button variant="outline" onClick={() => navigate('/proposals')}>
            <ArrowLeft className="size-4" />
            返回提案列表
          </Button>
        </div>
      </div>
    );
  }

  const status = statusLabels[proposal.status] ?? statusLabels.pending;

  const blocks: { title: string; content?: string | null }[] = [
    { title: '赛道', content: proposal.trackName },
    { title: '目标人群', content: proposal.targetSegment },
    { title: '场景化卖点', content: proposal.scenePitch },
    { title: '产品概念', content: proposal.productConcept },
    { title: '海外标杆', content: proposal.overseasBenchmark },
    { title: '国内竞品', content: proposal.domesticCompetitors },
    { title: '创新点', content: proposal.innovationPoints },
    { title: '壁垒', content: proposal.barriers },
    { title: '渠道策略', content: proposal.channelStrategy },
    { title: '合规路径', content: proposal.compliancePath },
    { title: '关键假设', content: proposal.assumptions },
    { title: '验证方法', content: proposal.validationMethod },
  ];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="secondary">
              {categoryLabels[proposal.category] ?? proposal.category}
            </Badge>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground truncate">
            {proposal.name}
          </h1>
        </div>
        {proposal.scoreGrade && (
          <div className="text-right shrink-0">
            <div className="text-[22px] font-semibold text-foreground leading-none">
              {proposal.scoreGrade}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {proposal.totalScore ?? proposal.priorityScore} 分
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {blocks
          .filter((block) => block.content && String(block.content).trim())
          .map((block) => (
            <Card key={block.title}>
              <CardHeader>
                <CardTitle className="text-[15px]">{block.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                  {block.content}
                </p>
              </CardContent>
            </Card>
          ))}
      </div>

      <div className="mt-6">
        <Button variant="outline" onClick={() => navigate('/proposals')}>
          返回提案列表
        </Button>
      </div>
    </div>
  );
};

export default ProposalDetailPage;
