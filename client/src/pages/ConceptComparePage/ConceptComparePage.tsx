import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft } from 'lucide-react';
import { conceptsApi } from '@/api';
import type { ConceptCard } from '@/api/concepts';
import { logger } from '@/utils/logger';

const MAX_SELECT = 4;

const ConceptComparePage = () => {
  const navigate = useNavigate();
  const [concepts, setConcepts] = useState<ConceptCard[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      try {
        const res = await conceptsApi.listConcepts({ page: 1, pageSize: 100 });
        if (!cancelled) setConcepts(res.items);
      } catch (err) {
        logger.error('加载概念失败', err);
        if (!cancelled) setError('加载概念失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_SELECT) return prev;
      return [...prev, id];
    });
  };

  const selectedConcepts = useMemo(
    () =>
      selected
        .map((id) => concepts.find((c) => c.id === id))
        .filter((c): c is ConceptCard => Boolean(c)),
    [selected, concepts],
  );

  const rows: { label: string; value: (c: ConceptCard) => string | undefined }[] = [
    { label: '一句话定位', value: (c) => c.oneLiner },
    { label: '品类', value: (c) => c.category },
    { label: '目标人群', value: (c) => c.targetAudience },
    { label: '场景与任务', value: (c) => c.scenarioAndTask ?? c.scenario },
    { label: '产品基础', value: (c) => c.productBase },
    { label: '风味口感规格', value: (c) => c.flavorTexturePortion },
    { label: '渠道与价格', value: (c) => c.channelAndPrice ?? c.channel },
    { label: '替代品与切换', value: (c) => c.alternativesAndSwitch },
    { label: '需求依据', value: (c) => c.demandEvidence },
    { label:'参照对象', value:c=>c.generationQuality?.research?.candidate.reference||c.alternativesAndSwitch },
    { label:'核心差异', value:c=>c.generationQuality?.research?.candidate.change||c.differentiation },
    { label:'购买理由（假设）', value:c=>c.generationQuality?.research?.candidate.purchase },
    { label:'证据边界', value:c=>c.generationQuality?.research?.candidate.edges.map(e=>e.code+' '+e.boundary).join('；') },
    { label:'最大未知', value:c=>c.generationQuality?.research?.candidate.unknown },
    { label: '风险红线', value: (c) => c.redLinesAndUncertainty },
  ];

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft className="size-4" />
        </Button>
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            概念对比
          </h1>
          <p className="text-sm text-muted-foreground">
            选择 2-{MAX_SELECT} 个概念横向对比（已选 {selected.length}）
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Spinner className="size-5 mr-2" />
          加载中…
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card className="mb-6">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {concepts.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/40 cursor-pointer"
                  >
                    <Checkbox
                      checked={selected.includes(c.id)}
                      onCheckedChange={() => toggle(c.id)}
                    />
                    <span className="text-sm text-foreground truncate">{c.name}</span>
                  </label>
                ))}
              </div>
            </CardContent>
          </Card>

          {selectedConcepts.length < 2 ? (
            <Card>
              <CardContent className="p-8 text-center text-sm text-muted-foreground">
                请至少选择 2 个概念进行对比
              </CardContent>
            </Card>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="w-28 p-3 text-left text-[11px] uppercase tracking-wider text-muted-foreground align-bottom">
                      维度
                    </th>
                    {selectedConcepts.map((c) => (
                      <th key={c.id} className="p-3 text-left align-bottom min-w-[180px]">
                        <button
                          className="text-[14px] font-semibold text-foreground text-left hover:text-primary"
                          onClick={() => navigate(`/concepts/${c.id}`)}
                        >
                          {c.name}
                        </button>
                        <div className="mt-1">
                          <Badge variant="secondary">{c.category}</Badge>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr
                      key={row.label}
                      className={idx % 2 === 0 ? 'bg-background' : 'bg-muted/20'}
                    >
                      <td className="p-3 text-[11px] uppercase tracking-wider text-muted-foreground align-top">
                        {row.label}
                      </td>
                      {selectedConcepts.map((c) => (
                        <td key={c.id} className="p-3 text-foreground align-top leading-relaxed">
                          {row.value(c) ?? <span className="text-muted-foreground">未披露</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ConceptComparePage;
