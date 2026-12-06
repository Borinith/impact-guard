import type { Octokit } from 'octokit';
import type { RepoSource } from './repo-source.js';

export class GitHubRepoSource implements RepoSource {
  private tree?: string[];

  constructor(
    private readonly gh: Octokit,
    private readonly owner: string,
    private readonly repo: string,
    private readonly sha: string,
  ) { }

  async listFiles(): Promise<string[]> {
    if (!this.tree) {
      const { data } = await this.gh.rest.git.getTree({
        owner: this.owner, repo: this.repo, tree_sha: this.sha, recursive: '1',
      });

      if (data.truncated) {
        throw new Error('Repo tree truncated - too large');
      }

      this.tree = data.tree.filter((t) => t.type === 'blob').map((t) => t.path!);
    }

    return this.tree;
  }

  async readFile(path: string): Promise<string> {
    const { data } = await this.gh.rest.repos.getContent({
      owner: this.owner, repo: this.repo, path, ref: this.sha,
    });

    if (Array.isArray(data) || data.type !== 'file') {
      throw new Error(`Not a file: ${path}`);
    }

    return Buffer.from(data.content, 'base64').toString('utf8');
  }
}
