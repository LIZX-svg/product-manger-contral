import { monthlyConceptInstructions } from '@shared/monthly-concept-prompt';
import { createHash } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { topics, type Brief, type Candidate, type Dossier, type ResearchFact, type TopicSummary } from '@shared/monthly-research';
import { deriveControlledTags, sauceCategoryPattern } from '../opportunity-items/controlled-tagging';
import { archiveArticles, sourceKey } from './research-archives';
import { allowsPolicyEvidence } from './policy-evidence';
const families = [
    ['膨化零食', '膨化', '挤压膨化', 'puffed snack', 'extruded snack'], ['脆片', 'crisps', 'chips', '薄脆'],
    ['豆类零食', '豆制零食', '豆脆', '豆干', '鹰嘴豆', '豆皮', 'legume snack', 'bean snack', 'pea snack', 'chickpea'],
    ['果冻', '蒟蒻', 'jelly', 'konjac'], ['饮料', '饮品', 'beverage', 'drink'], ['蛋白', 'protein'],
    ['乳制零食', '乳基', '奶酪', '乳品', 'dairy', 'cheese'], ['肉制零食', '肉脯', '肉干', '肉松', '肉条', '肉棒', '风干肉', '牛肉粒', '即食鸡胸', '鸡肉肠', '肉枣', 'jerky', 'biltong', 'meat stick', 'meat snack'],
    ['烘焙', '烤制', 'baked', 'bakery'], ['坚果', 'nuts', 'almond', 'cashew'], ['薯片', '马铃薯片', 'potato chips', 'potato crisps'],
    ['辣条', '调味面制品', 'spicy strips'], ['海苔', '紫菜', 'seaweed', 'nori'], ['软糖', 'gummies', 'gummy'],
    ['番茄', '西红柿', 'tomato'], ['豌豆', 'pea protein', 'green pea'], ['大豆', '黄豆', 'soy'], ['米饼', '米脆', 'rice cracker'],
    ['零食', '休闲食品', 'snack'], ['咖啡', 'coffee'], ['谷物棒', '能量棒', 'cereal bar', 'granola bar']
];
export function segmentsOf(value: string) { return [...new Set(value.split(/[,，、;；\n|]+/).map(x => x.trim()).filter(Boolean))]; }
const norm = (s: string) => s.normalize('NFKC').toLowerCase();
function containsTerm(text: string, term: string) {
    return term === '酱' ? sauceCategoryPattern.test(text) : text.includes(term);
}
function vocabulary(segment: string) {
    const tagGroups = deriveControlledTags({ title: segment, coreFacts: '' }).groups;
    const canonical = [...(tagGroups['食品品类'] || []), ...(tagGroups['营养与功能原料'] || []), ...(tagGroups['风味'] || [])];
    const terms = [segment, ...canonical, ...segment.split(/[\s/+与及]+/)].map(norm).filter(Boolean);
    if (['零食', '休闲食品', '零食大盘', 'snacks'].includes(norm(segment)))
        terms.push(...families.filter(g => g[0] !== '饮料' && g[0] !== '蛋白').flat());
    const inputTerms = [...terms];
    for (const group of families)
        if (group.some(term => inputTerms.some(s => s === term || group[0] !== '零食' && s.includes(term))))
            terms.push(...group);
    return [...new Set(terms)];
}
function classify(title: string, text: string, region: string): ResearchFact['topics'] {
    const out: ResearchFact['topics'] = [];
    if (/同比|环比|渗透率|销量|销售额|增长|market share|sales|growth|penetration/i.test(text))
        out.push('增长依据');
    const launches = /上市|推出|首发|上架|新品|launch|introduc|retail|铺货|开售|在售/i.test(text);
    if (launches)
        out.push('新品');
    if (launches || /品牌|单品|零售|品牌份额|brand|product/i.test(title)) {
        if (/海外|美国|欧洲|英国|日本|韩国|澳大利亚|加拿大|泰国|德国|法国|印尼|新加坡|北美|japan|europe|united states|australia|\bUK\b|\bUSA?\b/i.test(region + ' ' + text))
            out.push('海外标杆');
        if (/中国|国内|大陆|china|chinese/i.test(region + ' ' + text))
            out.push('国内标杆');
    }
    if (/风味|原料|配方|口味|口感|质构|原材料|flavou?r|texture|ingredient|formulation/i.test(text))
        out.push('风味和原料');
    if (/原始研究|样本|调查|对照试验|盲测|反证|未达预期|下降|同比下滑|survey|consumer panel|controlled trial|declined/i.test(text))
        out.push('原始研究与反证');
    return out.length ? out : ['其他研究'];
}
export async function investigate(db: PostgresJsDatabase, brief: Brief): Promise<Dossier> {
    const rows = await db.execute(sql `select i.id, stable_code as code,title, original_title,core_facts,original_core_facts,
    i.source_name,i.source_url,i.canonical_url,i.publish_date,i._created_at, i.data_statistical_period,region,event_region,
    verification_status,category_tags,flavor_tags,ingredient_tags,channel_tags,object_name,controlled_tagging,
    coalesce(s.cites,'[]') as cites, 'opportunity' as kind
    from opportunity_items i left join lateral (select jsonb_agg(jsonb_build_object('id',id,'title',article_title,'url',source_url,'period',data_statistical_period,'date',report_publish_date,'publisher',publisher) order by sort_order,id) cites from opportunity_item_sources where item_id=i.id) s on true
    where i.deleted_at is null and not i.is_demo order by i.stable_code`);
    const trends = await db.execute(sql `select id,'TREND-'||id as code,title,core_data as core_facts, implication as original_core_facts,source as source_name,category as object_name,_created_at,'trend' as kind from trend_signals where not is_preset order by id`);
    // Finalized research can contain original survey results. Treat archived proposals as secondary leads.
    // Snapshot copies and operational logs add no independent observations.
    const reports = await db.execute(sql `select r.id,'REPORT-'||r.id as code,c.name as title,
    concat_ws(' ',r.consumer_validation,r.benchmarks_and_competitors,r.survey_data::text,r.category_size::text,r.product_benchmark::text,r.benchmark_performance::text,r.brand_share::text,r.scale_status::text,r.social_media_volume::text) as core_facts,
    case when r.is_finalized then '已归档深研' else '在研底稿，事实待核实' end as source_name,c.category as object_name,r._created_at,'report' as kind
    from deep_research_reports r join concept_cards c on c.id=r.concept_id where not r.is_demo and r.deleted_at is null and not c.is_demo and c.deleted_at is null order by r.id`);
    const proposals = await db.execute(sql `select id,'PROPOSAL-'||id as code,name as title,category as object_name,
    concat_ws(' ',target_segment,segment_size,domestic_competitors,overseas_benchmark,industry_analysis::text) as core_facts,
    '历史提案，二手研究线索' as source_name,_created_at,'proposal' as kind from proposals where not is_demo order by id`);
    const denied = await db.execute(sql `select i.source_url,i.canonical_url,i.event_fingerprint,i.deleted_fingerprint,s.source_url as linked_url from opportunity_items i left join opportunity_item_sources s on s.item_id=i.id where i.deleted_at is not null or i.is_demo`);
    const blocked = new Set(denied.flatMap(r => [sourceKey(r.source_url), sourceKey(r.canonical_url), sourceKey(r.linked_url), String(r.event_fingerprint || ''), String(r.deleted_fingerprint || '')]).filter(Boolean));
    const publishers = await db.execute(sql `select source_name from intelligence_sources`);
    const archiveGaps: string[] = [];
    const raw = await archiveArticles(blocked, new Set(publishers.map(p => String(p.source_name))), archiveGaps);
    const bySegment = brief.segments.map(segment => ({ segment, terms: vocabulary(segment) }));
    const facts: ResearchFact[] = [], duplicates: Dossier['duplicates'] = [], seen = new Map<string, ResearchFact>();
    const explicit = new Set(brief.explicit);
    for (const r of [...rows, ...trends, ...reports, ...proposals, ...raw]) {
        const str = (key: string) => String(r[key] ?? '');
        if (!allowsPolicyEvidence({ title: str('title'), coreFacts: str('core_facts'), sourceUrl: str('source_url'), controlledTagging: r.controlled_tagging }))
            continue;
        const cites = (r.cites || []) as {
            id: string;
            title: string;
            url: string;
            period: string;
            date: string;
            publisher: string;
        }[];
        const body = [r.core_facts, r.original_core_facts, ...cites.map(c => c.title), ...(r.controlled_tagging as {
                evidence?: {
                    excerpt?: string;
                    quote?: string;
                }[];
            } | null)?.evidence?.map(e => e.excerpt || e.quote || '') || []].filter(Boolean).join(' ');
        const text = norm([r.title, r.original_title, r.object_name, body, r.category_tags, r.flavor_tags, r.ingredient_tags, JSON.stringify(r.controlled_tagging || {})].join(' '));
        const matched = bySegment.filter(x => x.terms.some(t => containsTerm(text, t)));
        const pinned = explicit.has(str('code')) || explicit.has(str('id'));
        if (!matched.length && !pinned)
            continue;
        const segments = matched.length ? matched.map(x => x.segment) : brief.segments;
        const key = sourceKey(r.canonical_url) || sourceKey(r.source_url) || str('code');
        const old = seen.get(key);
        if (old) {
            if (body && !old.quote.includes(body) && r.kind === 'raw')
                old.quote += '\n' + body;
            if (old.code !== str('code') && !old.aliases.includes(str('code')))
                old.aliases.push(str('code'));
            old.segments = [...new Set([...old.segments, ...segments])];
            old.citations.push(...cites.map(c => c.id), ...(r.archive ? [str('archive')] : []));
            duplicates.push({ code: str('code'), retained: old.code });
            continue;
        }
        const terms = matched.flatMap(x => x.terms);
        const sentences = body.split(/(?<=[。！？.!?])\s*|\n+/u).filter(Boolean);
        const related = sentences.filter(s => terms.some(t => containsTerm(norm(s), t)) || /销量|同比|推出|上市|增长|渠道|sales|launch|distribution/i.test(s));
        const region = [str('event_region'), str('region')].filter(x => x && x !== '未知').join(' / ');
        const subject = str('title') + ' ' + body;
        const indicators = [['销售额', /销售额|销售收入|sales value|revenue/i], ['销量', /销量|售出|unit sales|units sold/i], ['渗透率', /渗透率|penetration/i], ['资讯热度', /热度|声量|提及量|mentions/i]] as const;
        const f: ResearchFact = { id: str('id'), code: str('code'), kind: r.kind as ResearchFact['kind'], title: str('title'),
            quote: (related.length ? related : sentences).join(' '), source: str('source_name'), url: str('source_url'), ingested: str('_created_at'), published: str('publish_date'), period: str('data_statistical_period') || cites.find(c => c.period)?.period || '未披露', region,
            verified: str('verification_status') || 'unverified', categories: Array.isArray(r.category_tags) ? r.category_tags.filter((x): x is string => typeof x === 'string') : [], segments, aliases: [], citations: [...cites.map(c => c.id), ...(r.archive ? [str('archive')] : [])], topics: classify(str('title'), subject, region),
            marketStage: [/上市|开售|首发|launch/i.test(subject) ? '报道上市' : '', /新增.{0,8}门店|扩展至|渠道扩张|expanded distribution/i.test(subject) ? '提及渠道扩张' : '',
                /(?:销量|销售额|售出|sales|sold).{0,24}\d|\d[\d,.]*\s*(?:万包|万袋|units sold)/i.test(subject) ? '含商业表现数字，须核对统计对象' : ''].filter(Boolean).join('；') || '无商业表现依据',
            metric: indicators.filter(([, regex]) => regex.test(subject)).map(([label]) => label).join('、') || '未说明', channel: str('channel_tags') || '未披露' };
        seen.set(key, f);
        for (const cite of cites) {
            const u = sourceKey(cite.url);
            if (u && !seen.has(u))
                seen.set(u, f);
        }
        facts.push(f);
    }
    const invalid = brief.explicit.filter(code => !facts.some(f => f.code === code || f.id === code || f.aliases.includes(code)));
    if (invalid.length)
        throw new BadRequestException('指定资料无效、不可用或超出国内法规范围：' + invalid.join('、'));
    return { brief, scanned: rows.length + trends.length + reports.length + proposals.length + raw.length, duplicates, facts, missing: archiveGaps.concat(bySegment.flatMap(({ segment }) => topics.filter(t => !facts.some(f => f.segments.includes(segment) && f.topics.includes(t))).map(t => segment + ' / ' + t))), priorRuns: [], added: [], changed: [] };
}
type Parse = (context: string, schema: string) => Promise<unknown>;
// Wait for outstanding workers before releasing the run lock, including on failure.
export async function parallelMap<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
    const results: R[] = [];
    let cursor = 0, stopped = false;
    async function worker() {
        while (!stopped && cursor < items.length) {
            const i = cursor++;
            try { results[i] = await run(items[i]); }
            catch (error) { stopped = true; throw error; }
        }
    }
    const workers = await Promise.allSettled(Array.from({length: Math.min(limit, items.length)}, worker));
    for (const w of workers) if (w.status === 'rejected') throw w.reason;
    return results;
}
function packs(parts: string[], budget: number) {
    const result: string[][] = [];
    let part: string[] = [], size = 0;
    for (const line of parts) {
        if (size + line.length > budget && part.length) {
            result.push(part);
            part = [];
            size = 0;
        }
        part.push(line);
        size += line.length;
    }
    if (part.length)
        result.push(part);
    return result;
}
function fitSummary(text: string, budget: number): string {
    if (text.length <= budget) return text;
    const start = text.slice(0, budget - 1);
    const boundary = Math.max(start.lastIndexOf('。'), start.lastIndexOf('；'), start.lastIndexOf('\n'));
    return (boundary >= budget / 2 ? start.slice(0, boundary + 1) : start) + '…';
}

