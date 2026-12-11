import type { NodeDraft } from '../drafts.js';
import type { RepoSource } from '../repo-source.js';

export const ENRICHERS = Symbol('ENRICHERS');

export interface DraftEnricher {
  readonly name: string;
  enrich(drafts: NodeDraft[], source: RepoSource): Promise<void>;
}
