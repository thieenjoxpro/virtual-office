import { describe, expect, it } from 'vitest';
import {
  arrangeOpenSessions,
  cwdLabel,
  deriveStatus,
  displayPath,
  isTerminalStatus,
  sanitizeToolInput,
  summarizeEvent,
} from './status';
import { SESSION_STATUSES } from './enums';
import { statusLabel, whiteboardTile } from './layout';

describe('deriveStatus', () => {
  const pre = (toolName: string, command?: string) =>
    deriveStatus({ type: 'PreToolUse', toolName, toolInput: command ? { command } : {} }, 'IDLE');

  it('SessionStart → THINKING', () => {
    expect(deriveStatus({ type: 'SessionStart' }, 'IDLE')).toBe('THINKING');
  });

  it.each([
    'pnpm test',
    'npx jest src',
    'vitest run',
    'pytest -q',
    'npx playwright test',
    'npm run TEST:e2e',
  ])('PreToolUse Bash "%s" → TESTING', (cmd) => expect(pre('Bash', cmd)).toBe('TESTING'));

  it('PreToolUse Bash non-test → CODING', () => {
    expect(pre('Bash', 'pnpm build')).toBe('CODING');
    expect(pre('Bash')).toBe('CODING');
  });

  it.each(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])('PreToolUse %s → CODING', (t) => {
    expect(pre(t)).toBe('CODING');
  });

  it.each(['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch'])('PreToolUse %s → THINKING', (t) => {
    expect(pre(t)).toBe('THINKING');
  });

  it('PreToolUse unknown tool / missing tool → CODING', () => {
    expect(pre('Task')).toBe('CODING');
    expect(deriveStatus({ type: 'PreToolUse' }, 'IDLE')).toBe('CODING');
  });

  it('PostToolUse keeps previous status', () => {
    for (const s of SESSION_STATUSES)
      expect(deriveStatus({ type: 'PostToolUse', toolName: 'Edit' }, s)).toBe(s);
  });

  it('Notification → WAITING_INPUT, Stop → IDLE, SessionEnd → DONE', () => {
    expect(deriveStatus({ type: 'Notification' }, 'CODING')).toBe('WAITING_INPUT');
    expect(deriveStatus({ type: 'Stop' }, 'CODING')).toBe('IDLE');
    expect(deriveStatus({ type: 'SessionEnd' }, 'CODING')).toBe('DONE');
  });

  it('manual events', () => {
    expect(deriveStatus({ type: 'manual_start' }, 'IDLE')).toBe('CODING');
    expect(deriveStatus({ type: 'manual_stop' }, 'CODING')).toBe('DONE');
  });

  it('unknown event keeps previous status', () => {
    expect(deriveStatus({ type: 'PreCompact' }, 'TESTING')).toBe('TESTING');
  });

  it('isTerminalStatus', () => {
    expect(isTerminalStatus('DONE')).toBe(true);
    expect(isTerminalStatus('IDLE')).toBe(false);
  });
});

