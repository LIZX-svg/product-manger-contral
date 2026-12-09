import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsIn,
  IsOptional,
  IsBoolean,
  IsInt,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SOURCE_NATURES } from '@shared/api.interface';
import type { SourceNature } from '@shared/api.interface';

export class CreateSourceDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  publisher!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  articleTitle!: string;

  @IsString()
  @IsNotEmpty()
  sourceUrl!: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(SOURCE_NATURES)
  sourceNature?: SourceNature;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  isMediaRelay?: boolean;

  @IsOptional()
  @Type(() => Date)
  reportPublishDate?: Date | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  dataStatisticalPeriod?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