async function summaryOf(context: string, instruction: string, limit: number, parse: Parse) {
    const result = await parse(context, '返回 {summary:string}。' + instruction);
    const summary = (result as {summary?: unknown} | null)?.summary;
    if (typeof summary === 'string' && summary.trim()) return fitSummary(summary.trim(), limit);
    // Preserve attributed source text when the provider returns an empty or malformed field.
    const lines = context.split('\n').filter(Boolean);
    const excerpt = lines.map(line => fitSummary(line, Math.max(60, Math.floor((limit - 12) / lines.length)))).join('\n');
    return fitSummary('资料摘录：\n' + excerpt, limit);
}

async function digest(lines: string[], parse: Parse, parallel = 3): Promise<string> {
    lines = lines.flatMap(line => line.match(/[\s\S]{1,12000}/g) || []);
    while (lines.join('\n').length > 16000) {
        const batches = packs(lines, 15000);
        lines = await parallelMap(batches, parallel, batch =>
            summaryOf(batch.join('\n'), '按资料编号归并事实、范围、指标、反证及缺口。保留罕见案例、具体产品和对应编号。最多1200字，不推断畅销或购买意愿。', 1600, parse));
    }
    return lines.join('\n');
}
const evidenceSignals: Partial<Record<ResearchFact['topics'][number], RegExp>> = {
    '增长依据': /(?:销量|销售额|市场份额|同比|环比|增长|渗透率|sales|revenue|growth).{0,24}\d|\d[.,\d]*\s*[%％]/i,
    '国内标杆': /中国|国内|大陆|上架|旗舰店|在售|零售|china/i,
    '海外标杆': /上市|上架|规格|零售|推出|launch|retail|flavou?r|pack/i,
    '新品': /新品|上市|推出|首发|开发|launch|introduc/i,
    '风味和原料': /风味|原料|口感|质构|配方|flavou?r|texture|ingredient/i,
    '原始研究与反证': /原始研究|样本|调查|对照|盲测|下降|反证|未达|survey|trial|declin/i,
};

