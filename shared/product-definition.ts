// Concept-card rows follow the product definition worksheet order.
export const PRODUCT_DEFINITION_ROWS = [
  ['产品', '宣称（卖点）'],
  ['胚体', '形状'], ['胚体', '质构'], ['胚体', '外观'],
  ['风味1', '原点'], ['风味1', '口味'], ['风味1', '滋味'],
  ['包装', '规格及材质'],
] as const;

export type ProductDefinition = Record<string, { design: string }>;

export function readProductDefinition(raw: unknown): ProductDefinition {
  if (!raw || typeof raw !== 'object') return {};
  const rows: ProductDefinition = {};
  for (const [group, label] of PRODUCT_DEFINITION_ROWS) {
    const key = group + '/' + label;
    const value = (raw as Record<string, unknown>)[key];
    if (!value || typeof value !== 'object') continue;
    const { design } = value as Record<string, unknown>;
    if (typeof design === 'string') rows[key] = { design: design.trim() };
  }
  return rows;
}
