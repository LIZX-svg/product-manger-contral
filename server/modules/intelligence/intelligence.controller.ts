import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { IntelligenceService } from './intelligence.service';
import { CollectDto } from './dto/collect.dto';
import { CollectorService } from './collector.service';
import { CollectionJobsService } from './collection-jobs.service';
import { IntelligenceSchedulerService } from './intelligence-scheduler.service';
import { IftSchedulerService } from './ift-scheduler.service';
import { FoodNavigatorSchedulerService } from './foodnavigator-scheduler.service';
import { NutraIngredientsSchedulerService } from './nutraingredients-scheduler.service';
import { FoodIngredientsFirstSchedulerService } from './food-ingredients-first-scheduler.service';
import { SnackAndBakerySchedulerService } from './snackandbakery-scheduler.service';
import { FoodDiveSchedulerService } from './fooddive-scheduler.service';
import { FoodailySchedulerService } from './foodaily-scheduler.service';
import { CandyIndustrySchedulerService } from './candy-industry-scheduler.service';
import { FoodTalksSchedulerService } from './foodtalks-scheduler.service';
import { CreateSourceDto } from './dto/create-source.dto';
import { UpdateSourceDto } from './dto/update-source.dto';
import { StartCheckRunDto } from './dto/start-check-run.dto';
import { FinishCheckRunDto } from './dto/finish-check-run.dto';
import type {
  IntelligenceSource,
  IntelligenceCheckRun,
  CollectionResult as CollectionResultType,
  TranslatePendingResponse,
  DailyCheckConfig,
  CollectionJob,
} from '@shared/api.interface';

@Controller('api/intelligence')
export class IntelligenceController {
  constructor(
    private readonly intelligenceService: IntelligenceService,
    private readonly collectorService: CollectorService,
    private readonly collectionJobs: CollectionJobsService,
    private readonly scheduler: IntelligenceSchedulerService,
    private readonly foodTalksScheduler: FoodTalksSchedulerService,
    private readonly candyIndustryScheduler: CandyIndustrySchedulerService,
    private readonly iftScheduler: IftSchedulerService,
    private readonly foodNavigatorScheduler: FoodNavigatorSchedulerService,
    private readonly nutraIngredientsScheduler: NutraIngredientsSchedulerService,
    private readonly foodIngredientsFirstScheduler: FoodIngredientsFirstSchedulerService,
    private readonly snackAndBakeryScheduler: SnackAndBakerySchedulerService,
    private readonly foodDiveScheduler: FoodDiveSchedulerService,
    private readonly foodailyScheduler: FoodailySchedulerService,
  ) {}

  /* ────────────── Sources ────────────── */

  @Get('sources')
  async findAllSources(): Promise<IntelligenceSource[]> {
    return this.intelligenceService.findAllSources();
  }

