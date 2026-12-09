export type ComparableConcept = { name?: string | null; productBase?: string | null; oneLiner?: string | null };
const SCENE = /(?:办公室|居家|下午茶|下午三点|下午3点|三点|3点|下午|早晨|早餐|夜宵|追剧|聚会|通勤|运动后|随时|便携|分享|日常|加餐|零食|场景)/g;
export function normalizeConceptName(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(SCENE, '').replace(/[^\p{L}\p{N}]+/gu, '').replace(/蛋白质/g, '蛋白').replace(/脆片/g, '脆').replace(/膨化脆/g, '脆');
}
function bigrams(text: string): Set<string> { const out = new Set<string>(); for (let i=0;i<text.length-1;i++) out.add(text.slice(i,i+2)); return out; }
function productSignature(concept: ComparableConcept): string | null {
  const name = `${concept.name || ''} ${concept.productBase || ''}`.toLowerCase();
  const text = `${name} ${concept.oneLiner || ''}`;
  const bases: Array<[string, RegExp]> = [['鹰嘴豆', /鹰嘴豆|chickpea/], ['豌豆', /豌豆|pea protein/], ['大豆', /黄豆|大豆|豆乳|soybean/], ['燕麦', /燕麦|oat/], ['魔芋', /魔芋|konjac/], ['鱼', /鱼糜|鱼肉|鱼皮/]];
  const base = bases.find(([, pattern]) => pattern.test(name))?.[0];
  const forms: Array<[string, RegExp]> = [['脆片', /脆片|脆薯片|膨化脆|蛋白脆|豆脆|谷物脆/], ['软糖', /软糖|gumm/], ['饮料', /蛋白水|饮料|饮品/], ['豆干', /豆干/]];
  const form = forms.find(([, pattern]) => pattern.test(text))?.[0];
  const benefit = /蛋白|protein/i.test(text) ? '蛋白' : /膳食纤维|高纤|纤维/i.test(text) ? '纤维' : '';
  return base && form && benefit ? `${base}/${form}/${benefit}` : null;
}
export function conceptDuplicate(a: ComparableConcept,b: ComparableConcept): boolean {
  const x=normalizeConceptName(a.name || ''),y=normalizeConceptName(b.name || '');
  if (!x || !y) return false;
  if (x===y) return true;
  const signatureA=productSignature(a), signatureB=productSignature(b);
  if (signatureA && signatureA===signatureB) return true;
  if (Math.min(x.length,y.length)>=4 && (x.includes(y)||y.includes(x))) return true;
  const left=bigrams(x), right=bigrams(y);let common=0;for(const v of left)if(right.has(v))common++;
  return left.size>0 && right.size>0 && (2*common/(left.size+right.size))>=0.82;
}
export function findDuplicateConcept(candidates: ComparableConcept[], existing: ComparableConcept[]): [string,string] | null {
  const seen=[...existing];
  for(const candidate of candidates){const match=seen.find(other=>conceptDuplicate(candidate,other));if(match)return [candidate.name || '',match.name || ''];seen.push(candidate)}
  return null;
}
