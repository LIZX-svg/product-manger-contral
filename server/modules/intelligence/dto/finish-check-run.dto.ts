import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CHECK_RUN_STATUSES } from '@shared/api.interface';
import type { FinishCheckRunRequest } from '@shared/api.interface';

export class FinishCheckRunDto implements FinishCheckRunRequest {
  @Type(() => String)
  @IsString()
  @IsIn(CHECK_RUN_STATUSES)
  status!: (typeof CHECK_RUN_STATUSES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  newCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  updatedCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  duplicateCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pendingVerificationCount?: number;

  @IsOptional()
  @IsString()
  coverageGaps?: string;

  @IsOptional()
  @IsString()
  failReason?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  durationMs?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountSuccess?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountTotal?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountManual?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountFailed?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceCountUnadapted?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  substantiveChangeCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  translationChangeCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sourceMaintenanceCount?: number;
}
