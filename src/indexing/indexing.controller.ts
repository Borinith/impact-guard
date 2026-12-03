import { Controller, Get, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { parseCsproj } from './csproj.parser.js';
import { IndexingService } from './indexing.service.js';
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
}
