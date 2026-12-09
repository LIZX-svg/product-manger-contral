import { IsOptional, IsString } from 'class-validator';

export class NewVersionDto {
  @IsOptional()
  @IsString()
  changeReason?: string;
}
