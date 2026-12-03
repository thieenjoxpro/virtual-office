import { describe, expect, it } from 'vitest';
import {
  AUTO_NAME_POOL,
  computeLayout,
  pickAutoName,
  resolveWorkspace,
  slugify,
  whiteboardTile,
  workspaceKey,
  zoneSize,
} from './index';

describe('resolveWorkspace', () => {
  it('prefers git info from the hook', () => {
    expect(resolveWorkspace({ project: 'admission-vlg-hub', worktree: 'walrus', cwd: 'C:\\x\\src' })).toEqual(
      {
        project: 'admission-vlg-hub',
        worktree: 'walrus',
      },
    );
  });

  it('falls back to the Orca path layout, ignoring sub-directories', () => {
    expect(
      resolveWorkspace({ cwd: 'C:\\Users\\thien\\orca\\workspaces\\virtual-office\\rudderfish\\apps\\api' }),
    ).toEqual({ project: 'virtual-office', worktree: 'rudderfish' });
    expect(resolveWorkspace({ cwd: '/home/u/orca/workspaces/p/wt' })).toEqual({
      project: 'p',
      worktree: 'wt',
    });
  });

  it('returns null when unknown (no git info, not an Orca path)', () => {
    expect(resolveWorkspace({ cwd: 'D:\\work\\repo\\src' })).toBeNull();
    expect(resolveWorkspace({ project: 'p' })).toBeNull();
    expect(resolveWorkspace({})).toBeNull();
  });

  it('workspaceKey is case-insensitive and per machine', () => {
    expect(workspaceKey('An-Laptop', { project: 'P', worktree: 'W' })).toBe('an-laptop|p|w');
  });
});

describe('names', () => {
  it('slugify strips Vietnamese diacritics', () => {
    expect(slugify('Văn Thiện')).toBe('van-thien');
    expect(slugify('Kiều Duyên')).toBe('kieu-duyen');
    expect(slugify('Đức Anh')).toBe('duc-anh');
  });

  it('pickAutoName skips used names', () => {
    expect(pickAutoName([])).toBe(AUTO_NAME_POOL[0]);
    expect(pickAutoName([AUTO_NAME_POOL[0].toUpperCase()])).toBe(AUTO_NAME_POOL[1]);
    expect(pickAutoName([...AUTO_NAME_POOL, 'Dev 1'])).toBe('Dev 2');
  });
});

describe('computeLayout', () => {
  it('places desks inside their zone, zones without overlap, lobby below', () => {
    const units = [
      { id: 'dev', memberIds: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
      { id: 'ba', memberIds: ['h', 'i', 'j'] },
      { id: 'design', memberIds: ['k'] },
      { id: 'qa', memberIds: [] },
    ];
    const l = computeLayout(units);
    const rects = Object.values(l.zones);
    for (const [i, a] of rects.entries())
      for (const b of rects.slice(i + 1)) {
        const overlap =
          a.zoneX < b.zoneX + b.zoneW &&
          b.zoneX < a.zoneX + a.zoneW &&
          a.zoneY < b.zoneY + b.zoneH &&
          b.zoneY < a.zoneY + a.zoneH;
        expect(overlap).toBe(false);
      }
    for (const u of units) {
      const z = l.zones[u.id]!;
      const wb = whiteboardTile(z);
      for (const id of u.memberIds) {
        const d = l.desks[id]!;
        expect(d.x).toBeGreaterThanOrEqual(z.zoneX);
        expect(d.x + 2).toBeLessThanOrEqual(z.zoneX + z.zoneW);
        expect(d.y + 2).toBeLessThanOrEqual(z.zoneY + z.zoneH); // chair row inside
        expect(d.y).toBeGreaterThan(wb.y); // never under the whiteboard
      }
      expect(z.zoneX + z.zoneW).toBeLessThanOrEqual(l.mapW - 1);
      expect(l.lobby.y).toBeGreaterThanOrEqual(z.zoneY + z.zoneH);
    }
    expect(l.lobby.y + l.lobby.h).toBeLessThanOrEqual(l.mapH - 1);
    expect(l.spawn.y).toBeGreaterThanOrEqual(l.lobby.y);
  });

  it('grows a zone with its members and wraps wide offices', () => {
    expect(zoneSize(2).w).toBeLessThan(zoneSize(8).w);
    expect(zoneSize(12).h).toBeGreaterThan(zoneSize(4).h);
    const many = computeLayout(
      Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, memberIds: ['x', 'y', 'z'].map((m) => m + i) })),
    );
    const ys = new Set(Object.values(many.zones).map((z) => z.zoneY));
    expect(ys.size).toBeGreaterThan(1);
  });

  it('empty office is just a lobby', () => {
    const l = computeLayout([]);
    expect(l.lobby.y).toBe(2);
    expect(l.mapW).toBeGreaterThan(20);
  });
});
