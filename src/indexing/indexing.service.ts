import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseCsproj } from './csproj.parser.js';
import { GraphStore } from './graph.store.js';
import { LocalRepoSource } from './repo-source.js';

const exec = promisify(execFile);

@Injectable()
export class IndexingService {
  constructor(
    private readonly config: ConfigService,
    private readonly store: GraphStore,
  ) { }

  async run() {
    const root = this.config.getOrThrow<string>('TARGET_REPO_PATH');
    const { stdout: head } = await exec('git', ['rev-parse', 'HEAD'], { cwd: root });
    const { stdout: dirty } = await exec('git', ['status', '--porcelain'], { cwd: root });
    const commitSha = head.trim() + (dirty.trim() ? '-dirty' : '');

    const { nodes, edges, dangling } = await parseCsproj(new LocalRepoSource(root));

    if (dangling.length) {
      throw new Error(`dangling: ${JSON.stringify(dangling)}`);
    }

    const { stdout: remote } = await exec('git', ['remote', 'get-url', 'origin'], { cwd: root });
    const repo = remote.trim().replace(/\.git$/, '').split(/[:/]/).slice(-2).join('/');

    return this.store.save(repo, commitSha, nodes, edges);
  }
}
