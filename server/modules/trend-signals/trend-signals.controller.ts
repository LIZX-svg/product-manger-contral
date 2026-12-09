import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { TrendSignalsService } from './trend-signals.service';
import { CreateTrendSignalDto } from './dto/create-trend-signal.dto';
import type { TrendSignalListResponse, TrendSignal } from '@shared/api.interface';

@Controller('api/trend-signals')
export class TrendSignalsController {
  constructor(private readonly trendSignalsService: TrendSignalsService) {}

  @Get()
  async findAll(
    @Query('category') category?: string,
  ): Promise<TrendSignalListResponse> {
    return this.trendSignalsService.findAll(category);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() dto: CreateTrendSignalDto): Promise<TrendSignal> {
    return this.trendSignalsService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<void> {
    return this.trendSignalsService.remove(id);
  }
}
