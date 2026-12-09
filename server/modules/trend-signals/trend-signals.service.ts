import { Injectable, Inject, Logger, OnModuleInit, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE } from '../../database/db.module';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { trendSignals } from '../../database/schema';
import { eq, desc, count } from 'drizzle-orm';
import type { TrendSignal, TrendSignalListResponse, CreateTrendSignalRequest } from '@shared/api.interface';

@Injectable()
export class TrendSignalsService implements OnModuleInit {
  private readonly logger = new Logger(TrendSignalsService.name);

  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.seedPresetData();
    } catch (error: unknown) {
      this.logger.error('预置趋势信号初始化失败', error as Error);
    }
  }

  private async seedPresetData(): Promise<void> {
    const presetCountResult: { count: number }[] = await this.db
      .select({ count: count() })
      .from(trendSignals)
      .where(eq(trendSignals.isPreset, true));
    const presetCount: number = presetCountResult[0]?.count ?? 0;

    if (presetCount > 0) {
      this.logger.log(`预置趋势信号已存在（${presetCount} 条），跳过初始化`);
      return;
    }

    const presetData: Omit<CreateTrendSignalRequest & { isPreset: boolean }, never>[] = [
      {
        title: '女性周期健康趋势',
        source: 'Innova Market Insights',
        coreData: '全球范围内，女性健康相关食品饮料新品发布量近3年增长47%，其中补铁/气血类产品增速最快，年复合增长率达32%',
        implication: '可重点布局经期友好型零食，如补铁软糖、五红气血丸等',
        category: '女性健康',
        isPreset: true,
      },
      {
        title: '情绪与睡眠赛道',
        source: 'Mintel',
        coreData: '68%的中国城市消费者表示有睡眠困扰，GABA和L-茶氨酸相关产品市场规模预计2025年突破80亿元',
        implication: '功能性助眠零食潜力巨大，可做GABA软糖、茶氨酸压片',
        category: '情绪睡眠',
        isPreset: true,
      },
      {
        title: '美容内服市场',
        source: '英敏特',
        coreData: '中国美容食品市场年增长率15%，胶原蛋白肽产品占比45%，玻尿酸食品2021年合法化后增速达67%',
        implication: '美容内服是高增长赛道，胶原蛋白+玻尿酸复合配方机会大',
        category: '美容内服',
        isPreset: true,
      },
      {
        title: 'GLP-1营养补充',
        source: '行业白皮书',
        coreData: 'GLP-1类药物使用者中，73%担心营养摄入不足，蛋白质和维生素补充需求迫切，相关补充剂市场预计3年内达50亿元',
        implication: '瞄准GLP-1使用者的高蛋白、全营养零食是蓝海赛道',
        category: '体重管理',
        isPreset: true,
      },
      {
        title: '屏幕护眼趋势',
        source: 'Innova',
        coreData: '中国近视人口超7亿，叶黄素/蓝莓相关护眼产品年增速28%，儿童护眼零食增速达41%',
        implication: '护眼功能性零食市场空间大，可做叶黄素软糖、蓝莓咀嚼片',
        category: '护眼',
        isPreset: true,
      },
      {
        title: '肠道益生菌',
        source: '欧睿',
        coreData: '中国益生菌市场规模超千亿，零食化产品增速最快，益生菌糖果/巧克力/膨化品类年增35%',
        implication: '益生菌+零食形态跨界组合机会多',
        category: '肠道健康',
        isPreset: true,
      },
      {
        title: '体重管理/高蛋白',
        source: 'Mintel',
        coreData: '高蛋白零食市场年增22%，植物基蛋白增速高于动物基，鹰嘴豆、蚕豆等豆类原料受欢迎',
        implication: '植物基高蛋白膨化零食是增长最快的品类',
        category: '高蛋白',
        isPreset: true,
      },
      {
        title: '膨化健康化',
        source: '行业白皮书',
        coreData: '健康膨化食品占膨化食品整体市场份额从2020年的8%升至2023年的18%，鹰嘴豆、红薯、魔芋等原料增速超100%',
        implication: '健康化是膨化品类最大趋势，豆类和薯类再造是核心方向',
        category: '膨化健康化',
        isPreset: true,
      },
    ];

    await this.db.insert(trendSignals).values(presetData);
    this.logger.log(`预置趋势信号初始化完成，共插入 ${presetData.length} 条`);
  }

  async findAll(category?: string): Promise<TrendSignalListResponse> {
    const whereCondition = category
      ? eq(trendSignals.category, category)
      : undefined;

    const baseQuery = whereCondition
      ? this.db.select().from(trendSignals).where(whereCondition)
      : this.db.select().from(trendSignals);

    const rows: typeof trendSignals.$inferSelect[] = await baseQuery
      .orderBy(desc(trendSignals.createdAt));

    const items: TrendSignal[] = rows.map((row: typeof trendSignals.$inferSelect): TrendSignal => ({
      id: row.id,
      title: row.title,
      source: row.source,
      coreData: row.coreData,
      implication: row.implication,
      category: row.category,
      isPreset: row.isPreset,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    const totalResult: { count: number }[] = whereCondition
      ? await this.db.select({ count: count() }).from(trendSignals).where(whereCondition)
      : await this.db.select({ count: count() }).from(trendSignals);
    const total: number = totalResult[0]?.count ?? 0;

    return { items, total };
  }

  async create(dto: CreateTrendSignalRequest): Promise<TrendSignal> {
    const inserted: typeof trendSignals.$inferSelect[] = await this.db
      .insert(trendSignals)
      .values({
        title: dto.title,
        source: dto.source,
        coreData: dto.coreData,
        implication: dto.implication,
        category: dto.category,
        isPreset: false,
      })
      .returning();

    const row: typeof trendSignals.$inferSelect = inserted[0];
    return {
      id: row.id,
      title: row.title,
      source: row.source,
      coreData: row.coreData,
      implication: row.implication,
      category: row.category,
      isPreset: row.isPreset,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async remove(id: string): Promise<void> {
    const deleted: { id: string }[] = await this.db
      .delete(trendSignals)
      .where(eq(trendSignals.id, id))
      .returning({ id: trendSignals.id });

    if (deleted.length === 0) {
      throw new NotFoundException('趋势信号不存在');
    }
  }
}
