import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseCsproj } from './csproj.parser.js';
import { edgeId } from './drafts.js';
import { GraphStore } from './graph.store.js';
import { parseOpenApi } from './openapi.parser.js';
import { LocalRepoSource } from './repo-source.js';

const exec = promisify(execFile);

@Injectable()
export class IndexingService {
  constructor(
    private readonly config: ConfigService,
    private readonly store: GraphStore,
  ) { }

  async buildGraph() {
    const source = new LocalRepoSource(this.config.getOrThrow<string>('TARGET_REPO_PATH'));
    const parts = [
      await parseCsproj(source),
      await parseOpenApi(
        source,
        this.config.getOrThrow('OPENAPI_PATH'),
        this.config.getOrThrow('OPENAPI_OWNER_PROJECT'),
      ),
    ];

    const nodes = [...new Map(
      parts.flatMap((p) => p.nodes).map((n) => [`${n.kind}:${n.key}`, n]),
    ).values()];

    const edges = [...new Map(
      parts.flatMap((p) => p.edges).map((e) => [edgeId(e), e]),
    ).values()];

    const known = new Set(nodes.map((n) => `${n.kind}:${n.key}`));

    const dangling = edges.filter(
      (e) => !known.has(`${e.fromKind}:${e.fromKey}`) || !known.has(`${e.toKind}:${e.toKey}`),
    );

    return { nodes, edges, dangling };
  }

  async run() {
    const { nodes, edges, dangling } = await this.buildGraph();

    if (dangling.length) {
      throw new Error(`dangling: ${JSON.stringify(dangling)}`);
    }

    const root = this.config.getOrThrow<string>('TARGET_REPO_PATH');
    const { stdout: head } = await exec('git', ['rev-parse', 'HEAD'], { cwd: root });
    const { stdout: dirty } = await exec('git', ['status', '--porcelain'], { cwd: root });

    if (dirty.trim()) {
      throw new BadRequestException('Target repo has uncommitted changes - commit or stash before indexing');
    }

    const commitSha = head.trim();
    const { stdout: remote } = await exec('git', ['remote', 'get-url', 'origin'], { cwd: root });
    const repo = remote.trim().replace(/\.git$/, '').split(/[:/]/).slice(-2).join('/');

    return this.store.save(repo, commitSha, nodes, edges);
  }
}
