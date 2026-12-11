import { Injectable, Logger } from '@nestjs/common';
import { NodeKind, type NodeDraft } from '../drafts.js';
import type { RepoSource } from '../repo-source.js';
import type { DraftEnricher } from './enricher.js';
import { extractEnums } from '../parsers/csharp.parser.js';

@Injectable()
export class CSharpEnumEnricher implements DraftEnricher {
  readonly name = 'csharp-enum';
  private readonly log = new Logger(CSharpEnumEnricher.name);

  async enrich(drafts: NodeDraft[], source: RepoSource): Promise<void> {
    const candidates = drafts.filter(
      (n) => n.kind === NodeKind.Schema
        && n.meta.type === 'integer'
        && ((n.meta.props as unknown[]) ?? []).length === 0,
    );

    if (!candidates.length) {
      return;
    }

    const files = await source.listFiles();

    for (const c of candidates) {
      const path = files.find((f) => f.endsWith(`/${c.key}.cs`) || f === `${c.key}.cs`);

      if (!path) {
        this.log.debug(`no source file for ${c.key}`);
        continue;
      }

      const found = extractEnums(await source.readFile(path)).find((e) => e.name === c.key);

      if (!found) {
        this.log.debug(`${c.key} not declared in ${path}`);
        continue;
      }

      c.meta.members = found.members;
      this.log.debug(`enriched ${c.key}: ${found.members.length} members`);
    }
  }
}
