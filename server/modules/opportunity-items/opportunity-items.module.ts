import { Module } from '@nestjs/common';
import { OpportunityItemsController } from './opportunity-items.controller';
import { OpportunityItemsService } from './opportunity-items.service';

@Module({
  controllers: [OpportunityItemsController],
  providers: [OpportunityItemsService],
  exports: [OpportunityItemsService],
})
export class OpportunityItemsModule {}
