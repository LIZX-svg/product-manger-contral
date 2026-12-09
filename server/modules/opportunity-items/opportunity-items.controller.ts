import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { OpportunityItemsService } from './opportunity-items.service';
import { CreateOpportunityItemDto } from './dto/create-opportunity-item.dto';
import { UpdateOpportunityItemDto } from './dto/update-opportunity-item.dto';
import { UpsertOpportunityItemDto } from './dto/upsert-opportunity-item.dto';
import { ListOpportunityItemsDto } from './dto/list-opportunity-items.dto';
import { CreateSourceDto } from './dto/create-source.dto';
import { UpdateSourceDto } from './dto/update-source.dto';
import type {
  OpportunityItem,
  OpportunityItemListResponse,
  OpportunityStats,
  UpsertOpportunityItemResponse,
  OpportunityItemVersion,
  OpportunityItemSource,
} from '@shared/api.interface';

@Controller('api/opportunity-items')
export class OpportunityItemsController {
  constructor(
    private readonly opportunityItemsService: OpportunityItemsService,
  ) {}

  @Get()
  async findAll(
    @Query() query: ListOpportunityItemsDto,
  ): Promise<OpportunityItemListResponse> {
    return this.opportunityItemsService.findAll(query);
  }

  @Get('stats')
  async getStats(): Promise<OpportunityStats> {
    return this.opportunityItemsService.getStats();
  }

  @Get('batch')
  async batchGet(@Query() query: { ids?: string | string[] }): Promise<{ items: OpportunityItem[] }> {
    const ids = Array.isArray(query.ids) ? query.ids : query.ids ? [query.ids] : [];
    const items = ids.length > 0
      ? await this.opportunityItemsService.findByIds(ids)
      : [];
    return { items };
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<OpportunityItem> {
    return this.opportunityItemsService.findOne(id);
  }

  @Get(':id/versions')
  async getVersions(
    @Param('id') id: string,
  ): Promise<OpportunityItemVersion[]> {
    return this.opportunityItemsService.getVersions(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('from-link')
  importLink(@Body('url') url: string, @Req() req: { user: { id: string } }) {
    return this.opportunityItemsService.importLink(url, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(
    @Req() req: { user: { id: string } },
    @Body() dto: CreateOpportunityItemDto,
  ): Promise<OpportunityItem> {
    const userId = req.user.id;
    return this.opportunityItemsService.create(dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/tags')
  updateTags(@Param('id') id: string, @Body('edits') edits: unknown, @Req() req: { user: { id: string } }) {
    return this.opportunityItemsService.updateTags(id, edits, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() dto: UpdateOpportunityItemDto,
  ): Promise<OpportunityItem> {
    const userId = req.user.id;
    return this.opportunityItemsService.update(id, dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ): Promise<OpportunityItem> {
    const userId = req.user.id;
    return this.opportunityItemsService.softDelete(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/restore')
  async restore(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ): Promise<OpportunityItem> {
    const userId = req.user.id;
    return this.opportunityItemsService.restore(id, userId);
  }

  @Get(':id/sources')
  async getSources(
    @Param('id') id: string,
  ): Promise<{ items: OpportunityItemSource[] }> {
    const items = await this.opportunityItemsService.getSources(id);
    return { items };
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/sources')
  async addSource(
    @Param('id') id: string,
    @Body() dto: CreateSourceDto,
  ): Promise<OpportunityItemSource> {
    return this.opportunityItemsService.addSource(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('sources/:sourceId')
  async updateSource(
    @Param('sourceId') sourceId: string,
    @Body() dto: UpdateSourceDto,
  ): Promise<OpportunityItemSource> {
    return this.opportunityItemsService.updateSource(sourceId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sources/:sourceId')
  async deleteSource(
    @Param('sourceId') sourceId: string,
  ): Promise<void> {
    return this.opportunityItemsService.deleteSource(sourceId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/linked-concepts')
  async addLinkedConcept(
    @Param('id') id: string,
    @Body() body: { conceptId: string },
  ): Promise<OpportunityItem> {
    return this.opportunityItemsService.addLinkedConcept(id, body.conceptId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('upsert')
  async upsert(
    @Req() req: { user: { id: string } },
    @Body() dto: UpsertOpportunityItemDto,
  ): Promise<UpsertOpportunityItemResponse> {
    const userId = req.user.id;
    return this.opportunityItemsService.upsertByFingerprint(dto, userId);
  }
}
