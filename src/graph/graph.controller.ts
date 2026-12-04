import { Controller, Get, Query } from '@nestjs/common';
import { GraphService } from './graph.service.js';

@Controller('graph')
export class GraphController {
  constructor(private readonly graph: GraphService) { }

  @Get('affected')
  async affected(@Query('keys') keys: string, @Query('runId') runId?: string) {
    const run = runId
      ? Number(runId)
      : await this.graph.latestRunId();

    const list = (keys ?? '').split(',').map((k) => k.trim()).filter(Boolean);
    const maxDepth = 6;

    return {
      runId: run,
      changed: list,
      maxDepth,
      affected: await this.graph.findAffected(run, list, maxDepth)
    };
  }

  @Get('diff')
  async diff(@Query('from') from: string, @Query('to') to: string) {
    return this.graph.diffSchemas(Number(from), Number(to));
  }
}