function topicEvidence(facts: ResearchFact[], segment: string, topic: ResearchFact['topics'][number], preferred: string[], explicit: Set<string>, budget: number) {
    const pattern = evidenceSignals[topic];
    const terms = vocabulary(segment);
    const scores = facts.map(fact => {
        const pinned = [fact.code, fact.id, ...fact.aliases].some(code => explicit.has(code));
        const heading = norm([fact.title, ...fact.categories].join(' '));
        const subject = norm(fact.title + ' ' + fact.quote);
        const matchingContext = preferred.some(term => subject.includes(term));
        const score = (pinned ? 1000 : 0) + (terms.some(term => containsTerm(heading, term)) ? 12 : 0)
            + (matchingContext ? 6 : 0) + (fact.verified === 'verified' ? 5 : 0)
            + (pattern?.test(fact.quote) ? 4 : 0) + (fact.region ? 2 : 0)
            + (!['未披露', ''].includes(fact.period) ? 2 : 0);
        return {fact, pinned, score};
    }).sort((a, b) => b.score - a.score || b.fact.published.localeCompare(a.fact.published));
    const counts = new Map<string, number>();
    const ranked = scores.map(item => {
        const source = item.fact.source.trim().toLowerCase() || item.fact.code;
        const count = counts.get(source) ?? 0;
        counts.set(source, count + 1);
        return { ...item, adjusted: item.score - (item.pinned ? 0 : count * 3) };
    }).sort((a, b) => b.adjusted - a.adjusted);
    const lines = ['资料摘录：'];
    let remaining = budget - lines[0].length;
    for (const {fact, pinned} of ranked) {
        const sentences = fact.quote.split(/(?<=[。！？.!?])\s*|\n+/u).map(s => s.trim()).filter(Boolean);
        const best = sentences.find(s => pattern?.test(s)) || sentences[0] || '';
        const next = sentences.find(s => s !== best && terms.some(term => containsTerm(norm(s), term)));
        const quote = fitSummary(next ? best + ' ' + next : best, pinned ? 230 : 155);
        const scope = [fact.region, fact.channel, fact.period].filter(s => s && s !== '未披露').map(s => fitSummary(s, 48)).join(' / ');
        const line = [fact.code, fitSummary(fact.title, 110), scope, quote].filter(Boolean).join(' ｜ ');
        if (line.length + 1 > remaining) continue;
        lines.push(line);
        remaining -= line.length + 1;
        if (remaining < 120) break;
    }
    return lines.join('\n');
}

