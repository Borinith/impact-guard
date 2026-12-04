import { Controller, Get, Post } from '@nestjs/common';
import { NodeKind } from './drafts.js';
import { IndexingService } from './indexing.service.js';

@Controller('index')
export class IndexingController {
  constructor(private readonly indexing: IndexingService) { }

  @Post('run')
  run() {
    return this.indexing.run();
  }

  @Get('preview')
  async preview() {
    const { nodes, edges, dangling } = await this.indexing.buildGraph();

    const byKind = Object.fromEntries(
      Object.values(NodeKind).map((k) => [k, 0]),
    ) as Record<NodeKind, number>;

    for (const n of nodes) {
      byKind[n.kind]++;
    }

    return {
      nodes: nodes.length,
      edges: edges.length,
      byKind,
      dangling
    };
  }
}
