import { TAG_DICTIONARY } from '@shared/opportunity-tagging';
import {
  IsString,
  IsIn,
  IsOptional,
  IsInt,
  IsBoolean,
  Max,
  Min,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import {
  CONTENT_TYPES,
  VERIFICATION_STATUSES,
} from '@shared/api.interface';
import type {
  OpportunityItemListQuery,
  ContentType,
  VerificationStatus,
} from '@shared/api.interface';

const LIST_VIEWS = [
  'all',
  'today_new',
  'week_changed',
  'pending_verification',
  'linked_concepts',
  'deleted',
] as const;

const DATE_FIELDS = [
  'publishDate',
  'eventDate',
  'firstFoundAt',
  'lastCheckedAt',
  'lastSubstantiveUpdateAt',
] as const;

export class ListOpportunityItemsDto implements OpportunityItemListQuery {
  @IsOptional()
  @IsString()
  tagFilters?: string;

  @IsOptional()
  @IsIn(['ai_collection', 'manual_import'])
  dataOrigin?: 'ai_collection' | 'manual_import';

  @IsOptional()
  @IsString()
  @IsIn([...TAG_DICTIONARY['资料类型']])
  materialType?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(CONTENT_TYPES)
  contentType?: ContentType;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(VERIFICATION_STATUSES)
  verificationStatus?: VerificationStatus;

  @IsOptional()
  @IsString()
  categoryTag?: string;

  @IsOptional()
  @IsString()
  flavorTag?: string;

  @IsOptional()
  @IsString()
  ingredientTag?: string;

  @IsOptional()
  @IsString()
  channelTag?: string;

  @IsOptional()
  @IsString()
  regionTag?: string;

  @IsOptional()
  @IsString()
  audienceTag?: string;

  @IsOptional()
  @IsString()
  scenarioTag?: string;

  @IsOptional()
  @IsString()
  priceBandTag?: string;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(LIST_VIEWS)
  view?: (typeof LIST_VIEWS)[number];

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
  hasOriginal?: boolean;

  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  isTranslationOnly?: boolean;

  @IsOptional()
  @Type(() => String)
  @IsString()
  @IsIn(DATE_FIELDS)
  dateField?: (typeof DATE_FIELDS)[number];

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recencyDays?: number;
}
