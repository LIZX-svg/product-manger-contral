import { IsString, IsInt, IsBoolean, IsNotEmpty } from 'class-validator';

export class ReferencedItemDto {
  @IsString()
  @IsNotEmpty()
  itemId!: string;

  @IsInt()
  version!: number;

  @IsString()
  supportsJudgment!: string;

  @IsBoolean()
  isUnverified!: boolean;
}
