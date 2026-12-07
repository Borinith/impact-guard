export enum NodeKind {
  Project = 'project',
  Endpoint = 'endpoint',
  Schema = 'schema'
}

export type NodeDraft = {
  kind: NodeKind;
  key: string;
  name: string;
  file: string;
  line: number | null;
  meta: Record<string, unknown>;
};

export type EdgeDraft = {
  fromKind: NodeKind;
  fromKey: string;
  toKind: NodeKind;
  toKey: string;
  kind: string;
  evidence: {
    file: string;
    line: number | null;
    extractor: string;
    snippet: string
  };
};

export const edgeId = (e: EdgeDraft) =>
  `${e.fromKind}:${e.fromKey}|${e.toKind}:${e.toKey}|${e.kind}`;
