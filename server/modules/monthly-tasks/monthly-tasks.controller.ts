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
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { MonthlyTasksService } from './monthly-tasks.service';
import { CreateMonthlyTaskDto } from './dto/create-monthly-task.dto';
import { UpdateMonthlyTaskDto } from './dto/update-monthly-task.dto';
import { MonthlyTaskListQueryDto } from './dto/monthly-task-list-query.dto';
import type {
  MonthlyTask,
  MonthlyTaskListResponse,
  ReportSnapshot,
  ReportExportResponse,
} from '@shared/api.interface';

interface RequestWithUser {
  user: { id: string; name: string };
}

@Controller('api/monthly-tasks')
export class MonthlyTasksController {
  constructor(private readonly monthlyTasksService: MonthlyTasksService) {}

  @Get()
  async findAll(
    @Query() query: MonthlyTaskListQueryDto,
  ): Promise<MonthlyTaskListResponse> {
    return this.monthlyTasksService.findAll(query);
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<MonthlyTask> {
    return this.monthlyTasksService.findOne(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  async create(@Body() dto: CreateMonthlyTaskDto): Promise<MonthlyTask> {
    return this.monthlyTasksService.create(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateMonthlyTaskDto,
  ): Promise<MonthlyTask> {
    return this.monthlyTasksService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ id: string }> {
    return this.monthlyTasksService.remove(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/archive')
  async archive(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ): Promise<MonthlyTask> {
    const { id: userId } = req.user;
    return this.monthlyTasksService.archive(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/restore')
  async restore(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ): Promise<MonthlyTask> {
    const { id: userId } = req.user;
    return this.monthlyTasksService.restore(id, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/finalize-report')
  async finalizeReport(
    @Param('id') id: string,
    @Req() req: RequestWithUser,
  ): Promise<MonthlyTask> {
    const { id: userId } = req.user;
    return this.monthlyTasksService.finalizeReport(id, userId);
  }

  @Get(':id/report-snapshot')
  async getReportSnapshot(@Param('id') id: string): Promise<ReportSnapshot | null> {
    return this.monthlyTasksService.getReportSnapshot(id);
  }

  @Get(':id/report-export')
  async exportReport(@Param('id') id: string): Promise<ReportExportResponse> {
    return this.monthlyTasksService.exportReport(id);
  }
}