export async function summarize(d: Dossier, parse: Parse, previous: TopicSummary[] = [], progress?: (done: number, total: number, group?: TopicSummary) => Promise<void>) {
    const work = d.brief.segments.flatMap(segment => topics.map(topic => ({
        segment, topic, facts: d.facts.filter(f => f.segments.includes(segment) && f.topics.includes(topic))
    }))).filter(item => item.facts.length);
    // Large dossiers use attributed excerpts to keep model time independent of the source volume.
    // The full facts and each theme's complete source list stay in the research dossier.
    const useExcerpts = d.facts.length > 120 || d.facts.reduce((size, f) => size + f.quote.length, 0) > 100_000;
    const version = useExcerpts ? 'source-excerpts-v1:' : 'source-batches-v2:';
    const focusTerms = useExcerpts ? [...new Set([...new Intl.Segmenter('zh').segment(norm(d.brief.focus))]
        .flatMap(item => item.isWordLike && item.segment.length >= 2 ? [item.segment] : [])
        .filter(term => !/^(?:围绕|探索|对比|资料|明确|方向|优先|产品|主要|不同|目前|进行|依据|范围|允许|避免|已有|具备|考虑|面向|以及)$/.test(term)))].slice(0, 30) : [];
    const explicit = new Set(d.brief.explicit);
    // Facts with exactly the same research destinations can share the first reduction.
    // Keep each topic's own interpretation, fingerprint and full source list.
    const memberships = new Map<ResearchFact, number[]>();
    if (!useExcerpts) work.forEach((group, i) => group.facts.forEach(f => {
        const destinations = memberships.get(f) || [];
        destinations.push(i);
        memberships.set(f, destinations);
    }));
    const partitions = new Map<string, ResearchFact[]>();
    for (const [fact, destinations] of memberships) {
        const key = destinations.join(',');
        const partition = partitions.get(key) || [];
        partition.push(fact);
        partitions.set(key, partition);
    }
    const reductions = new Map<string, Promise<string>>();
    function reducePartition(key: string, facts: ResearchFact[]) {
        let result = reductions.get(key);
        if (!result) {
            const lines = facts.flatMap(f => (f.quote.match(/[\s\S]{1,2200}/g) || ['']).map(q =>
                JSON.stringify([f.code, f.title, f.region, f.period, f.metric, f.channel, f.marketStage, q])));
            result = digest(lines, parse);
            reductions.set(key, result);
        }
        return result;
    }
    const summarizeTopic = async (index: number): Promise<TopicSummary> => {
        const { segment, topic, facts } = work[index];
        const sourceFields = facts.map(f => [f.code, f.title, f.quote, f.region, f.channel, f.period, f.metric, f.marketStage, f.verified, f.published]);
        const fingerprintInput = useExcerpts
            ? [focusTerms, d.brief.explicit, sourceFields, facts.map(f => [f.source, f.categories, f.aliases])]
            : sourceFields;
        const fingerprint = version + createHash('sha256').update(JSON.stringify(fingerprintInput)).digest('hex');
        const reusable = previous.find(g => g.segment === segment && g.topic === topic && g.fingerprint === fingerprint);
        if (reusable) return { ...reusable };
        const codes = facts.map(f => f.code);
        if (useExcerpts) return { segment, topic, fingerprint, codes, text: topicEvidence(facts, segment, topic, focusTerms, explicit, 2400) };
        const relevant = [...partitions].filter(([key]) => key.split(',').includes(String(index)));
        const lines = await parallelMap(relevant, 3, ([key, facts]) => reducePartition(key, facts));
        const basis = await digest(lines.flatMap(line => line.split('\n')), parse);
        const instruction = topic === '增长依据' ? '逐项分开市场、细分、大盘、渠道、观察期、销量、销售额、渗透率、资讯热度和对照。缺项标记未知，不合并口径。'
            : topic.endsWith('标杆') ? '列出具体品牌单品、市场、卖点、原料、形态、口感、规格、价位、渠道、可借鉴做法。分别列上市、扩张及实际销售证据。品牌自述和上市新闻不是销量依据。'
                : '提取具体变化、它可能改善的体验、创新灵感或技术线索，区分已观察到的商业表现。';
        const text = await summaryOf(basis, instruction + ' 保留来源编号和未知项，勿补造事实。总长不超过1800字。', 2400, parse);
        return { segment, topic, fingerprint, text, codes };
    };
    await progress?.(0, work.length);
    let completed = 0;
    let checkpoint = Promise.resolve();
    return parallelMap(work.map((_, index) => index), 5, async index => {
        const group = await summarizeTopic(index);
        const done = ++completed;
        checkpoint = checkpoint.then(() => progress?.(done, work.length, group));
        await checkpoint;
        return group;
    });
}
type CandidateCheck = { candidate: Candidate } | { error: string };
type Compared = { name: string; outcome: string; reason: string };

