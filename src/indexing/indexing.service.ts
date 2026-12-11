import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Octokit } from 'octokit';
import { GITHUB } from '../github/github.module.js';
import { edgeId } from './drafts.js';
import { DraftEnricher, ENRICHERS } from './enrichers/enricher.js';
import { GitHubRepoSource } from './github-repo-source.js';
import { GraphStore } from './graph.store.js';
import { parseCsproj } from './parsers/csproj.parser.js';
import { parseOpenApi } from './parsers/openapi.parser.js';

@Injectable()
export class IndexingService {
  constructor(
    private readonly config: ConfigService,
    @Inject(GITHUB) private readonly gh: Octokit,
    private readonly store: GraphStore,
    @Inject(ENRICHERS) private readonly enrichers: DraftEnricher[]
  ) { }

  private coords() {
    const [owner, repo] = this.config.getOrThrow<string>('TARGET_REPO').split('/');

    if (!owner || !repo) {
      throw new Error('TARGET_REPO must be owner/repo');
    }

    return { owner, repo };
  }

  async resolveSha(ref?: string): Promise<string> {
    const { owner, repo } = this.coords();

    if (!ref) {
      const { data } = await this.gh.rest.repos.listCommits({ owner, repo, per_page: 1 });

      return data[0].sha;
    }

    const { data } = await this.gh.rest.repos.getCommit({ owner, repo, ref });

    return data.sha;
  }

  async buildGraph(commitSha: string) {
    const { owner, repo } = this.coords();
    const source = new GitHubRepoSource(this.gh, owner, repo, commitSha);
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

    for (const e of this.enrichers) {
      await e.enrich(nodes, source);
    }

    const edges = [...new Map(
      parts.flatMap((p) => p.edges).map((e) => [edgeId(e), e]),
    ).values()];

    const known = new Set(nodes.map((n) => `${n.kind}:${n.key}`));

    const dangling = edges.filter(
      (e) => !known.has(`${e.fromKind}:${e.fromKey}`) || !known.has(`${e.toKind}:${e.toKey}`),
    );

    return { nodes, edges, dangling };
  }

  async run(ref?: string) {
    const commitSha = await this.resolveSha(ref);
    const { nodes, edges, dangling } = await this.buildGraph(commitSha);

    if (dangling.length) {
      throw new Error(`Dangling: ${JSON.stringify(dangling)}`);
    }

    return this.store.save(this.config.getOrThrow<string>('TARGET_REPO'), commitSha, nodes, edges);
  }
}
