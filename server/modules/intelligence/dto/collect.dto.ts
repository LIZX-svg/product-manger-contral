import { IsArray, IsOptional, IsUUID, ArrayMaxSize } from 'class-validator';

export class CollectDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  sourceIds?: string[];
}
