import { Module } from '@nestjs/common';
import { GraphStore } from './graph.store.js';
import { IndexingController } from './indexing.controller.js';
import { IndexingService } from './indexing.service.js';

@Module({
  controllers: [IndexingController],
  providers: [IndexingService, GraphStore],
  exports: [IndexingService]
})
export class IndexingModule { }