function checkCandidate(raw: Candidate, d: Dossier, history: string[]): CandidateCheck {
    if (!raw || typeof raw !== 'object') return { error: '候选不是对象' };
    const c = { ...raw };
    if (!history.length && !c.previous) c.previous = '首次跟踪，暂无往期方向';
    const segments = d.brief.segments;
    const segment = typeof c.segment === 'string' ? norm(c.segment.trim()) : '';
    const canonical = segments.find(s => norm(s.trim()) === segment) || (!segment && segments.length === 1 ? segments[0] : undefined);
    if (!canonical) return { error: 'segment 必须取自本期跟踪品类：' + segments.join('、') };
    c.segment = canonical;
    for (const key of ['name', 'entry', 'reference', 'familiar', 'change', 'occasion', 'purchase', 'unknown', 'test', 'previous'] as const) {
        if (typeof c[key] !== 'string' || !c[key].trim()) return { error: '缺少字段 ' + key };
        c[key] = c[key].trim();
    }
    if (!Array.isArray(c.edges)) return { error: 'edges 必须是证据关系列表' };
    for (const edge of c.edges) {
        if (!edge || typeof edge !== 'object') return {error: '证据关系不是对象'};
        const source = d.facts.find(f => f.code === edge.code && f.segments.includes(c.segment));
        if (!source) return {error: '来源编号不属于该跟踪品类：' + String(edge.code)};
        if (!['growth','entry','difference','purchase'].includes(edge.claim) || !['支持','部分支持','反证'].includes(edge.relation) ||
            typeof edge.basis !== 'string' || !edge.basis.trim() || typeof edge.boundary !== 'string' || !edge.boundary.trim())
            return {error: '证据关系的主张、类型、依据或边界无效'};
        if (edge.relation !== '支持') continue;
        if (edge.claim === 'purchase' && !/购买选择测试|购买意愿调查|复购率|购买实验|购买意向测试|purchase intent|repeat purchase/i.test(source.quote)) {
            edge.relation = '部分支持';
            edge.boundary += '；对本概念的购买选择仍待验证';
        }
        if (edge.claim === 'growth' && (/大盘|整体市场|全行业/.test(source.title) && !norm(source.title).includes(norm(c.segment)) || !source.topics.includes('增长依据'))) {
            edge.relation = '部分支持';
            edge.boundary += '；不能直接确认目标细分增长';
        }
    }
    return { candidate: c };
}