describe('summarizeEvent', () => {
  it('lifecycle events', () => {
    expect(summarizeEvent({ type: 'SessionStart' })).toBe('Session started');
    expect(summarizeEvent({ type: 'Stop' })).toBe('Finished responding');
    expect(summarizeEvent({ type: 'SessionEnd' })).toBe('Session ended');
    expect(summarizeEvent({ type: 'manual_start' })).toBe('Started working');
    expect(summarizeEvent({ type: 'manual_stop' })).toBe('Stopped working');
    expect(summarizeEvent({ type: 'Custom' })).toBe('Custom');
  });

  it('file tools show path relative to cwd', () => {
    expect(
      summarizeEvent({
        type: 'PreToolUse',
        toolName: 'Edit',
        toolInput: { file_path: '/repo/src/app.ts' },
        cwd: '/repo',
      }),
    ).toBe('Edit src/app.ts');
    expect(
      summarizeEvent({
        type: 'PreToolUse',
        toolName: 'Write',
        toolInput: { file_path: 'C:\\work\\repo\\src\\a.ts' },
        cwd: 'C:\\work\\repo\\',
      }),
    ).toBe('Write src/a.ts');
    expect(summarizeEvent({ type: 'PreToolUse', toolName: 'Read', toolInput: { file_path: '/etc/x' } })).toBe(
      'Read /etc/x',
    );
  });

  it('Bash shows the command, collapsing whitespace and truncating', () => {
    expect(
      summarizeEvent({ type: 'PreToolUse', toolName: 'Bash', toolInput: { command: 'pnpm   test' } }),
    ).toBe('Bash: pnpm test');
    const long = summarizeEvent({
      type: 'PreToolUse',
      toolName: 'Bash',
      toolInput: { command: 'x'.repeat(150) },
    });
    expect(long.length).toBe('Bash: '.length + 80);
    expect(long.endsWith('…')).toBe(true);
  });

  it('pattern / description / bare tool', () => {
    expect(summarizeEvent({ type: 'PreToolUse', toolName: 'Grep', toolInput: { pattern: 'foo' } })).toBe(
      'Grep "foo"',
    );
    expect(
      summarizeEvent({ type: 'PreToolUse', toolName: 'Task', toolInput: { description: 'Explore' } }),
    ).toBe('Task: Explore');
    expect(summarizeEvent({ type: 'PreToolUse', toolName: 'WebSearch' })).toBe('WebSearch');
    expect(summarizeEvent({ type: 'PreToolUse' })).toBe('Tool');
  });

  it('PostToolUse marks completion', () => {
    expect(summarizeEvent({ type: 'PostToolUse', toolName: 'Bash', toolInput: { command: 'ls' } })).toBe(
      'Bash: ls ✓',
    );
  });

  it('Notification uses message when present', () => {
    expect(summarizeEvent({ type: 'Notification' })).toBe('Waiting for approval');
    expect(summarizeEvent({ type: 'Notification', raw: { message: '  ' } })).toBe('Waiting for approval');
    expect(
      summarizeEvent({ type: 'Notification', raw: { message: 'Claude needs permission to use Bash' } }),
    ).toBe('Claude needs permission to use Bash');
  });
});

describe('helpers', () => {
  it('sanitizeToolInput keeps only whitelisted string fields, truncated', () => {
    expect(sanitizeToolInput(null)).toEqual({});
    expect(sanitizeToolInput('x')).toEqual({});
    expect(
      sanitizeToolInput({
        file_path: '/a',
        content: 'SECRET',
        command: 'c'.repeat(300),
        pattern: 1,
        description: '',
      }),
    ).toEqual({ file_path: '/a', command: 'c'.repeat(200) });
  });

  it('displayPath without cwd normalises separators', () => {
    expect(displayPath('a\\b\\c.ts')).toBe('a/b/c.ts');
    expect(displayPath('/other/x.ts', '/repo')).toBe('/other/x.ts');
  });

  it('statusLabel / whiteboardTile', () => {
    expect(statusLabel('CODING', 'BA')).toBe('WORKING');
    expect(statusLabel('CODING', 'DEV')).toBe('CODING');
    expect(statusLabel('WAITING_INPUT')).toBe('WAITING INPUT');
    expect(whiteboardTile({ zoneX: 1, zoneY: 1, zoneW: 18, zoneH: 12 })).toEqual({ x: 16, y: 2, w: 2, h: 1 });
  });
});

describe('parallel sessions', () => {
  const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m)).toISOString();
  it('picks the most urgent session, then the most recent', () => {
    const r = arrangeOpenSessions([
      { id: 'a', status: 'CODING' as const, lastEventAt: at(5) },
      { id: 'b', status: 'WAITING_INPUT' as const, lastEventAt: at(1) },
      { id: 'c', status: 'CODING' as const, lastEventAt: at(9) },
    ]);
    expect(r.activeSession?.id).toBe('b');
    expect(r.openSessions.map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(arrangeOpenSessions([]).activeSession).toBeNull();
  });

  it('cwdLabel', () => {
    expect(cwdLabel('D:\\work\\repo-feature\\')).toBe('repo-feature');
    expect(cwdLabel('/home/u/proj')).toBe('proj');
    expect(cwdLabel(null)).toBeNull();
  });
});
