import { IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { WUKAN_PROMPT_LIMIT } from '@shared/wukan/generation';

export class WukanGenerationDto {
  @IsUUID()
  conceptId!: string;

  @IsUUID('4')
  requestId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(WUKAN_PROMPT_LIMIT)
  prompt!: string;
}
