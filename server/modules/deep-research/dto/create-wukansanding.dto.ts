import { IsUUID, IsNotEmpty } from 'class-validator';

export class CreateWukansandingDto {
  @IsUUID()
  @IsNotEmpty()
  conceptId!: string;
}
