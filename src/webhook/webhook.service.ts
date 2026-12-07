import { Injectable, Logger } from '@nestjs/common';
import { AnalysisService } from '../graph/analysis.service.js';
import { ReportService } from '../graph/report.service.js';
import { IndexingService } from '../indexing/indexing.service.js';
import { PrCommentService } from './pr-comment.service.js';

@Injectable()
export class WebhookService {
  private readonly log = new Logger(WebhookService.name);

  constructor(
    private readonly analysis: AnalysisService,
    private readonly report: ReportService,
    private readonly indexing: IndexingService,
    private readonly comments: PrCommentService
  ) { }

  async handlePullRequest(payload: any) {
    const pr = payload.pull_request;
    const base = await this.indexing.run(pr.base.sha);
    const head = await this.indexing.run(pr.head.sha);
    const repo = payload.repository.full_name;

    const result = await this.analysis.analyze(base.runId, head.runId);
    const published = await this.comments.publish(repo, pr.number, this.report.render(result));
    
    this.log.log(`PR #${pr.number}: comment ${published.action}`);
  }
}
