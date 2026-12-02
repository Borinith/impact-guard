import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCsproj } from './csproj.parser.js';
import { LocalRepoSource } from './repo-source.js';

@Controller('index')
export class IndexingController {
  constructor(private readonly config: ConfigService) {}

  @Get('csproj')
  async csproj() {
    const source = new LocalRepoSource(this.config.getOrThrow('TARGET_REPO_PATH'));
    const { nodes, edges, dangling } = await parseCsproj(source);
    
    return {
      nodes: nodes.length,
      edges: edges.length,
      dangling: dangling.length,
      graph: { nodes, edges, dangling } };
  }
}
