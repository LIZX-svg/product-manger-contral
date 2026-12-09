import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsObject,
  IsArray,
  ValidateNested,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';
import type {
  DeepResearchModule,
  BenchmarkStructured,
  NonChannelCosts,
  BarriersStructured,
  ScreeningResponse,
} from '@shared/api.interface';
import { DeepResearchReferencedItemDto } from './deep-research-referenced-item.dto';

export class CreateDeepResearchDto {
  @IsUUID()
  @IsNotEmpty()
  conceptId!: string;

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
  conclusion?: string;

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
  referencedItems?: DeepResearchReferencedItemDto[];

  @IsOptional()
  @IsString()
  evidenceReviewedAt?: string;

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
