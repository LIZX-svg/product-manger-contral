export const topics = ['增长依据', '国内标杆', '海外标杆', '新品', '风味和原料', '原始研究与反证', '其他研究'] as const;
export type Topic = typeof topics[number];
export interface ResearchFact {
    code: string;
    id: string;
    kind: 'opportunity' | 'trend' | 'report' | 'proposal' | 'raw';
    title: string;
    quote: string;
    source: string;
    url: string;
    ingested: string;
    published: string;
    period: string;
    region: string;
    verified: string;
    topics: Topic[];
    segments: string[];
    categories: string[];
    aliases: string[];
    citations: string[];
    marketStage: string;
    metric: string;
    channel: string;
}
export interface Candidate {
    id: string;
    name: string;
    segment: string;
    entry: string;
    reference: string;
    familiar: string;
    change: string;
    occasion: string;
    purchase: string;
    unknown: string;
    test: string;
    previous: string;
    continuation?: {
        priorConceptId: string;
        newEvidence: string[];
        improvement: string;
    };
    edges: ResearchEdge[];
}
export const claimLabels = { growth: '增长依据', entry: '细分进入主张', difference: '相对标杆的差异', purchase: '购买假设', validation: '验证结果', decision: '评审决定' } as const;
export type Claim = keyof typeof claimLabels;
export type Relation = '支持' | '部分支持' | '反证';
export interface ResearchEdge {
    code: string;
    claim: Claim;
    relation: Relation;
    basis: string;
    boundary: string;
}
export interface ReviewEvent {
    id: string;
    at: string;
    by: string;
    type: '证据归因' | '验证结果' | '评审决定';
    text: string;
    claim: Claim;
    edge?: ResearchEdge;
    previousClaim?: Claim;
    delivery?: Delivery;
    action?: Action;
}
export type Delivery = '待补充' | '纳入本月交付' | '放弃';
export type Action = '继续验证' | '调整' | '暂缓';
export interface CardResearch {
    runId: string;
    candidate: Candidate;
    facts: ResearchFact[];
    events: ReviewEvent[];
    delivery: Delivery;
    action?: Action;
}
export interface Brief {
    segments: string[];
    focus: string;
    explicit: string[];
    growthBasis?: string;
}
export interface Dossier {
    brief: Brief;
    scanned: number;
    duplicates: {
        code: string;
        retained: string;
    }[];
    facts: ResearchFact[];
    missing: string[];
    priorRuns: string[];
    added: string[];
    changed: string[];
}
export interface TopicSummary {
    segment: string;
    topic: Topic;
    text: string;
    codes: string[];
    fingerprint?: string;
    reusedFrom?: string;
}

export type GenerationStage = 'search' | 'research' | 'planning' | 'expanding' | 'benchmarking' | 'saving';
export interface GenerationProgress {
    stage: GenerationStage;
    completed?: number;
    total?: number;
}
export interface MonthlyRunProgress {
    cardIds?: string[];
    id: string;
    status: string;
    requested: number;
    available: number;
    error?: string;
    progress?: GenerationProgress;
}


export function researchEvidenceEdges(research: CardResearch) {
  const edges = new Map(research.candidate.edges.map(edge => [edge.claim + edge.code, edge]));
  for (const event of currentResearchEvents(research)) {
    if (!event.edge) continue;
    if (event.previousClaim) edges.delete(event.previousClaim + event.edge.code);
    edges.set(event.edge.claim + event.edge.code, event.edge);
  }
  return edges;
}

export function currentResearchEvents(research: CardResearch) {
  return research.events.filter((event: ReviewEvent & { runId?: string }) =>
    !event.runId || event.runId === research.runId);
}
