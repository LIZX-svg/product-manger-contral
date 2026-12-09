import { useState } from 'react';
import { isAxiosError } from 'axios';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { conceptsApi } from '@/api';
import { Button } from '@/components/ui/button';

export function DeleteConceptButton({ id, name, compact, disabled, onDeleted }: {
  id: string;
  name: string;
  compact?: boolean;
  disabled?: boolean;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  return <Button type="button" variant="outline" size={compact ? 'sm' : 'default'}
    className="text-destructive" disabled={disabled || deleting} aria-label={`删除概念卡“${name}”`}
    onClick={async event => {
      event.stopPropagation();
      if (!window.confirm(`确定删除概念卡“${name}”吗？已有的深研报告和决策记录会保留。`)) return;
      setDeleting(true);
      try {
        await conceptsApi.deleteConcept(id);
        toast.success('概念卡已删除');
        onDeleted();
      } catch (error) {
        toast.error((isAxiosError(error) && error.response?.data?.message) || '删除失败，请重试');
      } finally {
        setDeleting(false);
      }
    }}>
    {compact && <Trash2 className="size-4" />}
    {deleting ? '删除中…' : compact ? '删除' : '删除概念卡'}
  </Button>;
}
