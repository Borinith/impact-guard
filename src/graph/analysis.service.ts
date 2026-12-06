import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { NodeKind } from '../indexing/drafts.js';
import { AffectedNode, GraphService, SchemaDiff, Seed } from './graph.service.js';

const exec = promisify(execFile);

// Only those types for which the file is their own source
const FILE_SEEDABLE = [NodeKind.Project];

@Injectable()
export class AnalysisService {
  constructor(
    private readonly graph: GraphService,
    private readonly config: ConfigService
  ) { }

  async analyze(fromRun: number, toRun: number) {
    const root = this.config.getOrThrow<string>('TARGET_REPO_PATH');
    const shas = await this.graph.runShas([fromRun, toRun]);
    const a = shas.get(fromRun);
    const b = shas.get(toRun);

    if (!a || !b) {
      throw new BadRequestException(`Unknown run id: ${!a ? fromRun : toRun}`);
    }

    const { stdout } = await exec('git', ['diff', '--name-only', a, b], { cwd: root });
    const changedFiles = stdout.split('\n').map((s) => s.trim()).filter(Boolean);

    const schemaDiff = await this.graph.diffSchemas(fromRun, toRun);
    const fileSeeds = await this.graph.nodesByFiles(toRun, changedFiles, FILE_SEEDABLE);

    const toSeed = (d: SchemaDiff): Seed => ({ kind: NodeKind.Schema, key: d.key });
    const dedup = (s: Seed[]) => [...new Map(s.map((x) => [`${x.kind}:${x.key}`, x])).values()];

    const removed = dedup(schemaDiff.filter((d) => d.change === 'removed').map(toSeed));
    const live = dedup([
      ...schemaDiff.filter((d) => d.change !== 'removed').map(toSeed),
      ...fileSeeds,
    ]);

    const [inTarget, inBase] = await Promise.all([
      this.graph.findAffected(toRun, live),
      this.graph.findAffected(fromRun, removed),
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
      (a, b) => a.depth - b.depth || a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key),
    );

    return {
      fromRun,
      toRun,
      changedFiles,
      schemaDiff,
      seeds: { live, removed },
      affected
    };
  }
}
