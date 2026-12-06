import { Controller, Get, Query } from '@nestjs/common';
import { NodeKind } from '../indexing/drafts.js';
import { GraphService, Seed } from './graph.service.js';

@Controller('graph')
export class GraphController {
  constructor(private readonly graph: GraphService) { }

  @Get('affected')
  async affected(@Query('seeds') seeds: string, @Query('depth') depth?: string) {
    const run = await this.graph.latestRunId();

    const list = (seeds ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => {
        const [kind, ...rest] = s.split(':');
        return {
          kind: kind as NodeKind,
          key: rest.join(':')
        } as Seed;
      });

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
