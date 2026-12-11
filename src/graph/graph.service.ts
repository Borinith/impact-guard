import { Inject, Injectable } from '@nestjs/common';
import postgres from 'postgres';
import { SQL } from '../database/database.module.js';
import { NodeKind } from '../indexing/drafts.js';

export type AffectedNode = {
  kind: string;
  key: string;
  name: string;
  file: string | null;
  line: number | null;
  depth: number;
};

export type PropChange = {
  name: string;
  before: string | null;
  after: string | null;
  formatBefore: string | null;
  formatAfter: string | null;
};

export type SchemaDiff = {
  key: string;
  change: 'added' | 'removed' | 'changed';
  added: string[];
  removed: string[];
  changed: PropChange[];
  requiredAdded: string[];
  requiredRemoved: string[];
  membersAdded: string[];
  membersRemoved: string[];
  typeChange?: {
    before: string | null;
    after: string | null;
  };
};

export type Seed = {
  kind: NodeKind;
  key: string;
};

@Injectable()
export class GraphService {
  constructor(@Inject(SQL) private readonly sql: postgres.Sql) { }

  async latestRunId(): Promise<number> {
    const [row] = await this.sql<{ id: number }[]>`
      select id from index_runs order by id desc limit 1`;
    return Number(row.id);
  }

  async findAffected(runId: number, seeds: Seed[], maxDepth = 6): Promise<AffectedNode[]> {
    if (!seeds.length) {
      return [];
    }

    const keys = seeds.map((s) => s.key);
    const ids = seeds.map((s) => `${s.kind}:${s.key}`);

    return this.sql<AffectedNode[]>`
      with recursive affected as (
        select n.id, 0 as depth
        from nodes n
        where n.run_id = ${runId}
          and n.key = any(${keys})
          and (n.kind || ':' || n.key) = any(${ids})
        union
        select e.from_node, a.depth + 1
        from affected a
        join edges e on e.to_node = a.id and e.run_id = ${runId}
        where a.depth < ${maxDepth}
      )
      select n.kind, n.key, n.name, n.file, n.line, min(a.depth) as depth
      from affected a
      join nodes n on n.id = a.id
      group by n.kind, n.key, n.name, n.file, n.line
      order by depth, n.kind, n.key
    `;
  }

  async diffSchemas(runA: number, runB: number): Promise<SchemaDiff[]> {
    const propRows = await this.sql<{
      schema: string;
      prop: string;
      change: 'added' | 'removed' | 'changed';
      before: string | null;
      after: string | null;
      formatBefore: string | null;
      formatAfter: string | null;
    }[]>`
    with a as (
      select n.key as schema, p->>'name' as prop, p->>'type' as type, p->>'format' as format
      from nodes n
      cross join lateral jsonb_array_elements(coalesce(n.meta->'props', '[]'::jsonb)) as p
      where n.run_id = ${runA} and n.kind = 'schema'
      ), b as (
        select n.key as schema, p->>'name' as prop, p->>'type' as type, p->>'format' as format
        from nodes n
        cross join lateral jsonb_array_elements(coalesce(n.meta->'props', '[]'::jsonb)) as p
        where n.run_id = ${runB} and n.kind = 'schema'
      )
      select coalesce(a.schema, b.schema) as schema,
             coalesce(a.prop, b.prop)     as prop,
             case when a.prop is null then 'added'
                  when b.prop is null then 'removed'
                  else 'changed' end      as change,
             a.type                       as before,
             b.type                       as after,
             a.format                     as "formatBefore",
             b.format                     as "formatAfter"
      from a
      full outer join b on a.schema = b.schema and a.prop = b.prop
      where a.prop is null or b.prop is null
         or a.type is distinct from b.type
         or a.format is distinct from b.format
      order by 1, 2
    `;

    const schemaRows = await this.sql<{
      key: string;
      change: 'added' | 'removed' | 'type_changed';
      before: string | null;
      after: string | null;
    }[]>`
    with a as (
      select key, meta->>'type' as type
      from nodes
      where run_id = ${runA} and kind = 'schema'
      ), b as (
        select key, meta->>'type' as type
        from nodes
        where run_id = ${runB} and kind = 'schema'
      )
      select coalesce(a.key, b.key) as key,
             case when a.key is null then 'added'
                  when b.key is null then 'removed'
                  else 'type_changed' end as change,
             a.type as before,
             b.type as after
      from a full outer join b on a.key = b.key
      where a.key is null or b.key is null or a.type is distinct from b.type
    `;

    const bySchema = new Map<string, SchemaDiff>();
    const ensure = (key: string) => {
      let d = bySchema.get(key);

      if (!d) {
        d = {
          key,
          change: 'changed',
          added: [],
          removed: [],
          changed: [],
          requiredAdded: [],
          requiredRemoved: [],
          membersAdded: [],
          membersRemoved: []
        };
        bySchema.set(key, d);
      }

      return d;
    };

    for (const r of propRows) {
      const d = ensure(r.schema);

      if (r.change === 'added') {
        d.added.push(r.prop);
      }
      else if (r.change === 'removed') {
        d.removed.push(r.prop);
      }
      else {
        d.changed.push({
          name: r.prop,
          before: r.before,
          after: r.after,
          formatBefore: r.formatBefore,
          formatAfter: r.formatAfter,
        });
      }
    }

    for (const r of schemaRows) {
      const d = ensure(r.key);

      if (r.change === 'type_changed') {
        d.typeChange = { before: r.before, after: r.after };
      }
      else {
        d.change = r.change;
      }
    }

    const requiredRows = await this.diffRequired(runA, runB);

    for (const r of requiredRows) {
      const d = ensure(r.schema);

      if (r.change === 'required_added') {
        d.requiredAdded.push(r.prop);
      }
      else {
        d.requiredRemoved.push(r.prop);
      }
    }

    for (const r of await this.diffEnumMembers(runA, runB)) {
      const d = ensure(r.schema);

      if (r.change === 'member_added') {
        d.membersAdded.push(r.member);
      }
      else {
        d.membersRemoved.push(r.member);
      }
    }

    return [...bySchema.values()];
  }

