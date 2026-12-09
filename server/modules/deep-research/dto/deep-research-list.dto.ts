import { Type, Transform } from 'class-transformer';
import {
  IsOptional,
  IsInt,
  Min,
  Max,
  IsIn,
  IsBoolean,
  IsString,
} from 'class-validator';
import {
  DEEP_RESEARCH_CONCLUSIONS,
  DEEP_RESEARCH_FRAMEWORKS,
} from '@shared/api.interface';

export class DeepResearchListQueryDto {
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
  @IsIn([...DEEP_RESEARCH_CONCLUSIONS, 'pending_generate'])
  conclusion?: string;

  @IsOptional()
  @IsString()
  @IsIn([...DEEP_RESEARCH_FRAMEWORKS, 'none'])
  framework?: string;

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  finalized?: boolean;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsIn(['updatedAt', 'screenedAt'])
  sortBy?: 'updatedAt' | 'screenedAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
