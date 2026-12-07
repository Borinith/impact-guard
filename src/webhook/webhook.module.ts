import { Module } from '@nestjs/common';
import { IndexingModule } from '../indexing/indexing.module.js';
import { GraphModule } from '../graph/graph.module.js';
import { WebhookController } from './webhook.controller.js';
import { WebhookService } from './webhook.service.js';
import { GithubSignatureGuard } from './github-signature.guard.js';

@Module({
  imports: [IndexingModule, GraphModule],
  controllers: [WebhookController],
  providers: [WebhookService, GithubSignatureGuard],
})
export class WebhookModule { }
