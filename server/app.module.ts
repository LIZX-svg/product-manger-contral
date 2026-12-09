import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';

import { DbModule } from './database/db.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { FileStorageModule } from './file-storage/file-storage.module';
import { AutoGenerationModule } from './modules/auto-generation/auto-generation.module';
import { AiServiceModule } from './ai-service/ai-service.module';
import { ConceptsModule } from './modules/concepts/concepts.module';
import { DeepResearchModule } from './modules/deep-research/deep-research.module';
import { MonthlyTasksModule } from './modules/monthly-tasks/monthly-tasks.module';
import { ProposalsModule } from './modules/proposals/proposals.module';
import { TrendSignalsModule } from './modules/trend-signals/trend-signals.module';
import { OpportunityItemsModule } from './modules/opportunity-items/opportunity-items.module';
import { IntelligenceModule } from './modules/intelligence/intelligence.module';
import { WukanModule } from './modules/wukan/wukan.module';
import { GlobalExceptionFilter } from './common/filters/exception.filter';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    DbModule,
    AuthModule,
    FileStorageModule,
    AutoGenerationModule,
    AiServiceModule,
    ConceptsModule,
    DeepResearchModule,
    MonthlyTasksModule,
    ProposalsModule,
    TrendSignalsModule,
    OpportunityItemsModule,
    IntelligenceModule,
    WukanModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
