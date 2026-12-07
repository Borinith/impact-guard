import { Module } from '@nestjs/common';
import { GraphModule } from '../graph/graph.module.js';
import { IndexingModule } from '../indexing/indexing.module.js';
import { GithubSignatureGuard } from './github-signature.guard.js';
import { PrCommentService } from './pr-comment.service.js';
import { WebhookController } from './webhook.controller.js';
import { WebhookService } from './webhook.service.js';

@Module({
  imports: [GraphModule, IndexingModule],
  controllers: [WebhookController],
  providers: [GithubSignatureGuard, PrCommentService, WebhookService]
})
export class WebhookModule { }
