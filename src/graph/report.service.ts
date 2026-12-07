import { Injectable } from '@nestjs/common';
import { NodeKind } from '../indexing/drafts.js';
import type { AnalysisResult } from './analysis.service.js';
import type { AffectedNode, SchemaDiff } from './graph.service.js';

// The most important thing is the Endpoints
const KIND_ORDER: Record<NodeKind, number> = {
  [NodeKind.Endpoint]: 0,
  [NodeKind.Schema]: 1,
  [NodeKind.Project]: 2
};

const rank = (kind: string): number =>
  (KIND_ORDER as Record<string, number>)[kind] ?? 99;

function describe(d: SchemaDiff): string {
  if (d.change === 'removed') {
    return d.removed.length
      ? `schema deleted · had: ${d.removed.join(', ')}`
      : 'schema deleted';
  }
  if (d.change === 'added') {
    return d.added.length
      ? `schema added · ${d.added.join(', ')}`
      : 'schema added';
  }

  const bits = [
    d.added.length ? d.added.map((p) => `+${p}`).join(', ') : '',
    d.removed.length ? d.removed.map((p) => `-${p}`).join(', ') : '',
    ...d.changed.map((c) => `${c.name}: ${c.before} → ${c.after}`),
    d.typeChange ? `type: ${d.typeChange.before} → ${d.typeChange.after}` : ''
  ].filter(Boolean).join('; ');

  return bits || '-';
}

@Injectable()
export class ReportService {
  render(a: AnalysisResult): string {
    const short = (s: string) => s.slice(0, 7);
    const link = (file: string) => `https://github.com/${a.repo}/blob/${a.headSha}/${file}`;
    const label = (n: AffectedNode) => n.file ? `[\`${n.key}\`](${link(n.file)})` : `\`${n.key}\``;
    const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

    const rows = [...a.affected].sort(
      (x, y) => rank(x.kind) - rank(y.kind) || x.depth - y.depth || x.key.localeCompare(y.key)
    );

    const changes = a.schemaDiff.map((d) => `| \`${d.key}\` | **${d.change}** | ${describe(d)} |`);
    const affected = rows.map((n) => `| ${n.depth} | ${n.kind} | ${label(n)} |`);

    return [
      `## Change Impact`,
      '',
      `**${a.repo}** · \`${short(a.baseSha)}\` → \`${short(a.headSha)}\``,
      '',
      `**${plural(a.schemaDiff.length, 'contract change')} · ${plural(a.affected.length, 'affected node')}**`,
      '',
      ...(changes.length
        ? ['### Changed contracts', '', '| Schema | Change | Details |', '|---|---|---|', ...changes, '']
        : []),
      ...(affected.length
        ? ['### Affected', '', '| Depth | Kind | Node |', '|---|---|---|', ...affected, '']
        : ['_No affected nodes found._', '']),
      ...(a.filesTruncated ? ['> ⚠️ Changed-file list truncated at 300.', ''] : []),
      `<sub>Deterministic graph traversal · depth ≤ ${a.maxDepth} · ${plural(a.changedFiles.length, 'file')} changed</sub>`
    ].join('\n');
  }
}
