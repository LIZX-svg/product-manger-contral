import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsObject,
  IsArray,
  ValidateNested,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReferencedItemDto } from './referenced-item.dto';

export class CreateConceptDto {
  @IsString()
  @IsNotEmpty()
  monthlyTaskId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsString()
  @IsNotEmpty()
  oneLiner!: string;

  @IsString()
  @IsNotEmpty()
  targetAudience!: string;

  @IsString()
  @IsNotEmpty()
  scenarioAndTask!: string;

  @IsString()
  @IsNotEmpty()
  demandEvidence!: string;

  @IsString()
  @IsNotEmpty()
  alternativesAndSwitch!: string;

  @IsString()
  @IsNotEmpty()
  productBase!: string;

  @IsString()
  @IsNotEmpty()
  flavorTexturePortion!: string;

  @IsString()
  @IsNotEmpty()
  channelAndPrice!: string;

  @IsOptional()
  @IsString()
  weilongFit?: string;

  @IsString()
  @IsNotEmpty()
  differentiation!: string;

  @IsString()
  @IsNotEmpty()
  redLinesAndUncertainty!: string;

  @IsString()
  @IsNotEmpty()
  sourcesAndCheckDate!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category!: string;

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
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReferencedItemDto)
  referencedItems?: ReferencedItemDto[];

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

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  dimConsumerInsights?: Record<string, unknown>[];

  @IsOptional()
  @IsObject()
  dimHealthTarget?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  dimRegulatoryCheck?: Record<string, unknown>;

  @IsOptional()
  @IsObject()
  generationQuality?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isDemo?: boolean;
}
