import {
  IsString,
  IsNotEmpty,
} from 'class-validator';
import { CreateOpportunityItemDto } from './create-opportunity-item.dto';
import type { UpsertOpportunityItemRequest } from '@shared/api.interface';

export class UpsertOpportunityItemDto
  extends CreateOpportunityItemDto
  
{
  @IsString()
  @IsNotEmpty()
  declare eventFingerprint: string;

  @IsString()
  @IsNotEmpty()
  changeSummary!: string;
}
