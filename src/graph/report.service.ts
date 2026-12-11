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

const rank = (kind: string): number => (KIND_ORDER as Record<string, number>)[kind] ?? 99;
const sig = (t: string | null, f?: string | null) => (f ? `${t ?? '?'}(${f})` : (t ?? '?'));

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
    d.changed.length ? d.changed.map((c) => `${c.name}: ${sig(c.before, c.formatBefore)} → ${sig(c.after, c.formatAfter)}`).join(', ') : '',
    d.requiredAdded.length ? d.requiredAdded.map((p) => `+required: ${p}`).join(', ') : '',
    d.requiredRemoved.length ? d.requiredRemoved.map((p) => `-required: ${p}`).join(', ') : '',
    d.membersAdded.length ? d.membersAdded.map((m) => `+enum: ${m}`).join(', ') : '',
    d.membersRemoved.length ? d.membersRemoved.map((m) => `-enum: ${m}`).join(', ') : '',
    d.typeChange ? `type: ${d.typeChange.before} → ${d.typeChange.after}` : ''
  ].filter(Boolean).join('; ');

  return bits || '-';
}

@Injectable()
export class ReportService {
  render(a: AnalysisResult): string {
    const short = (s: string) => s.slice(0, 7);

    const label = (n: AffectedNode) => {
      if (!n.file) {
        return `\`${n.key}\``;
      }

      const anchor = n.line ? `#L${n.line}` : '';
      const url = `https://github.com/${a.repo}/blob/${a.headSha}/${n.file}${anchor}`;

      return `[\`${n.key}\`](${url})`;
    };

    const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

    const impacted = a.affected.filter((n) => n.depth > 0);
    const rows = [...impacted].sort(
      (x, y) => rank(x.kind) - rank(y.kind) || x.depth - y.depth || x.key.localeCompare(y.key)
    );

    const changes = a.schemaDiff.map((d) => `| \`${d.key}\` | **${d.change}** | ${describe(d)} |`);
    const epChanges = a.endpointDiff.map((e) => `| \`${e.key}\` | **${e.change}** |`);
    const affected = rows.map((n) => `| ${n.depth} | ${n.kind} | ${label(n)} |`);

    return [
      `## Change Impact`,
      '',
      `**${a.repo}** · \`${short(a.baseSha)}\` → \`${short(a.headSha)}\``,
      '',
      `**${plural(a.schemaDiff.length + a.endpointDiff.length, 'contract change')} · ${plural(impacted.length, 'affected node')}**`,
      '',
      ...(changes.length
        ? ['### Changed contracts', '', '| Schema | Change | Details |', '|---|---|---|', ...changes, '']
        : []),
      ...(epChanges.length
        ? ['### Changed endpoints', '', '| Endpoint | Change |', '|---|---|', ...epChanges, '']
        : []),
      ...(affected.length
        ? ['### Affected', '', '| Depth | Kind | Node |', '|---|---|---|', ...affected, '']
        : ['_No affected nodes found._', '']),
      ...(a.filesTruncated ? ['> ⚠️ Changed-file list truncated at 300.', ''] : []),
      `<sub>Deterministic graph traversal · depth ≤ ${a.maxDepth} · ${plural(a.changedFiles.length, 'file')} changed</sub>`
    ].join('\n');
  }
}
