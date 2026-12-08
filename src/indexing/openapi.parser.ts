import { edgeId, NodeKind, type EdgeDraft, type NodeDraft } from './drafts.js';
import type { RepoSource } from './repo-source.js';

const METHODS = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options'];
const REF_PREFIX = '#/components/schemas/';

function collectRefs(node: unknown, out = new Set<string>()): Set<string> {
  if (!node || typeof node !== 'object') {
    return out;
  }

  if (Array.isArray(node)) {
    for (const v of node) {
      collectRefs(v, out);
    }

    return out;
  }

  const o = node as Record<string, unknown>;

  if (typeof o.$ref === 'string' && o.$ref.startsWith(REF_PREFIX)) {
    out.add(o.$ref.slice(REF_PREFIX.length));
  }

  for (const v of Object.values(o)) {
    collectRefs(v, out);
  }

  return out;
}

const lineOf = (raw: string, needle: string): number | null => {
  const i = raw.indexOf(needle);
  return i < 0 ? null : raw.slice(0, i).split('\n').length;
};

export async function parseOpenApi(source: RepoSource, specPath: string, ownerProject: string) {
  const raw = await source.readFile(specPath);
  const doc = JSON.parse(raw);
  const nodes: NodeDraft[] = [];
  const edges: EdgeDraft[] = [];

  for (const [name, def] of Object.entries<any>(doc.components?.schemas ?? {})) {
    const props = Object.entries<any>(def.properties ?? {}).map(([p, v]) => ({
      name: p,
      type: Array.isArray(v.type)
        ? v.type.join('|')
        : (v.type ?? v.$ref ?? 'unknown'),
    }));

    nodes.push({
      kind: NodeKind.Schema,
      key: name,
      name,
      file: specPath,
      line: lineOf(raw, `"${name}": {`),
      meta: {
        type: Array.isArray(def.type) ? def.type.join('|') : (def.type ?? null),
        required: [...(def.required ?? [])].sort(),
        props,
      }
    });

    for (const ref of collectRefs(def)) {
      if (ref === name) {
        continue;
      }

      edges.push({
        fromKind: NodeKind.Schema,
        fromKey: name,
        toKind: NodeKind.Schema,
        toKey: ref,
        kind: 'refs_schema',
        evidence: {
          file: specPath,
          line: lineOf(raw, `"${name}"`),
          extractor: 'openapi',
          snippet: `${name} -> ${ref}`
        },
      });
    }
  }

  for (const [path, item] of Object.entries<any>(doc.paths ?? {})) {
    for (const method of METHODS) {
      const op = item[method];

      if (!op) {
        continue;
      }

      const key = `${method.toUpperCase()} ${path}`;
      const segs = path.split('/').filter(Boolean).filter((s) => s !== 'api');
      const line = lineOf(raw, `"${path}"`);

      nodes.push({
        kind: NodeKind.Endpoint,
        key,
        name: segs.slice(0, 2).join('.'),
        file: specPath,
        line: lineOf(raw, `"${path}": {`),
        meta: {
          method: method.toUpperCase(),
          path,
          tag: op.tags?.[0] ?? null
        },
      });

      edges.push({
        fromKind: NodeKind.Project,
        fromKey: ownerProject,
        toKind: NodeKind.Endpoint,
        toKey: key,
        kind: 'exposes',
        evidence: {
          file: specPath,
          line,
          extractor: 'openapi',
          snippet: key
        },
      });

      for (const [role, part] of [['request', op.requestBody], ['response', op.responses]] as const) {
        for (const ref of collectRefs(part)) {
          edges.push({
            fromKind: NodeKind.Endpoint,
            fromKey: key,
            toKind: NodeKind.Schema,
            toKey: ref,
            kind: 'uses_schema',
            evidence: {
              file: specPath,
              line,
              extractor: 'openapi',
              snippet: `${role}: ${ref}`
            },
          });
        }
      }
    }
  }

  const unique = [...new Map(edges.map((e) => [edgeId(e), e])).values()];

  return { nodes, edges: unique };
}
