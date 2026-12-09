import {
  IsOptional,
  IsString,
  IsObject,
  IsArray,
  IsIn,
  ValidateNested,
} from 'class-validator';
import {
  DEEP_RESEARCH_CONCLUSIONS,
  type UpdateWukansandingRequest,
  type AutoSection,
  type ManualSection,
  type ReferencedOpportunityItem,
  type ScreeningResponse,
} from '@shared/api.interface';
import { DeepResearchReferencedItemDto } from './deep-research-referenced-item.dto';
import { Type } from 'class-transformer';

export class UpdateWukansandingDto implements UpdateWukansandingRequest {
  @IsOptional()
  @IsIn(DEEP_RESEARCH_CONCLUSIONS)
  conclusion?: 'pending' | 'proceed_validation' | 'more_evidence' | 'adjust' | 'suspend';

  @IsOptional()
  @IsString()
  conclusionReason?: string;

  @IsOptional()
  @IsString()
  requiredResources?: string;

  @IsOptional()
  @IsString()
  nextDecisionEvidence?: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeepResearchReferencedItemDto)
  referencedItems?: ReferencedOpportunityItem[];

  @IsOptional()
  @IsObject()
  screeningResponse?: ScreeningResponse | null;

  @IsOptional()
  @IsObject()
  topic?: AutoSection;

  @IsOptional()
  @IsObject()
  currentStatus?: AutoSection;

  @IsOptional()
  @IsObject()
  targets?: ManualSection;

  @IsOptional()
  @IsObject()
  policyRegulation?: AutoSection;

  @IsOptional()
  @IsObject()
  socialMediaVolume?: ManualSection;

  @IsOptional()
  @IsObject()
  scaleStatus?: ManualSection;

  @IsOptional()
  @IsObject()
  categorySize?: ManualSection;

  @IsOptional()
  @IsObject()
  competition?: AutoSection;

  @IsOptional()
  @IsObject()
  brandShare?: ManualSection;

  @IsOptional()
  @IsObject()
  productBenchmark?: AutoSection;

  @IsOptional()
  @IsObject()
  benchmarkPerformance?: ManualSection;

  @IsOptional()
  @IsObject()
  consumerInsight?: AutoSection;

  @IsOptional()
  @IsObject()
  consumerProfile?: ManualSection;

  @IsOptional()
  @IsObject()
  surveyData?: ManualSection;

  @IsOptional()
  @IsObject()
  opportunityDefinition?: AutoSection;

  @IsOptional()
  @IsObject()
  newProductDefinition?: ManualSection;
}
