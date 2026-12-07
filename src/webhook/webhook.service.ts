import { Injectable, Logger } from '@nestjs/common';
import { IndexingService } from '../indexing/indexing.service.js';
import { AnalysisService } from '../graph/analysis.service.js';
import { ReportService } from '../graph/report.service.js';

@Injectable()
export class WebhookService {
  private readonly log = new Logger(WebhookService.name);

  constructor(
    private readonly indexing: IndexingService,
    private readonly analysis: AnalysisService,
    private readonly report: ReportService
  ) { }

  async handlePullRequest(payload: any) {
    const pr = payload.pull_request;
    const base = await this.indexing.run(pr.base.sha);
    const head = await this.indexing.run(pr.head.sha);
    const result = await this.analysis.analyze(base.runId, head.runId);
    const repo = payload.repository.full_name;

    this.log.log(`PR #${pr.number} ${repo}\n${this.report.render(result)}`);
  }
}
