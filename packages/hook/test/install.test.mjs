import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addOfficeHooks,
  hookCommand,
  missingOfficeEvents,
  OFFICE_EVENTS,
  removeOfficeHooks,
} from '../scripts/install.mjs';

const orca = {
  type: 'command',
  command: 'C:/Users/u/.orca/agent-hooks/orca-agent-hook.exe claude',
  timeout: 10,
};
const existing = {
  hooks: {
    SessionStart: [{ hooks: [orca] }],
    PreToolUse: [{ matcher: '*', hooks: [orca] }],
    UserPromptSubmit: [{ hooks: [{ ...orca, async: true }] }],
  },
  theme: 'dark',
};
const HOOK = 'D:\\Dev\\virtual-office\\packages\\hook\\office-hook.mjs';

test('adds our hooks next to other tools without touching them', () => {
  const out = addOfficeHooks(existing, HOOK);
  assert.equal(out.theme, 'dark');
  assert.deepEqual(out.hooks.UserPromptSubmit, existing.hooks.UserPromptSubmit);
  assert.equal(out.hooks.SessionStart.length, 1);
  assert.deepEqual(out.hooks.SessionStart[0].hooks[0], orca);
  assert.match(
    out.hooks.SessionStart[0].hooks[1].command,
    /^node D:\/Dev\/virtual-office\/packages\/hook\/office-hook\.mjs SessionStart$/,
  );
  assert.equal(out.hooks.PreToolUse[0].matcher, '*');
  assert.equal(out.hooks.PreToolUse[0].hooks.length, 2);
  assert.deepEqual(out.hooks.Notification, [{ hooks: [out.hooks.Notification[0].hooks[0]] }]);
  assert.deepEqual(missingOfficeEvents(out), []);
  assert.deepEqual(existing.hooks.SessionStart[0].hooks.length, 1, 'input not mutated');
});

test('idempotent: re-running does not duplicate, and replaces an old path', () => {
  const once = addOfficeHooks(existing, '/old/path/office-hook.mjs');
  const twice = addOfficeHooks(addOfficeHooks(once, HOOK), HOOK);
  for (const [event] of OFFICE_EVENTS) {
    const ours = twice.hooks[event]
      .flatMap((g) => g.hooks)
      .filter((h) => h.command.includes('office-hook.mjs'));
    assert.equal(ours.length, 1, event);
    assert.ok(!ours[0].command.includes('/old/path'));
  }
});

test('remove restores the original and drops empty groups', () => {
  assert.deepEqual(removeOfficeHooks(addOfficeHooks(existing, HOOK)), existing);
  assert.deepEqual(removeOfficeHooks(addOfficeHooks({}, HOOK)), {});
  assert.deepEqual(
    missingOfficeEvents(existing),
    OFFICE_EVENTS.map(([e]) => e),
  );
});

test('hookCommand quotes paths with spaces', () => {
  assert.equal(
    hookCommand('C:\\Users\\My Name\\vo\\office-hook.mjs', 'Stop', 'C:/Program Files/nodejs/node.exe'),
    '"C:/Program Files/nodejs/node.exe" "C:/Users/My Name/vo/office-hook.mjs" Stop',
  );
});
