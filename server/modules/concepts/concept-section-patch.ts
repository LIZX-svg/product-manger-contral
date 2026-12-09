import { BadRequestException, ConflictException } from '@nestjs/common';
import { conceptSections, isConceptSection, readSectionField } from '@shared/concept-sections';
import { conceptCards } from '../../database/schema';

type ConceptRow = typeof conceptCards.$inferSelect;
type ConceptPatch = Partial<typeof conceptCards.$inferInsert>;

function setField(patch: Record<string, unknown>, row: ConceptRow, path: string[], value: unknown) {
  const [column, ...keys] = path;
  if (!keys.length) {
    patch[column] = value;
    return;
  }
  if (!Object.hasOwn(patch, column)) patch[column] = structuredClone(row[column as keyof ConceptRow]);
  let parent = patch;
  let key = column;
  for (const next of keys) {
    const child = parent[key];
    if (!child || typeof child !== 'object' || Array.isArray(child)) parent[key] = {};
    parent = parent[key] as Record<string, unknown>;
    key = next;
  }
  parent[key] = value;
}

export function conceptSectionPatch(row: ConceptRow, section: string, changes: unknown): ConceptPatch {
  if (!isConceptSection(section) || !changes || typeof changes !== 'object' || Array.isArray(changes)) {
    throw new BadRequestException('请提供有效的概念卡板块和编辑内容');
  }
  if (section === 'proposal' && !(row.generationQuality as { research?: { candidate?: object } } | null)?.research?.candidate) {
    throw new BadRequestException('该概念卡没有本期提案依据');
  }
  const fields = new Map(conceptSections[section].fields.map(field => [field.path.join('.'), field]));
  const entries = Object.entries(changes);
  if (!entries.length || entries.length > fields.size) throw new BadRequestException('请提交板块内发生修改的字段');
  const patch: Record<string, unknown> = {};
  for (const [key, change] of entries) {
    const field = fields.get(key);
    if (!field || typeof change?.value !== 'string' || typeof change?.previous !== 'string') {
      throw new BadRequestException('该字段不属于当前板块或内容格式有误');
    }
    const value = change.value.trim();
    if (value.includes('\0') || value.length > (field.maxLength ?? 6000) || (field.required && !value)) {
      throw new BadRequestException(field.label + '为空或超出允许长度');
    }
    if (field.kind === 'rating' && !['', 'high', 'medium', 'low'].includes(value)) {
      throw new BadRequestException('请选择有效的机会吸引力');
    }
    if (field.kind === 'link' && value) {
      const url = (() => { try { return new URL(value); } catch { return null; } })();
      if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
        throw new BadRequestException(field.label + '需填写有效的 HTTP 或 HTTPS 链接');
      }
    }
    if (change.previous !== readSectionField(row, field) && value !== readSectionField(row, field)) {
      throw new ConflictException(field.label + '已被更新，请重新打开板块后编辑');
    }
    const stored = field.kind === 'list' ? [...new Set(value.split(/\r?\n/).map(line => line.trim()).filter(Boolean))] : value;
    setField(patch, row, field.path, stored);
    if (field.mirror) setField(patch, row, field.mirror, stored);
  }
  return patch;
}
