import { Injectable } from '@nestjs/common';
import { NodeKind } from '../indexing/drafts.js';
import type { AnalysisResult } from './analysis.service.js';
import { AffectedNode } from './graph.service.js';

// The most important thing is the Endpoints
const KIND_ORDER: Record<NodeKind, number> = {
  [NodeKind.Endpoint]: 0,
  [NodeKind.Schema]: 1,
  [NodeKind.Project]: 2
};

const rank = (kind: string): number =>
  (KIND_ORDER as Record<string, number>)[kind] ?? 99;

@Injectable()
export class ReportService {
  render(a: AnalysisResult): string {
    const short = (s: string) => s.slice(0, 7);
    const link = (file: string) => `https://github.com/${a.repo}/blob/${a.headSha}/${file}`;

    const rows = [...a.affected].sort(
      (x, y) => rank(x.kind) - rank(y.kind) || x.depth - y.depth || x.key.localeCompare(y.key),
    );

    const changes = a.schemaDiff.map((d) => {
      const bits = [
        d.added.length ? `+${d.added.join(', ')}` : '',
        d.removed.length ? `-${d.removed.join(', ')}` : '',
        ...d.changed.map((c) => `${c.name}: ${c.before} → ${c.after}`),
        d.typeChange ? `type: ${d.typeChange.before} → ${d.typeChange.after}` : '',
      ].filter(Boolean).join('; ');

      return `| \`${d.key}\` | **${d.change}** | ${bits || '-'} |`;
    });

    const nodeLabel = (n: AffectedNode) => n.file
      ? `[\`${n.key}\`](${link(n.file)})`
      : `\`${n.key}\``;

    const affected = rows.map((n) => `| ${n.depth} | ${n.kind} | ${nodeLabel(n)} |`);

    return [
      `## Change Impact`,
      '',
      `**${a.repo}** · \`${short(a.baseSha)}\` → \`${short(a.headSha)}\``,
      '',
      `**${a.schemaDiff.length} contract change(s) · ${a.affected.length} affected node(s)**`,
      '',
      ...(changes.length ? [
        '### Changed contracts', '',
        '| Schema | Change | Details |', '|---|---|---|', ...changes, '',
      ] : []),
      ...(affected.length ? [
        '### Affected', '',
        '| Depth | Kind | Node |', '|---|---|---|', ...affected, '',
      ] : ['_No affected nodes found._', '']),
      ...(a.filesTruncated ? ['> ⚠️ Changed-file list truncated at 300.', ''] : []),
      `<sub>Deterministic graph traversal · depth ≤ 6 · ${a.changedFiles.length} file(s) changed</sub>`,
    ].join('\n');
  }
}
