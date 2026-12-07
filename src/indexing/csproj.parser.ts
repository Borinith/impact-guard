import { XMLParser } from 'fast-xml-parser';
import { posix } from 'node:path';
import { EdgeDraft, NodeDraft, NodeKind } from './drafts.js';
import type { RepoSource } from './repo-source.js';

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  isArray: (n) => ['ProjectReference', 'PropertyGroup', 'ItemGroup'].includes(n),
});

const PROJECT_EXT = ['.csproj', '.esproj'];
const keyOf = (file: string) => posix.basename(file, posix.extname(file));

export async function parseCsproj(source: RepoSource) {
  const files = (await source.listFiles()).filter((f) => PROJECT_EXT.some((e) => f.endsWith(e)));

  const nodes: NodeDraft[] = [];
  const edges: EdgeDraft[] = [];

  for (const file of files) {
    const raw = await source.readFile(file);
    const project = xml.parse(raw).Project ?? {};
    const props = Object.assign({}, ...(project.PropertyGroup ?? []));

    const sdk: string = project['@_Sdk'] ?? '';
    const isJs = file.endsWith('.esproj');

    nodes.push({
      kind: NodeKind.Project,
      key: keyOf(file),
      name: keyOf(file),
      file,
      line: null,
      meta: {
        ecosystem: isJs ? 'js' : 'dotnet',
        sdk: sdk || null,
        targetFramework: props.TargetFramework ?? null,
        outputType: isJs ? null : (props.OutputType ?? (sdk.includes('Web') || sdk.includes('Worker') ? 'Exe' : 'Library')),
      },
    });

    const refs = (project.ItemGroup ?? []).flatMap((g: any) => g.ProjectReference ?? []);

    for (const ref of refs) {
      const include: string | undefined = ref['@_Include'];

      if (!include) {
        continue;
      }

      const resolved = posix.normalize(
        posix.join(posix.dirname(file), include.split('\\').join('/')),
      );

      edges.push({
        fromKind: NodeKind.Project,
        fromKey: keyOf(file),
        toKind: NodeKind.Project,
        toKey: keyOf(resolved),
        kind: 'references',
        evidence: {
          file,
          // Approximately: fast-xml-parser does not provide positions
          line: raw.slice(0, raw.indexOf(include)).split('\n').length,
          extractor: 'csproj',
          snippet: `<ProjectReference Include="${include}" />`,
        },
      });
    }
  }

  const known = new Set(nodes.map((n) => n.key));
  const dangling = edges.filter((e) => !known.has(e.toKey) || !known.has(e.fromKey));

  return { nodes, edges, dangling };
}
