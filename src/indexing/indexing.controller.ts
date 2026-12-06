import { Controller, Get, Post, Query } from '@nestjs/common';
import { NodeKind } from './drafts.js';
import { IndexingService } from './indexing.service.js';

@Controller('index')
export class IndexingController {
  constructor(private readonly indexing: IndexingService) { }

  @Post('run')
  run(@Query('ref') ref?: string) {
    return this.indexing.run(ref);
  }

  @Get('preview')
  async preview(@Query('ref') ref?: string) {
    const commitSha = await this.indexing.resolveSha(ref);
    const { nodes, edges, dangling } = await this.indexing.buildGraph(commitSha);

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
