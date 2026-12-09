import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { logger } from '@/utils/logger';
import { extractPluginErrorMessage } from '@/utils/plugin-error';
import { toast } from 'sonner';
import { SparklesIcon, TargetIcon, TrendingUpIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  RadioGroup,
  RadioGroupItem,
} from '@/components/ui/radio-group';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { proposalsApi } from '@/api';
import type {
  Proposal,
  ProposalCategory,
  RdDirection,
  ComplianceType,
  ChannelStrategy,
  TrackApproach,
  GenerationCount,
} from '@/api/types-shared';
import {
  PROPOSAL_CATEGORIES,
  PROPOSAL_CATEGORY_LABELS,
  RD_DIRECTIONS,
  RD_DIRECTION_LABELS,
  COMPLIANCE_TYPES,
  COMPLIANCE_TYPE_LABELS,
  CHANNEL_STRATEGIES,
  CHANNEL_STRATEGY_LABELS,
  TRACK_APPROACHES,
  TRACK_APPROACH_LABELS,
  GENERATION_COUNTS,
  PROPOSAL_STATUS_LABELS,
} from '@/api/types-shared';

interface FormState {
  categories: ProposalCategory[];
  rdDirection: RdDirection;
  complianceType: ComplianceType;
  targetAudience: string;
  channelStrategy: ChannelStrategy;
  trackApproach: TrackApproach;
  count: GenerationCount;
}

const defaultFormState: FormState = {
  categories: ['snacks', 'supplements', 'tonics'],
  rdDirection: 'global_trend',
  complianceType: 'auto_decide',
  targetAudience: '年轻女性',
  channelStrategy: 'full_data',
  trackApproach: 'mixed',
  count: 5,
};

const statusBadgeVariant = (status: Proposal['status']) => {
  switch (status) {
    case 'pending':
      return 'secondary';
    case 'first_tier':
      return 'default';
    case 'deep_research':
      return 'outline';
    case 'shelved':
      return 'outline';
    case 'sampled':
      return 'default';
    default:
      return 'secondary';
  }
};