export async function plan(d: Dossier, groups: TopicSummary[], count: number, history: string[], parse: Parse, generationPrompt?: string) {
    const generationInstructions = monthlyConceptInstructions(generationPrompt);
    // Each theme receives its own space, independently of frequency.
    const catalog = groups.map(g => [g.segment, g.topic, g.text]);
    const schema = '返回 {candidates:[{name,segment,entry,reference,familiar,change,occasion,purchase,unknown,test,previous,edges:[{code,claim,relation,basis,boundary}]}],compared:[{name,outcome,reason}]}。先提出并横向比较一组备选，再选定指定数量。compared记录实际考虑后合并、放弃或仅保留为素材的方向及体验、替代品或购买理由方面的原因。segment 必须逐字使用 brief.segments 内的一个品类名，具体细分写入 entry。edges 必须为数组。仅在确实没有证据的探索性主张时返回空数组。name只写产品本身。reference注明具体竞品或真实替代类别；familiar写保留的体验；change写消费者可感知的差异；purchase是购买假设；test按未知选验证方法。previous说明与往期取舍及重开依据。仅在有新增证据或具体体验改进时允许跨月延续旧方向，此时返回 continuation:{priorConceptId,newEvidence:[来源编号],improvement:具体改进或重开理由}。相同产品仅改口味合并，风味确有证据时才保留。无法形成不同提案则少给，不凑数。edges仅引用主题资料中真实的来源编号，claim仅限growth/entry/difference/purchase，relation仅限支持/部分支持/反证。增长须给细分、市场、渠道、时期、指标及对照；资料仅大盘时保留细分缺口。新品报道不能证明畅销、铺货或购买意愿。基底/形态/口感/规格/价位/渠道和标杆分开比较。优先有证据的头部品牌。不得以现有资源适配筛选或强制定量健康指标。';
    const quantity = '本期目标为 ' + count + ' 个有具体差异的产品方向。优先充分探索不同替代对象、基底、形态和核心体验；市场已验证部分与新假设分开。若确实不足，请在 shortfallReason 字段说明缺口。';
    const catalogLines = catalog.map(x => x.join(' / '));
    const totalLength = catalogLines.join('\n').length;
    const excerpts = groups.some(group => group.fingerprint?.startsWith('source-excerpts-v1:'));
    const [themes, historyDigest] = await Promise.all([
        excerpts
            ? groups.map(g => [g.segment, g.topic, fitSummary(g.text, Math.min(2400, Math.max(360, Math.floor(30000 / groups.length))))])
            : totalLength > 18000 ? digest(catalogLines, parse) : catalog,
        digest(history, parse),
    ]);
    const specifiedEvidence = d.facts.filter(f => d.brief.explicit.some(code => code === f.code || code === f.id || f.aliases.includes(code)))
        .map(f => ({ code: f.code, segments: f.segments, title: f.title, quote: fitSummary(f.quote, 1400) }));
    const context = JSON.stringify({ count, brief: d.brief, generationInstructions, themes, specifiedEvidence, gaps: d.missing, history: historyDigest });
    const response = await parse(context, schema + quantity) as {
        shortfallReason?: string;
        candidates?: Candidate[];
        compared?: {
            name: string;
            outcome: string;
            reason: string;
        }[];
    };
    if (!Array.isArray(response?.candidates)) throw new Error('模型未返回候选列表，可在研究底稿继续本批生成');
    if (!response.candidates.length || response.candidates.length > count) {
        const reason = typeof response.shortfallReason === 'string' ? response.shortfallReason.trim() : '';
        throw new Error('本次返回 ' + response.candidates.length + ' 个候选，目标 ' + count + ' 个。本批未保存概念卡。' + (reason ? '原因：' + reason : '可在研究底稿补充研究方向和依据后继续。'));
    }
    const compared: Compared[] = Array.isArray(response.compared) ? response.compared.filter(x => x?.name && x?.reason && x?.outcome) : [];
    const checked = response.candidates.map(c => checkCandidate(c, d, history));
    const invalid = checked.flatMap((result, index) => 'error' in result ? [{index, candidate: response.candidates![index], error: result.error}] : []);
    if (invalid.length) {
        // Keep the accepted rows in memory. Repair only rejected rows, identified by their original slot and product.
        const repairSchema = '返回 {repairs:[{index,candidate}]}。只修正 invalid 列出的字段和格式。index 和已有产品名原样返回。segment 只能逐字取自 brief.segments。不得把不相关产品转入选定品类或删除不合法的引用来绕过检查；不能用原始资料修复的候选请跳过。candidate 返回原候选的完整字段，edges 为 [{code,claim,relation,basis,boundary}]；claim 仅限 growth/entry/difference/purchase，relation 仅限 支持/部分支持/反证。';
        const repair = await parse(JSON.stringify({brief:d.brief, generationInstructions, themes, specifiedEvidence, invalid}), repairSchema)
            .catch(() => null) as {repairs?: {index: number; candidate: Candidate}[]} | null;
        if (Array.isArray(repair?.repairs)) {
            for (const item of invalid) {
                const matches = repair.repairs.filter(r => r?.index === item.index);
                if (matches.length !== 1) continue;
                const fix = matches[0].candidate;
                if (typeof item.candidate?.name === 'string' && item.candidate.name.trim() && (typeof fix?.name !== 'string' || fix.name.trim() !== item.candidate.name.trim())) continue;
                const result = checkCandidate(fix, d, history);
                // A repair of an existing nonempty but invalid citation list must retain evidence.
                if ('candidate' in result && !result.candidate.edges.length && !(Array.isArray(item.candidate?.edges) && item.candidate.edges.length === 0)) continue;
                checked[item.index] = result;
            }
        }
    }
    const signatures = new Set<string>();
    const candidates = checked.flatMap((result, i) => {
        if ('error' in result) {
            compared.push({name:response.candidates![i]?.name || '方向 ' + (i+1), outcome:'未选用', reason:result.error});
            return [];
        }
        const c = result.candidate;
        const signature = norm(c.reference + c.familiar + c.change + c.purchase).replace(/\s/g, '');
        if (signatures.has(signature)) return [];
        signatures.add(signature);
        return [{ ...c, id: 'C' + (i + 1) }];
    });
    const rejected = checked.filter(r => 'error' in r);
    if (!candidates.length) throw new Error('本次没有通过校验的候选。' + [...new Set(rejected.map(r => r.error))].join('；'));
    const shortfallReason = [typeof response.shortfallReason === 'string' ? response.shortfallReason.trim() : '',
        rejected.length ? rejected.length + ' 个候选的品类或资料未通过校验，原因见候选比较。' : ''].filter(Boolean).join(' ');
    return { candidates, shortfallReason, compared };
}
