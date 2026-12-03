import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { SessionsService } from './sessions.service';

export const IDLE_AFTER_MS = 10 * 60_000;

/** Every 60s: open sessions without events for 10 min become IDLE (and are broadcast). */
@Injectable()
export class IdleJob {
  private readonly logger = new Logger(IdleJob.name);
  private running = false;

  constructor(private readonly sessions: SessionsService) {}

  @Interval(60_000)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const n = await this.sessions.markIdleSessions(IDLE_AFTER_MS);
      if (n > 0) this.logger.log(`Marked ${n} session(s) IDLE`);
    } catch (e) {
      this.logger.error('Idle job failed', e instanceof Error ? e.stack : String(e));
    } finally {
      this.running = false;
    }
  }
}
