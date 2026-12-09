import { Type, Transform } from 'class-transformer';
import { IsOptional, IsInt, Min, Max, IsString, IsIn, IsBoolean, IsArray } from 'class-validator';

const SCREENING_RESULTS = ['pending', 'deep_research', 'more_evidence', 'hold'] as const;
const TIME_WINDOWS = ['7d', '30d', '90d', 'all'] as const;
const SORT_BY = ['createdAt', 'updatedAt', 'name', 'attractiveness', 'recommendation'] as const;
const SORT_ORDER = ['asc', 'desc'] as const;

export class ConceptListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @IsString()
  monthlyTaskId?: string;

  @IsOptional()
  @IsIn(SCREENING_RESULTS)
  screeningResult?: 'pending' | 'deep_research' | 'more_evidence' | 'hold';

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  includeDemo?: boolean;

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  includeArchived?: boolean;

  @IsOptional()
  @IsString()
  audienceKeyword?: string;

  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @IsString({ each: true })
  regionTags?: string[];

  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @IsString({ each: true })
  audienceTags?: string[];

  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : [value]))
  @IsArray()
  @IsString({ each: true })
  categoryTags?: string[];

  @IsOptional()
  @IsString()
  @IsIn(TIME_WINDOWS)
  timeWindow?: '7d' | '30d' | '90d' | 'all';

  @IsOptional()
  @IsString()
  @IsIn(SORT_BY)
  sortBy?: 'createdAt' | 'updatedAt' | 'name' | 'attractiveness' | 'recommendation';

  @IsOptional()
  @IsString()
  @IsIn(SORT_ORDER)
  sortOrder?: 'asc' | 'desc';
}
