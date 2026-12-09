import { MONTHLY_CONCEPT_PROMPT_LIMIT } from '@shared/monthly-concept-prompt';
import { Type, Transform } from 'class-transformer';
import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsInt,
  IsOptional,
  Min,
  Max,
  MaxLength,
  IsArray,
  ArrayMinSize,
  IsUUID,
  ArrayUnique,
  Matches,
} from 'class-validator';
import { EXPLORATION_TYPES } from '@shared/api.interface';
import type { CreateMonthlyTaskRequest } from '@shared/api.interface';

export class CreateMonthlyTaskDto implements CreateMonthlyTaskRequest {
  @IsOptional() @IsString() @MaxLength(MONTHLY_CONCEPT_PROMPT_LIMIT) generationPrompt?: string;
  @IsOptional() @IsString() growthBasis?:string;
  @IsOptional() @IsUUID() submissionId?:string;
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsString({ each: true })
  reviewedEvidenceCodes?: string[];

  @IsOptional()
  @IsString()
  @Matches(/^[a-f0-9]{64}$/)
  reviewedEvidenceDigest?: string;
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(120)
  taskName?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  monthLabel!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  growthProblem = '';

  @IsString()
  targetAudience = '';

  @IsString()
  scenarios = '';

  @IsString()
  @MaxLength(100)
  timeWindow = '';

  @IsString()
  priorityCategories = '';

  @IsString()
  priorityChannels = '';

  @IsString()
  priceRange = '';

  @IsString()
  availableResources = '';

  @IsString()
  investmentLimit = '';

  @IsString()
  businessRedLines = '';

  @IsString()
  @IsIn(EXPLORATION_TYPES)
  explorationType: 'category_upgrade' | 'adjacent_extension' | 'new_track_exploration' = 'category_upgrade';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  targetConceptCount!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  targetDeepResearchCount = 3;

  @IsOptional()
  @IsString()
  specialTopic?: string;
}
