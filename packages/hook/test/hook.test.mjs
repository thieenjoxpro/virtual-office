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

test('reads a config file that starts with a UTF-8 BOM', async () => {
  const { createServer } = await import('node:http');
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  let body = null;
  const server = createServer((req, res) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => {
      body = JSON.parse(d);
      res.end('{}');
    });
  });
  await new Promise((r) => server.listen(0, r));
  const cfg = join(mkdtempSync(join(tmpdir(), 'vo-')), 'cfg.json');
  const url = `http://127.0.0.1:${server.address().port}`;
  writeFileSync(cfg, '\uFEFF' + JSON.stringify({ apiUrl: url, token: 't', memberKey: 'm' }));
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, [HOOK, 'SessionStart'], {
    env: { PATH: process.env.PATH, OFFICE_CONFIG: cfg },
  });
  child.stdin.end(JSON.stringify({ session_id: 's1' }));
  await new Promise((r) => child.on('exit', r));
  server.close();
  assert.equal(body?.memberKey, 'm');
});

test('repoNameFromRemote never leaks the URL', async () => {
  const { repoNameFromRemote } = await import('../office-hook.mjs');
  assert.equal(
    repoNameFromRemote('https://user:tok@github.com/org/admission-vlg-hub.git'),
    'admission-vlg-hub',
  );
  assert.equal(repoNameFromRemote('git@github.com:org/virtual-office.git'), 'virtual-office');
  assert.equal(repoNameFromRemote('D:\\repos\\thing\\'), 'thing');
  assert.equal(repoNameFromRemote(''), undefined);
});

test('gitInfo resolves project / worktree for this repo and {} outside git', async () => {
  const { gitInfo } = await import('../office-hook.mjs');
  const { tmpdir } = await import('node:os');
  const here = fileURLToPath(new URL('.', import.meta.url));
  const info = gitInfo(here);
  assert.ok(info.project, 'project');
  assert.ok(info.worktree, 'worktree');
  assert.deepEqual(gitInfo(tmpdir()), {});
});
