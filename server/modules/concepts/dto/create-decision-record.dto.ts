import { Type } from 'class-transformer';
import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';

const DECISION_STAGES = ['screening', 'deep_research', 'final'] as const;
const DECISION_STATUSES = [
  'executed',
  'pending_approval',
  'approved',
  'rejected',
] as const;

export class CreateDecisionRecordDto {
  @IsString()
  @IsNotEmpty()
  conceptId!: string;

  @IsOptional()
  @IsString()
  deepResearchId?: string;

  @IsIn(DECISION_STAGES)
  stage!: 'screening' | 'deep_research' | 'final';

  @IsString()
  @IsNotEmpty()
  decision!: string;

  @IsString()
  @IsNotEmpty()
  reason!: string;

  @IsString()
  @IsNotEmpty()
  nextSteps!: string;

  @IsString()
  @IsNotEmpty()
  reEvaluateCondition!: string;

  @IsOptional()
  @IsString()
  @Type(() => String)
  @IsIn(DECISION_STATUSES)
  decisionStatus?: 'executed' | 'pending_approval' | 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  approver?: string;

  @IsOptional()
  @IsString()
  approvalReason?: string;

  @IsOptional()
  @IsString()
  followUpTasks?: string;
}
