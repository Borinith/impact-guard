import { Inject, Injectable } from '@nestjs/common';
import postgres from 'postgres';
import { SQL } from '../database/database.module.js';

export type AffectedNode = {
  kind: string;
  key: string;
  name: string;
  file: string | null;
  depth: number;
};

@Injectable()
export class GraphService {
  constructor(@Inject(SQL) private readonly sql: postgres.Sql) { }

  async latestRunId(): Promise<number> {
    const [row] = await this.sql<{ id: number }[]>`
      select id from index_runs order by id desc limit 1`;
    return Number(row.id);
  }

  async findAffected(runId: number, keys: string[], maxDepth: number): Promise<AffectedNode[]> {
    if (!keys.length) {
      return [];
    }

    return this.sql<AffectedNode[]>`
      with recursive affected as (
        select n.id, 0 as depth
        from nodes n
        where n.run_id = ${runId} and n.key = any(${keys})
        union
        select e.from_node, a.depth + 1
        from affected a
        join edges e on e.to_node = a.id and e.run_id = ${runId}
        where a.depth < ${maxDepth}
      )
      select n.kind, n.key, n.name, n.file, min(a.depth) as depth
      from affected a
      join nodes n on n.id = a.id
      group by n.kind, n.key, n.name, n.file
      order by depth, n.kind, n.key
    `;
  }
}
