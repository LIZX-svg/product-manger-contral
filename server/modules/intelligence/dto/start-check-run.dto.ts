import { IsString, IsOptional, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';
import type { StartCheckRunRequest } from '@shared/api.interface';

export class StartCheckRunDto implements StartCheckRunRequest {
  @IsString()
  runType!: 'first_backfill' | 'daily_increment' | 'manual_selected';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountTotal?: number;
}
