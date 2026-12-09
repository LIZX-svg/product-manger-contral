import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsIn,
  IsOptional,
  IsArray,
  IsUrl,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CONTENT_TYPES,
  SOURCE_NATURES,
  VERIFICATION_STATUSES,
} from '@shared/api.interface';
import type {
  CreateOpportunityItemRequest,
  ContentType,
  SourceNature,
  VerificationStatus,
} from '@shared/api.interface';

export class CreateOpportunityItemDto {
  // Internal only: public JSON is stripped by ValidationPipe.whitelist.
  controlledTagging?: import('@shared/opportunity-tagging').ControlledTagging;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title!: string;

  @Type(() => String)
  @IsString()
  @IsNotEmpty()
  @IsIn(CONTENT_TYPES)
  contentType!: ContentType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  objectName!: string;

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

  @IsString()
  @IsNotEmpty()
  coreFacts!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  sourceName!: string;

  @IsOptional()
  @IsString()
  sourceUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  articleTitle?: string;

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
  @IsString()
  @MaxLength(255)
  eventFingerprint?: string | null;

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
}
