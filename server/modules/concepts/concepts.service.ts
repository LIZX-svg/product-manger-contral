import { isDeepStrictEqual } from 'node:util';
import { Injectable, Inject, NotFoundException, Logger, BadRequestException, ConflictException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { conceptCards, decisionRecords, opportunityItems, monthlyTasks } from '../../database/schema';
import { eq, desc, count, and, or, sql, inArray, isNull, ilike, asc } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import type {
  ConceptCard,
  ConceptCardListResponse,
  BenchmarkResearchSummary,
  DecisionRecord,
  AttractivenessScore,
  EvidenceStatus,
  LogicGraph,
  LogicGraphSignalNode,
  LogicGraphJudgmentNode,
  LogicGraphEdge,
  ReferencedOpportunityItem,
  PlatformMergedItem,
  ScreeningSnapshot,
} from '@shared/api.interface';
import { SCREENING_RESULT_LABELS } from '@shared/api.interface';
import { monthlyConceptInstructions } from '@shared/monthly-concept-prompt';
import { countEvidenceLinks } from '@shared/concept-recommendation';
import { PRODUCT_DEFINITION_ROWS, readProductDefinition } from '@shared/product-definition';
import { BENCHMARK_DIMENSIONS, type BenchmarkComparison } from '@shared/benchmark-comparison';
import { availabilitySummary } from '@shared/benchmark-display';
import { hasSalesEvidence, researchBenchmarks, researchBenchmarkSales } from './benchmark-research';
import { conceptSectionPatch } from './concept-section-patch';
import { findDuplicateConcept } from './concept-duplicates';
import { allowsPolicyEvidence } from './policy-evidence';
import { expandGenericJudgments } from './specific-judgments';
import { AiService } from '../../ai-service/ai.service';
import { StructuredParserService } from '../../ai-service/structured-parser.service';
import { MonthlyTasksService } from '../monthly-tasks/monthly-tasks.service';
import type { ConceptListQueryDto } from './dto/concept-list-query.dto';
import type { CreateConceptDto } from './dto/create-concept.dto';
import type { UpdateConceptDto } from './dto/update-concept.dto';
import type { ScreeningDecisionDto } from './dto/screening-decision.dto';
import type { CreateDecisionRecordDto } from './dto/create-decision-record.dto';
import type { CreateMonthlyTaskDto } from '../monthly-tasks/dto/create-monthly-task.dto';
import type { UpdateTaskGenerationDto } from './dto/update-task-generation.dto';

import { investigate, parallelMap, plan, segmentsOf, summarize } from './segment-research';
import { claimLabels, type GenerationProgress, type Brief, type Candidate, type CardResearch, type Dossier, type ResearchEdge, type ResearchFact, type ReviewEvent, type TopicSummary } from '@shared/monthly-research';
type TaskChange={expectedCount:number;newCount:number;completeTask?:boolean;monthLabel?:string;taskName?:string;growthProblem?:string;targetAudience?:string;scenarios?:string;priorityCategories?:string};
type GenerateRequest={monthlyTaskId:string;count:number;categories?:string[];targetAudience?:string;scenarios?:string;growthProblem?:string;explicit?:string[];opportunityItems?:{id:string}[];requestId?:string;growthBasis?:string;generationPrompt?:string;replaceId?:string;taskUpdate?:TaskChange};

class CandidateConfirmationRequired extends ConflictException {}
class WorkSlots {
  private active = 0;
  private readonly waiting: Array<() => void> = [];
  constructor(private readonly limit: number) {}
  async run<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) await new Promise<void>(resolve => this.waiting.push(resolve));
    else this.active++;
    try { return await work(); }
    finally {
      const next = this.waiting.shift();
      if (next) next(); else this.active--;
    }
  }
}
function interruptedJob(error: unknown) {
  return {status: error instanceof CandidateConfirmationRequired ? 'awaiting_confirmation' : 'failed',
      error: error instanceof Error ? error.message : '概念生成失败'};
}

// Preserve the original first-match priority and displayed category names.
const JUDGMENT_RULES = [
  { id: 'j_demand', label: '需求判断', keywords: ['需求', '市场', '增长', '增速', '规模', '大盘', '趋势', '消费者', '人群', '用户', '痛点', '场景'] },
  { id: 'j_target', label: '目标人群判断', keywords: ['人群', '目标', '用户', '消费者', '受众', '细分', '白领', '健身', '女性', '男性', '儿童', '老人'] },
  { id: 'j_product', label: '产品形态判断', keywords: ['产品', '形态', '基底', '工艺', '技术', '配方', '口感', '风味', '规格', '包装', '创新', '差异化', '功能', '成分', '益生菌', '蛋白', '纤维'] },
  { id: 'j_channel', label: '渠道判断', keywords: ['渠道', '电商', '便利店', '会员店', '线下', '线上', '铺货', '渠道策略', '流通'] },
  { id: 'j_price', label: '价格带判断', keywords: ['价格', '定价', '单价', '元', '价格带', '性价比', '成本', '毛利'] },
  { id: 'j_fit', label: '卫龙适配判断', keywords: ['卫龙', '产能', '产线', '现有', '渠道优势', '品牌', '适配', '契合', '复用', '改造'] },
] as const;

function improvesAvailability(previous: string | undefined, updated: string, url: string) {
  const missing = (value?: string) => (availabilitySummary(value).match(/待确认/g) || []).length;
  return Boolean(url) && missing(updated) <= missing(previous);
}
function completeComparison(value?: BenchmarkComparison) {
  return BENCHMARK_DIMENSIONS.every(key => value?.[key]?.trim());
}

