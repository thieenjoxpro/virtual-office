/*
 * Office seed: one room, departments (DEV / BA / DESIGN) and the named staff.
 *
 *   tsx prisma/seed.ts          dev: wipe everything, then create the office
 *   tsx prisma/seed.ts --boot   production boot (also accepts the old --if-empty flag):
 *                               - removes the old demo office (13 sample members) once, if present;
 *                               - creates missing departments / staff; never touches real activity.
 *
 * Desks for worktrees beyond the staff below are created automatically by the API (names from
 * AUTO_NAME_POOL in @vo/shared).
 */
import { PrismaClient, type MemberKind } from '@prisma/client';
import { slugify } from '@vo/shared';

const prisma = new PrismaClient();

const ROOM_NAME = 'VLG Office';

interface DepartmentSeed {
  code: string;
  name: string;
  color: string;
  staff: { name: string; title: string; kind?: MemberKind }[];
}

export const DEPARTMENTS: DepartmentSeed[] = [
  {
    code: 'DEV',
    name: 'Development',
    color: '#3b82f6',
    staff: [
      { name: 'Văn Thiện', title: 'Dev' },
      { name: 'Sang Phạm', title: 'Dev' },
      { name: 'Minh Khôi', title: 'Dev' },
      { name: 'Tú Anh', title: 'Dev' },
    ],
  },
  {
    code: 'BA',
    name: 'Business Analysis',
    color: '#22c55e',
    staff: [
      { name: 'Linh Phạm', title: 'BA' },
      { name: 'Vân Lê', title: 'Senior BA' },
      { name: 'Thu Hà', title: 'BA' },
    ],
  },
  {
    code: 'DESIGN',
    name: 'Design',
    color: '#ec4899',
    staff: [
      { name: 'Kiều Duyên', title: 'Designer' },
      { name: 'Bảo Ngọc', title: 'Designer' },
    ],
  },
];

/** hookKeys of the first demo seed — their presence means the database still holds the demo office. */
const DEMO_HOOK_KEYS = [
  'an-laptop',
  'binh-desktop',
  'agent-alpha',
  'agent-beta',
  'linh-mac',
  'khoa-mac',
  'vy-mac',
  'lan-laptop',
  'hung-laptop',
  'mai-laptop',
  'tuan-pc',
  'hoa-pc',
  'quang-pc',
];

/** How many demo hookKeys must be present to treat the database as the demo office. */
const DEMO_WIPE_MIN = 10;

async function wipe(): Promise<void> {
  await prisma.event.deleteMany();
  await prisma.session.deleteMany();
  await prisma.workspaceBinding.deleteMany();
  await prisma.task.deleteMany();
  await prisma.member.deleteMany();
  await prisma.unit.deleteMany();
}

async function ensureOffice(): Promise<string> {
  const room =
    (await prisma.room.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.room.create({ data: { name: ROOM_NAME } }));
  if (room.name !== ROOM_NAME)
    await prisma.room.update({ where: { id: room.id }, data: { name: ROOM_NAME } });

  for (const [order, d] of DEPARTMENTS.entries()) {
    const unit = await prisma.unit.upsert({
      where: { roomId_code: { roomId: room.id, code: d.code } },
      update: {},
      create: { roomId: room.id, code: d.code, name: d.name, color: d.color, sortOrder: order },
    });
    for (const [i, s] of d.staff.entries()) {
      const hookKey = slugify(s.name);
      await prisma.member.upsert({
        where: { hookKey },
        update: {},
        create: {
          unitId: unit.id,
          name: s.name,
          title: s.title,
          kind: s.kind ?? 'HUMAN',
          hookKey,
          avatarKey: hookKey,
          // Keep the listed order on the floor plan (layout sorts by createdAt).
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, order, i)),
        },
      });
    }
  }
  return room.id;
}

async function main(): Promise<void> {
  const boot = process.argv.includes('--boot') || process.argv.includes('--if-empty');
  if (boot) {
    // Strong fingerprint: (almost) the whole demo roster and no worktree binding yet — a single
    // member that happens to use one of those keys (e.g. "an-laptop") never triggers the wipe.
    const demo = await prisma.member.count({ where: { hookKey: { in: DEMO_HOOK_KEYS } } });
    const bindings = await prisma.workspaceBinding.count();
    if (demo >= DEMO_WIPE_MIN && bindings === 0) {
      console.log(`Removing the demo office (${demo} sample members found)…`);
      await wipe();
    }
  } else {
    await wipe();
  }

  const roomId = await ensureOffice();
  const members = await prisma.member.findMany({
    where: { unit: { roomId } },
    include: { unit: true },
    orderBy: [{ unit: { sortOrder: 'asc' } }, { createdAt: 'asc' }],
  });
  console.log(`\nOffice "${ROOM_NAME}" (room ${roomId})\n`);
  console.log('hookKey                 member              title        unit');
  console.log('----------------------  ------------------  -----------  ------');
  for (const m of members)
    console.log(
      `${m.hookKey.padEnd(22)}  ${m.name.padEnd(18)}  ${(m.title ?? '').padEnd(11)}  ${m.unit.code}`,
    );
  console.log(
    '\nClaude Code sessions are assigned to DEV desks per worktree automatically (any memberKey).' +
      '\nA hook whose memberKey equals a hookKey above always lands on that desk.',
  );
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
