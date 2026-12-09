import { Type, Transform } from 'class-transformer';
import {
  IsString,
  IsIn,
  IsInt,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsNotEmpty,
  ValidateIf,
} from 'class-validator';
import {
  EXPLORATION_TYPES,
  MONTHLY_TASK_STATUSES,
} from '@shared/api.interface';
import type { UpdateMonthlyTaskRequest } from '@shared/api.interface';

export class UpdateMonthlyTaskDto implements UpdateMonthlyTaskRequest {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(120)
  taskName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  monthLabel?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  growthProblem?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  targetAudience?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  scenarios?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  timeWindow?: string;

  @IsOptional()
  @IsString()
  priorityCategories?: string;

  @IsOptional()
  @IsString()
  priorityChannels?: string;

  @IsOptional()
  @IsString()
  priceRange?: string;

  @IsOptional()
  @IsString()
  availableResources?: string;

  @IsOptional()
  @IsString()
  investmentLimit?: string;

  @IsOptional()
  @IsString()
  businessRedLines?: string;

  @IsOptional()
  @IsString()
  @IsIn(EXPLORATION_TYPES)
  explorationType?: 'category_upgrade' | 'adjacent_extension' | 'new_track_exploration';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  targetConceptCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  targetDeepResearchCount?: number;

  @IsOptional()
  @IsString()
  specialTopic?: string;

  @IsOptional()
  @IsString()
  @IsIn(MONTHLY_TASK_STATUSES)
  status?: 'draft' | 'generating_concepts' | 'concept_ready' | 'screening_done' | 'deep_research_done' | 'reported';

  @IsOptional()
  @IsString()
  reportSummary?: string;
}
