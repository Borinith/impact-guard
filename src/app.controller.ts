import { Controller, Get, Inject } from '@nestjs/common';
import postgres from 'postgres';
import { AppService } from './app.service.js';
import { SQL } from './database/database.module.js';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Inject(SQL) private readonly sql: postgres.Sql,
  ) { }

  @Get('/getHello')
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('/health/db')
  async dbHealth() {
    const [row] = await this.sql`select current_database() as db, now() as ts`;
    return { ok: true, ...row };
  }
}
