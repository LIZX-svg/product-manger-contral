import { HtmlSelectorDto } from './html-selector.dto';
import {
  IsString,
  IsOptional,
  IsArray,
  IsInt,
  IsObject,
  IsIn,
  IsBoolean,
  Min,
  Max,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  CONTENT_TYPES,
  SOURCE_NATURES,
  INTELLIGENCE_SOURCE_STATUSES,
  INTELLIGENCE_FEED_FORMATS,
  INTELLIGENCE_PERMITTED_SCOPES,
  INTELLIGENCE_TECHNICAL_STATUSES,
  INTELLIGENCE_EXTRACTION_LEVELS,
  INTELLIGENCE_DEPLOYMENT_STATUSES,
  INTELLIGENCE_ACCESS_METHODS,
} from '@shared/api.interface';
import type {
  ContentType,
  SourceNature,
  IntelligenceFeedFormat,
  IntelligencePermittedScope,
  IntelligenceTechnicalStatus,
  IntelligenceExtractionLevel,
  IntelligenceDeploymentStatus,
  IntelligenceSourceStatus,
  IntelligenceAccessMethod,
  CreateIntelligenceSourceRequest,
} from '@shared/api.interface';

export class CreateSourceDto {
  @IsString()
  @MinLength(1)
  sourceName!: string;

  @IsString()
  @MinLength(1)
  sourceId!: string;

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  @IsIn(CONTENT_TYPES, { each: true })
  coveredContentTypes?: ContentType[];

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_ACCESS_METHODS)
  accessMethod?: IntelligenceAccessMethod;

  @IsOptional()
  @IsObject()
  accessConfig?: Record<string, unknown>;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_SOURCE_STATUSES)
  status?: IntelligenceSourceStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  priority?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(SOURCE_NATURES)
  sourceNature?: SourceNature;

  @IsOptional()
  @IsString()
  feedUrl?: string;

  @IsOptional()
  @IsString()
  pageUrl?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => HtmlSelectorDto)
  htmlSelector?: HtmlSelectorDto;

  @IsOptional()
  @IsString()
  contentScope?: string;

  @IsOptional()
  @IsString()
  publisher?: string;

  @IsOptional()
  @IsString()
  sourceType?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @IsString()
  canonicalDomain?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_FEED_FORMATS)
  feedFormat?: IntelligenceFeedFormat;

  @IsOptional()
  @IsString()
  listUrl?: string;

  @IsOptional()
  @IsString()
  articleUrlPattern?: string;

  @IsOptional()
  @IsString()
  parserVersion?: string;

  @IsOptional()
  @IsObject()
  parserHints?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  robotsUrl?: string;

  @IsOptional()
  @IsString()
  robotsResult?: string;

  @IsOptional()
  @IsString()
  termsUrl?: string;

  @IsOptional()
  @IsString()
  termsReviewStatus?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_PERMITTED_SCOPES)
  permittedUseScope?: IntelligencePermittedScope;

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  loginRequired?: boolean;

  @IsOptional()
  @IsString()
  paywallStatus?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_TECHNICAL_STATUSES)
  technicalStatus?: IntelligenceTechnicalStatus;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_EXTRACTION_LEVELS)
  extractionLevel?: IntelligenceExtractionLevel;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(INTELLIGENCE_DEPLOYMENT_STATUSES)
  deploymentStatus?: IntelligenceDeploymentStatus;

  @IsOptional()
  @Type(() => Date)
  checkedAt?: Date;

  @IsOptional()
  @IsArray()
  @Type(() => String)
  @IsString({ each: true })
  sampleUrls?: string[];

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  foodFilterRequired?: boolean;

  @IsOptional()
  @Transform(({ obj, key }) => (obj[key] === '' ? undefined : Number(obj[key])))
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  rateLimitSeconds?: number;
}
