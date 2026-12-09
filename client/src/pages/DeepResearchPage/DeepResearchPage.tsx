import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft, ExternalLink, Paperclip } from 'lucide-react';
import { deepResearchApi, conceptsApi } from '@/api';
import type {
  DeepResearchReportV2,
  FieldBlock,
} from '@/api/deep-research';
import { logger } from '@/utils/logger';

type SectionKey =
  | 'home'
  | 'macroIndustry'
  | 'competition'
  | 'product'
  | 'consumer'
  | 'opportunity';

const sectionLabels: { key: SectionKey; label: string }[] = [
  { key: 'home', label: '首页 · 三定' },
  { key: 'macroIndustry', label: '一、看宏观 & 行业' },
  { key: 'competition', label: '二、看竞争' },
  { key: 'product', label: '三、看产品' },
  { key: 'consumer', label: '四、看消费者' },
  { key: 'opportunity', label: '五、看机会' },
];

const conclusionLabels: Record<string, string> = {
  pending: '待结论',
  proceed_validation: '推进验证',
  more_evidence: '补充证据',
  adjust: '调整方案',
  suspend: '暂停',
};

const Block = ({ block }: { block: FieldBlock }) => {
  const isAuto = block.type === 'auto';
  const text = isAuto ? block.content : block.manualText;
  const filled = isAuto ? Boolean(block.content) : block.fillStatus === 'filled';

  return (
    <div className="rounded-lg border border-border/70 p-4 space-y-2">
      <div className="flex items-center gap-2">
        <Badge variant={isAuto ? 'secondary' : 'outline'}>
          {isAuto ? '自动生成' : '手动补充'}
        </Badge>
        {!isAuto && (
          <Badge variant={filled ? 'default' : 'secondary'}>
            {filled ? '已填写' : '待填写'}
          </Badge>
        )}
        {block.sourceLabel && (
          <span className="text-[11px] text-muted-foreground">{block.sourceLabel}</span>
        )}
      </div>

      {text ? (
        <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">{text}</p>
      ) : (
        <p className="text-sm text-muted-foreground">暂无内容</p>
      )}

      {isAuto && block.evidenceBoundary && (
        <div className="space-y-1 pt-1">
          {block.evidenceBoundary.supports && (
            <p className="text-xs text-muted-foreground">
              支持：{block.evidenceBoundary.supports}
            </p>
          )}
          {block.evidenceBoundary.cannotClaim && (
            <p className="text-xs text-muted-foreground">
              边界：{block.evidenceBoundary.cannotClaim}
            </p>
          )}
        </div>
      )}

      {block.sources && block.sources.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {block.sources.map((src, i) => (
            <span key={i}>
              {src.url ? (
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary"
                >
                  {src.label ?? '来源'}
                  <ExternalLink className="size-3" />
                </a>
              ) : (
                <span className="text-xs text-muted-foreground">{src.label ?? '来源'}</span>
              )}
            </span>
          ))}
        </div>
      )}

      {!isAuto && block.attachments && block.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {block.attachments.map((att, i) => (
            <span key={i}>
              {att.url ? (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary"
                >
                  <Paperclip className="size-3" />
                  {att.name ?? '附件'}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Paperclip className="size-3" />
                  {att.name ?? '附件'}
                </span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

const DeepResearchPage = () => {
  const { conceptId } = useParams<{ conceptId: string }>();
  const navigate = useNavigate();
  const [report, setReport] = useState<DeepResearchReportV2 | null>(null);
  const [conceptName, setConceptName] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!conceptId) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const [reportData, conceptData] = await Promise.all([
          deepResearchApi.getDeepResearchReportByConcept(conceptId),
          conceptsApi.getConcept(conceptId),
        ]);
        if (!cancelled) {
          setReport(reportData);
          setConceptName(conceptData.name);
        }
      } catch (err) {
        logger.error('加载深研报告失败', err);
        if (!cancelled) setError('该概念暂无深研报告，或尚未进入第二阶段');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [conceptId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Spinner className="size-5 mr-2" />
        加载中…
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error ?? '暂无深研报告'}
          </CardContent>
        </Card>
        <div className="mt-4">
          <Button variant="outline" onClick={() => navigate('/deep-research')}>
            <ArrowLeft className="size-4" />
            返回深研列表
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground truncate">
            {conceptName} · 深研报告
          </h1>
          <p className="text-sm text-muted-foreground">
            五看三定框架 · 第 {report.version} 版
          </p>
        </div>
        <Badge variant={report.isFinalized ? 'default' : 'secondary'}>
          {report.isFinalized ? '已定稿' : '编辑中'}
        </Badge>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-[15px]">阶段结论</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Badge>{conclusionLabels[report.conclusion] ?? report.conclusion}</Badge>
          </div>
          {report.conclusionReason && (
            <p className="text-sm text-foreground leading-relaxed">{report.conclusionReason}</p>
          )}
          {report.requiredResources && (
            <p className="text-sm text-muted-foreground">
              所需资源：{report.requiredResources}
            </p>
          )}
          {report.nextDecisionEvidence && (
            <p className="text-sm text-muted-foreground">
              下一步决策证据：{report.nextDecisionEvidence}
            </p>
          )}
        </CardContent>
      </Card>

      <Accordion type="single" collapsible className="space-y-3">
        {sectionLabels.map((section) => {
          const blocks = report[section.key] as Record<string, FieldBlock>;
          if (!blocks) return null;
          return (
            <Card key={section.key}>
              <AccordionItem value={section.key} className="border-none">
                <AccordionTrigger className="px-5">
                  <CardTitle className="text-[15px]">{section.label}</CardTitle>
                </AccordionTrigger>
                <AccordionContent className="px-5 pb-5">
                  <div className="space-y-3">
                    {Object.entries(blocks).map(([fieldKey, block]) => (
                      <div key={fieldKey}>
                        <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1.5">
                          {fieldKey}
                        </div>
                        <Block block={block} />
                      </div>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Card>
          );
        })}
      </Accordion>

      <div className="mt-6">
        <Button variant="outline" onClick={() => navigate('/deep-research')}>
          返回深研列表
        </Button>
      </div>
    </div>
  );
};

export default DeepResearchPage;
