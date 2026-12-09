import { IsIn } from 'class-validator';
import { PROPOSAL_STATUSES } from '@shared/api.interface';
import type { UpdateProposalStatusRequest } from '@shared/api.interface';

export class UpdateProposalStatusDto implements UpdateProposalStatusRequest {
  @IsIn(PROPOSAL_STATUSES)
  status!: 'pending' | 'first_tier' | 'deep_research' | 'shelved' | 'sampled';
}
