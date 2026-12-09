import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  UploadedFile,
  ParseUUIDPipe,
  Res,
  StreamableFile,
  NotFoundException,
  BadRequestException,
  UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ConceptsService } from './concepts.service';
import { ArrayMinSize, ArrayUnique, IsArray, IsObject, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import type { Response } from 'express';
import { conceptWordDownload } from './concept-word';
import { FileInterceptor } from '@nestjs/platform-express';
import { AiService } from '../../ai-service/ai.service';
import { draftMonthlyFocusFromImage, MONTHLY_FOCUS_IMAGE_LIMIT, type MonthlyFocusImage } from './monthly-focus-image';
import { regulatoryReview } from './regulatory-review';
import { ConceptListQueryDto } from './dto/concept-list-query.dto';
import { CreateConceptDto } from './dto/create-concept.dto';
import { UpdateConceptDto } from './dto/update-concept.dto';
import { BatchCreateConceptsDto } from './dto/batch-create-concepts.dto';
import { ScreeningDecisionDto } from './dto/screening-decision.dto';
import { UpdateTaskGenerationDto } from './dto/update-task-generation.dto';
import { CreateDecisionRecordDto } from './dto/create-decision-record.dto';
import { DecisionActionDto } from './dto/decision-action.dto';
import { CreateMonthlyTaskDto } from '../monthly-tasks/dto/create-monthly-task.dto';
import type {
  ConceptCard,
  ConceptCardListResponse,
  DecisionRecord,
} from '@shared/api.interface';

interface RequestWithUser {
  user: { id: string; name: string };
}

class ExportConceptWordDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  ids?: string[];

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ConceptListQueryDto)
  filters?: ConceptListQueryDto;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  excludedIds?: string[];
}

