import { Controller, Get, Query } from '@nestjs/common';
import { AnalysisService } from "./analysis.service.js";

@Controller('analyze')
export class AnalysisController {
  constructor(private readonly analysis: AnalysisService) { }

  @Get()
  run(@Query('from') from: string, @Query('to') to: string) {
    return this.analysis.analyze(Number(from), Number(to));
  }
}
