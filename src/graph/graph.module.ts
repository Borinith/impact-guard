import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { GraphController } from './graph.controller.js';
import { GraphService } from './graph.service.js';

@Module({
  controllers: [AnalysisController, GraphController],
  providers: [AnalysisService, GraphService],
  exports: [GraphService]
})
export class GraphModule { }