@Controller('api/concepts')
export class ConceptsController {
  constructor(
    private readonly conceptsService: ConceptsService,
    private readonly aiService: AiService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('research/focus-from-image')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MONTHLY_FOCUS_IMAGE_LIMIT, fields: 2, files: 1, fieldSize: 16 * 1024 } }))
  focusFromImage(@UploadedFile() image: MonthlyFocusImage | undefined, @Body('categories') categories: unknown, @Body('focus') focus: unknown) {
    return draftMonthlyFocusFromImage(this.aiService, image, categories, focus);
  }

  @UseGuards(JwtAuthGuard)
  @Post('export-word')
  async exportWord(@Body() dto: ExportConceptWordDto, @Res({ passthrough: true }) response: Response) {
    if (Boolean(dto.ids) === Boolean(dto.filters) || (dto.excludedIds && !dto.filters)) {
      throw new BadRequestException('请选择概念卡或按筛选结果导出');
    }
    const ids = dto.filters
      ? await this.conceptsService.matchingConceptIds(dto.filters, dto.excludedIds?.map(id => id.toLowerCase()))
      : [...new Set(dto.ids!.map(id => id.toLowerCase()))];
    if (!ids.length) throw new NotFoundException('没有符合当前条件的概念卡');
    const cards: ConceptCard[] = [];
    for (let index = 0; index < ids.length; index += 40) {
      cards.push(...await this.conceptsService.findByIds(ids.slice(index, index + 40)));
    }
    if (cards.length !== ids.length) throw new NotFoundException('部分已选概念不存在，请刷新后重试');
    const download = await conceptWordDownload(cards);
    response.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(download.buffer, {
      type: download.mime,
      disposition: "attachment; filename*=UTF-8''" + encodeURIComponent(download.filename).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16)),
    });
  }

  @Get()
  async findAll(
    @Query() query: ConceptListQueryDto,
  ): Promise<ConceptCardListResponse & { page: number; pageSize: number }> {
    return this.conceptsService.findAll(query);
  }

  @Get('batch')
  async batchGet(@Query() query: { ids?: string | string[] }): Promise<{ items: ConceptCard[] }> {
    const ids = Array.isArray(query.ids) ? query.ids : query.ids ? [query.ids] : [];
    const items = ids.length > 0
      ? await this.conceptsService.findByIds(ids)
      : [];
    return { items };
  }

  @Get('categories')
  async categories(): Promise<string[]> {
    return this.conceptsService.listCategories();
  }

  @Get(':id/regulatory-check')
  async regulatoryCheck(@Param('id') id: string) {
    return regulatoryReview(await this.conceptsService.findOne(id));
  }

  @Get('benchmark-backfill/status')
  benchmarkBackfillStatus() { return this.conceptsService.benchmarkBackfillStatus(); }

  @UseGuards(JwtAuthGuard) @Get('research/settings')
  defaults(){return this.conceptsService.trackingDefaults()}
  @UseGuards(JwtAuthGuard) @Post('research/settings')
  setDefaults(@Body() body:Parameters<ConceptsService['trackingDefaults']>[0]){return this.conceptsService.trackingDefaults(body)}
  @UseGuards(JwtAuthGuard) @Post('research/discover')
  discover(@Body() body:{direction:string}){return this.conceptsService.discover(body.direction)}
  @UseGuards(JwtAuthGuard) @Get('research/progress')
  progress(){return this.conceptsService.researchProgress()}
  @UseGuards(JwtAuthGuard) @Get('research/task/:id')
  runs(@Param('id') id:string){return this.conceptsService.researchRuns(id)}
  @UseGuards(JwtAuthGuard) @Post('research/runs/:id/notes')
  note(@Param('id') id:string,@Body() body:{text:string},@Req() req:RequestWithUser){return this.conceptsService.noteRun(id,body.text,req.user.id)}
  @UseGuards(JwtAuthGuard) @Post('research/runs/:id/resume')
  resume(@Param('id') id:string){return this.conceptsService.resumeRun(id)}
  @UseGuards(JwtAuthGuard) @Post('research/runs/:id/confirm-candidates')
  confirmCandidates(@Param('id') id:string,@Body() body:{count:number}) {
    return this.conceptsService.confirmCandidates(id, body.count);
  }
  @UseGuards(JwtAuthGuard) @Post(':id/research-review')
  review(@Param('id') id:string,@Body() body:Parameters<ConceptsService['recordReview']>[1],@Req() req:RequestWithUser){return this.conceptsService.recordReview(id,body,req.user.id)}
  @UseGuards(JwtAuthGuard) @Post(':id/replace-direction')
  replace(@Param('id') id:string){return this.conceptsService.replaceOne(id)}

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<ConceptCard> {
    return this.conceptsService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() dto: CreateConceptDto): Promise<ConceptCard> {
    return this.conceptsService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('benchmark-backfill')
  async benchmarkBackfill() { return this.conceptsService.queueExistingBenchmarks(); }

  @UseGuards(JwtAuthGuard)
  @Post(':id/research-benchmarks')
  async researchBenchmarks(@Param('id') id: string) {
    await this.conceptsService.findOne(id);
    this.conceptsService.enqueueBenchmarkResearch(id);
    return this.conceptsService.benchmarkStatus(id);
  }

  @Get(':id/benchmark-status')
  benchmarkStatus(@Param('id') id: string) { return this.conceptsService.benchmarkStatus(id); }

  @UseGuards(JwtAuthGuard)
  @Post('batch-create')
  async batchCreate(@Body() dto: BatchCreateConceptsDto): Promise<ConceptCard[]> {
    return this.conceptsService.batchCreate(dto.concepts);
  }

  @UseGuards(JwtAuthGuard)
  @Post('task-generation-jobs')
  startTaskGeneration(@Body() body: CreateMonthlyTaskDto) {
    return this.conceptsService.startTaskGeneration(body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('task-generation-jobs/:taskId/increase')
  async increaseTaskGeneration(@Param('taskId') taskId: string, @Body() body: UpdateTaskGenerationDto) {
    return this.conceptsService.startTaskIncrease(taskId, body);
  }

  @Get('task-generation-jobs/:id')
  getTaskGeneration(@Param('id') id: string) {
    return this.conceptsService.getTaskGeneration(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('create-task-and-generate')
  async createTaskAndGenerate(@Body() body: CreateMonthlyTaskDto) {
    return this.conceptsService.createTaskAndGenerate(body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('generate-batch')
  async generateBatch(@Body() body: {
    monthlyTaskId: string;
    count: number;
    targetAudience: string;
    categories: string[];
    opportunityItems: Array<{
      id: string;
      stableCode: string;
      title: string;
      coreFacts: string;
      sourceName: string;
      sourceUrl: string;
      publishDate: string;
      verificationStatus: string;
      categoryTags: string[];
      ingredientTags: string[];
    }>;
  }): Promise<{ started: boolean; message: string; monthlyTaskId: string }> {
    this.conceptsService.generateBatchAsync(body);
    return {
      started: true,
      message: '概念生成任务已启动，请稍后刷新概念池查看结果',
      monthlyTaskId: body.monthlyTaskId,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('generate-by-item-ids')
  async generateByItemIds(@Body() body: {
    monthlyTaskId: string;
    count: number;
    targetAudience: string;
    categories: string[];
    itemIds: string[];
  }): Promise<{ started: boolean; message: string; monthlyTaskId: string }> {
    this.conceptsService.generateBatchByItemIdsAsync(body);
    return {
      started: true,
      message: '概念生成任务已启动，请稍后刷新概念池查看结果',
      monthlyTaskId: body.monthlyTaskId,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/sections/:section')
  updateSection(@Param('id', ParseUUIDPipe) id: string, @Param('section') section: string,
    @Body('fields') fields: unknown, @Req() req: RequestWithUser) {
    return this.conceptsService.updateSection(id, section, fields, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateConceptDto,
  ): Promise<ConceptCard> {
    return this.conceptsService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ id: string }> {
    return this.conceptsService.remove(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/archive')
  async archive(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ): Promise<ConceptCard> {
    const { id: userId } = req.user;
    return this.conceptsService.archive(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/restore')
  async restore(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ): Promise<ConceptCard> {
    const { id: userId } = req.user;
    return this.conceptsService.restore(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/regenerate-logic-graph')
  async regenerateLogicGraph(@Param('id') id: string): Promise<ConceptCard> {
    return this.conceptsService.regenerateLogicGraph(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('screening-decision')
  async screeningDecision(
    @Body() dto: ScreeningDecisionDto,
    @Req() req: RequestWithUser,
  ): Promise<ConceptCard> {
    const { id: userId } = req.user;
    return this.conceptsService.screeningDecision(dto, userId);
  }

  @Get(':id/decisions')
  async getDecisions(@Param('id') id: string): Promise<DecisionRecord[]> {
    return this.conceptsService.getDecisions(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('decisions')
  async createDecision(
    @Body() dto: CreateDecisionRecordDto,
    @Req() req: RequestWithUser,
  ): Promise<DecisionRecord> {
    const { id: userId } = req.user;
    return this.conceptsService.createDecision(dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('decisions/:id/approve')
  async approveDecision(
    @Param('id') id: string,
    @Body() dto: DecisionActionDto,
    @Req() req: RequestWithUser,
  ): Promise<DecisionRecord> {
    const { id: userId } = req.user;
    return this.conceptsService.approveDecision(id, userId, dto.reason, dto.followUpTasks);
  }

  @UseGuards(JwtAuthGuard)
  @Post('decisions/:id/reject')
  async rejectDecision(
    @Param('id') id: string,
    @Body() dto: DecisionActionDto,
    @Req() req: RequestWithUser,
  ): Promise<DecisionRecord> {
    const { id: userId } = req.user;
    return this.conceptsService.rejectDecision(id, userId, dto.reason);
  }

  @UseGuards(JwtAuthGuard)
  @Post('decisions/:id/execute')
  async executeDecision(
    @Param('id') id: string,
    @Body() dto: DecisionActionDto,
    @Req() req: RequestWithUser,
  ): Promise<DecisionRecord> {
    const { id: userId } = req.user;
    return this.conceptsService.executeDecision(id, userId, dto.reason);
  }
}
