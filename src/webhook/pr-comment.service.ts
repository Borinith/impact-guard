import { Inject, Injectable } from '@nestjs/common';
import type { Octokit } from 'octokit';
import { GITHUB } from '../github/github.module.js';

const MARKER = '<!-- blast-radius:report -->';

@Injectable()
export class PrCommentService {
  constructor(@Inject(GITHUB) private readonly gh: Octokit) { }

  async publish(repo: string, prNumber: number, body: string) {
    const [owner, name] = repo.split('/');
    const marked = `${MARKER}\n${body}`;

    const comments = await this.gh.paginate(this.gh.rest.issues.listComments, {
      owner, repo: name, issue_number: prNumber, per_page: 100,
    });

    const existing = comments.find((c) => c.body?.includes(MARKER));

    if (existing) {
      await this.gh.rest.issues.updateComment({ owner, repo: name, comment_id: existing.id, body: marked });

      return { action: 'updated', id: existing.id };
    }

    const { data } = await this.gh.rest.issues.createComment({ owner, repo: name, issue_number: prNumber, body: marked });

    return { action: 'created', id: data.id };
  }
}
