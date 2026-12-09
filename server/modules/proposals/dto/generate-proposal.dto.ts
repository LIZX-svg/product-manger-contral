import { Type } from 'class-transformer';
import { IsArray, IsIn, IsString } from 'class-validator';
import {
  PROPOSAL_CATEGORIES,
  RD_DIRECTIONS,
  COMPLIANCE_TYPES,
  CHANNEL_STRATEGIES,
  TRACK_APPROACHES,
  GENERATION_COUNTS,
} from '@shared/api.interface';
import type { GenerateProposalRequest } from '@shared/api.interface';

export class GenerateProposalDto implements GenerateProposalRequest {
  @IsArray()
  @IsIn(PROPOSAL_CATEGORIES, { each: true })
  @Type(() => String)
  categories!: ('snacks' | 'supplements' | 'tonics' | 'beverages' | 'other')[];

  @IsIn(RD_DIRECTIONS)
  rdDirection!: 'domestic_rd' | 'global_trend';

  @IsIn(COMPLIANCE_TYPES)
  complianceType!: 'regular_food' | 'health_food' | 'special_diet' | 'auto_decide';

  @IsString()
  targetAudience!: string;

  @IsIn(CHANNEL_STRATEGIES)
  channelStrategy!: 'auto_select' | 'unified_channel' | 'full_data';

  @IsIn(TRACK_APPROACHES)
  trackApproach!: 'horizontal' | 'vertical' | 'mixed';

  @Type(() => Number)
  @IsIn(GENERATION_COUNTS as readonly unknown[] as number[])
  count!: 5 | 8 | 10;
}
