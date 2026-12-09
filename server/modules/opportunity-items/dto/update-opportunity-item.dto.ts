import {
  IsString,
  IsIn,
  IsOptional,
  IsArray,
  MaxLength,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CONTENT_TYPES,
  SOURCE_NATURES,
  VERIFICATION_STATUSES,
} from '@shared/api.interface';
import type {
  UpdateOpportunityItemRequest,
  ContentType,
  SourceNature,
  VerificationStatus,
} from '@shared/api.interface';

export class UpdateOpportunityItemDto  {
  controlledTagging?: import('@shared/opportunity-tagging').ControlledTagging;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  title?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(CONTENT_TYPES)
  contentType?: ContentType;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  objectName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  eventRegion?: string;

  @IsOptional()
  @IsBoolean()
  isLead?: boolean;

  @IsOptional()
  @IsString()
  coreFacts?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  sourceName?: string;

  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(SOURCE_NATURES)
  sourceNature?: SourceNature;

  @IsOptional()
  @Type(() => Date)
  publishDate?: Date | null;

  @IsOptional()
  @Type(() => Date)
  eventDate?: Date | null;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(VERIFICATION_STATUSES)
  verificationStatus?: VerificationStatus;

  @IsOptional()
  @IsString()
  unconfirmedItems?: string;

  @IsOptional()
  @IsString()
  weilongImplication?: string;

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  regionTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  audienceTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  scenarioTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  categoryTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  flavorTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  ingredientTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  channelTags?: string[];

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  priceBandTags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(50)
  applicationRole?: string | null;

  @IsOptional()
  @IsString()
  applicableFood?: string | null;

  @IsOptional()
  @IsString()
  processLimits?: string | null;

  @IsOptional()
  @IsString()
  ingredientEvidence?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  domesticUseVerification?: string | null;

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  relatedItemIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  eventId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  canonicalUrl?: string | null;

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  manualEditedFields?: string[];
}
