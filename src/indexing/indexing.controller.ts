import { Controller, Get, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCsproj } from './csproj.parser.js';
import { edgeId, NodeKind } from './drafts.js';
import { IndexingService } from './indexing.service.js';
import { parseOpenApi } from './openapi.parser.js';
import { LocalRepoSource } from './repo-source.js';

@Controller('index')
export class IndexingController {
  constructor(
    private readonly config: ConfigService,
    private readonly indexing: IndexingService) { }

  @Get('csproj')
  csproj() {
    const source = new LocalRepoSource(this.config.getOrThrow('TARGET_REPO_PATH'));
    return parseCsproj(source);
  }

  @Post('run')
  run() {
    return this.indexing.run();
  }

  @Get('openapi')
  async openapi() {
    const root = this.config.getOrThrow<string>('TARGET_REPO_PATH');
    const source = new LocalRepoSource(root);
    const a = await parseCsproj(source);
    const b = await parseOpenApi(
      source,
      this.config.getOrThrow('OPENAPI_PATH'),
      this.config.getOrThrow('OPENAPI_OWNER_PROJECT')
    );
    const nodes = [...a.nodes, ...b.nodes];
    const edges = [...new Map([...a.edges, ...b.edges].map((e) => [edgeId(e), e])).values()];
    const known = new Set(nodes.map((n) => `${n.kind}:${n.key}`));
    const dangling = edges.filter(
      (e) => !known.has(`${e.fromKind}:${e.fromKey}`) || !known.has(`${e.toKind}:${e.toKey}`)
    );

    const byKind = Object.fromEntries(Object.values(NodeKind).map((k) => [k, 0])) as Record<NodeKind, number>;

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
