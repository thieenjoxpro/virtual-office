import { Injectable } from '@nestjs/common';
import { Prisma, type Session } from '@prisma/client';
import {
  INSTALL_CHECK_PREFIX,
  resolveWorkspace,
  sanitizeToolInput,
  workspaceLabel,
  type IngestClaudeCodeInput,
  type SessionStatus,
  type Workspace,
} from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SessionsService } from '../sessions/sessions.service';
import { UNKNOWN_PROJECT, WorkspacesService } from '../workspaces/workspaces.service';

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

export interface IngestResult {
  sessionId: string;
  status: SessionStatus;
}

@Injectable()
export class IngestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly workspaces: WorkspacesService,
  ) {}

  async ingestClaudeCode(input: IngestClaudeCodeInput): Promise<IngestResult> {
    // The installer's connection test: token already validated by the guard — store nothing.
    if (input.sessionId.startsWith(INSTALL_CHECK_PREFIX))
      return { sessionId: input.sessionId, status: 'IDLE' };

    const where = { source_externalId: { source: 'CLAUDE_CODE' as const, externalId: input.sessionId } };
    // A session never changes desk mid-way (even if its cwd changes): look it up first.
    let session = await this.prisma.session.findUnique({ where });
    let workspace: Workspace | null = resolveWorkspace(input);
    if (!session) {
      const desk = await this.workspaces.resolveDesk(input);
      workspace = desk.workspace;
      session = await this.createSession(desk.memberId, input, workspace);
    }

    // Activity on a closed session (e.g. resumed conversation) reopens it.
    if (session.endedAt && input.hookEvent !== 'SessionEnd') {
      session = await this.prisma.session.update({
        where: { id: session.id },
        data: { endedAt: null, status: 'THINKING' satisfies SessionStatus },
      });
    }

    await this.workspaces.touch(
      session.memberId,
      input.memberKey,
      workspace ?? { project: UNKNOWN_PROJECT, worktree: input.memberKey },
    );
    await this.sessions.closeStaleSessions(session.memberId, session.id, STALE_SESSION_MS);

    const toolInput = sanitizeToolInput(input.toolInput);
    const raw = sanitizeRaw(input.raw);
    const { session: dto } = await this.sessions.applyEvent(session, {
      type: input.hookEvent,
      toolName: input.toolName ?? null,
      toolInput,
      raw,
      cwd: input.cwd ?? null,
      payload: { toolInput, raw, cwd: input.cwd ?? null },
    });
    return { sessionId: dto.id, status: dto.status };
  }

  private async createSession(
    memberId: string,
    input: IngestClaudeCodeInput,
    workspace: Workspace | null,
  ): Promise<Session> {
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
          workspace: workspace ? workspaceLabel(workspace) : null,
          branch: input.branch ?? null,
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
