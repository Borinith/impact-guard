import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export interface RepoSource {
  listFiles(): Promise<string[]>;
  readFile(path: string): Promise<string>;
}

const SKIP = new Set(['.git', 'node_modules', 'bin', 'obj', 'dist', '.angular']);

export class LocalRepoSource implements RepoSource {
  constructor(private readonly root: string) {}

  async listFiles(): Promise<string[]> {
    const out: string[] = [];
    
    const walk = async (dir: string): Promise<void> => {
      for (const e of await readdir(dir, { withFileTypes: true })) {
        const full = join(dir, e.name);

        if (e.isDirectory()) {
          if (!SKIP.has(e.name)) {
            await walk(full);
          }
        } else {
          out.push(relative(this.root, full).split(sep).join('/'));
        }
      }
    };
    
    await walk(this.root);

    return out;
  }

  readFile(path: string): Promise<string> {
    return readFile(join(this.root, path), 'utf8');
  }
}
