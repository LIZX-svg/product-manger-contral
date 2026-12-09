import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class HtmlSelectorDto {
  @IsString() @IsNotEmpty() itemSelector!: string;
  @IsString() @IsNotEmpty() titleSelector!: string;
  @IsString() @IsNotEmpty() linkSelector!: string;
  @IsOptional() @IsString() summarySelector?: string;
  @IsOptional() @IsString() dateSelector?: string;
  @IsOptional() @IsString() baseUrl?: string;
}