  async diffEndpoints(runA: number, runB: number) {
    return this.sql<{ key: string; change: 'added' | 'removed' }[]>`
    with a as (
      select key
      from nodes
      where run_id = ${runA} and kind = 'endpoint'
      ), b as (
        select key
        from nodes
        where run_id = ${runB} and kind = 'endpoint'
      )
      select coalesce(a.key, b.key) as key,
             case when a.key is null then 'added' else 'removed' end as change
      from a
      full outer join b on a.key = b.key
      where a.key is null or b.key is null
    `;
  }

  async diffRequired(runA: number, runB: number) {
    return this.sql<{
      schema: string;
      prop: string;
      change: 'required_added' | 'required_removed'
    }[]>`
    with a as (
      select n.key as schema, r as prop
      from nodes n
      cross join lateral jsonb_array_elements_text(coalesce(n.meta->'required','[]'::jsonb)) as r
      where n.run_id = ${runA} and n.kind = 'schema'
      ), b as (
        select n.key as schema, r as prop
        from nodes n
        cross join lateral jsonb_array_elements_text(coalesce(n.meta->'required','[]'::jsonb)) as r
        where n.run_id = ${runB} and n.kind = 'schema'
      )
      select coalesce(a.schema, b.schema) as schema,
             coalesce(a.prop, b.prop) as prop,
             case when a.prop is null then 'required_added' else 'required_removed' end as change
      from a
      full outer join b on a.schema = b.schema and a.prop = b.prop
      where a.prop is null or b.prop is null
    `;
  }

  async diffEnumMembers(runA: number, runB: number) {
    return this.sql<{
      schema: string;
      member: string;
      change: 'member_added' | 'member_removed'
    }[]>`
    with a as (
      select n.key as schema, m as member
      from nodes n
      cross join lateral jsonb_array_elements_text(coalesce(n.meta->'members','[]'::jsonb)) as m
      where n.run_id = ${runA} and n.kind = 'schema'
      ), b as (
        select n.key as schema, m as member
        from nodes n
        cross join lateral jsonb_array_elements_text(coalesce(n.meta->'members','[]'::jsonb)) as m
        where n.run_id = ${runB} and n.kind = 'schema'
      )
      select coalesce(a.schema, b.schema) as schema,
             coalesce(a.member, b.member) as member,
             case when a.member is null then 'member_added' else 'member_removed' end as change
      from a
      full outer join b on a.schema = b.schema and a.member = b.member
      where a.member is null or b.member is null
    `;
  }

  async runInfo(ids: number[]): Promise<Map<number, { repo: string; commitSha: string }>> {
    const rows = await this.sql<{ id: string; repo: string; commit_sha: string }[]>`
      select id, repo, commit_sha
      from index_runs
      where id = any(${ids})
    `;

    return new Map(rows.map((r) => [Number(r.id), { repo: r.repo, commitSha: r.commit_sha }]));
  }

  async nodesByFiles(runId: number, files: string[], kinds: NodeKind[]): Promise<Seed[]> {
    if (!files.length) {
      return [];
    }

    return this.sql<Seed[]>`
      select kind, key
      from nodes
      where run_id = ${runId} and file = any(${files}) and kind = any(${kinds})
    `;
  }
}
