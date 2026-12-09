import { IsString, IsNotEmpty, MaxLength } from 'class-validator';
import type { CreateTrendSignalRequest } from '@shared/api.interface';

export class CreateTrendSignalDto implements CreateTrendSignalRequest {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  source!: string;

  @IsString()
  @IsNotEmpty()
  coreData!: string;

  @IsString()
  @IsNotEmpty()
  implication!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  category!: string;
}
