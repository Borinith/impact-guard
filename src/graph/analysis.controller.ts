import { Controller, Get, Header, Query } from '@nestjs/common';
import { AnalysisService } from "./analysis.service.js";
import { ReportService } from './report.service.js';

@Controller('analyze')
export class AnalysisController {
  constructor(
    private readonly analysis: AnalysisService,
    private readonly rep: ReportService
  ) { }

  @Get()
  run(@Query('from') from: string, @Query('to') to: string) {
    return this.analysis.analyze(Number(from), Number(to));
  }

  @Get('report')
  @Header('Content-Type', 'text/markdown; charset=utf-8')
  async report(@Query('from') from: string, @Query('to') to: string) {
    return this.rep.render(await this.analysis.analyze(Number(from), Number(to)));
  }
}
