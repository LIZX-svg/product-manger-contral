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
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { ProposalsService } from './proposals.service';
import { GenerateProposalDto } from './dto/generate-proposal.dto';
import { ProposalListQueryDto } from './dto/proposal-list-query.dto';
import { UpdateProposalStatusDto } from './dto/update-proposal-status.dto';
import type {
  Proposal,
  ProposalListResponse,
} from '@shared/api.interface';

@Controller('api/proposals')
export class ProposalsController {
  constructor(private readonly proposalsService: ProposalsService) {}

  @UseGuards(JwtAuthGuard)
  @Post('generate')
  async generate(@Body() dto: GenerateProposalDto): Promise<Proposal[]> {
    return this.proposalsService.generate(dto);
  }

  @Get()
  async findAll(
    @Query() query: ProposalListQueryDto,
  ): Promise<ProposalListResponse> {
    return this.proposalsService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<Proposal> {
    return this.proposalsService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateProposalStatusDto,
  ): Promise<Proposal> {
    return this.proposalsService.updateStatus(id, dto.status);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ id: string }> {
    return this.proposalsService.remove(id);
  }
}
