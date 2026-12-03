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

test('trimToolInput keeps only whitelisted fields', async () => {
  const { trimToolInput, trimRaw } = await import('../office-hook.mjs');
  assert.deepEqual(trimToolInput({ file_path: '/a', content: 'x', command: 'c'.repeat(300) }), {
    file_path: '/a',
    command: 'c'.repeat(200),
  });
  assert.equal(trimToolInput(null), undefined);
  assert.deepEqual(trimRaw({ tool_input: {}, tool_response: 'x', a: 'b', n: 1, o: {} }), { a: 'b', n: 1 });
});

test('exits quickly when the API is unreachable', () => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [HOOK, 'PreToolUse'], {
    input: JSON.stringify({ session_id: 's', tool_name: 'Edit' }),
    env: {
      PATH: process.env.PATH,
      OFFICE_API_URL: 'http://10.255.255.1:9',
      OFFICE_TOKEN: 't',
      OFFICE_MEMBER_KEY: 'm',
      OFFICE_CONFIG: '/nonexistent',
    },
    timeout: 6000,
  });
  assert.equal(r.status, 0);
  assert.equal(r.stdout.toString() + r.stderr.toString(), '');
  assert.ok(Date.now() - t0 < 3500, `took ${Date.now() - t0}ms`);
});
