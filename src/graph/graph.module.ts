import { Module } from '@nestjs/common';
import { AnalysisController } from './analysis.controller.js';
import { AnalysisService } from './analysis.service.js';
import { GraphController } from './graph.controller.js';
import { GraphService } from './graph.service.js';
import { ReportService } from './report.service.js';

@Module({
  controllers: [AnalysisController, GraphController],
  providers: [AnalysisService, GraphService, ReportService],
  exports: [GraphService]
})
export class GraphModule { }
