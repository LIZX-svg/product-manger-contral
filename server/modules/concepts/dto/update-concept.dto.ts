import {
  IsOptional,
  IsString,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  MaxLength,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReferencedItemDto } from './referenced-item.dto';

const SCREENING_RESULTS = ['deep_research', 'more_evidence', 'hold'] as const;

export class UpdateConceptDto {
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
  @IsIn(SCREENING_RESULTS)
  screeningResult?: 'deep_research' | 'more_evidence' | 'hold';

  @IsOptional()
  @IsString()
  screeningReason?: string;

  @IsOptional()
  @IsString()
  screeningQuestions?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReferencedItemDto)
  referencedItems?: ReferencedItemDto[];

  @IsOptional()
  @IsString()
  evidenceReviewedAt?: string;

  @IsOptional()
  @IsString()
  combinationLogic?: string;

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  platformMergedItems?: Record<string, unknown>[];

  @IsOptional()
  @IsString()
  platformMergeBasis?: string;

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
  dimWeilongFitStructured?: Record<string, unknown>;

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
