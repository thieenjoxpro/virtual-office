import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HOOK = fileURLToPath(new URL('../office-hook.mjs', import.meta.url));

test('exits 0 and prints nothing even with garbage stdin and no config', () => {
  const r = spawnSync(process.execPath, [HOOK, 'PreToolUse'], {
    input: 'not json',
    env: { PATH: process.env.PATH, HOME: '/nonexistent' },
    timeout: 5000,
  });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.toString(), '');
});
