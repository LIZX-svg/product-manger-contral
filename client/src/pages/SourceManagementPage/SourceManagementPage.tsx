import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SourceManagementPanel from '@/components/opportunity-library/SourceManagementPanel';

export default function SourceManagementPage() {
  return <div className="mx-auto max-w-7xl space-y-6">
    <div><Link to="/opportunity-library" className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" />返回机会储备库</Link><h1 className="text-xl font-semibold">采集来源管理</h1><p className="mt-1 text-sm text-muted-foreground">新增、编辑、测试和启停来源，管理本次研究的资讯覆盖。</p></div>
    <SourceManagementPanel />
  </div>;
}