  @UseGuards(JwtAuthGuard)
  @Post('sources')
  async createSource(@Body() dto: CreateSourceDto): Promise<IntelligenceSource> {
    return this.intelligenceService.createSource(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('sources/:id')
  async updateSource(
    @Param('id') id: string,
    @Body() dto: UpdateSourceDto,
  ): Promise<IntelligenceSource> {
    return this.intelligenceService.updateSource(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('sources/:id/toggle')
  async toggleSourceStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
  ): Promise<IntelligenceSource> {
    return this.intelligenceService.toggleSourceStatus(id, body.status);
  }

  @Get('sources/stats')
  async getSourceStats(): Promise<{
    total: number;
    active: number;
    paused: number;
    byAccessMethod: Record<string, number>;
    byTechnicalStatus: Record<string, number>;
  }> {
    return this.intelligenceService.getSourceStats();
  }

  @UseGuards(JwtAuthGuard)
  @Post('sources/:id/test')
  async testSource(
    @Param('id') id: string,
  ): Promise<{
    httpStatus: number;
    contentType: string;
    itemCount: number;
    durationMs: number;
    error?: string;
  }> {
    return this.intelligenceService.testSource(id);
  }

  /* ────────────── Check Runs ────────────── */

  @Get('check-runs')
  async findCheckRuns(
    @Query('limit') limit?: string,
  ): Promise<IntelligenceCheckRun[]> {
    const parsedLimit: number = limit ? Number(limit) : 10;
    return this.intelligenceService.findCheckRuns(parsedLimit);
  }

  @Get('check-runs/latest')
  async findLatestCheckRun(): Promise<IntelligenceCheckRun | null> {
    return this.intelligenceService.findLatestCheckRun();
  }

  @UseGuards(JwtAuthGuard)
  @Post('check-runs/start')
  async startCheckRun(@Body() dto: StartCheckRunDto): Promise<{ id: string }> {
    return this.intelligenceService.startCheckRun(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('check-runs/:id/finish')
  async finishCheckRun(
    @Param('id') id: string,
    @Body() dto: FinishCheckRunDto,
  ): Promise<void> {
    return this.intelligenceService.finishCheckRun(id, dto);
  }

  /* ────────────── Config ────────────── */

  @Get('config')
  async getDailyCheckConfig(): Promise<DailyCheckConfig> {
    const config = await this.intelligenceService.getDailyCheckConfig(this.scheduler.getConfig());
    return { ...config, foodTalksSchedule: await this.foodTalksScheduler.getConfig(), candyIndustrySchedule: await this.candyIndustryScheduler.getConfig(), iftSchedule: await this.iftScheduler.getConfig(), foodNavigatorSchedule: await this.foodNavigatorScheduler.getConfig(), nutraIngredientsSchedule: await this.nutraIngredientsScheduler.getConfig(), foodIngredientsFirstSchedule: await this.foodIngredientsFirstScheduler.getConfig(), snackAndBakerySchedule: await this.snackAndBakeryScheduler.getConfig(), foodDiveSchedule: await this.foodDiveScheduler.getConfig(), foodailySchedule: await this.foodailyScheduler.getConfig() };
  }

  @UseGuards(JwtAuthGuard)
  @Patch('config/website-schedule')
  async updateWebsiteSchedule(@Body() body: unknown): Promise<DailyCheckConfig> {
    this.scheduler.updateWebsiteSchedule(body);
    return this.getDailyCheckConfig();
  }

  @Get('collection-jobs/active')
  getActiveCollection(): CollectionJob | null {
    return this.collectionJobs.getActive();
  }

  @Get('collection-jobs/:id')
  getCollectionJob(@Param('id') id: string): CollectionJob {
    return this.collectionJobs.get(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('collection-jobs')
  startCollection(@Req() req: { user: { id: string } }, @Body() body: CollectDto = {}): CollectionJob {
    return this.collectionJobs.start(body.sourceIds, req.user.id);
  }

  /* ────────────── Collection ────────────── */

  @UseGuards(JwtAuthGuard)
  @Post('collect')
  async collect(
    @Req() req: { user: { id: string } },
    @Body() body: CollectDto = {},
  ): Promise<CollectionResultType> {
    const userId = req.user.id;
    return this.collectorService.runCollection(body.sourceIds, userId);
  }

  /* ────────────── Translation ────────────── */

  @UseGuards(JwtAuthGuard)
  @Post('translate-pending')
  async translatePending(
    @Body() body: { maxCount?: number } = {},
  ): Promise<TranslatePendingResponse> {
    return this.intelligenceService.translatePendingItems(body.maxCount ?? 50);
  }

  @UseGuards(JwtAuthGuard)
  @Post('translate-governance')
  async translateGovernance(
    @Body() body: { maxCount?: number } = {},
  ): Promise<{
    total: number;
    translated: number;
    failed: number;
    items: Array<{
      id: string;
      stableCode: string;
      titleBefore: string;
      titleAfter: string;
    }>;
  }> {
    return this.intelligenceService.translateGovernanceBatch(body.maxCount ?? 50);
  }
}
