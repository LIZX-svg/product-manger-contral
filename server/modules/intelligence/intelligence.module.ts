import { SsnpSchedulerService } from './ssnp-scheduler.service';
import { FoodDrinkBusinessSchedulerService } from './fooddrinkbusiness-scheduler.service';
import { MiniMeSchedulerService } from './minime-scheduler.service';
import { SocialCollectionService } from './social-collection.service';
import { SocialCollectionController } from './social-collection.controller';
import { Module } from '@nestjs/common';
import { IntelligenceController } from './intelligence.controller';
import { IntelligenceService } from './intelligence.service';
import { CollectorService } from './collector.service';
import { CollectionJobsService } from './collection-jobs.service';
import { IntelligenceSchedulerService } from './intelligence-scheduler.service';
import { IftSchedulerService } from './ift-scheduler.service';
import { FoodNavigatorSchedulerService } from './foodnavigator-scheduler.service';
import { NutraIngredientsSchedulerService } from './nutraingredients-scheduler.service';
import { FoodIngredientsFirstSchedulerService } from './food-ingredients-first-scheduler.service';
import { SnackAndBakerySchedulerService } from './snackandbakery-scheduler.service';
import { FoodDiveSchedulerService } from './fooddive-scheduler.service';
import { FoodailySchedulerService } from './foodaily-scheduler.service';
import { CandyIndustrySchedulerService } from './candy-industry-scheduler.service';
import { FoodTalksSchedulerService } from './foodtalks-scheduler.service';
import { OpportunityItemsModule } from '../opportunity-items/opportunity-items.module';

@Module({
  imports: [OpportunityItemsModule],
  controllers: [IntelligenceController, SocialCollectionController],
  providers: [SocialCollectionService, IntelligenceService, CollectorService, CollectionJobsService, IntelligenceSchedulerService, FoodTalksSchedulerService, CandyIndustrySchedulerService, IftSchedulerService, FoodNavigatorSchedulerService, NutraIngredientsSchedulerService, FoodIngredientsFirstSchedulerService, SnackAndBakerySchedulerService, FoodDiveSchedulerService, FoodailySchedulerService, MiniMeSchedulerService, FoodDrinkBusinessSchedulerService, SsnpSchedulerService],
  exports: [IntelligenceService, CollectorService],
})
export class IntelligenceModule {}
