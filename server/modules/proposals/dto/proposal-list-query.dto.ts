import { IsOptional, IsIn, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import {
  PROPOSAL_STATUSES,
  PROPOSAL_CATEGORIES,
} from '@shared/api.interface';
import type { ProposalListQuery } from '@shared/api.interface';

export class ProposalListQueryDto implements ProposalListQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @IsOptional()
  @IsIn(PROPOSAL_STATUSES)
  status?: 'pending' | 'first_tier' | 'deep_research' | 'shelved' | 'sampled';

  @IsOptional()
  @IsIn(PROPOSAL_CATEGORIES)
  category?: 'snacks' | 'supplements' | 'tonics' | 'beverages' | 'other';

  @IsOptional()
  @IsIn(['priorityScore', 'createdAt'])
  sortBy?: 'priorityScore' | 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder?: 'asc' | 'desc';
}
