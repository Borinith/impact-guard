import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Octokit } from 'octokit';

export const GITHUB = Symbol('GITHUB');

@Global()
@Module({
  providers: [{
    provide: GITHUB,
    inject: [ConfigService],
    useFactory: (c: ConfigService) =>
      new Octokit({ auth: c.get<string>('GITHUB_TOKEN') || undefined }),
  }],
  exports: [GITHUB],
})
export class GithubModule { }
