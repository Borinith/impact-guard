import { Body, Controller, Headers, HttpCode, Logger, Post, UseGuards } from '@nestjs/common';
import { GithubSignatureGuard } from './github-signature.guard.js';
import { WebhookService } from './webhook.service.js';

@Controller('webhook')
export class WebhookController {
  private readonly log = new Logger(WebhookController.name);

  constructor(private readonly webhook: WebhookService) { }

  @Post('github')
  @HttpCode(202)
  @UseGuards(GithubSignatureGuard)
  receive(@Headers('x-github-event') event: string, @Body() payload: any) {
    if (event === 'pull_request' && ['opened', 'synchronize', 'reopened'].includes(payload.action)) {
      // Fire-and-forget: GitHub waits for a response ≤ 10 seconds, while indexing takes longer
      this.webhook.handlePullRequest(payload).catch((e) => this.log.error(e));
    }

    return { accepted: true };
  }
}
