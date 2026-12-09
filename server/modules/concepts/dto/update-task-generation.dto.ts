import { IsInt, Min, Max } from 'class-validator';
import { UpdateMonthlyTaskDto } from '../../monthly-tasks/dto/update-monthly-task.dto';

export class UpdateTaskGenerationDto extends UpdateMonthlyTaskDto {
  @IsInt() @Min(0) @Max(30)
  expectedTargetConceptCount!: number;
}
