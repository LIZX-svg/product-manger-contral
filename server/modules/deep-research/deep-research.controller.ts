import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Query,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { DeepResearchService } from './deep-research.service';
import { CreateDeepResearchDto } from './dto/create-deep-research.dto';
import { UpdateDeepResearchDto } from './dto/update-deep-research.dto';
import { CreateWukansandingDto } from './dto/create-wukansanding.dto';
import { UpdateWukansandingDto } from './dto/update-wukansanding.dto';
import { NewVersionDto } from './dto/new-version.dto';
import { DeepResearchListQueryDto } from './dto/deep-research-list.dto';
import type { DeepResearchReportV2, DeepResearchListResponse } from '@shared/api.interface';

interface RequestWithUser {
  user: { id: string; name: string };
}

interface DeepResearchVersionItem {
  id: string;
  version: number;
  status: string;
  conclusion: string;
  createdAt: string;
}

@Controller('api/deep-research')
export class DeepResearchController {
  constructor(private readonly deepResearchService: DeepResearchService) {}

  // ---- 查询（静态路由在前） ----

  @Get()
  async list(@Query() query: DeepResearchListQueryDto): Promise<DeepResearchListResponse> {
    return this.deepResearchService.list(query);
  }

  @Get('concept/:conceptId')
  async findByConceptId(
    @Param('conceptId', ParseUUIDPipe) conceptId: string,
  ): Promise<DeepResearchReportV2 | null> {
    return this.deepResearchService.findByConceptId(conceptId);
  }

  @Get('concept/:conceptId/versions')
  async listByConcept(
    @Param('conceptId', ParseUUIDPipe) conceptId: string,
  ): Promise<DeepResearchVersionItem[]> {
    return this.deepResearchService.listByConcept(conceptId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<DeepResearchReportV2> {
    return this.deepResearchService.findOne(id);
  }

  // ---- 创建 ----

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() dto: CreateDeepResearchDto): Promise<DeepResearchReportV2> {
    return this.deepResearchService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('wukansanding')
  async createWukansanding(
    @Body() dto: CreateWukansandingDto,
  ): Promise<DeepResearchReportV2> {
    return this.deepResearchService.createWukansanding(dto);
  }

  // ---- 更新（静态子路径在前，避免与 :id 冲突） ----

  @UseGuards(JwtAuthGuard)
  @Patch('wukansanding/:id')
  async updateWukansanding(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWukansandingDto,
    @Req() req: RequestWithUser,
  ): Promise<DeepResearchReportV2> {
    const { id: userId } = req.user;
    return this.deepResearchService.updateWukansanding(id, dto, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeepResearchDto,
    @Req() req: RequestWithUser,
  ): Promise<DeepResearchReportV2> {
    const { id: userId } = req.user;
    return this.deepResearchService.update(id, dto, userId);
  }

  // ---- 版本操作 ----

  @UseGuards(JwtAuthGuard)
  @Post(':id/new-version')
  async createNewVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: NewVersionDto,
    @Req() req: RequestWithUser,
  ): Promise<DeepResearchReportV2> {
    const { id: userId } = req.user;
    return this.deepResearchService.createNewVersion(id, userId, dto.changeReason);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/finalize')
  async finalize(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
  ): Promise<DeepResearchReportV2> {
    const { id: userId } = req.user;
    return this.deepResearchService.finalize(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ id: string }> {
    return this.deepResearchService.remove(id);
  }
}
