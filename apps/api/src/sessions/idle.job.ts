import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { SessionsService } from './sessions.service';

export const IDLE_AFTER_MS = 10 * 60_000;
/** Sessions silent this long are considered abandoned and closed (frees their desk). */
export const ABANDONED_AFTER_MS = 2 * 60 * 60_000;

/**
 * Every 60s: open sessions without events for 10 min become IDLE; silent for 2 h (12 h when
 * waiting for input) they are closed. Changes are broadcast.
 */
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
      const closed = await this.sessions.closeAbandonedSessions(ABANDONED_AFTER_MS);
      if (closed > 0) this.logger.log(`Closed ${closed} abandoned session(s)`);
    } catch (e) {
      this.logger.error('Idle job failed', e instanceof Error ? e.stack : String(e));
    } finally {
      this.running = false;
    }
  }
}
