import { Module } from '@nestjs/common';
import { CSharpEnumEnricher } from './enrichers/csharp-enum.enricher.js';
import { DraftEnricher, ENRICHERS } from './enrichers/enricher.js';
import { GraphStore } from './graph.store.js';
import { IndexingController } from './indexing.controller.js';
import { IndexingService } from './indexing.service.js';

@Module({
  controllers: [IndexingController],
  providers: [
    IndexingService,
    GraphStore,
    CSharpEnumEnricher,
    {
      provide: ENRICHERS,
      useFactory: (...e: DraftEnricher[]) => e,
      inject: [CSharpEnumEnricher]
    }],
  exports: [IndexingService]
})
export class IndexingModule { }
