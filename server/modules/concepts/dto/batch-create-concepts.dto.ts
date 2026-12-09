import {
  IsArray,
  IsOptional,
  IsString,
  IsBoolean,
  IsObject,
  MaxLength,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class BatchCreateConceptItemDto {
  @IsOptional()
  @IsString()
  monthlyTaskId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  oneLiner?: string;

  @IsOptional()
  @IsString()
  targetAudience?: string;

  @IsOptional()
  @IsString()
  scenarioAndTask?: string;

  @IsOptional()
  @IsString()
  demandEvidence?: string;

  @IsOptional()
  @IsString()
  alternativesAndSwitch?: string;

  @IsOptional()
  @IsString()
  productBase?: string;

  @IsOptional()
  @IsString()
  flavorTexturePortion?: string;

  @IsOptional()
  @IsString()
  channelAndPrice?: string;

  @IsOptional()
  @IsString()
  weilongFit?: string;

  @IsOptional()
  @IsString()
  differentiation?: string;

  @IsOptional()
  @IsString()
  redLinesAndUncertainty?: string;

  @IsOptional()
  @IsString()
  sourcesAndCheckDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsBoolean()
  isPlatformConcept?: boolean;

  @IsOptional()
  @IsObject()
  attractivenessScore?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  evidenceStatus?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  logicGraph?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dimCategoryTags?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dimProductSolution?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  dimEvidenceItems?: Record<string, unknown>[];

  @IsOptional()
  @IsObject()
  dimKeyHypothesis?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dimAlternativesAndSwitch?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dimInitialScreening?: Record<string, unknown>;
}

export class BatchCreateConceptsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BatchCreateConceptItemDto)
  concepts!: BatchCreateConceptItemDto[];
}
