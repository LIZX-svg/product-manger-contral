import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  IsObject,
  IsUUID,
} from 'class-validator';

const SCREENING_RESULTS = ['deep_research', 'more_evidence', 'hold'] as const;

export class ScreeningDecisionDto {
  @IsUUID()
  @IsNotEmpty()
  conceptId!: string;

  @IsIn(SCREENING_RESULTS)
  screeningResult!: 'deep_research' | 'more_evidence' | 'hold';

  @IsOptional()
  @IsString()
  screeningReason?: string;

  @IsOptional()
  @IsString()
  screeningQuestions?: string;

  @IsOptional()
  @IsObject()
  dimInitialScreening?: Record<string, unknown>;
}
