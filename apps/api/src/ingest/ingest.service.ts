import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, type Session } from '@prisma/client';
import { sanitizeToolInput, type IngestClaudeCodeInput, type SessionStatus } from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MembersService } from '../members/members.service';
import { SessionsService, type AppliedEvent } from '../sessions/sessions.service';

/** Other open sessions of the same member idle longer than this are auto-closed. */
export const STALE_SESSION_MS = 30 * 60_000;

/** Drop heavy / sensitive keys from the raw hook payload and cap string sizes. */
export function sanitizeRaw(raw: Record<string, unknown> | undefined): Record<string, Prisma.InputJsonValue> {
  const out: Record<string, Prisma.InputJsonValue> = {};
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'tool_input' || k === 'tool_response') continue;
    if (typeof v === 'string') out[k] = v.slice(0, 500);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

@Injectable()
export class IngestService {
  private readonly logger = new Logger(IngestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly members: MembersService,
    private readonly sessions: SessionsService,
  ) {}

  async ingestClaudeCode(input: IngestClaudeCodeInput): Promise<AppliedEvent> {
    const member = await this.members.findByHookKey(input.memberKey);
    if (!member) {
      this.logger.warn(`Ingest for unknown memberKey "${input.memberKey}" (event ${input.hookEvent})`);
      throw new NotFoundException(`Unknown memberKey ${input.memberKey}`);
    }

    let session = await this.upsertSession(member.id, input);
    // Activity on a closed session (e.g. resumed conversation) reopens it.
    if (session.endedAt && input.hookEvent !== 'SessionEnd') {
      session = await this.prisma.session.update({
        where: { id: session.id },
        data: { endedAt: null, status: 'THINKING' satisfies SessionStatus },
      });
    }

    await this.sessions.closeStaleSessions(member.id, session.id, STALE_SESSION_MS);

    const toolInput = sanitizeToolInput(input.toolInput);
    const raw = sanitizeRaw(input.raw);
    return this.sessions.applyEvent(session, {
      type: input.hookEvent,
      toolName: input.toolName ?? null,
      toolInput,
      raw,
      cwd: input.cwd ?? null,
      payload: { toolInput, raw, cwd: input.cwd ?? null },
    });
  }

  private async upsertSession(memberId: string, input: IngestClaudeCodeInput): Promise<Session> {
    const where = { source_externalId: { source: 'CLAUDE_CODE' as const, externalId: input.sessionId } };
    try {
      return await this.prisma.session.upsert({
        where,
        update: {},
        create: {
          memberId,
          source: 'CLAUDE_CODE',
          externalId: input.sessionId,
          status: 'THINKING',
          cwd: input.cwd ?? null,
        },
      });
    } catch (e) {
      // Concurrent hooks for a brand-new session can race on the unique key: read the winner.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return this.prisma.session.findUniqueOrThrow({ where });
      }
      throw e;
    }
  }
}