const GeneratorPage: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>(defaultFormState);
  const [isLoading, setIsLoading] = useState(false);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [streamText, setStreamText] = useState('');

  const toggleCategory = (category: ProposalCategory) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(category)
        ? prev.categories.filter((c) => c !== category)
        : [...prev.categories, category],
    }));
  };

  const handleGenerate = async () => {
    if (form.categories.length === 0) {
      toast.error('请至少选择一个品类范围');
      return;
    }

    setIsLoading(true);
    setStreamText('');
    setHasGenerated(false);
    setProposals([]);

    const handleProgress = (text: string) => {
      setStreamText(text);
    };

    try {
      const result = await proposalsApi.generateProposals(form, handleProgress);
      setProposals(result.proposals);
      setHasGenerated(true);
      if (result.usedFallback) {
        toast.info('当前 AI 额度已用尽，以下为示例提案数据，仅供预览界面效果');
      } else {
        toast.success(`成功生成 ${result.proposals.length} 个新品提案`);
      }
    } catch (error: unknown) {
      logger.error('生成提案失败', error);
      toast.error(extractPluginErrorMessage(error));
    } finally {
      setIsLoading(false);
      setStreamText('');
    }
  };

  const handleCardClick = (id: string) => {
    navigate(`/proposals/${id}`);
  };

  return (
    <div className="w-full max-w-[1200px] mx-auto">
      <div className="mb-6">
        <h1 className="text-[24px] font-bold text-foreground tracking-tight mb-1">
          新品提案生成器
        </h1>
        <p className="text-sm text-muted-foreground">
          配置参数，一键批量生成结构化新品提案
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-6">
        {/* 左侧：参数配置表单 */}
        <Card className="h-fit sticky top-6">
          <CardHeader className="pb-4">
            <CardTitle className="text-[18px] font-semibold">参数配置</CardTitle>
            <CardDescription>
              调整以下参数以生成符合需求的提案
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 品类范围 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">
                 品类范围 <span className="text-destructive">*</span>
               </Label>
              <div className="grid grid-cols-1 gap-2">
                {PROPOSAL_CATEGORIES.map((cat) => (
                  <div
                    key={cat}
                    className="flex items-center gap-2 cursor-pointer group"
                    onClick={() => toggleCategory(cat)}
                  >
                    <Checkbox
                      checked={form.categories.includes(cat)}
                      onCheckedChange={() => toggleCategory(cat)}
                      id={`category-${cat}`}
                    />
                    <Label
                      htmlFor={`category-${cat}`}
                       className="cursor-pointer font-normal text-sm text-foreground hover:opacity-70 transition-opacity"
                    >
                      {PROPOSAL_CATEGORY_LABELS[cat]}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* 研发方向 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">研发方向</Label>
              <RadioGroup
                value={form.rdDirection}
                onValueChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    rdDirection: val as RdDirection,
                  }))
                }
              >
                {RD_DIRECTIONS.map((dir) => (
                  <div key={dir} className="flex items-start gap-2">
                    <RadioGroupItem value={dir} id={`rd-${dir}`} className="mt-0.5" />
                    <Label
                      htmlFor={`rd-${dir}`}
                       className="cursor-pointer font-normal text-sm text-foreground leading-relaxed"
                     >
                      {RD_DIRECTION_LABELS[dir]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {/* 合规身份 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">合规身份</Label>
              <RadioGroup
                value={form.complianceType}
                onValueChange={(val) =>
                  setForm((prev) => ({
                    ...prev,
                    complianceType: val as ComplianceType,
                  }))
                }
              >
                {COMPLIANCE_TYPES.map((ct) => (
                  <div key={ct} className="flex items-start gap-2">
                    <RadioGroupItem
                      value={ct}
                      id={`compliance-${ct}`}
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor={`compliance-${ct}`}
                       className="cursor-pointer font-normal text-sm text-foreground leading-relaxed"
                     >
                      {COMPLIANCE_TYPE_LABELS[ct]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {/* 目标人群配置 */}
            <div className="space-y-3">
              <Label htmlFor="target-audience" className="font-semibold text-foreground">
                目标人群配置
              </Label>
              <Input
                id="target-audience"
                value={form.targetAudience}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, targetAudience: e.target.value }))
                }
                placeholder="请输入目标人群大方向"
              />
              <p className="text-xs text-muted-foreground">
                 每个方案会自动拆到具体子人群
               </p>
            </div>

            {/* 渠道策略 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">渠道策略</Label>
              <RadioGroup
                value={form.channelStrategy}
                onValueChange={(val) =>
                   setForm((prev) => ({
                    ...prev,
                    channelStrategy: val as ChannelStrategy,
                  }))
                }
              >
                {CHANNEL_STRATEGIES.map((cs) => (
                  <div key={cs} className="flex items-start gap-2">
                    <RadioGroupItem
                      value={cs}
                      id={`channel-${cs}`}
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor={`channel-${cs}`}
                       className="cursor-pointer font-normal text-sm text-foreground leading-relaxed"
                     >
                      {CHANNEL_STRATEGY_LABELS[cs]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {/* 赛道铺陈方式 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">赛道铺陈方式</Label>
              <RadioGroup
                value={form.trackApproach}
                onValueChange={(val) =>
                   setForm((prev) => ({
                    ...prev,
                    trackApproach: val as TrackApproach,
                  }))
                }
              >
                {TRACK_APPROACHES.map((ta) => (
                  <div key={ta} className="flex items-start gap-2">
                    <RadioGroupItem
                      value={ta}
                      id={`track-${ta}`}
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor={`track-${ta}`}
                       className="cursor-pointer font-normal text-sm text-foreground leading-relaxed"
                     >
                      {TRACK_APPROACH_LABELS[ta]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>

            {/* 生成数量 */}
            <div className="space-y-3">
              <Label className="font-semibold text-foreground">生成数量</Label>
              <div className="flex gap-2">
                {GENERATION_COUNTS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, count: num }))
                    }
                    className={`flex-1 h-9 rounded-md text-sm font-medium border transition-all ${
                      form.count === num
                         ? 'bg-primary text-primary-foreground border-primary'
                         : 'bg-card text-foreground border-border hover:border-primary/50'
                    }`}
                  >
                    {num} 个
                  </button>
                ))}
              </div>
            </div>

            {/* 生成按钮 */}
            <Button
              onClick={handleGenerate}
              disabled={isLoading}
              className="w-full h-11 text-base font-medium"
              data-ai-section-type="button"
            >
              {isLoading ? (
                <>
                  <Spinner className="size-5" />
                  生成中...
                </>
              ) : (
                <>
                  <SparklesIcon className="size-5" />
                  生成新品提案
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* 右侧：生成结果展示 */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
             <h2 className="text-[18px] font-semibold text-foreground">
               生成结果
             </h2>
             {hasGenerated && !isLoading && (
               <span className="text-sm text-muted-foreground">
                共 {proposals.length} 个提案
              </span>
            )}
          </div>

          {/* Loading 状态 */}
          {isLoading && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-10">
                 <Spinner className="size-10 text-muted-foreground mb-4" />
                 <p className="text-foreground font-medium">AI 正在生成提案...</p>
                 <p className="text-sm text-muted-foreground mt-1 mb-4">
                  正在分析市场趋势与品类机会，预计需要 1-3 分钟
                </p>
                 <div className="w-full max-h-[280px] overflow-auto bg-secondary rounded-md p-4 text-xs text-foreground/80 font-mono whitespace-pre-wrap break-words border border-border">
                  {streamText || '正在建立连接...'}
                </div>
              </CardContent>
            </Card>
          )}

          {/* 空状态 */}
          {!isLoading && !hasGenerated && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-20 text-center">
                 <div className="w-16 h-16 rounded-full bg-secondary flex items-center justify-center mb-4">
                   <SparklesIcon className="size-8 text-foreground" />
                 </div>
                 <p className="text-foreground font-medium text-base">
                   配置参数后开始生成
                 </p>
                 <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                  调整左侧的品类、人群、渠道等参数，点击"生成新品提案"按钮
                </p>
              </CardContent>
            </Card>
          )}

          {/* 生成结果列表 */}
          {!isLoading && hasGenerated && (
            <div className="grid grid-cols-1 gap-4" data-ai-section-type="card-list">
              {proposals.map((proposal: Proposal, index: number) => (
                <Card
                  key={proposal.id}
                   className="cursor-pointer shadow-none transition-shadow hover-elevate"
                  onClick={() => handleCardClick(proposal.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardClick(proposal.id);
                    }
                  }}
                  aria-label={`查看提案 ${proposal.name} 详情`}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex items-center gap-2">
                         <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-secondary text-muted-foreground text-xs font-bold">
                          {index + 1}
                        </span>
                         <h3 className="text-[16px] font-semibold text-foreground leading-snug">
                          {proposal.name}
                        </h3>
                      </div>
                      <Badge variant={statusBadgeVariant(proposal.status)}>
                        {PROPOSAL_STATUS_LABELS[proposal.status]}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-sm">
                       <div className="flex items-center gap-2 text-muted-foreground">
                          <TrendingUpIcon className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">
                          赛道：{proposal.trackName}
                        </span>
                      </div>
                       <div className="flex items-center gap-2 text-muted-foreground">
                         <TargetIcon className="size-4 text-muted-foreground shrink-0" />
                        <span className="truncate">
                          人群：{proposal.targetSegment}
                        </span>
                      </div>
                    </div>

                     <div className="flex items-center justify-between mt-4 pt-3 border-t border-border">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">
                          {PROPOSAL_CATEGORY_LABELS[proposal.category]}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5">
                         <span className="text-xs text-muted-foreground">优先级</span>
                         <span className="text-sm font-bold text-foreground">
                          {proposal.priorityScore}
                        </span>
                         <span className="text-xs text-muted-foreground">/100</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GeneratorPage;
