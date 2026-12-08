import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Octokit } from 'octokit';
import { GITHUB } from '../github/github.module.js';
import { NodeKind } from '../indexing/drafts.js';
import { AffectedNode, GraphService, SchemaDiff, Seed } from './graph.service.js';

// Only those types for which the file is their own source
const FILE_SEEDABLE = [NodeKind.Project];

export type AnalysisResult = {
  fromRun: number;
  toRun: number;
  repo: string;
  baseSha: string;
  headSha: string;
  maxDepth: number;
  changedFiles: string[];
  filesTruncated: boolean;
  schemaDiff: SchemaDiff[];
  seeds: {
    live: Seed[];
    removed: Seed[]
  };
  endpointDiff: {
    key: string;
    change: 'added' | 'removed'
  }[];
  affected: AffectedNode[];
};

@Injectable()
export class AnalysisService {
  constructor(
    private readonly graph: GraphService,
    @Inject(GITHUB) private readonly gh: Octokit
  ) { }

  async analyze(fromRun: number, toRun: number, maxDepth = 6): Promise<AnalysisResult> {
    const info = await this.graph.runInfo([fromRun, toRun]);
    const a = info.get(fromRun);
    const b = info.get(toRun);

    if (!a || !b) {
      throw new BadRequestException(`Unknown run id: ${!a ? fromRun : toRun}`);
    }

    if (a.repo !== b.repo) {
      throw new BadRequestException('Runs belong to different repos');
    }

    const [owner, repo] = b.repo.split('/');
    const { data } = await this.gh.rest.repos.compareCommitsWithBasehead({ owner, repo, basehead: `${a.commitSha}...${b.commitSha}` });
    const changedFiles = (data.files ?? []).map((f) => f.filename);

    const schemaDiff = await this.graph.diffSchemas(fromRun, toRun);
    const fileSeeds = await this.graph.nodesByFiles(toRun, changedFiles, FILE_SEEDABLE);

    const toSeed = (d: SchemaDiff): Seed => ({ kind: NodeKind.Schema, key: d.key });
    const dedup = (s: Seed[]) => [...new Map(s.map((x) => [`${x.kind}:${x.key}`, x])).values()];

    const endpointDiff = await this.graph.diffEndpoints(fromRun, toRun);
    const removedEndpoints: Seed[] = endpointDiff
      .filter((e) => e.change === 'removed')
      .map((e) => ({ kind: NodeKind.Endpoint, key: e.key }));

    const removed = dedup([
      ...schemaDiff.filter((d) => d.change === 'removed').map(toSeed),
      ...removedEndpoints
    ]);

    const live = dedup([
      ...schemaDiff.filter((d) => d.change !== 'removed').map(toSeed),
      ...fileSeeds
    ]);

    const [inTarget, inBase] = await Promise.all([
      this.graph.findAffected(toRun, live, maxDepth),
      this.graph.findAffected(fromRun, removed, maxDepth),
    ]);

    const merged = new Map<string, AffectedNode>();

    for (const n of [...inTarget, ...inBase.filter((x) => x.depth > 0)]) {
      const k = `${n.kind}:${n.key}`;
      const prev = merged.get(k);

      if (!prev || n.depth < prev.depth) {
        merged.set(k, n);
      }
    }

    const affected = [...merged.values()].sort(
      (a, b) => a.depth - b.depth || a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key)
    );

    return {
      fromRun,
      toRun,
      repo: a.repo,
      baseSha: a.commitSha,
      headSha: b.commitSha,
      maxDepth,
      changedFiles,
      filesTruncated: changedFiles.length >= 300,
      schemaDiff,
      seeds: { live, removed },
      endpointDiff,
      affected
    } as AnalysisResult;
  }
}