@Injectable()
export class ConceptsService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly aiService: AiService,
    private readonly structuredParserService: StructuredParserService,
    private readonly monthlyTasksService: MonthlyTasksService,
  ) {}

  private readonly logger = new Logger(ConceptsService.name);
  private readonly generationJobs = new Map<string, { id: string; status: 'running' | 'completed' | 'failed' | 'awaiting_confirmation'; target: number; generated: number; conceptIds?: string[]; taskId?: string; task?: unknown; error?: string }>();

  async startTaskGeneration(dto: CreateMonthlyTaskDto) {
    const { task, request } = await this.prepareInitialTask(dto);
    const active = [...this.generationJobs.values()].find(j => j.taskId === task.id && j.status === 'running');
    if (active) return active;
    const job = { id: randomUUID(), status: 'running' as 'running' | 'completed' | 'failed', taskId: task.id, task, target: request.count, generated: 0 };
    this.generationJobs.set(job.id, job);
    void this.generateBatch(request, generated => { job.generated = generated; })
      .then(async ({ concepts }) => Object.assign(job, { status: 'completed', task: await this.monthlyTasksService.findOne(task.id), conceptIds: concepts.map(c => c.id), generated: concepts.length }))
      .catch(error => Object.assign(job, interruptedJob(error)));
    return job;
  }

  private async briefFor(taskId: string, categories: string[] = [], explicit: string[] = [], focus?: string): Promise<Brief> {
      const task = await this.monthlyTasksService.findOne(taskId);
      const [last] = await this.db.execute(sql `select dossier->'brief' as brief from monthly_research_runs where task_id=${taskId} order by created_at desc limit 1`);
      const previous = last?.brief as Brief | undefined;
      const selected = categories.filter(c => c !== '综合');
      const segments = selected.length ? selected : segmentsOf(task.priorityCategories || '');
      return { growthBasis: previous?.growthBasis, segments: segments.length ? segments : previous?.segments || segmentsOf(task.growthProblem || '零食'), focus: focus ?? task.growthProblem ?? '', explicit: [...new Set([...(previous?.explicit || []), ...explicit])] };
  }
  async researchPreview(taskId: string) { return investigate(this.db, await this.briefFor(taskId)); }
  async discover(direction: string) {
      if (typeof direction !== 'string' || !direction.trim())
          throw new BadRequestException('请输入研究范围');
      const d = await investigate(this.db, { segments: segmentsOf(direction), focus: '', explicit: [] });
      const observations = d.facts.filter(f => f.topics.includes('增长依据')).flatMap(f => f.metric.split('、').map(metric => ({ code: f.code, title: f.title, market: f.region || '未披露', channel: f.channel, period: f.period, metric, quote: f.quote })));
      observations.sort((a, b) => [a.market, a.channel, a.period, a.metric].join('|').localeCompare([b.market, b.channel, b.period, b.metric].join('|')));
      return { scanned: d.scanned, segments: [...new Set(d.facts.flatMap(f => f.categories))], observations, gap: '请分别核对市场、渠道、观察期、指标及对照期，再选择跟踪细分。' };
  }
  async trackingDefaults(settings?: {
      segments: string[];
      explicit: string[];
      growthBasis?: string;
      count: number;
  }) {
      if (settings) {
          if (!Array.isArray(settings.segments) || !settings.segments.length || !Array.isArray(settings.explicit) || [...settings.segments, ...settings.explicit].some(x => typeof x !== 'string' || !x.trim()) || !Number.isInteger(settings.count) || settings.count < 1 || settings.count > 30)
              throw new BadRequestException('跟踪设置无效');
          await this.db.execute(sql `insert into monthly_research_settings values ('team',${JSON.stringify(settings)}::jsonb) on conflict(id) do update set settings=excluded.settings`);
      }
      const [r] = await this.db.execute(sql `select settings from monthly_research_settings where id='team'`);
      return r?.settings || { segments: [], explicit: [], count: 10 };
  }
  async researchRuns(taskId: string) {
      await this.monthlyTasksService.findOne(taskId);
      return this.db.execute(sql `select id,status,error,notes,dossier,summaries,candidates,compared,
        (select coalesce(jsonb_agg(c.id order by i.ordinality),'[]') from jsonb_array_elements_text(r.card_ids) with ordinality i(id,ordinality)
         left join concept_cards c on c.id=i.id::uuid and c.deleted_at is null) as card_ids,
        created_at,(request->>'count')::int as requested,generation_progress as progress from monthly_research_runs r where task_id=${taskId} order by created_at desc`);
  }
  async noteRun(id: string, text: string, by: string) {
      if (typeof text !== 'string' || !text.trim())
          throw new BadRequestException('请输入修正内容');
      const rows = await this.db.execute(sql `update monthly_research_runs set notes=notes || ${JSON.stringify([{ text: text.trim(), by, at: new Date().toISOString() }])}::jsonb where id=${id} returning id`);
      if (!rows.length)
          throw new NotFoundException('底稿不存在');
      return { id };
  }
  async researchProgress() {
      return this.db.execute(sql `select t.id,t.target_concept_count as target,count(c.id)::int as generated,count(c.id) filter(where last_decision='纳入本月交付')::int as selected,(select r.status from monthly_research_runs r where r.task_id=t.id order by r.created_at desc limit 1) as run_status,
      (select jsonb_build_object('id',r.id,'status',r.status,'requested',(r.request->>'count')::int,
       'available',jsonb_array_length(r.candidates),'cardIds',(select coalesce(jsonb_agg(c.id order by i.ordinality),'[]')
         from jsonb_array_elements_text(r.card_ids) with ordinality i(id,ordinality)
         join concept_cards c on c.id=i.id::uuid and c.deleted_at is null),'progress',r.generation_progress,'error',r.error)
       from monthly_research_runs r where r.task_id=t.id order by r.created_at desc limit 1) as run
       from monthly_tasks t left join concept_cards c on c.monthly_task_id=t.id and c.deleted_at is null and not c.is_demo left join lateral (select e.event->>'delivery' as last_decision from concept_research_events e where e.concept_id=c.id and e.event ? 'delivery' and e.event->>'runId'=c.generation_quality->'research'->>'runId' order by e.created_at desc,e.id desc limit 1) v on true group by t.id`);
  }
  async recordReview(id: string, body: ReviewEvent, by: string) {
      const card = await this.findOne(id), research = card.generationQuality?.research;
      if (!research)
          throw new BadRequestException('该卡使用历史评审流程');
      if (!body || !Object.hasOwn(claimLabels, body.claim) || typeof body.text !== 'string' || !body.text.trim() || !['证据归因', '验证结果', '评审决定'].includes(body.type))
          throw new BadRequestException('请填写主张和判断依据');
      let edge: ResearchEdge | undefined;
      let source: ResearchFact | undefined;
      if (body.type === '证据归因') {
          edge = body.edge;
          if (!edge || edge.claim !== body.claim || !['支持', '部分支持', '反证'].includes(edge.relation) || !edge.basis?.trim() || !edge.boundary?.trim())
              throw new BadRequestException('证据关系不完整');
          const hit = await investigate(this.db, { segments: [research.candidate.segment], focus: '', explicit: [edge.code] });
          source = hit.facts.find(f => f.code === edge!.code || f.aliases.includes(edge!.code));
          if (!source)
              throw new BadRequestException('未找到来源');
      }
      if (body.type === '评审决定' && (!['纳入本月交付', '待补充', '放弃'].includes(String(body.delivery)) || !['继续验证', '调整', '暂缓'].includes(String(body.action))))
          throw new BadRequestException('请选择交付和验证决定');
      const event = { id: randomUUID(), type: body.type, text: body.text.trim(), claim: body.claim, by, at: new Date().toISOString(), runId: research.runId, edge, source, previousClaim: body.previousClaim && Object.hasOwn(claimLabels, body.previousClaim) ? body.previousClaim : undefined, ...(body.type === '评审决定' ? { delivery: body.delivery, action: body.action } : {}) };
      await this.db.execute(sql `insert into concept_research_events(id,concept_id,event) values(${event.id},${id},${JSON.stringify(event)}::jsonb)`);
      return this.findOne(id);
  }
  async resumeRun(id: string) {
      const [r] = await this.db.execute(sql `select request from monthly_research_runs where id=${id}`);
      if (!r)
          throw new NotFoundException('研究批次不存在');
      return this.generateBatch(r.request as GenerateRequest);
  }
  async confirmCandidates(id: string, count: number) {
      if (!Number.isInteger(count) || count < 1 || count > 30) throw new BadRequestException('请确认可生成的数量');
      const [r] = await this.db.execute(sql `select request,status,accepted_count,jsonb_array_length(candidates) as available from monthly_research_runs where id=${id}`);
      if (!r) throw new NotFoundException('研究批次不存在');
      if (r.available !== count || (r.status !== 'awaiting_confirmation' && r.accepted_count !== count))
          throw new ConflictException('候选数量或批次状态已变化，请刷新');
      return this.generateBatch(r.request as GenerateRequest, undefined, {id, count});
  }
  async replaceOne(id: string) {
      const card = await this.findOne(id);
      return this.generateBatch({ monthlyTaskId: card.monthlyTaskId, count: 1, replaceId: id, requestId: randomUUID() });
  }
  async startTaskIncrease(taskId: string, dto: UpdateTaskGenerationDto) {
      const task = await this.monthlyTasksService.findOne(taskId);
      const target = dto.targetConceptCount ?? 0;
      if (!this.aiService.isConfigured() || dto.expectedTargetConceptCount !== task.targetConceptCount || target <= task.targetConceptCount)
          throw new ConflictException('请检查模型配置和任务目标数量');
      const job = { id: randomUUID(), status: 'running' as 'running' | 'failed' | 'completed', target: target - task.targetConceptCount, generated: 0, taskId, conceptIds: [] as string[], task: undefined as unknown, error: '' };
      this.generationJobs.set(job.id, job);
      void this.generateBatch({ monthlyTaskId: taskId, count: job.target, categories: segmentsOf(dto.priorityCategories || task.priorityCategories), growthProblem: dto.growthProblem, requestId: 'increase-' + task.targetConceptCount + '-' + target,
          taskUpdate: { ...dto, expectedCount: task.targetConceptCount, newCount: target } }, n => { job.generated = n; })
          .then(async (result) => Object.assign(job, { status: 'completed', task: await this.monthlyTasksService.findOne(taskId), conceptIds: result.concepts.map(c => c.id), generated: result.concepts.length }))
          .catch(e => Object.assign(job, interruptedJob(e)));
      return job;
  }
  getTaskGeneration(id: string) { const job = this.generationJobs.get(id); if (!job)
      throw new NotFoundException('请在月度任务的研究底稿查看持久化进度'); return job; }
  async createTaskAndGenerate(dto: CreateMonthlyTaskDto, onProgress?: (u: {
      taskId?: string;
      generated?: number;
  }) => void) {
      const { task, request } = await this.prepareInitialTask(dto);
      onProgress?.({taskId: task.id});
      const result = await this.generateBatch(request, generated => onProgress?.({ generated }));
      return { task: await this.monthlyTasksService.findOne(task.id), conceptIds: result.concepts.map(c => c.id), generatedCount: result.concepts.length };
  }
  private async prepareInitialTask(dto: CreateMonthlyTaskDto) {
      if (!this.aiService.isConfigured())
          throw new BadRequestException('请先配置 AI 服务');
      const explicit = dto.reviewedEvidenceCodes || [];
      const segments = segmentsOf(dto.priorityCategories || dto.growthProblem || '');
      if (!segments.length)
          throw new BadRequestException('请选择跟踪细分');
      if (dto.reviewedEvidenceDigest) {
          const selected = await this.db.select().from(opportunityItems).where(and(isNull(opportunityItems.deletedAt), eq(opportunityItems.isDemo, false), inArray(opportunityItems.stableCode, explicit)));
          const digest = explicit.map(code => selected.find(r => r.stableCode === code)).filter(r => r != null).map(r => ({ id: r.id, stableCode: r.stableCode, title: r.title, coreFacts: r.coreFacts, sourceName: r.sourceName, sourceUrl: r.sourceUrl, publishDate: r.publishDate || '', verificationStatus: r.verificationStatus, categoryTags: r.categoryTags, ingredientTags: r.ingredientTags }));
          if (createHash('sha256').update(JSON.stringify(digest)).digest('hex') !== dto.reviewedEvidenceDigest)
              throw new ConflictException('已确认资料已变化');
      }
      return this.db.transaction(async tx => {
          const digest = createHash('sha256').update(JSON.stringify(dto)).digest('hex');
          let task;
          if (dto.submissionId) {
              await tx.execute(sql `select pg_advisory_xact_lock(hashtextextended(${dto.submissionId},942))`);
              const [submission] = await tx.execute(sql `select task_id,digest from monthly_research_submissions where id=${dto.submissionId}`);
              if (submission) {
                  if (digest !== submission.digest) throw new ConflictException('该提交编号对应的研究简报已变化');
                  task = await this.monthlyTasksService.findOne(String(submission.task_id));
              }
          }
          if (!task) {
              task = await this.monthlyTasksService.create(dto, tx, true);
              if (dto.submissionId) await tx.execute(sql `insert into monthly_research_submissions values(${dto.submissionId},${task.id},${digest})`);
          }
          const request: GenerateRequest = { monthlyTaskId: task.id, count: dto.targetConceptCount, categories: segments, explicit, growthBasis: dto.growthBasis, generationPrompt: dto.generationPrompt?.trim(), requestId: 'initial', taskUpdate: { expectedCount: dto.targetConceptCount, newCount: dto.targetConceptCount, completeTask: true } };
          const dossier: Dossier = { brief: { segments, explicit, focus: task.growthProblem || '', growthBasis: dto.growthBasis }, scanned: 0, duplicates: [], facts: [], missing: [], priorRuns: [], added: [], changed: [] };
          await tx.execute(sql `insert into monthly_research_runs(id,task_id,request_key,request,dossier,status) values(${randomUUID()},${task.id},'initial',${JSON.stringify(request)}::jsonb,${JSON.stringify(dossier)}::jsonb,'queued') on conflict(task_id,request_key) do nothing`);
          return { task, request };
      });
  }

  private readonly benchmarkSlots = new WorkSlots(6);
  private readonly benchmarkPending = new Set<string>();
  private readonly benchmarkQueue: string[] = [];
  private benchmarkActive = 0;
  private readonly benchmarkFailures = new Map<string, string>();
  private benchmarkBatchIds: string[] = [];
  private restoringBenchmarkQueue = false;
  private readonly benchmarkQueueFile = join(process.cwd(), 'runtime', 'benchmark-research', 'queue.json');
  async onModuleInit(): Promise<void> {
    for(const ddl of readFileSync(join(process.cwd(),'database','monthly-research.sql'),'utf8').split(';').map(x=>x.trim()).filter(Boolean))await this.db.execute(sql.raw(ddl));
    try {
      if (!existsSync(this.benchmarkQueueFile)) return;
      const ids: unknown = JSON.parse(readFileSync(this.benchmarkQueueFile, 'utf8'));
      if (!Array.isArray(ids)) return;
      this.benchmarkBatchIds = ids.filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id));
      this.restoringBenchmarkQueue = true;
      for (const id of this.benchmarkBatchIds) this.enqueueBenchmarkResearch(id);
      this.restoringBenchmarkQueue = false; this.persistBenchmarkQueue();
    } catch (e) { this.logger.warn('无法恢复竞品匹配队列：' + (e instanceof Error ? e.message : String(e))); }
  }
  private persistBenchmarkQueue(): void {
    if (this.restoringBenchmarkQueue) return;
    try { mkdirSync(join(process.cwd(), 'runtime', 'benchmark-research'), { recursive: true }); const temp = this.benchmarkQueueFile + '.tmp'; writeFileSync(temp, JSON.stringify([...this.benchmarkPending]), { mode: 0o600 }); renameSync(temp, this.benchmarkQueueFile); }
    catch (e) { this.logger.warn('无法保存竞品匹配队列：' + (e instanceof Error ? e.message : String(e))); }
  }
  private missingBenchmark(value: unknown): boolean {
    return typeof value !== 'string' || !value.trim() || /^(待补充|暂无|未披露|未知|未提供|待核实|未找到)/.test(value.trim());
  }
  private needsAvailability(status: string | undefined, source: string | undefined) {
    return !source || availabilitySummary(status).includes('待确认');
  }
  enqueueBenchmarkResearch(id: string): void {
    if (this.benchmarkPending.has(id)) return;
    this.benchmarkFailures.delete(id);
    this.benchmarkPending.add(id); this.benchmarkQueue.push(id); this.persistBenchmarkQueue(); this.drainBenchmarkQueue();
  }
  private drainBenchmarkQueue(): void {
    while (this.benchmarkActive < 3 && this.benchmarkQueue.length) {
      const id = this.benchmarkQueue.shift()!; this.benchmarkActive++;
      void this.researchAndSaveBenchmarks(id).catch(error => { const message = error instanceof Error ? error.message : '联网匹配失败'; this.benchmarkFailures.set(id, message); this.logger.warn(`概念竞品匹配失败 ${id}: ${message}`); }).finally(() => { this.benchmarkActive--; this.benchmarkPending.delete(id); this.persistBenchmarkQueue(); this.drainBenchmarkQueue(); });
    }
  }
  async benchmarkStatus(id: string) {
    if (this.benchmarkPending.has(id)) return { status: 'running', error: null };
    const transient = this.benchmarkFailures.get(id);
    if (transient) return { status: 'failed', error: transient };
    const [row] = await this.db.select({ quality: conceptCards.generationQuality }).from(conceptCards)
      .where(and(eq(conceptCards.id, id), isNull(conceptCards.deletedAt)));
    const saved = (row?.quality as { benchmarkResearch?: BenchmarkResearchSummary } | null)?.benchmarkResearch;
    return saved?.issue ? { status: 'failed', error: saved.issue } : { status: 'idle', error: null };
  }
  async queueExistingBenchmarks() {
    const rows = await this.db.select().from(conceptCards).where(and(isNull(conceptCards.deletedAt), eq(conceptCards.isDemo, false)));
    this.benchmarkBatchIds = rows.filter(row => {
      const a = (row.dimAlternativesAndSwitch || {}) as Record<string, any>;
      return this.missingBenchmark(a.domesticCompetitors) || this.missingBenchmark(a.globalBenchmark?.brandAndProduct)
        || this.needsAvailability(a.domesticLaunchStatus, a.domesticStatusSourceUrl)
        || this.needsAvailability(a.globalBenchmark?.launchStatus, a.globalBenchmark?.statusSourceUrl)
        || !a.domesticIntroUrl || !a.globalBenchmark?.introUrl
        || !completeComparison(a.domesticComparison) || !completeComparison(a.globalBenchmark?.comparison)
        || !hasSalesEvidence(a.domesticSalesInfo, a.domesticSalesSourceUrl)
        || !hasSalesEvidence(a.globalBenchmark?.salesInfo, a.globalBenchmark?.salesSourceUrl);
    }).map(row => row.id);
    for (const id of this.benchmarkBatchIds) this.enqueueBenchmarkResearch(id);
    return { queued: this.benchmarkBatchIds.length };
  }
  benchmarkBackfillStatus() { const ids = this.benchmarkBatchIds; return { total: ids.length, pending: ids.filter(id => this.benchmarkPending.has(id)).length, failed: ids.filter(id => this.benchmarkFailures.has(id)).length, failures: ids.filter(id => this.benchmarkFailures.has(id)).map(id => ({ id, error: this.benchmarkFailures.get(id) })) }; }
  private async lookupBenchmarks(
    concept: Parameters<typeof researchBenchmarks>[0],
    old: Record<string, any> | null,
    signal?: AbortSignal,
  ) {
    const alt = { ...(old || {}) };
    const needsDomestic = this.missingBenchmark(alt.domesticCompetitors), needsGlobal = this.missingBenchmark(alt.globalBenchmark?.brandAndProduct);
    const needsDomesticInfo = needsDomestic || !completeComparison(alt.domesticComparison) || this.needsAvailability(alt.domesticLaunchStatus, alt.domesticStatusSourceUrl) || !alt.domesticIntroUrl;
    const previousGlobal = alt.globalBenchmark || {};
    const needsGlobalInfo = needsGlobal || !completeComparison(previousGlobal.comparison) || this.needsAvailability(previousGlobal.launchStatus, previousGlobal.statusSourceUrl) || !previousGlobal.introUrl;
    let productFailure: unknown;
    const refreshComplete = !needsDomesticInfo && !needsGlobalInfo && hasSalesEvidence(alt.domesticSalesInfo, alt.domesticSalesSourceUrl) && hasSalesEvidence(previousGlobal.salesInfo, previousGlobal.salesSourceUrl);
    const targets = {
      ...(needsDomesticInfo || refreshComplete ? { domestic: { product: needsDomestic ? '' : alt.domesticCompetitors, source: alt.domesticCompetitorSourceUrl || '' } } : {}),
      ...(needsGlobalInfo || refreshComplete ? { global: { product: needsGlobal ? '' : previousGlobal.brandAndProduct, source: previousGlobal.sourceUrl || '' } } : {}),
    };
    const result = await researchBenchmarks(concept, targets, signal).catch(error => {
      productFailure = error;
      return { domestic: null, global: null, failedMarkets: undefined };
    });
    if (result.domestic) {
      alt.domesticCompetitors = result.domestic.product;
      alt.domesticComparison = { ...(old?.domesticCompetitors === result.domestic.product ? old.domesticComparison : {}), ...result.domestic.comparison };
      alt.domesticBrandBasis = result.domestic.brandBasis;
      alt.domesticCompetitorSimilarity = result.domestic.similarity;
      alt.domesticCompetitorDifference = result.domestic.difference;
      alt.domesticCompetitorSourceUrl = result.domestic.sourceUrl;
      if (needsDomestic || improvesAvailability(alt.domesticLaunchStatus, result.domestic.launchStatus, result.domestic.statusSourceUrl)) {
        alt.domesticLaunchStatus = result.domestic.launchStatus;
        alt.domesticStatusSourceUrl = result.domestic.statusSourceUrl;
      }
      alt.domesticIntroUrl = result.domestic.introUrl || alt.domesticIntroUrl;
      if (!alt.domesticSalesSourceUrl || old?.domesticCompetitors !== result.domestic.product) {
        alt.domesticSalesInfo = result.domestic.salesInfo;
        alt.domesticSalesSourceUrl = result.domestic.salesSourceUrl;
      }
    }
    if (result.global) alt.globalBenchmark = { ...(old?.globalBenchmark?.brandAndProduct === result.global.product ? old.globalBenchmark : {}), comparison: { ...(old?.globalBenchmark?.brandAndProduct === result.global.product ? old.globalBenchmark.comparison : {}), ...result.global.comparison }, brandBasis: result.global.brandBasis, brandAndProduct: result.global.product,
      mostSimilarPoint: result.global.similarity, whatToLearn: result.global.similarity, difference: result.global.difference, sourceUrl: result.global.sourceUrl,
      ...(needsGlobal || improvesAvailability(previousGlobal.launchStatus, result.global.launchStatus, result.global.statusSourceUrl) ? { launchStatus: result.global.launchStatus, statusSourceUrl: result.global.statusSourceUrl } : {}),
      introUrl: result.global.introUrl || previousGlobal.introUrl,
      salesInfo: old?.globalBenchmark?.salesSourceUrl && old?.globalBenchmark?.brandAndProduct === result.global.product ? old.globalBenchmark.salesInfo : result.global.salesInfo,
      salesSourceUrl: old?.globalBenchmark?.salesSourceUrl && old?.globalBenchmark?.brandAndProduct === result.global.product ? old.globalBenchmark.salesSourceUrl : result.global.salesSourceUrl };
    const lookUp = (product: string, source: string, info: string, url: string) =>
      this.missingBenchmark(product) || hasSalesEvidence(info, url) ? Promise.resolve(null) : researchBenchmarkSales(product, source, signal);
    const global = alt.globalBenchmark || {};
    const [domesticSales, globalSales] = await Promise.allSettled([
      lookUp(alt.domesticCompetitors, alt.domesticCompetitorSourceUrl, alt.domesticSalesInfo, alt.domesticSalesSourceUrl),
      lookUp(global.brandAndProduct, global.sourceUrl, global.salesInfo, global.salesSourceUrl),
    ]);
    if (domesticSales.status === 'fulfilled' && domesticSales.value) {
      alt.domesticSalesInfo = domesticSales.value.salesInfo;
      alt.domesticSalesSourceUrl = domesticSales.value.salesSourceUrl;
    }
    if (globalSales.status === 'fulfilled' && globalSales.value) alt.globalBenchmark = { ...global, ...globalSales.value };
    const salesFailed = domesticSales.status === 'rejected' || globalSales.status === 'rejected';
    const missing = [
      this.missingBenchmark(alt.domesticCompetitors) ? '国内竞品' : '',
      this.missingBenchmark(alt.globalBenchmark?.brandAndProduct) ? '全球标杆' : '',
    ].filter(Boolean);
    const issues: string[] = [];
    if (productFailure || result.failedMarkets?.length) {
      const sides = result.failedMarkets?.map(market => market === 'domestic' ? '国内竞品' : '全球标杆');
      issues.push((sides?.join('、') || '竞品和标杆') + (signal?.aborted ? '检索超时' : '检索服务暂不可用'));
    }
    if (missing.length) issues.push(missing.join('、') + '暂无可核实的具体产品');
    if (salesFailed) issues.push(signal?.aborted ? '部分销量资料未在本次检索时间内核实' : '部分销量资料检索失败');
    const summary: BenchmarkResearchSummary = { checkedAt: new Date().toISOString(), issue: issues.length ? issues.join('。') + '。可重新检索缺失资料。' : null };
    return { alternatives: alt, summary };
  }

  async researchAndSaveBenchmarks(id: string): Promise<ConceptCard> {
    const [row] = await this.db.select().from(conceptCards).where(and(eq(conceptCards.id, id), isNull(conceptCards.deletedAt)));
    if (!row) throw new NotFoundException('概念卡不存在');
    const old = row.dimAlternativesAndSwitch as Record<string, any> | null;
    const { alternatives, summary } = await this.benchmarkSlots.run(() => this.lookupBenchmarks(this.mapConceptRow(row), old));
    const [updated] = await this.db.update(conceptCards).set({
      dimAlternativesAndSwitch: alternatives,
      generationQuality: sql`coalesce(${conceptCards.generationQuality}, '{}'::jsonb) || ${JSON.stringify({ benchmarkResearch: summary })}::jsonb`,
      updatedAt: new Date(),
    }).where(and(eq(conceptCards.id, id), isNull(conceptCards.deletedAt), eq(conceptCards.name, row.name), eq(conceptCards.oneLiner, row.oneLiner),
        eq(conceptCards.category, row.category), eq(conceptCards.productBase, row.productBase), eq(conceptCards.targetAudience, row.targetAudience),
        sql`${conceptCards.dimProductSolution} IS NOT DISTINCT FROM ${row.dimProductSolution === null ? sql`NULL` : sql`${JSON.stringify(row.dimProductSolution)}::jsonb`}`,
        sql`${conceptCards.dimAlternativesAndSwitch} IS NOT DISTINCT FROM ${old === null ? sql`NULL` : sql`${JSON.stringify(old)}::jsonb`}`)).returning();
    if (!updated) throw new ConflictException('概念内容已变化，未覆盖现有信息，请重新匹配');
    if (summary.issue) throw new Error(summary.issue);
    return this.mapConceptRow(updated);
  }

  private async checkpointDraftBenchmarks(runId: string, draft: Partial<CreateConceptDto>, candidateId: string) {
    const generationQuality = draft.generationQuality as { research: CardResearch; benchmarkResearch?: BenchmarkResearchSummary };
    if (generationQuality.benchmarkResearch) return;
    const { alternatives, summary } = await this.benchmarkSlots.run(() =>
      this.lookupBenchmarks({
        name: draft.name || '',
        oneLiner: draft.oneLiner,
        category: draft.category,
        productBase: draft.productBase,
        dimProductSolution: draft.dimProductSolution,
        scenarioAndTask: draft.scenarioAndTask,
        generationQuality,
      }, (draft.dimAlternativesAndSwitch as Record<string, unknown> | undefined) ?? null, AbortSignal.timeout(65000)));
    const updated = { ...draft, dimAlternativesAndSwitch: alternatives, generationQuality: { ...generationQuality, benchmarkResearch: summary } };
    await this.db.execute(sql`update monthly_research_runs set
        drafts=(select jsonb_agg(case when item #>> '{generationQuality,research,candidate,id}'=${candidateId}
                              then ${JSON.stringify(updated)}::jsonb else item end order by ord)
                from jsonb_array_elements(drafts) with ordinality as d(item, ord)),
        generation_progress=case when generation_progress->>'stage'='benchmarking'
          then jsonb_set(generation_progress, '{completed}', to_jsonb(
            (select count(*) from jsonb_array_elements(drafts) as d(item) where item #> '{generationQuality,benchmarkResearch}' is not null)+1))
          else generation_progress end
        where id=${runId}`);
    Object.assign(draft, updated);
  }

  private mapConceptRow(row: typeof conceptCards.$inferSelect): ConceptCard {
    return {
      id: row.id,
      monthlyTaskId: row.monthlyTaskId,
      name: row.name,
      oneLiner: row.oneLiner,
      targetAudience: row.targetAudience,
      scenarioAndTask: row.scenarioAndTask,
      demandEvidence: row.demandEvidence,
      alternativesAndSwitch: row.alternativesAndSwitch,
      productBase: row.productBase,
      flavorTexturePortion: row.flavorTexturePortion,
      channelAndPrice: row.channelAndPrice,
      weilongFit: row.weilongFit,
      differentiation: row.differentiation,
      redLinesAndUncertainty: row.redLinesAndUncertainty,
      sourcesAndCheckDate: row.sourcesAndCheckDate,
      category: row.category,
      isPlatformConcept: row.isPlatformConcept,
      combinationLogic: row.combinationLogic ?? '',
      logicGraph: (
        row.logicGraph && Array.isArray((row.logicGraph as { signalNodes?: unknown[] }).signalNodes)
          ? (row.logicGraph as LogicGraph)
          : null
      ),
      platformMergedItems:
        (row.platformMergedItems as PlatformMergedItem[] | null) ?? [],
      platformMergeBasis: row.platformMergeBasis ?? '',
      attractivenessScore: (row.attractivenessScore as AttractivenessScore | null) ?? null,
      evidenceStatus: (row.evidenceStatus as EvidenceStatus | null) ?? null,
      dimCategoryTags: (row.dimCategoryTags as ConceptCard['dimCategoryTags'] ?? null),
      dimProductSolution: (row.dimProductSolution as ConceptCard['dimProductSolution'] ?? null),
      dimEvidenceItems: (row.dimEvidenceItems as ConceptCard['dimEvidenceItems'] ?? []),
      recommendationSourceCount: countEvidenceLinks(row.dimEvidenceItems),
      dimKeyHypothesis: (row.dimKeyHypothesis as ConceptCard['dimKeyHypothesis'] ?? null),
      dimAlternativesAndSwitch: (row.dimAlternativesAndSwitch as ConceptCard['dimAlternativesAndSwitch'] ?? null),
      dimConsumerInsights: (row.dimConsumerInsights as ConceptCard['dimConsumerInsights'] ?? []),
      dimHealthTarget: (row.dimHealthTarget as ConceptCard['dimHealthTarget'] ?? null),
      dimRegulatoryCheck: (row.dimRegulatoryCheck as ConceptCard['dimRegulatoryCheck'] ?? null),
      dimInitialScreening: (row.dimInitialScreening as ConceptCard['dimInitialScreening'] ?? null),
      generationQuality: (row.generationQuality as ConceptCard['generationQuality'] ?? null),
      screeningResult: row.screeningResult as ConceptCard['screeningResult'],
      screeningReason: row.screeningReason,
      screeningQuestions: row.screeningQuestions,
      screenedBy: row.screenedBy ?? null,
      screenedAt: row.screenedAt ? row.screenedAt.toISOString() : null,
      referencedItems:
        (row.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
      evidenceReviewedAt: row.evidenceReviewedAt
        ? row.evidenceReviewedAt.toISOString()
        : null,
      screeningSnapshot: (row.screeningSnapshot as ScreeningSnapshot | null) ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      isDemo: row.isDemo,
      archivedAt: this.extractArchivedAt(row.generationQuality),
      archivedBy: this.extractArchivedBy(row.generationQuality),
    };
  }

  private extractArchivedAt(gq: unknown): string | null {
    if (!gq || typeof gq !== 'object') return null;
    const obj = gq as Record<string, unknown>;
    const archived = obj._archived;
    if (!archived || typeof archived !== 'object') return null;
    const at = (archived as Record<string, unknown>).at;
    return typeof at === 'string' && at ? at : null;
  }

  private extractArchivedBy(gq: unknown): string | null {
    if (!gq || typeof gq !== 'object') return null;
    const obj = gq as Record<string, unknown>;
    const archived = obj._archived;
    if (!archived || typeof archived !== 'object') return null;
    const by = (archived as Record<string, unknown>).by;
    return typeof by === 'string' && by ? by : null;
  }

  private buildScreeningSnapshot(
    row: typeof conceptCards.$inferSelect,
    screeningResult: string,
    screeningReason: string,
    screeningQuestions: string,
    screenedBy: string,
    screenedAt: Date,
  ): ScreeningSnapshot {
    return {
      concept: {
        name: row.name,
        oneLiner: row.oneLiner,
        dimCategoryTags: (row.dimCategoryTags as ConceptCard['dimCategoryTags'] ?? null),
        dimProductSolution: (row.dimProductSolution as ConceptCard['dimProductSolution'] ?? null),
        dimEvidenceItems: (row.dimEvidenceItems as ConceptCard['dimEvidenceItems'] ?? []),
        dimKeyHypothesis: (row.dimKeyHypothesis as ConceptCard['dimKeyHypothesis'] ?? null),
        combinationLogic: row.combinationLogic ?? '',
        referencedItems:
          (row.referencedItems as ReferencedOpportunityItem[] | null) ?? [],
        attractivenessScore: (row.attractivenessScore as AttractivenessScore | null) ?? null,
        evidenceStatus: (row.evidenceStatus as EvidenceStatus | null) ?? null,
      },
      screeningResult,
      screeningReason,
      screeningQuestions,
      screenedBy,
      screenedAt: screenedAt.toISOString(),
    };
  }

  private async enrichWithLogicGraph(concept: ConceptCard, db = this.db): Promise<ConceptCard> {
    if(concept.generationQuality?.research)return concept;
    const refs = Array.isArray(concept.referencedItems) ? concept.referencedItems.filter(Boolean) : [];
    const evidence = Array.isArray(concept.dimEvidenceItems) ? concept.dimEvidenceItems.filter(Boolean) : [];
    const graph = concept.logicGraph;
    const signals = Array.isArray(graph?.signalNodes) ? graph.signalNodes.filter(Boolean) : [];
    type Link = { itemId?: string | null; itemCode?: string; code?: string };
    const keys = (link: Link) => [link.itemId, link.code, link.itemCode].filter((key): key is string => typeof key === 'string' && !!key);
    const keysNeeded = [...new Set([...refs, ...evidence, ...signals].flatMap(keys))];
    const ids = keysNeeded.filter(key => /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(key));
    const codes = keysNeeded.filter(key => /^OPP-/i.test(key));
    const records = ids.length || codes.length ? await db.select({
      id: opportunityItems.id, code: opportunityItems.stableCode, title: opportunityItems.title,
      coreFacts: opportunityItems.coreFacts, sourceUrl: opportunityItems.sourceUrl,
      status: opportunityItems.verificationStatus, controlledTagging: opportunityItems.controlledTagging,
    }).from(opportunityItems).where(and(isNull(opportunityItems.deletedAt), or(
      ids.length ? inArray(opportunityItems.id, ids) : undefined,
      codes.length ? inArray(opportunityItems.stableCode, codes) : undefined,
    ))) : [];
    type Source = typeof records[number] & { linkId?: string };
    const byKey = new Map<string, Source>();
    for (const record of records) {
      const row = { ...record, linkId: record.id };
      byKey.set(row.id, row);
      if (row.code) byKey.set(row.code, row);
    }
    // Older cards use card-local TREND/EYE codes. Keep their recorded evidence, without inventing a library ID.
    for (const ev of evidence) {
      if (!ev.code || !ev.title || keys(ev).some(k => byKey.has(k))) continue;
      const snapshot: Source = { id: ev.code, code: ev.code, title: ev.title, sourceUrl: ev.sourceUrl || '',
        coreFacts: ev.excerpt || ev.supportsClaim || '', status: 'reported', controlledTagging: null };
      byKey.set(ev.code, snapshot);
    }
    const resolve = (link: Link) => keys(link).map(key => byKey.get(key)).find(Boolean);
    const allowed = (link: Link & {supportsClaim?: string; supportsJudgment?: string; summary?: string}) => {
      const row = resolve(link);
      return !!row && allowsPolicyEvidence({ ...row, supportsClaim: link.supportsClaim, supportsJudgment: link.supportsJudgment, summary: link.summary });
    };
    const filteredEvidence = evidence.filter(allowed).map(ev => {
      const row = resolve(ev)!;
      return { ...ev, itemId: row.linkId ?? null, code: row.code || ev.code, title: row.title, sourceUrl: row.sourceUrl || ev.sourceUrl };
    });
    const filteredRefs = refs.filter(allowed).map(ref => ({ ...ref, itemId: resolve(ref)!.linkId || resolve(ref)!.id }));
    const authoritative = [...filteredEvidence, ...filteredRefs];
    const inputs = authoritative.length || evidence.length || refs.length ? authoritative : signals.filter(allowed);
    const sourceIds = [...new Set(inputs.map(link => resolve(link)!.id))];
    const nodeStatus = (status: string): LogicGraphSignalNode['verifyStatus'] =>
      status === 'verified' || status === 'reported' ? status : 'unverified';
    const previousNodes = signals.map(node => resolve(node));
    const compatible = graph && graph.hypothesisNode?.id && Array.isArray(graph.judgmentNodes) && graph.judgmentNodes.length &&
      Array.isArray(graph.edges) && graph.edges.every(edge =>
        (signals.some(s => s.id === edge.from) && graph.judgmentNodes.some(j => j.id === edge.to)) ||
        (graph.judgmentNodes.some(j => j.id === edge.from) && edge.to === graph.hypothesisNode.id)) && sourceIds.length > 0 && sourceIds.length === signals.length &&
      sourceIds.every(id => previousNodes.some(row => row?.id === id)) && signals.every(allowed) &&
      graph.judgmentNodes.every(j => j?.label && allowsPolicyEvidence({title: j.label}) &&
        graph.edges.some(e => e.to === j.id && signals.some(s => s.id === e.from)) &&
        graph.edges.some(e => e.from === j.id && e.to === graph.hypothesisNode.id)) &&
      signals.every(s => graph.edges.some(e => e.from === s.id && graph.judgmentNodes.some(j => j.id === e.to)));
    let logicGraph: LogicGraph | null = null;
    if (compatible) {
      const nodes = signals.map((s, i) => {
        const row = previousNodes[i]!;
        return { ...s, itemId: row.linkId, code: row.code || s.code, title: row.title, verifyStatus: nodeStatus(row.status) };
      });
      logicGraph = expandGenericJudgments({ ...graph, signalNodes: nodes,
        hypothesisNode: { ...graph.hypothesisNode, label: concept.name },
        edges: graph.edges.map(edge => {
          const source = nodes.find(n => n.id === edge.from);
          return source ? { ...edge, isDashed: source.verifyStatus !== 'verified' } : edge;
        }) }, filteredEvidence, filteredRefs);
    } else if (sourceIds.length) {
      const signalNodes: LogicGraphSignalNode[] = [];
      const judgmentNodes: LogicGraphJudgmentNode[] = [];
      const edges: LogicGraphEdge[] = [];
      for (const id of sourceIds) {
        const row = byKey.get(id)!;
        const signalId = 's' + (signalNodes.length + 1);
        const status = nodeStatus(row.status);
        signalNodes.push({ id: signalId, itemId: row.linkId, code: row.code || '', title: row.title, verifyStatus: status, summary: row.coreFacts?.slice(0, 160) });
        // Existing references carry the original classification input. Evidence-only cards use their saved support text.
        const reference = filteredRefs.find(ref => ref.itemId === id && ref.supportsJudgment?.trim());
        const evidenceItem = filteredEvidence.find(ev => resolve(ev)?.id === id && ev.supportsClaim?.trim());
        const support = reference?.supportsJudgment || evidenceItem?.supportsClaim || '';
        const rule = JUDGMENT_RULES.find(entry => entry.keywords.some(keyword => support.includes(keyword)));
        edges.push({ from: signalId, to: rule?.id || 'j_combined', label: support.slice(0, 10) || undefined, isDashed: status !== 'verified' });
      }
      for (const rule of [...JUDGMENT_RULES, { id: 'j_combined', label: '综合判断支撑' }]) {
        if (edges.some(edge => edge.to === rule.id)) judgmentNodes.push({ id: rule.id, label: rule.label });
      }
      for (const judgment of judgmentNodes) edges.push({ from: judgment.id, to: 'h1' });
      logicGraph = expandGenericJudgments({ signalNodes, judgmentNodes, edges, hypothesisNode: { id: 'h1', label: concept.name } }, filteredEvidence, filteredRefs);
    }
    return { ...concept, logicGraph, dimEvidenceItems: filteredEvidence, referencedItems: filteredRefs,
      recommendationSourceCount: countEvidenceLinks(filteredEvidence),
      combinationLogic: allowsPolicyEvidence({ title: concept.combinationLogic }) ? concept.combinationLogic : '',
      demandEvidence: allowsPolicyEvidence({ title: concept.demandEvidence }) ? concept.demandEvidence : '' };
  }

  private async saveDerivedGraph(row: typeof conceptCards.$inferSelect, db: PostgresJsDatabase): Promise<ConceptCard> {
    const mapped=this.mapConceptRow(row);
    if(mapped.generationQuality?.research)return mapped;
    const card = await this.enrichWithLogicGraph(mapped, db);
    const stored = JSON.parse(JSON.stringify(card.logicGraph ?? {}));
    if (!isDeepStrictEqual(row.logicGraph ?? {}, stored)) {
      await db.update(conceptCards).set({ logicGraph: stored }).where(eq(conceptCards.id, row.id));
    }
    return card;
  }

  private mapDecisionRow(row: typeof decisionRecords.$inferSelect): DecisionRecord {
    return {
      id: row.id,
      conceptId: row.conceptId ?? null,
      deepResearchId: row.deepResearchId ?? null,
      stage: row.stage as DecisionRecord['stage'],
      decision: row.decision,
      reason: row.reason,
      nextSteps: row.nextSteps,
      reEvaluateCondition: row.reEvaluateCondition,
      decisionMaker: row.decisionMaker ?? null,
      changeSummary: row.changeSummary ?? null,
      snapshotBefore: row.snapshotBefore,
      snapshotAfter: row.snapshotAfter,
      decisionStatus: row.decisionStatus as DecisionRecord['decisionStatus'],
      approver: row.approver ?? null,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      approvalReason: row.approvalReason ?? null,
      followUpTasks: row.followUpTasks ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listCategories(): Promise<string[]> {
    const rows = await this.db.selectDistinct({ category: conceptCards.category }).from(conceptCards)
      .where(and(isNull(conceptCards.deletedAt), eq(conceptCards.isDemo, false))).orderBy(asc(conceptCards.category));
    return rows.map(row => row.category).filter(Boolean);
  }

  private conceptListWhere(query: ConceptListQueryDto) {
    const conditions: SQL[] = [];
    if (query.monthlyTaskId) conditions.push(eq(conceptCards.monthlyTaskId, query.monthlyTaskId));
    if (query.screeningResult === 'pending') conditions.push(sql`(${conceptCards.screeningResult} IS NULL OR ${conceptCards.screeningResult} = 'pending')`);
    else if (query.screeningResult) conditions.push(eq(conceptCards.screeningResult, query.screeningResult));
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(or(ilike(conceptCards.name, term), ilike(conceptCards.oneLiner, term))!);
    }
    if (query.category) conditions.push(eq(conceptCards.category, query.category));
    if (!query.includeDemo) conditions.push(eq(conceptCards.isDemo, false));
    conditions.push(isNull(conceptCards.deletedAt));
    if (!query.includeArchived) {
      conditions.push(
        sql`${conceptCards.generationQuality}->'_archived'->>'at' IS NULL`,
      );
    }

    if (query.audienceKeyword) {
      const kw: string = `%${query.audienceKeyword}%`;
      conditions.push(ilike(conceptCards.targetAudience, kw));
    }
    if (query.regionTags && query.regionTags.length > 0) {
      // conceptCards 没有 regionTags，这里忽略；如需按 region 过滤需扩展 schema
    }
    if (query.audienceTags && query.audienceTags.length > 0) {
      // conceptCards 没有 audienceTags 数组，忽略
    }
    if (query.categoryTags && query.categoryTags.length > 0) {
      conditions.push(
        sql`${conceptCards.dimCategoryTags}->>'mainCategory' = ANY(ARRAY[${sql.join(query.categoryTags.map(t => sql`${t}`), sql`, `)}]::text[])`,
      );
    }

    if (query.timeWindow && query.timeWindow !== 'all') {
      const days: number = query.timeWindow === '7d' ? 7 : query.timeWindow === '30d' ? 30 : 90;
      const cutoff: Date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const sortField = query.sortBy === 'updatedAt' ? conceptCards.updatedAt : conceptCards.createdAt;
      conditions.push(sql`${sortField} >= ${cutoff.toISOString()}`);
    }

    return and(...conditions);
  }

  private conceptListOrder(query: ConceptListQueryDto) {
    const sortDirection = query.sortOrder === 'asc' ? asc : desc;
    const sortColumn = query.sortBy === 'name'
      ? (conceptCards.name as unknown as typeof conceptCards.createdAt)
      : query.sortBy === 'updatedAt'
        ? conceptCards.updatedAt
        : conceptCards.createdAt;

    const evidenceLinkCount = sql`(SELECT count(DISTINCT btrim(e.value->>'sourceUrl')) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${conceptCards.dimEvidenceItems}) = 'array' THEN ${conceptCards.dimEvidenceItems} ELSE '[]'::jsonb END) AS e(value) WHERE btrim(e.value->>'sourceUrl') ~* '^https?://[^/[:space:]?#]+')`;
    const recommendation = sql`CASE WHEN ${evidenceLinkCount} >= 5 THEN 4 WHEN ${evidenceLinkCount} >= 3 THEN 3 WHEN ${evidenceLinkCount} = 2 THEN 2 WHEN ${evidenceLinkCount} = 1 THEN 1 ELSE 0 END`;
    const primary = query.sortBy === 'recommendation' || query.sortBy === 'attractiveness' ? sortDirection(recommendation) : sortDirection(sortColumn);
    return [primary, desc(conceptCards.createdAt), asc(conceptCards.id)];
  }

  async matchingConceptIds(query: ConceptListQueryDto, excluded: string[] = []) {
    const excludedSet = new Set(excluded);
    const rows = await this.db.select({ id: conceptCards.id }).from(conceptCards)
      .where(this.conceptListWhere(query)).orderBy(...this.conceptListOrder(query));
    return rows.map(row => row.id).filter(id => !excludedSet.has(id));
  }

  async findAll(query: ConceptListQueryDto): Promise<ConceptCardListResponse & { page: number; pageSize: number }> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;

    const whereClause = this.conceptListWhere(query);
    const rows = await this.db.select().from(conceptCards).where(whereClause)
      .orderBy(...this.conceptListOrder(query)).limit(pageSize).offset((page - 1) * pageSize);

    const items: ConceptCard[] = rows.map((row: typeof conceptCards.$inferSelect) => this.mapConceptRow(row));

    const enriched = await Promise.all(
      items.map((c: ConceptCard) => this.enrichWithLogicGraph(c)),
    );

    const totalResult: { count: number }[] = whereClause
      ? await this.db.select({ count: count() }).from(conceptCards).where(whereClause)
      : await this.db.select({ count: count() }).from(conceptCards);
    const total: number = totalResult[0]?.count ?? 0;

    return { items: enriched, total, page, pageSize };
  }

  async findOne(id: string): Promise<ConceptCard> {
    const rows: typeof conceptCards.$inferSelect[] = await this.db
      .select()
      .from(conceptCards)
      .where(and(eq(conceptCards.id, id), isNull(conceptCards.deletedAt)));

    if (rows.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    const concept = this.mapConceptRow(rows[0]);
    if(concept.generationQuality?.research){
      const research=concept.generationQuality.research;
      const rows=await this.db.execute(sql`select event from concept_research_events where concept_id=${id} order by created_at,id`);
      research.events=rows.map(r=>r.event as ReviewEvent);
      for(const e of research.events){
        const source=(e as ReviewEvent & {source?:ResearchFact}).source;
        if(source&&!research.facts.some(f=>f.code===source.code))research.facts.push(source);
        if(e.delivery&&(e as ReviewEvent & {runId?:string}).runId===research.runId){research.delivery=e.delivery;research.action=e.action}
      }return concept;
    }
    return this.enrichWithLogicGraph(concept);
  }

  async findByIds(ids: string[]): Promise<ConceptCard[]> {
    if (ids.length === 0) return [];
    const rows: typeof conceptCards.$inferSelect[] = await this.db
      .select()
      .from(conceptCards)
      .where(and(inArray(conceptCards.id, ids), isNull(conceptCards.deletedAt)));
    const byId=new Map(rows.map(row=>[row.id,this.mapConceptRow(row)]));
    return Promise.all(ids.flatMap(id=>{const c=byId.get(id);return c?[c.generationQuality?.research?this.findOne(id):this.enrichWithLogicGraph(c)]:[]}));
  }

  async create(dto: CreateConceptDto, transaction?: PostgresJsDatabase): Promise<ConceptCard> {
    const write = async (tx: PostgresJsDatabase) => {
      const inserted = await tx.insert(conceptCards)
      .values({
        monthlyTaskId: dto.monthlyTaskId,
        name: dto.name,
        oneLiner: dto.oneLiner,
        targetAudience: dto.targetAudience,
        scenarioAndTask: dto.scenarioAndTask,
        demandEvidence: dto.demandEvidence,
        alternativesAndSwitch: dto.alternativesAndSwitch,
        productBase: dto.productBase,
        flavorTexturePortion: dto.flavorTexturePortion,
        channelAndPrice: dto.channelAndPrice,
        weilongFit: dto.weilongFit ?? '',
        differentiation: dto.differentiation,
        redLinesAndUncertainty: dto.redLinesAndUncertainty,
        sourcesAndCheckDate: dto.sourcesAndCheckDate,
        category: dto.category,
        isPlatformConcept: dto.isPlatformConcept ?? false,
        combinationLogic: dto.combinationLogic ?? '',
        platformMergedItems: dto.platformMergedItems ?? [],
        platformMergeBasis: dto.platformMergeBasis ?? '',
        attractivenessScore: dto.attractivenessScore ?? {},
        evidenceStatus: dto.evidenceStatus ?? {},
        logicGraph: dto.logicGraph ?? {},
        referencedItems: dto.referencedItems ?? [],
        dimCategoryTags: dto.dimCategoryTags ?? {},
        dimProductSolution: dto.dimProductSolution ?? {},
        dimEvidenceItems: dto.dimEvidenceItems ?? [],
        dimKeyHypothesis: dto.dimKeyHypothesis ?? {},
        dimConsumerInsights: dto.dimConsumerInsights ?? [],
        dimHealthTarget: dto.dimHealthTarget ?? {},
        dimRegulatoryCheck: dto.dimRegulatoryCheck ?? {},
        dimInitialScreening: dto.dimInitialScreening ?? {},
        generationQuality: dto.generationQuality ?? null,
        isDemo: dto.isDemo ?? false,
      })
      .returning();

      return this.saveDerivedGraph(inserted[0], tx);
    };
    const created = await (transaction ? write(transaction) : this.db.transaction(write));
    if (!transaction && !created.isDemo) this.enqueueBenchmarkResearch(created.id);
    return created;
  }

  async batchCreate(dtos: Array<Partial<CreateConceptDto>>, taskUpdate?: { expectedCount: number; newCount: number; completeTask?: boolean; taskName?: string; monthLabel?: string; growthProblem?: string; targetAudience?: string; scenarios?: string; priorityCategories?:string }, researchRun?:{id:string;replaceId?:string}): Promise<ConceptCard[]> {
    if (dtos.length === 0) return [];

    const values = dtos.map((dto) => ({
      monthlyTaskId: dto.monthlyTaskId ?? '',
      name: dto.name?.slice(0, 255) ?? '未命名概念',
      oneLiner: dto.oneLiner ?? '',
      targetAudience: dto.targetAudience ?? '',
      scenarioAndTask: dto.scenarioAndTask ?? '',
      demandEvidence: dto.demandEvidence ?? '',
      alternativesAndSwitch: dto.alternativesAndSwitch ?? '',
      productBase: dto.productBase ?? '',
      flavorTexturePortion: dto.flavorTexturePortion ?? '',
      channelAndPrice: dto.channelAndPrice ?? '',
      weilongFit: dto.weilongFit ?? '',
      differentiation: dto.differentiation ?? '',
      redLinesAndUncertainty: dto.redLinesAndUncertainty ?? '',
      sourcesAndCheckDate: dto.sourcesAndCheckDate ?? '',
      category: dto.category?.slice(0, 100) ?? '未分类',
       isPlatformConcept: dto.isPlatformConcept ?? false,
       combinationLogic: dto.combinationLogic ?? '',
       platformMergedItems:
         (dto.platformMergedItems ?? []) as unknown as Record<string, unknown>[],
       platformMergeBasis: dto.platformMergeBasis ?? '',
        attractivenessScore: (dto.attractivenessScore ?? {}) as Record<string, unknown>,
         evidenceStatus: (dto.evidenceStatus ?? {}) as Record<string, unknown>,
        logicGraph: dto.logicGraph ?? {},
        referencedItems: dto.referencedItems ?? [],
        dimCategoryTags: dto.dimCategoryTags ?? {},
        dimProductSolution: dto.dimProductSolution ?? {},
         dimEvidenceItems: dto.dimEvidenceItems ?? [],
        dimKeyHypothesis: dto.dimKeyHypothesis ?? {},
        dimAlternativesAndSwitch: dto.dimAlternativesAndSwitch ?? {},
        dimConsumerInsights: dto.dimConsumerInsights ?? [],
        dimHealthTarget: dto.dimHealthTarget ?? {},
         dimRegulatoryCheck: dto.dimRegulatoryCheck ?? {},
        dimInitialScreening: dto.dimInitialScreening ?? {},
        generationQuality: dto.generationQuality ?? null,
        isDemo: dto.isDemo ?? false,
      }));

    const results = await this.db.transaction(async tx => {
          await tx.execute(sql`select pg_advisory_xact_lock(630418712)`);
          const existing = await tx.select({ id:conceptCards.id,name: conceptCards.name, productBase: conceptCards.productBase, oneLiner: conceptCards.oneLiner }).from(conceptCards).where(and(isNull(conceptCards.deletedAt), eq(conceptCards.isDemo, false)));
          const duplicate = findDuplicateConcept(values, [])||values.map(v=>{
            const research=(v.generationQuality as {research?:CardResearch}|null)?.research;
            const allowed=researchRun?research?.candidate.continuation?.priorConceptId:undefined;
            return findDuplicateConcept([v],existing.filter(e=>e.id!==allowed));
          }).find(Boolean);
          if (duplicate) throw new ConflictException(`概念“${duplicate[0]}”与已有概念“${duplicate[1]}”重复，未保存本批概念。`);
          if (taskUpdate) {
          const patch: Partial<typeof monthlyTasks.$inferInsert> = { targetConceptCount: taskUpdate.newCount, updatedAt: new Date() };
          if (taskUpdate.completeTask) patch.status = 'concept_ready';
          if (taskUpdate.priorityCategories !== undefined) patch.priorityCategories=taskUpdate.priorityCategories;
          if (taskUpdate.monthLabel !== undefined) patch.monthLabel = taskUpdate.monthLabel;
          if (taskUpdate.taskName !== undefined) patch.taskName = taskUpdate.taskName;
          if (taskUpdate.growthProblem !== undefined) patch.growthProblem = taskUpdate.growthProblem;
          if (taskUpdate.targetAudience !== undefined) patch.targetAudience = taskUpdate.targetAudience;
          if (taskUpdate.scenarios !== undefined) patch.scenarios = taskUpdate.scenarios;
          const updated = await tx.update(monthlyTasks).set(patch).where(and(eq(monthlyTasks.id, values[0].monthlyTaskId), eq(monthlyTasks.targetConceptCount, taskUpdate.expectedCount))).returning({ id: monthlyTasks.id });
          if (!updated.length) throw new ConflictException('任务数量已变化，请刷新后重试。');
          }
          let rows: (typeof conceptCards.$inferSelect)[];
          if(researchRun?.replaceId){
            const [old]=await tx.select().from(conceptCards).where(and(eq(conceptCards.id,researchRun.replaceId),eq(conceptCards.monthlyTaskId,values[0].monthlyTaskId),isNull(conceptCards.deletedAt))).for('update');
            if(!old||values.length!==1)throw new ConflictException('待替换卡片已变化');
            const event={id:randomUUID(),type:'替换前快照',at:new Date().toISOString(),text:old.name,snapshot:old};
            await tx.execute(sql`insert into concept_research_events(id,concept_id,event) values(${event.id},${old.id},${JSON.stringify(event)}::jsonb)`);
            rows=await tx.update(conceptCards).set({...values[0],generationQuality:{...(old.generationQuality as object),...(values[0].generationQuality as object)},updatedAt:new Date()}).where(eq(conceptCards.id,old.id)).returning();
          }else rows=await tx.insert(conceptCards).values(values).returning();
          if(researchRun)await tx.execute(sql`update monthly_research_runs set status='complete',error=null,card_ids=${JSON.stringify(rows.map(r=>r.id))}::jsonb where id=${researchRun.id}`);
          const cards: ConceptCard[] = [];
          for (const row of rows) {
            const card = await this.saveDerivedGraph(row, tx);
            if (taskUpdate && !researchRun && !card.logicGraph?.signalNodes.some(node => node.itemId)) {
              throw new ConflictException('概念没有可关联的有效储备库资料，本批生成结果未保存。');
            }
            cards.push(card);
          }
          return cards;
        });

    const taskId = dtos[0]?.monthlyTaskId;
    if (taskId && results.length > 0) {
      void this.monthlyTasksService
        .tryAdvanceStatus(taskId, 'concept_ready')
        .catch((err: unknown) => {
          this.logger.warn(
            `推进月度任务状态到 concept_ready 失败，taskId=${taskId}`,
            err instanceof Error ? err.message : String(err),
          );
        });
    }

    for (const concept of results) {
      if (!concept.isDemo && !concept.generationQuality?.benchmarkResearch) this.enqueueBenchmarkResearch(concept.id);
    }
    return results;
  }

  async updateSection(id: string, section: string, fields: unknown, userId: string, transaction?: PostgresJsDatabase): Promise<ConceptCard> {
    const write = async (tx: PostgresJsDatabase) => {
      const [row] = await tx.select().from(conceptCards)
        .where(and(eq(conceptCards.id, id), isNull(conceptCards.deletedAt))).for('update');
      if (!row) throw new NotFoundException('概念卡不存在');
      const patch = conceptSectionPatch(row, section, fields);
      const [updated] = await tx.update(conceptCards).set({ ...patch, updatedAt: new Date(), updatedBy: userId })
        .where(eq(conceptCards.id, id)).returning();
      return this.mapConceptRow(updated);
    };
    if (transaction) return write(transaction);
    await this.db.transaction(write);
    return this.findOne(id);
  }

  async update(id: string, dto: UpdateConceptDto): Promise<ConceptCard> {
    const patch: Partial<typeof conceptCards.$inferInsert> = {};

    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.oneLiner !== undefined) patch.oneLiner = dto.oneLiner;
    if (dto.targetAudience !== undefined) patch.targetAudience = dto.targetAudience;
    if (dto.scenarioAndTask !== undefined) patch.scenarioAndTask = dto.scenarioAndTask;
    if (dto.demandEvidence !== undefined) patch.demandEvidence = dto.demandEvidence;
    if (dto.alternativesAndSwitch !== undefined) patch.alternativesAndSwitch = dto.alternativesAndSwitch;
    if (dto.productBase !== undefined) patch.productBase = dto.productBase;
    if (dto.flavorTexturePortion !== undefined) patch.flavorTexturePortion = dto.flavorTexturePortion;
    if (dto.channelAndPrice !== undefined) patch.channelAndPrice = dto.channelAndPrice;
    if (dto.weilongFit !== undefined) patch.weilongFit = dto.weilongFit;
    if (dto.differentiation !== undefined) patch.differentiation = dto.differentiation;
    if (dto.redLinesAndUncertainty !== undefined) patch.redLinesAndUncertainty = dto.redLinesAndUncertainty;
    if (dto.sourcesAndCheckDate !== undefined) patch.sourcesAndCheckDate = dto.sourcesAndCheckDate;
    if (dto.category !== undefined) patch.category = dto.category;
    if (dto.isPlatformConcept !== undefined) patch.isPlatformConcept = dto.isPlatformConcept;
    if (dto.combinationLogic !== undefined) patch.combinationLogic = dto.combinationLogic;
    if (dto.platformMergedItems !== undefined) {
      patch.platformMergedItems =
        dto.platformMergedItems as typeof conceptCards.$inferInsert.platformMergedItems;
    }
    if (dto.platformMergeBasis !== undefined) patch.platformMergeBasis = dto.platformMergeBasis;
    if (dto.attractivenessScore !== undefined) {
      patch.attractivenessScore = dto.attractivenessScore as typeof conceptCards.$inferInsert.attractivenessScore;
    }
    if (dto.evidenceStatus !== undefined) {
      patch.evidenceStatus = dto.evidenceStatus as typeof conceptCards.$inferInsert.evidenceStatus;
    }
    if (dto.logicGraph !== undefined) {
      patch.logicGraph = dto.logicGraph as typeof conceptCards.$inferInsert.logicGraph;
    }
    if (dto.screeningResult !== undefined) patch.screeningResult = dto.screeningResult;
    if (dto.screeningReason !== undefined) patch.screeningReason = dto.screeningReason;
    if (dto.screeningQuestions !== undefined) patch.screeningQuestions = dto.screeningQuestions;
    if (dto.referencedItems !== undefined) {
      patch.referencedItems =
        dto.referencedItems as typeof conceptCards.$inferInsert.referencedItems;
    }
    if (dto.evidenceReviewedAt !== undefined) {
      patch.evidenceReviewedAt = dto.evidenceReviewedAt
        ? new Date(dto.evidenceReviewedAt)
        : null;
    }
    if (dto.dimCategoryTags !== undefined) {
      patch.dimCategoryTags = dto.dimCategoryTags as typeof conceptCards.$inferInsert.dimCategoryTags;
    }
    if (dto.dimProductSolution !== undefined) {
      patch.dimProductSolution = dto.dimProductSolution as typeof conceptCards.$inferInsert.dimProductSolution;
    }
    if (dto.dimEvidenceItems !== undefined) {
      patch.dimEvidenceItems = dto.dimEvidenceItems as typeof conceptCards.$inferInsert.dimEvidenceItems;
    }
    if (dto.dimKeyHypothesis !== undefined) {
      patch.dimKeyHypothesis = dto.dimKeyHypothesis as typeof conceptCards.$inferInsert.dimKeyHypothesis;
    }
    if (dto.dimAlternativesAndSwitch !== undefined) {
      patch.dimAlternativesAndSwitch = dto.dimAlternativesAndSwitch as typeof conceptCards.$inferInsert.dimAlternativesAndSwitch;
    }
    if (dto.dimInitialScreening !== undefined) {
      patch.dimInitialScreening = dto.dimInitialScreening as typeof conceptCards.$inferInsert.dimInitialScreening;
    }

    if (Object.keys(patch).length === 0) {
      return this.findOne(id);
    }

    patch.updatedAt = new Date();
    const evidenceChanged = dto.referencedItems !== undefined || dto.dimEvidenceItems !== undefined;
    if (evidenceChanged && dto.logicGraph === undefined) patch.logicGraph = {};
    return this.db.transaction(async tx => {
      const [row] = await tx.update(conceptCards).set(patch).where(eq(conceptCards.id, id)).returning();
      if (!row) throw new NotFoundException('概念卡不存在');
      return this.saveDerivedGraph(row, tx);
    });
  }

  async remove(id: string): Promise<{ id: string }> {
    await this.db.transaction(async tx => {
      const [card] = await tx.select({ deletedAt: conceptCards.deletedAt }).from(conceptCards)
        .where(eq(conceptCards.id, id)).for('update');
      if (!card) throw new NotFoundException('概念卡不存在');
      if (card.deletedAt) return;
      const now = new Date();
      await tx.update(conceptCards).set({ deletedAt: now, updatedAt: now }).where(eq(conceptCards.id, id));
      await tx.update(opportunityItems).set({
        linkedConceptIds: sql`array_remove(${opportunityItems.linkedConceptIds}, ${id}::uuid)`,
        updatedAt: now,
      }).where(sql`${id}::uuid = any(${opportunityItems.linkedConceptIds})`);
    });
    this.benchmarkBatchIds = this.benchmarkBatchIds.filter(cardId => cardId !== id);
    const queued = this.benchmarkQueue.indexOf(id);
    if (queued >= 0) this.benchmarkQueue.splice(queued, 1);
    if (this.benchmarkPending.delete(id)) this.persistBenchmarkQueue();
    this.benchmarkFailures.delete(id);
    return { id };
  }

  async archive(id: string, userId: string): Promise<ConceptCard> {
    const now = new Date();

    // 先读取当前 generationQuality
    const currentRows = await this.db
      .select({ generationQuality: conceptCards.generationQuality })
      .from(conceptCards)
      .where(eq(conceptCards.id, id));

    if (currentRows.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    const currentGq = (currentRows[0].generationQuality ?? {}) as Record<string, unknown>;
    const newGq = {
      ...currentGq,
      _archived: { at: now.toISOString(), by: userId },
    };

    const updated: typeof conceptCards.$inferSelect[] = await this.db
      .update(conceptCards)
      .set({
        generationQuality: newGq as typeof conceptCards.$inferInsert.generationQuality,
        updatedAt: now,
      })
      .where(eq(conceptCards.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    return this.mapConceptRow(updated[0]);
  }

  async restore(id: string, userId: string): Promise<ConceptCard> {
    const now = new Date();

    // 先读取当前 generationQuality
    const currentRows = await this.db
      .select({ generationQuality: conceptCards.generationQuality })
      .from(conceptCards)
      .where(eq(conceptCards.id, id));

    if (currentRows.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    const currentGq = (currentRows[0].generationQuality ?? {}) as Record<string, unknown>;
    const { _archived, ...restGq } = currentGq;
    void _archived;

    const updated: typeof conceptCards.$inferSelect[] = await this.db
      .update(conceptCards)
      .set({
        generationQuality: restGq as typeof conceptCards.$inferInsert.generationQuality,
        updatedAt: now,
      })
      .where(eq(conceptCards.id, id))
      .returning();

    if (updated.length === 0) {
      throw new NotFoundException('概念卡不存在');
    }

    return this.mapConceptRow(updated[0]);
  }

  async screeningDecision(dto: ScreeningDecisionDto, userId: string): Promise<ConceptCard> {
    const { row, changed } = await this.db.transaction(tx => this.writeScreeningDecision(tx, dto, userId));
    if (changed) this.refreshScreeningProgress(row.monthlyTaskId);
    return this.mapConceptRow(row);
  }

  async writeScreeningDecision(tx: PostgresJsDatabase, dto: ScreeningDecisionDto, userId: string) {
    const [previous] = await tx.select().from(conceptCards)
      .where(and(eq(conceptCards.id, dto.conceptId), isNull(conceptCards.deletedAt)))
      .for('update');
    if (!previous) throw new NotFoundException('概念卡不存在');

    const reason = dto.screeningReason ?? '';
    const questions = dto.screeningQuestions ?? '';
    if (previous.screeningResult === dto.screeningResult && dto.screeningReason == null
      && dto.screeningQuestions == null && !dto.dimInitialScreening) {
      return { row: previous, changed: false };
    }

    const now = new Date();
    const snapshot = this.buildScreeningSnapshot(previous, dto.screeningResult, reason, questions, userId, now);
    const [updated] = await tx.update(conceptCards).set({
      screeningResult: dto.screeningResult,
      ...(dto.screeningReason != null ? { screeningReason: reason } : {}),
      ...(dto.screeningQuestions != null ? { screeningQuestions: questions } : {}),
      ...(dto.dimInitialScreening ? { dimInitialScreening: dto.dimInitialScreening } : {}),
      screenedBy: userId,
      screenedAt: now,
      screeningSnapshot: snapshot,
      updatedAt: now,
    }).where(eq(conceptCards.id, dto.conceptId)).returning();

    await tx.insert(decisionRecords).values({
      conceptId: dto.conceptId,
      stage: 'screening',
      decision: SCREENING_RESULT_LABELS[dto.screeningResult],
      reason,
      nextSteps: questions,
      reEvaluateCondition: '',
      decisionMaker: userId,
      ...(previous.screeningResult != null ? {
        changeSummary: '初筛结论变更',
        snapshotBefore: previous.screeningSnapshot,
        snapshotAfter: snapshot,
      } : {}),
    });
    return { row: updated, changed: true };
  }

  refreshScreeningProgress(taskId: string): void {
    void this.tryAdvanceScreeningDone(taskId).catch((err: unknown) => {
      this.logger.warn(
        `推进月度任务初筛完成状态失败，taskId=${taskId}`,
        err instanceof Error ? err.message : String(err),
      );
    });
  }

  async regenerateLogicGraph(id: string): Promise<ConceptCard> {
    return this.db.transaction(async tx => {
      const [row] = await tx.select().from(conceptCards).where(eq(conceptCards.id, id)).for('update');
      if (!row) throw new NotFoundException('概念卡不存在');
      const card = await this.saveDerivedGraph(row, tx);
      if(card.generationQuality?.research)return this.findOne(id);
      if (!card.logicGraph) throw new BadRequestException('当前没有可用于绘图的储备库资料，请先补充相关证据。');
      return card;
    });
  }

  private async tryAdvanceScreeningDone(taskId: string): Promise<void> {
    const totalResult = await this.db
      .select({ count: count() })
      .from(conceptCards)
      .where(and(eq(conceptCards.monthlyTaskId, taskId), isNull(conceptCards.deletedAt)));
    const total = totalResult[0]?.count ?? 0;
    if (total === 0) return;

    const unscreenedResult = await this.db
      .select({ count: count() })
      .from(conceptCards)
      .where(
        and(
          eq(conceptCards.monthlyTaskId, taskId),
          isNull(conceptCards.screeningResult),
          isNull(conceptCards.deletedAt),
        ),
      );
    const unscreened = unscreenedResult[0]?.count ?? 0;

    if (unscreened === 0) {
      await this.monthlyTasksService.tryAdvanceStatus(
        taskId,
        'screening_done',
      );
    }
  }

  async getDecisions(conceptId: string): Promise<DecisionRecord[]> {
    const rows: typeof decisionRecords.$inferSelect[] = await this.db
      .select()
      .from(decisionRecords)
      .where(eq(decisionRecords.conceptId, conceptId))
      .orderBy(desc(decisionRecords.createdAt));

    return rows.map((row: typeof decisionRecords.$inferSelect) => this.mapDecisionRow(row));
  }

  async createDecision(dto: CreateDecisionRecordDto, userId: string): Promise<DecisionRecord> {
    const inserted: typeof decisionRecords.$inferSelect[] = await this.db
      .insert(decisionRecords)
      .values({
        conceptId: dto.conceptId,
        deepResearchId: dto.deepResearchId ?? null,
        stage: dto.stage,
        decision: dto.decision,
        reason: dto.reason,
        nextSteps: dto.nextSteps,
        reEvaluateCondition: dto.reEvaluateCondition,
        decisionMaker: userId,
        decisionStatus: dto.decisionStatus ?? 'executed',
        approver: dto.approver ?? null,
        approvalReason: dto.approvalReason ?? null,
        followUpTasks: dto.followUpTasks ?? null,
      })
      .returning();

    return this.mapDecisionRow(inserted[0]);
  }

  async approveDecision(
    id: string,
    userId: string,
    reason?: string,
    followUpTasks?: string,
  ): Promise<DecisionRecord> {
    const rows: typeof decisionRecords.$inferSelect[] = await this.db
      .select()
      .from(decisionRecords)
      .where(eq(decisionRecords.id, id));

    if (rows.length === 0) {
      throw new NotFoundException('决策记录不存在');
    }

    const current = rows[0];
    if (current.decisionStatus !== 'pending_approval') {
      throw new ConflictException('只有待批准的决策可以批准');
    }

    const now = new Date();
    const updated = await this.db
      .update(decisionRecords)
      .set({
        decisionStatus: 'approved',
        approver: userId,
        approvedAt: now,
        approvalReason: reason ?? null,
        followUpTasks: followUpTasks ?? current.followUpTasks,
        updatedAt: now,
      })
      .where(eq(decisionRecords.id, id))
      .returning();

    return this.mapDecisionRow(updated[0]);
  }

  async rejectDecision(
    id: string,
    userId: string,
    reason?: string,
  ): Promise<DecisionRecord> {
    const rows: typeof decisionRecords.$inferSelect[] = await this.db
      .select()
      .from(decisionRecords)
      .where(eq(decisionRecords.id, id));

    if (rows.length === 0) {
      throw new NotFoundException('决策记录不存在');
    }

    const current = rows[0];
    if (current.decisionStatus !== 'pending_approval') {
      throw new ConflictException('只有待批准的决策可以驳回');
    }

    const now = new Date();
    const updated = await this.db
      .update(decisionRecords)
      .set({
        decisionStatus: 'rejected',
        approver: userId,
        approvedAt: now,
        approvalReason: reason ?? null,
        updatedAt: now,
      })
      .where(eq(decisionRecords.id, id))
      .returning();

    return this.mapDecisionRow(updated[0]);
  }

  async executeDecision(
    id: string,
    userId: string,
    reason?: string,
  ): Promise<DecisionRecord> {
    const rows: typeof decisionRecords.$inferSelect[] = await this.db
      .select()
      .from(decisionRecords)
      .where(eq(decisionRecords.id, id));

    if (rows.length === 0) {
      throw new NotFoundException('决策记录不存在');
    }

    const current = rows[0];
    if (current.decisionStatus !== 'approved') {
      throw new ConflictException('只有已批准的决策可以标记执行');
    }

    const now = new Date();
    const updated = await this.db
      .update(decisionRecords)
      .set({
        decisionStatus: 'executed',
        updatedAt: now,
      })
      .where(eq(decisionRecords.id, id))
      .returning();

    return this.mapDecisionRow(updated[0]);
  }

  private readonly researchSlots = new WorkSlots(3);
  private readonly researchModelSlots = new WorkSlots(5);
  async generateBatch(params: GenerateRequest, progress?: (n: number) => void, confirmation?: {id: string; count: number}): Promise<{
      concepts: ConceptCard[];
      rawText: string;
  }> {
      if (!Number.isInteger(params.count) || params.count < 1 || params.count > 30)
          throw new BadRequestException('提案数必须为1–30');
      const taskId = params.monthlyTaskId;
      const explicit = [...new Set([...(params.explicit || []), ...(params.opportunityItems || []).map(i => i.id)])];
      const brief = await this.briefFor(taskId, params.categories, explicit, params.growthProblem);
      if (params.growthBasis !== undefined)
          brief.growthBasis = params.growthBasis;
      const key = params.requestId || createHash('sha256').update(JSON.stringify([params.count, brief, params.replaceId, params.taskUpdate])).digest('hex');
      const request = { ...params, opportunityItems: undefined, requestId: key, explicit };
      // The outer transaction only owns the lock. Intermediate checkpoints use separate committed transactions.
      return this.researchSlots.run(() => this.db.transaction(async (guard) => {
          const [lock] = await guard.execute(sql `select pg_try_advisory_xact_lock(hashtextextended(${taskId},7183)) as acquired`);
          if (!lock.acquired)
              throw new ConflictException('同一月度任务正在生成，请稍后重试');
          let [r] = await this.db.execute(sql `select * from monthly_research_runs where task_id=${taskId} and request_key=${key}`);
          if (!r || r.status === 'queued' || r.status === 'search_failed' || (r.status === 'failed' && !(r.dossier as Dossier).facts?.length)) {
              let d: Dossier;
              try {
                  d = await investigate(this.db, brief);
              }
              catch (e) {
                  d = { brief, scanned: 0, duplicates: [], facts: [], missing: ['检索未完成'], priorRuns: [], added: [], changed: [] };
                  await this.db.execute(sql `insert into monthly_research_runs(id,task_id,request_key,request,dossier,status,error) values(${randomUUID()},${taskId},${key},${JSON.stringify(request)}::jsonb,${JSON.stringify(d)}::jsonb,'search_failed',${e instanceof Error ? e.message : '检索失败'}) on conflict(task_id,request_key) do update set status='search_failed',error=excluded.error`);
                  throw e;
              }
              const prior = await this.db.execute(sql `select id,dossier from monthly_research_runs where status='complete' and dossier->'brief'->'segments' ?| array(select jsonb_array_elements_text(${JSON.stringify(brief.segments)}::jsonb)) order by created_at desc`);
              const priorFacts = new Map<string, ResearchFact>();
              for (const row of prior)
                  for (const f of (row.dossier as Dossier).facts)
                      if (!priorFacts.has(f.code))
                          priorFacts.set(f.code, f);
              d.priorRuns = prior.map(row => String(row.id));
              d.added = d.facts.filter(f => !priorFacts.has(f.code)).map(f => f.code);
              d.changed = d.facts.filter(f => priorFacts.has(f.code) && priorFacts.get(f.code)?.quote !== f.quote).map(f => f.code);
              [r] = await this.db.execute(sql `insert into monthly_research_runs(id,task_id,request_key,request,dossier) values(${randomUUID()},${taskId},${key},${JSON.stringify(request)}::jsonb,${JSON.stringify(d)}::jsonb) on conflict(task_id,request_key) do update set dossier=excluded.dossier,status='research',error=null returning *`);
          }
          const runId = String(r.id);
          const mark = async (value: GenerationProgress) => {
              await this.db.execute(sql `update monthly_research_runs set generation_progress=${JSON.stringify(value)}::jsonb where id=${runId}`);
          };
          if (r.status === 'complete')
              return { concepts: await this.findByIds(r.card_ids as string[]), rawText: '' };
          try {
              if (r.status === 'failed') await this.db.execute(sql `update monthly_research_runs set status='research',error=null where id=${runId}`);
              const d = r.dossier as Dossier;
              if (!d.facts.length)
                  throw new BadRequestException('全库没有命中相关资料，请调整细分或指定依据');
              const parse = (context: string, schema: string) => this.researchModelSlots.run(() => this.structuredParserService.parseToJson(context, schema));
              let groups = r.summaries as TopicSummary[];
              if (!(r.candidates as Candidate[]).length) {
                  const prior = await this.db.execute(sql `select id,summaries from monthly_research_runs
                      where id in (select jsonb_array_elements_text(${JSON.stringify(d.priorRuns)}::jsonb)::uuid)
                      order by created_at desc`);
                  const reusable = prior.flatMap(row => (row.summaries as TopicSummary[]).map(g => ({ ...g, reusedFrom: String(row.id) })));
                  groups = await summarize(d, parse, [...groups, ...reusable], async (completed, total, group) => {
                      if (!group) return mark({stage:'research', completed, total});
                      const saved = groups.filter(g => !(g.segment === group.segment && g.topic === group.topic));
                      saved.push(group);
                      await this.db.execute(sql `update monthly_research_runs set summaries=${JSON.stringify(saved)}::jsonb,
                          generation_progress=${JSON.stringify({stage:'research', completed,total})}::jsonb where id=${runId}`);
                      groups = saved;
                  });
                  await this.db.execute(sql `update monthly_research_runs set summaries=${JSON.stringify(groups)}::jsonb,status='planning',error=null where id=${runId}`);
              }
              let candidates = r.candidates as Candidate[];
              if (!candidates.length) {
                  await mark({stage:'planning'});
                  const past = await this.db.execute(sql `select c.id,c.monthly_task_id,c.name,c.category,c.one_liner,c.screening_result,c.screening_reason,c.generation_quality->'research'->'candidate' as candidate,
              (select jsonb_agg((e.event-'source'-'snapshot') || jsonb_build_object('priorCandidate',e.event->'snapshot'->'generationQuality'->'research'->'candidate') order by created_at) from concept_research_events e where e.concept_id=c.id) as reviews,
              (select jsonb_agg(jsonb_build_array(v.key_hypothesis,v.result,v.outcome,v.next_decision)) from validation_tasks v where v.concept_id=c.id and v.result is not null) as validations,
              (select jsonb_agg(jsonb_build_array(stage,decision,reason)) from decision_records dr where dr.concept_id=c.id) as decisions
              from concept_cards c where c.deleted_at is null and not c.is_demo`);
                  const history = past.filter(p => !p.candidate ? d.brief.segments.some(s => String(p.category).includes(s) || String(p.name).includes(s)) : d.brief.segments.includes((p.candidate as Candidate).segment)).map(p => JSON.stringify(p));
                  const notes = await this.db.execute(sql `select notes from monthly_research_runs where id=${runId} or id in (select jsonb_array_elements_text(${JSON.stringify(d.priorRuns)}::jsonb)::uuid)`);
                  for (const row of notes)
                      for (const note of row.notes as {
                          text: string;
                      }[])
                          history.push('人工修正或指定：' + note.text);
                  const selection = await plan(d, groups, params.count, history, parse, params.generationPrompt);
                  candidates = selection.candidates;
                  for (const c of candidates)
                      if (c.continuation) {
                          const old = past.find(p => p.id === c.continuation!.priorConceptId && p.monthly_task_id !== taskId);
                          const previous = old?.candidate as Candidate | undefined;
                          const newEvidence = c.continuation.newEvidence;
                          if (!old || !Array.isArray(newEvidence) || !c.continuation.improvement?.trim() || !newEvidence.every(code => c.edges.some(e => e.code === code)) ||
                              !(newEvidence.some(code => d.added.includes(code) || d.changed.includes(code)) || previous && previous.change !== c.change))
                              throw new ConflictException('跨月延续方向缺少可追溯的旧卡、新依据或体验改进');
                      }
                  const distinct: Candidate[] = [];
                  for (const c of candidates) {
                      const prior = past.filter(p => p.id !== c.continuation?.priorConceptId).map(p => ({name:String(p.name)}));
                      const duplicate = findDuplicateConcept([c], [...distinct, ...prior]);
                      if (!duplicate) distinct.push(c);
                      else selection.compared.push({name:c.name, outcome:'合并重复方向', reason:'与“' + duplicate[1] + '”的产品结构重复'});
                  }
                  const removed = candidates.length - distinct.length;
                  candidates = distinct;
                  if (!candidates.length) throw new ConflictException('查重后没有新的候选方向，请补充研究依据后重试');
                  const short = candidates.length < params.count;
                  if (short && !params.taskUpdate) throw new ConflictException('候选方向不足，本批未生成概念卡');
                  const reason = short ? [selection.shortfallReason, removed ? '查重合并了 ' + removed + ' 个方向。' : ''].filter(Boolean).join(' ') || '本批通过校验的候选方向少于目标数量。' : null;
                  await this.db.execute(sql `update monthly_research_runs set candidates=${JSON.stringify(candidates)}::jsonb,compared=${JSON.stringify(selection.compared)}::jsonb,status=${short ? 'awaiting_confirmation' : 'expanding'},error=${reason} where id=${runId}`);
                  if (short) throw new CandidateConfirmationRequired(reason!);
              }
              let taskUpdate = params.taskUpdate;
              if (candidates.length < params.count) {
                  if (!taskUpdate || !candidates.length) throw new ConflictException('本批没有可确认的候选');
                  if (r.accepted_count !== candidates.length) {
                      if (r.status !== 'awaiting_confirmation' || confirmation?.id !== runId || confirmation.count !== candidates.length)
                          throw new CandidateConfirmationRequired(String(r.error || '请确认可生成的数量'));
                      const task = await this.monthlyTasksService.findOne(taskId);
                      if (task.targetConceptCount !== taskUpdate.expectedCount) throw new CandidateConfirmationRequired('任务目标已变化，请按当前目标重新提交');
                      await this.db.execute(sql `update monthly_research_runs set accepted_count=${candidates.length},status='expanding',error=null where id=${runId}`);
                  }
                  taskUpdate = { ...taskUpdate, newCount: taskUpdate.newCount - params.count + candidates.length };
              }
              const drafts = r.drafts as Array<Partial<CreateConceptDto>>;
              await mark({stage:'expanding', completed:drafts.length, total:candidates.length});
              const candidateOf = (draft: Partial<CreateConceptDto>) =>
                  (draft.generationQuality as unknown as {research: CardResearch}).research.candidate.id;
              const savedIds = new Set(drafts.map(candidateOf));
              const pending = candidates.filter(c => !savedIds.has(c.id));
              const benchmarkJobs: Array<Promise<void>> = [];
              const checkpointErrors: unknown[] = [];
              const scheduleBenchmarks = (draft: Partial<CreateConceptDto>) => {
                  benchmarkJobs.push(this.checkpointDraftBenchmarks(runId, draft, candidateOf(draft)).catch(error => {
                      checkpointErrors.push(error);
                  }));
              };
              drafts.forEach(scheduleBenchmarks);
              try {
                  // Each request belongs to one persisted candidate. The provider never assigns database identity.
                  await parallelMap(pending, 5, async candidate => {
                      const facts = d.facts.filter(f => candidate.edges.some(e => e.code === f.code));
                      const obj = await this.expandDirection(candidate, facts, parse, params.generationPrompt);
                      const research: CardResearch = { runId, candidate, facts, events: [], delivery: '待补充' };
                      const fields = this.mapAiObjectToDto({ ...obj, name: candidate.name }, taskId, candidate.segment);
                      fields.dimAlternativesAndSwitch = { ...(fields.dimAlternativesAndSwitch as object), domesticCompetitors: '', globalBenchmark: null };
                      const sources = candidate.edges.flatMap(e => {
                          const fact = facts.find(f => f.code === e.code);
                          return fact?.kind === 'opportunity' ? [{ code: fact.code, itemId: fact.id, title: fact.title, sourceUrl: fact.url,
                              publishDate: fact.published, verifyStatus: fact.verified, supportsClaim: e.basis, cannotClaim: e.boundary }] : [];
                      });
                      const draft = { ...fields, category: candidate.segment, demandEvidence: candidate.entry, alternativesAndSwitch: candidate.reference,
                          differentiation: candidate.change, dimEvidenceItems: sources,
                          referencedItems: sources.map(s => ({ itemId: s.itemId, version: 1, supportsJudgment: s.supportsClaim, isUnverified: s.verifyStatus !== 'verified' })),
                          generationQuality: { research } as never } as Partial<CreateConceptDto>;
                      await this.db.execute(sql `update monthly_research_runs set drafts=drafts || ${JSON.stringify([draft])}::jsonb,
                          generation_progress=jsonb_build_object('stage','expanding','completed',jsonb_array_length(drafts)+1,'total',${candidates.length}::int),
                          status='expanding',error=null where id=${runId}`);
                      drafts.push(draft);
                      scheduleBenchmarks(draft);
                      progress?.(drafts.length);
                  });
                  await this.db.execute(sql`update monthly_research_runs set status='expanding',error=null,
                      generation_progress=jsonb_build_object('stage','benchmarking','completed',
                        (select count(*) from jsonb_array_elements(drafts) as d(item) where item #> '{generationQuality,benchmarkResearch}' is not null),
                        'total',${candidates.length}::int) where id=${runId}`);
              } finally {
                  await Promise.all(benchmarkJobs);
              }
              if (checkpointErrors.length) throw checkpointErrors[0];
              const order = new Map(candidates.map((c, i) => [c.id, i]));
              drafts.sort((a, b) => order.get(candidateOf(a))! - order.get(candidateOf(b))!);
              await mark({stage:'saving'});
              const concepts = await this.batchCreate(drafts, taskUpdate, { id: runId, replaceId: params.replaceId });
              return { concepts, rawText: '' };
          }
          catch (e) {
              if (e instanceof CandidateConfirmationRequired) throw e;
              await this.db.execute(sql `update monthly_research_runs set status='failed',error=${e instanceof Error ? e.message : '生成失败'} where id=${runId} and status<>'complete'`);
              throw e;
          }
      }));
  }
  private async expandDirection(candidate: Candidate, facts: ResearchFact[], parse: (context: string, schema: string) => Promise<unknown>, generationPrompt?: string) {
      const context = JSON.stringify({ candidate, generationInstructions: monthlyConceptInstructions(generationPrompt), sources: facts.map(f => ({ code: f.code, title: f.title, marketStage: f.marketStage })) });
      const schemaDesc = `只展开输入中唯一的候选方向。返回一个 JSON 对象，name 原样复制候选名称。不要输出候选编号、数组或其他方向。
    每个字段简明填写，产品定义逐项保留。只描述分配的产品、参照对象和体验差异，遵守证据边界。营养确为核心购买理由时才给研发指标。现有资源不参与初筛。没有销量依据不能称为畅销。
    - name: 输入的产品名称
    - oneLiner: 一句话描述（字符串）
    - targetAudience: 目标人群（字符串）
    - scenarioAndTask: 场景任务（字符串）
    - channelAndPrice: 首发渠道与规格价格（字符串）
    - combinationLogic: 组合逻辑（字符串）
    - isPlatformConcept: 是否平台概念（布尔值）
    - dimCategoryTags: { mainCategory, base, nutritionAttributes[], trendBackgrounds[] }
    - dimProductSolution: { base, flavor, texture, portion, coreBenefit, nutritionTarget, rdHypothesis, definition }。definition 逐项采用产品定义表的以下键：${PRODUCT_DEFINITION_ROWS.map(row => row.join('/')).join('、')}。每个键只输出 { design: 产品具体设计要素 }。用一句话说明该项设计，区分设计目标和已证实事实，资料不足时写“待确认”。
    - dimKeyHypothesis: { idealHypothesis（概念成立的理想假设，需注明是假设）, riskiestHypothesis, lowCostValidation, whatChangesJudgment }
    - dimAlternativesAndSwitch: { conceptAdvantage, consumerChoiceReason, alternatives: { productName, advantages, costToSwitch, switchReasonVerified, isReplacementPurchase }, choiceReason, isChoiceReasonVerified }。以分配的参照对象为依据，区分已知差异和购买假设。
    - dimInitialScreening: { attractiveness, attractivenessReason, evidenceStatus, evidenceReason, recommendedAction, reason }`;
      for (let attempt = 0; attempt < 2; attempt++) {
          const result = await parse(context, schemaDesc + (attempt ? ' 上一次单卡响应与输入不匹配，请核对产品名称及产品设计后输出。' : '')) as Record<string, unknown> | null;
          const card = (Array.isArray(result?.concepts) ? (result.concepts.length === 1 ? result.concepts[0] : null) : result) as Record<string, unknown> | null;
          if (card && typeof card.name === 'string' && card.name.trim() === candidate.name.trim() &&
              typeof card.oneLiner === 'string' && card.oneLiner.trim() && card.dimProductSolution && typeof card.dimProductSolution === 'object' && !Array.isArray(card.dimProductSolution))
              return card;
      }
      throw new Error('候选「' + candidate.name + '」未返回对应的产品设计，可继续生成其余未完成卡片');

  }

  private extractContentFromResult(result: unknown): string {
    if (!result || typeof result !== 'object') return '';
    const r = result as Record<string, unknown>;
    const output = r.output as Record<string, unknown> | undefined;
    if (output && typeof output.content === 'string') return output.content;
    if (typeof r.content === 'string') return r.content;
    if (typeof r.response === 'string') return r.response;
    return '';
  }

  private parseConceptsFromText(text: string): Array<Record<string, unknown>> {
    const trimmed = text.trim();

    // 1. 直接尝试 parse 数组
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr)) return arr as Array<Record<string, unknown>>;
    } catch {
      // continue
    }

    // 2. 找代码块
    const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (codeBlockMatch) {
      try {
        const arr = JSON.parse(codeBlockMatch[1].trim());
        if (Array.isArray(arr)) return arr as Array<Record<string, unknown>>;
      } catch {
        // continue
      }
    }

    // 3. 找第一个 [ 到最后一个 ]
    const firstBracket = trimmed.indexOf('[');
    const lastBracket = trimmed.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      try {
        const arr = JSON.parse(trimmed.slice(firstBracket, lastBracket + 1));
        if (Array.isArray(arr)) return arr as Array<Record<string, unknown>>;
      } catch {
        // continue
      }
    }

    // 4. 找对象里的 concepts/proposals 数组
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      try {
        const obj = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
        for (const key of ['concepts', 'proposals', 'data', 'items', 'result', 'list']) {
          if (obj && typeof obj === 'object' && Array.isArray((obj as Record<string, unknown>)[key])) {
            return (obj as Record<string, unknown>)[key] as Array<Record<string, unknown>>;
          }
        }
      } catch {
        // continue
      }
    }

    return [];
  }

  private mapAiObjectToDto(
    obj: Record<string, unknown>,
    monthlyTaskId: string,
    defaultCategory: string,
    codeToIdMap?: Map<string, { id: string; verifyStatus: string }>,
  ): Record<string, unknown> {
    const getName = (o: Record<string, unknown>, k: string): string => {
      const v = o[k];
      if (typeof v === 'string') return v.trim();
      if (v === null || v === undefined) return '';
      return String(v).trim();
    };

    const getObj = (o: Record<string, unknown>, k: string): Record<string, unknown> | null => {
      const v = o[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
      return null;
    };

    const name = getName(obj, 'name') || '未命名概念';
    const oneLiner = getName(obj, 'oneLiner');
    const targetAudience = getName(obj, 'targetAudience');
    const scenarioAndTask = getName(obj, 'scenarioAndTask');
    const alternativesAndSwitch = getName(obj, 'alternativesAndSwitch');
    const channelAndPrice = getName(obj, 'channelAndPrice');
    const combinationLogic = getName(obj, 'combinationLogic');

    const isPlatformConcept = typeof obj.isPlatformConcept === 'boolean'
      ? obj.isPlatformConcept
      : false;

    // dimCategoryTags
    const dimCatRaw = getObj(obj, 'dimCategoryTags');
    const mainCategory = dimCatRaw ? getName(dimCatRaw, 'mainCategory') : '';
    const base = dimCatRaw ? getName(dimCatRaw, 'base') : '';
    const nutritionAttrsRaw = dimCatRaw?.nutritionAttributes;
    const nutritionAttributes = Array.isArray(nutritionAttrsRaw)
      ? nutritionAttrsRaw.filter((v: unknown) => typeof v === 'string').map((v: unknown) => String(v))
      : [];
    const trendBgRaw = dimCatRaw?.trendBackgrounds;
    const trendBackgrounds = Array.isArray(trendBgRaw)
      ? trendBgRaw.filter((v: unknown) => typeof v === 'string').map((v: unknown) => String(v))
      : [];

    const dimCategoryTags = {
      mainCategory: mainCategory || defaultCategory,
      base: base || mainCategory || defaultCategory,
      nutritionAttributes,
      trendBackgrounds,
    };

    // dimProductSolution
    const dimProdRaw = getObj(obj, 'dimProductSolution');
    const dimProductSolution = dimProdRaw
      ? {
          definition: readProductDefinition(dimProdRaw.definition),
          base: getName(dimProdRaw, 'base') || base || '待补充',
          flavor: getName(dimProdRaw, 'flavor') || '待补充',
          texture: getName(dimProdRaw, 'texture') || '待补充',
          portion: getName(dimProdRaw, 'portion') || '待补充',
          coreBenefit: getName(dimProdRaw, 'coreBenefit') || '待补充',
          nutritionTarget: getName(dimProdRaw, 'nutritionTarget') || '待补充',
          rdHypothesis: getName(dimProdRaw, 'rdHypothesis') || '待补充',
        }
      : {
          base: base || '待补充',
          flavor: '待补充',
          texture: '待补充',
          portion: '待补充',
          coreBenefit: oneLiner || '待补充',
          nutritionTarget: '待补充',
          rdHypothesis: '待补充',
        };

    // dimEvidenceItems
    const dimEvidenceRaw = obj.dimEvidenceItems;
    const dimEvidenceItems = Array.isArray(dimEvidenceRaw)
      ? dimEvidenceRaw
          .filter((item: unknown) => item && typeof item === 'object')
          .map((item: unknown) => {
            const it = item as Record<string, unknown>;
            return {
              code: getName(it, 'code'),
              itemId: getName(it, 'itemId') || null,
              title: getName(it, 'title'),
              publishDate: getName(it, 'publishDate'),
              verifyStatus: (getName(it, 'verifyStatus') || 'reported') as 'verified' | 'reported' | 'unverified',
              sourceUrl: getName(it, 'sourceUrl'),
              supportsClaim: getName(it, 'supportsClaim'),
              cannotClaim: getName(it, 'cannotClaim'),
            };
          })
      : [];

    // dimKeyHypothesis
    const dimHypRaw = getObj(obj, 'dimKeyHypothesis');
    const dimKeyHypothesis = dimHypRaw
      ? {
          idealHypothesis: getName(dimHypRaw, 'idealHypothesis') || '',
          riskiestHypothesis: getName(dimHypRaw, 'riskiestHypothesis') || '待补充',
          lowCostValidation: getName(dimHypRaw, 'lowCostValidation') || '待补充',
          whatChangesJudgment: getName(dimHypRaw, 'whatChangesJudgment') || '待补充',
        }
      : {
          riskiestHypothesis: '待补充',
          lowCostValidation: '待补充',
          whatChangesJudgment: '待补充',
        };

    // dimAlternativesAndSwitch
    const dimAltRaw = getObj(obj, 'dimAlternativesAndSwitch');
    const altRaw = dimAltRaw ? getObj(dimAltRaw, 'alternatives') : null;
    const benchRaw = dimAltRaw ? getObj(dimAltRaw, 'globalBenchmark') : null;
    const dimAlternativesAndSwitch = {
      domesticCompetitors: dimAltRaw ? getName(dimAltRaw, 'domesticCompetitors') : '',
      conceptAdvantage: dimAltRaw ? getName(dimAltRaw, 'conceptAdvantage') : '',
      consumerChoiceReason: dimAltRaw ? getName(dimAltRaw, 'consumerChoiceReason') : '',
      alternatives: {
        productName: altRaw ? getName(altRaw, 'productName') : '待补充',
        advantages: altRaw ? getName(altRaw, 'advantages') : '待补充',
        costToSwitch: altRaw ? getName(altRaw, 'costToSwitch') : '待补充',
        switchReasonVerified: altRaw ? altRaw.switchReasonVerified === true : false,
        isReplacementPurchase:
          altRaw && typeof altRaw.isReplacementPurchase === 'boolean'
            ? altRaw.isReplacementPurchase
            : null,
      },
      globalBenchmark: benchRaw
        ? {
            brandAndProduct: getName(benchRaw, 'brandAndProduct') || '待补充',
            country: getName(benchRaw, 'country') || '待补充',
            launchDate: getName(benchRaw, 'launchDate') || '待补充',
            productDefinition: getName(benchRaw, 'productDefinition') || '待补充',
            base: getName(benchRaw, 'base') || '待补充',
            function: getName(benchRaw, 'function') || '待补充',
            form: getName(benchRaw, 'form') || '待补充',
            specification: getName(benchRaw, 'specification') || '待补充',
            salesInfo: getName(benchRaw, 'salesInfo') || '待补充',
            salesSourceUrl: getName(benchRaw, 'salesSourceUrl') || '',
            sourceUrl: getName(benchRaw, 'sourceUrl') || '',
            mostSimilarPoint: getName(benchRaw, 'mostSimilarPoint') || '待补充',
            whatToLearn: getName(benchRaw, 'whatToLearn') || '待补充',
          }
        : null,
      choiceReason: dimAltRaw ? getName(dimAltRaw, 'choiceReason') : '待补充',
      isChoiceReasonVerified: dimAltRaw ? dimAltRaw.isChoiceReasonVerified === true : false,
    };

    // dimInitialScreening
    const dimScreenRaw = getObj(obj, 'dimInitialScreening');
    const dimInitialScreening = dimScreenRaw
      ? {
          attractiveness: (getName(dimScreenRaw, 'attractiveness') || 'medium') as 'high' | 'medium' | 'low',
          attractivenessReason: getName(dimScreenRaw, 'attractivenessReason') || '待补充',
          evidenceStatus: (getName(dimScreenRaw, 'evidenceStatus') || 'partial') as 'sufficient' | 'partial' | 'insufficient',
          evidenceReason: getName(dimScreenRaw, 'evidenceReason') || '待补充',
          recommendedAction:
            (getName(dimScreenRaw, 'recommendedAction') || 'more_evidence') as 'deep_research' | 'more_evidence' | 'hold',
          reason: getName(dimScreenRaw, 'reason') || '待补充',
        }
      : {
          attractiveness: 'medium' as const,
          attractivenessReason: '待补充',
          evidenceStatus: 'partial' as const,
          evidenceReason: '待补充',
          recommendedAction: 'more_evidence' as const,
          reason: 'AI 建议，待人工确认',
        };

    // referencedItems — 把 AI 返回的 itemCode 映射为真正的 UUID itemId
    const refItemsRaw = obj.referencedItems;
    const referencedItems = Array.isArray(refItemsRaw)
      ? refItemsRaw
          .filter((item: unknown) => item && typeof item === 'object')
          .map((item: unknown) => {
            const it = item as Record<string, unknown>;
            const rawItemId = getName(it, 'itemId');
            const itemCode = getName(it, 'itemCode') || getName(it, 'code');
            const supportsJudgment = getName(it, 'supportsJudgment') || getName(it, 'supportsClaim');
            const isUnverifiedRaw = getName(it, 'isUnverified');

            // 已有 itemId（UUID）直接使用
            if (rawItemId) {
              return {
                itemId: rawItemId,
                version: 1,
                supportsJudgment,
                isUnverified: isUnverifiedRaw === 'true',
              };
            }

            // 只有 itemCode 时，通过映射表转成 UUID；找不到则跳过该引用
            if (itemCode && codeToIdMap) {
              const mapped = codeToIdMap.get(itemCode);
              if (mapped) {
                return {
                  itemId: mapped.id,
                  version: 1,
                  supportsJudgment,
                  isUnverified: mapped.verifyStatus !== 'verified',
                };
              }
            }
            return null;
          })
          .filter((item: unknown): item is ReferencedOpportunityItem => item !== null)
      : [];

    const category = mainCategory || defaultCategory;

    return {
      monthlyTaskId,
      name,
      oneLiner,
      targetAudience,
      scenarioAndTask,
      demandEvidence: combinationLogic || '',
      alternativesAndSwitch,
      productBase: base,
      flavorTexturePortion: dimProductSolution.flavor + ' / ' + dimProductSolution.texture + ' / ' + dimProductSolution.portion,
      channelAndPrice,
      weilongFit: '',
      differentiation: dimProductSolution.coreBenefit,
      redLinesAndUncertainty: dimKeyHypothesis.riskiestHypothesis,
      sourcesAndCheckDate: '',
      category,
      isPlatformConcept,
      combinationLogic,
      platformMergedItems: [],
      platformMergeBasis: '',
      referencedItems,
      dimCategoryTags,
      dimProductSolution,
      dimEvidenceItems,
      dimKeyHypothesis,
      dimAlternativesAndSwitch,
      dimConsumerInsights: [],
      dimHealthTarget: null,
      dimRegulatoryCheck: null,
      dimInitialScreening,
      generationQuality: null,
      isDemo: false,
    };
  }

  generateBatchAsync(params: Parameters<typeof this.generateBatch>[0]): void {
    void Promise.resolve()
      .then(() => this.generateBatch(params))
      .then(({ concepts }) => {
        this.logger.log(`批量生成完成，共 ${concepts.length} 个概念，taskId=${params.monthlyTaskId}`);
      })
      .catch((err: unknown) => {
        this.logger.error(
          `批量生成概念失败，taskId=${params.monthlyTaskId}`,
          err instanceof Error ? err.message : String(err),
        );
      });
  }

  async generateBatchByItemIds(params: {
    monthlyTaskId: string;
    count: number;
    targetAudience: string;
    categories: string[];
    itemIds: string[];
    growthProblem?: string;
    scenarios?: string;
  }): Promise<{ concepts: ConceptCard[]; rawText: string }> {
    return this.generateBatch({...params,explicit:params.itemIds});
  }

  generateBatchByItemIdsAsync(params: Parameters<typeof this.generateBatchByItemIds>[0]): void {
    void Promise.resolve()
      .then(() => this.generateBatchByItemIds(params))
      .then(({ concepts }) => {
        this.logger.log(`批量生成完成，共 ${concepts.length} 个概念，taskId=${params.monthlyTaskId}`);
      })
      .catch((err: unknown) => {
        this.logger.error(
          `批量生成概念失败，taskId=${params.monthlyTaskId}`,
          err instanceof Error ? err.message : String(err),
        );
      });
  }
}
