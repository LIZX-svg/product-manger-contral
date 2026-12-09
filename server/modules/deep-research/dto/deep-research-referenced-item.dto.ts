import {
  IsString,
  IsInt,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
} from 'class-validator';

export class DeepResearchReferencedItemDto {
  @IsString()
  @IsNotEmpty()
  itemId!: string;

  @IsInt()
  version!: number;

  @IsString()
  supportsJudgment!: string;

  @IsBoolean()
  isUnverified!: boolean;

  @IsOptional()
  @IsBoolean()
  isNewInDeepResearch?: boolean;
}
