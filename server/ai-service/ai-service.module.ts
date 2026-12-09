import { Module, Global } from '@nestjs/common';

import { AiService } from './ai.service';
import { StructuredParserService } from './structured-parser.service';
import { TranslationService } from './translation.service';

@Global()
@Module({
  providers: [AiService, StructuredParserService, TranslationService],
  exports: [AiService, StructuredParserService, TranslationService],
})
export class AiServiceModule {}
