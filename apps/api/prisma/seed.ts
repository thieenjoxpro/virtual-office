/* Dev seed: wipes and recreates one room with 4 units, members, tasks and some activity. */
import { PrismaClient, type MemberKind, type SessionStatus, type TaskStatus } from '@prisma/client';
import { MAP_H, MAP_W, summarizeEvent, type StatusEventInput } from '@vo/shared';

const prisma = new PrismaClient();

interface UnitSeed {
  code: string;
  name: string;
  color: string;
  zone: [number, number, number, number];
  members: { name: string; kind: MemberKind; hookKey: string; avatarKey?: string }[];
  tasks: { title: string; status: TaskStatus; assignee?: number; link?: string }[];
}

// 40×28 map: 4 zones of 18×12 separated by a 2-tile cross corridor.
const UNITS: UnitSeed[] = [
  {
    code: 'DEV',
    name: 'Development',
    color: '#3b82f6',
    zone: [1, 1, 18, 12],
    members: [
      { name: 'An Nguyen', kind: 'HUMAN', hookKey: 'an-laptop' },
      { name: 'Binh Tran', kind: 'HUMAN', hookKey: 'binh-desktop' },
      { name: 'Agent Alpha', kind: 'AI_AGENT', hookKey: 'agent-alpha', avatarKey: 'robot' },
      { name: 'Agent Beta', kind: 'AI_AGENT', hookKey: 'agent-beta', avatarKey: 'robot' },
    ],
    tasks: [
      { title: 'Ingest endpoint for Claude Code hooks', status: 'IN_PROGRESS', assignee: 2 },
      { title: 'Socket reconnect + snapshot refetch', status: 'TODO', assignee: 0 },
      { title: 'Fix flaky e2e login test', status: 'REVIEW', assignee: 3, link: 'https://example.com/pr/42' },
      { title: 'Upgrade Prisma', status: 'DONE', assignee: 1 },
    ],
  },
  {
    code: 'DESIGN',
    name: 'Design',
    color: '#ec4899',
    zone: [21, 1, 18, 12],
    members: [
      { name: 'Linh Pham', kind: 'HUMAN', hookKey: 'linh-mac' },
      { name: 'Khoa Le', kind: 'HUMAN', hookKey: 'khoa-mac' },
      { name: 'Vy Do', kind: 'HUMAN', hookKey: 'vy-mac' },
    ],
    tasks: [
      { title: 'Office sprite sheet v1', status: 'IN_PROGRESS', assignee: 0 },
      { title: 'Dashboard color tokens', status: 'TODO', assignee: 2 },
    ],
  },
  {
    code: 'BA',
    name: 'Business Analysis',
    color: '#22c55e',
    zone: [1, 15, 18, 12],
    members: [
      { name: 'Lan Vu', kind: 'HUMAN', hookKey: 'lan-laptop' },
      { name: 'Hung Bui', kind: 'HUMAN', hookKey: 'hung-laptop' },
      { name: 'Mai Hoang', kind: 'HUMAN', hookKey: 'mai-laptop' },
    ],
    tasks: [
      { title: 'Requirements: Unit statistics', status: 'TODO', assignee: 1 },
      { title: 'User interviews — PM team', status: 'IN_PROGRESS', assignee: 0 },
      { title: 'Acceptance criteria for MVP', status: 'REVIEW', assignee: 2 },
    ],
  },
  {
    code: 'FINANCE',
    name: 'Finance',
    color: '#f59e0b',
    zone: [21, 15, 18, 12],
    members: [
      { name: 'Tuan Ngo', kind: 'HUMAN', hookKey: 'tuan-pc' },
      { name: 'Hoa Dang', kind: 'HUMAN', hookKey: 'hoa-pc' },
      { name: 'Quang Ly', kind: 'HUMAN', hookKey: 'quang-pc' },
    ],
    tasks: [
      { title: 'Monthly close — November', status: 'IN_PROGRESS', assignee: 0 },
      { title: 'AI tooling budget review', status: 'TODO' },
    ],
  },
];

