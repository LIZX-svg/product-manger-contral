import { Module } from '@nestjs/common';
import { ConceptsModule } from '../concepts/concepts.module';
import { MonthlyTasksModule } from '../monthly-tasks/monthly-tasks.module';
import { FileStorageModule } from '../../file-storage/file-storage.module';
import { WukanService } from './wukan.service';
import { WukanController } from './wukan.controller';

@Module({
  imports: [ConceptsModule, MonthlyTasksModule, FileStorageModule],
  controllers: [WukanController],
  providers: [WukanService],
})
export class WukanModule {}
