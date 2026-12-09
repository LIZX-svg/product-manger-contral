import { Injectable, Logger } from '@nestjs/common';

/**
 * Auto-generation service stub for the standalone edition.
 *
 * The full implementation handles AI-powered concept card generation
 * from opportunity items and monthly task briefs. This stub provides
 * the interface that the scheduler calls, with the actual AI logic
 * to be wired in when the full feature set is ported over.
 */
@Injectable()
export class AutoGenerationService {
  private readonly logger = new Logger(AutoGenerationService.name);

  /**
   * Run the daily auto-generation workflow.
   * Called by the scheduler (cron or manual trigger).
   */
  async runDailyAutoGeneration(): Promise<void> {
    this.logger.log(
      'Daily auto-generation triggered — full implementation pending',
    );
    // TODO: implement when AI / concept generation is ported
    // 1. Find current monthly task
    // 2. Check readiness (opportunity item count, verified ratio)
    // 3. Create auto_generation_runs record
    // 4. Call LLM to generate concept cards
    // 5. Insert concept_cards + references
  }
}