/** 2×2 desk grid inside a zone, leaving the top-right corner for the whiteboard. */
function deskFor(zone: [number, number, number, number], index: number): { x: number; y: number } {
  const [zx, zy] = zone;
  const col = index % 2;
  const row = Math.floor(index / 2);
  return { x: zx + 3 + col * 7, y: zy + 4 + row * 4 };
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

async function main(): Promise<void> {
  // `--if-empty`: used on every production boot — seeds a fresh database once, never wipes real data.
  if (process.argv.includes('--if-empty') && (await prisma.room.count()) > 0) {
    console.log('Database already has data — skipping seed (--if-empty).');
    return;
  }
  for (const u of UNITS) {
    const [x, y, w, h] = u.zone;
    if (x < 0 || y < 0 || x + w > MAP_W || y + h > MAP_H) throw new Error(`Zone ${u.code} out of map`);
  }

  await prisma.event.deleteMany();
  await prisma.session.deleteMany();
  await prisma.task.deleteMany();
  await prisma.member.deleteMany();
  await prisma.unit.deleteMany();
  await prisma.room.deleteMany();

  const room = await prisma.room.create({ data: { name: 'VLG Office' } });
  const memberByKey = new Map<string, { id: string; unitCode: string; name: string }>();
  const taskIds: string[] = [];

  for (const u of UNITS) {
    const [zoneX, zoneY, zoneW, zoneH] = u.zone;
    const unit = await prisma.unit.create({
      data: { roomId: room.id, code: u.code, name: u.name, color: u.color, zoneX, zoneY, zoneW, zoneH },
    });
    const memberIds: string[] = [];
    for (const [i, m] of u.members.entries()) {
      const desk = deskFor(u.zone, i);
      const member = await prisma.member.create({
        data: {
          unitId: unit.id,
          name: m.name,
          kind: m.kind,
          hookKey: m.hookKey,
          avatarKey: m.avatarKey ?? 'default',
          deskX: desk.x,
          deskY: desk.y,
        },
      });
      memberIds.push(member.id);
      memberByKey.set(m.hookKey, { id: member.id, unitCode: u.code, name: m.name });
    }
    for (const t of u.tasks) {
      const task = await prisma.task.create({
        data: {
          unitId: unit.id,
          title: t.title,
          status: t.status,
          link: t.link ?? null,
          assigneeId: t.assignee !== undefined ? (memberIds[t.assignee] ?? null) : null,
        },
      });
      taskIds.push(task.id);
    }
  }

  // Fake activity so the office is not empty.
  type Ev = StatusEventInput & { ago: number };
  const sessions: {
    key: string;
    source: 'CLAUDE_CODE' | 'MANUAL';
    status: SessionStatus;
    task?: number;
    ended?: boolean;
    events: Ev[];
  }[] = [
    {
      key: 'agent-alpha',
      source: 'CLAUDE_CODE',
      status: 'CODING',
      task: 0,
      events: [
        { type: 'SessionStart', ago: 6 },
        {
          type: 'PreToolUse',
          toolName: 'Read',
          toolInput: { file_path: 'src/ingest/ingest.service.ts' },
          ago: 5,
        },
        {
          type: 'PreToolUse',
          toolName: 'Edit',
          toolInput: { file_path: 'src/ingest/ingest.service.ts' },
          ago: 1,
        },
      ],
    },
    {
      key: 'agent-beta',
      source: 'CLAUDE_CODE',
      status: 'WAITING_INPUT',
      task: 2,
      events: [
        { type: 'SessionStart', ago: 8 },
        { type: 'PreToolUse', toolName: 'Bash', toolInput: { command: 'pnpm test e2e/login' }, ago: 4 },
        { type: 'Notification', raw: { message: 'Claude needs your permission to use Bash' }, ago: 2 },
      ],
    },
    {
      key: 'an-laptop',
      source: 'CLAUDE_CODE',
      status: 'THINKING',
      task: 1,
      events: [
        { type: 'SessionStart', ago: 3 },
        { type: 'PreToolUse', toolName: 'Grep', toolInput: { pattern: 'reconnect' }, ago: 2 },
      ],
    },
    {
      key: 'binh-desktop',
      source: 'CLAUDE_CODE',
      status: 'DONE',
      ended: true,
      task: 3,
      events: [
        { type: 'SessionStart', ago: 120 },
        { type: 'PreToolUse', toolName: 'Bash', toolInput: { command: 'pnpm add prisma@latest' }, ago: 110 },
        { type: 'SessionEnd', ago: 95 },
      ],
    },
    {
      key: 'lan-laptop',
      source: 'MANUAL',
      status: 'CODING',
      task: 7,
      events: [{ type: 'manual_start', ago: 25 }],
    },
    {
      key: 'linh-mac',
      source: 'MANUAL',
      status: 'CODING',
      task: 4,
      events: [{ type: 'manual_start', ago: 40 }],
    },
    {
      key: 'tuan-pc',
      source: 'MANUAL',
      status: 'CODING',
      task: 9,
      events: [{ type: 'manual_start', ago: 15 }],
    },
  ];

  for (const [i, s] of sessions.entries()) {
    const member = memberByKey.get(s.key);
    if (!member) throw new Error(`Unknown member ${s.key}`);
    const first = s.events[0]!;
    const last = s.events[s.events.length - 1]!;
    const session = await prisma.session.create({
      data: {
        memberId: member.id,
        source: s.source,
        externalId: s.source === 'CLAUDE_CODE' ? `seed-session-${i}` : null,
        status: s.status,
        cwd: s.source === 'CLAUDE_CODE' ? '/work/virtual-office' : null,
        taskId: s.task !== undefined ? (taskIds[s.task] ?? null) : null,
        startedAt: minutesAgo(first.ago),
        lastEventAt: minutesAgo(last.ago),
        endedAt: s.ended ? minutesAgo(last.ago) : null,
      },
    });
    for (const e of s.events) {
      await prisma.event.create({
        data: {
          sessionId: session.id,
          type: e.type,
          toolName: e.toolName ?? null,
          summary: summarizeEvent(e),
          payload: { seed: true, toolInput: e.toolInput ?? null, raw: e.raw ?? null } as object,
          createdAt: minutesAgo(e.ago),
        },
      });
    }
  }

  console.log(`\nSeeded room "${room.name}" (id: ${room.id})\n`);
  console.log('hookKey                 member              unit');
  console.log('----------------------  ------------------  -------');
  for (const [key, m] of memberByKey) console.log(`${key.padEnd(22)}  ${m.name.padEnd(18)}  ${m.unitCode}`);
  console.log(
    `\nTip: set VITE_ROOM_ID=${room.id} in .env (optional — the web app falls back to the first room).`,
  );
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
