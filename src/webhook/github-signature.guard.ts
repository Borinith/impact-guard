import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

@Injectable()
export class GithubSignatureGuard implements CanActivate {
  constructor(private readonly config: ConfigService) { }

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<RawBodyRequest<Request>>();
    const sent = req.headers['x-hub-signature-256'];

    if (typeof sent !== 'string' || !req.rawBody) {
      throw new UnauthorizedException('Missing signature');
    }

    const secret = this.config.getOrThrow<string>('WEBHOOK_SECRET');
    const expected = 'sha256=' + createHmac('sha256', secret).update(req.rawBody).digest('hex');
    const a = Buffer.from(sent);
    const b = Buffer.from(expected);

    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Bad signature');
    }

    return true;
  }
}
