import { IsOptional, IsString } from 'class-validator';

export class DecisionActionDto {
  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  followUpTasks?: string;
}
