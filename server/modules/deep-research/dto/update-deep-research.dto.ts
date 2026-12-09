import {
  IsOptional,
  IsString,
  IsObject,
  IsArray,
  ValidateNested,
  IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DEEP_RESEARCH_CONCLUSIONS } from '@shared/api.interface';
import type {
  DeepResearchModule,
  UpdateDeepResearchRequest,
  BenchmarkStructured,
  NonChannelCosts,
  BarriersStructured,
  ScreeningResponse,
} from '@shared/api.interface';
import { DeepResearchReferencedItemDto } from './deep-research-referenced-item.dto';

export class UpdateDeepResearchDto implements UpdateDeepResearchRequest {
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
  @IsObject()
  consumerValidation?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  benchmarksAndCompetitors?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  productAndProcess?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  supplyAndCapability?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  channelFeasibility?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  unitEconomics?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  incrementalValue?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  barriers?: DeepResearchModule;

  @IsOptional()
  @IsObject()
  validationAndStop?: DeepResearchModule;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeepResearchReferencedItemDto)
  referencedItems?: DeepResearchReferencedItemDto[];

  @IsOptional()
  @IsString()
  evidenceReviewedAt?: string;

  @IsOptional()
  @IsString()
  changeReason?: string;

  @IsOptional()
  @IsObject()
  benchmarkStructured?: BenchmarkStructured;

  @IsOptional()
  @IsObject()
  nonChannelCosts?: NonChannelCosts;

  @IsOptional()
  @IsObject()
  barriersStructured?: BarriersStructured;

  @IsOptional()
  @IsObject()
  screeningResponse?: ScreeningResponse | null;
}
