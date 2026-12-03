# Claude Code hooks → Virtual Office

`packages/hook/office-hook.mjs` is a dependency-free Node 20+ script. Claude Code runs it on every hook event; it forwards a trimmed event to the API and **always exits 0 within ~1.5s, printing nothing** — it can never block or slow Claude Code.

What is sent: `memberKey`, event name, `session_id`, `cwd`, `tool_name` and only `file_path` / `command` (≤200 chars) / `pattern` / `description` from `tool_input`. **File contents, diffs and tool output are never sent.**

> **Fastest way:** `node packages/hook/scripts/install.mjs --api-url <URL> --token <INGEST_TOKEN> --member <hookKey>` — merges the hooks into `~/.claude/settings.json` next to existing ones (e.g. Orca), writes the config file and tests the connection. Step-by-step for an agent (and Orca IDE notes): [AGENT_SETUP.md](AGENT_SETUP.md). The manual steps below do the same thing.

## 1. Find your `memberKey`

`memberKey` names the machine (any value, e.g. `an-laptop`): each git worktree on it gets its own DEV desk automatically. Use a staff `hookKey` (printed by `pnpm db:seed`, e.g. `linh-pham`) instead to pin every session of the machine to that person's desk.

## 2. Configure the hook

Either environment variables:

| Variable            | Example                 |
| ------------------- | ----------------------- |
| `OFFICE_API_URL`    | `http://localhost:3001` |
| `OFFICE_TOKEN`      | value of `INGEST_TOKEN` |
| `OFFICE_MEMBER_KEY` | `an-laptop`             |

…or a file `~/.virtual-office.json` (values here **override** env; on Windows: `C:\Users\<you>\.virtual-office.json`):

```json
{ "apiUrl": "http://localhost:3001", "token": "change-me", "memberKey": "an-laptop" }
```

`OFFICE_CONFIG=/path/to/file.json` points the hook to another config file (useful for a per-project agent identity).

## 3. Register the hooks

Add to `~/.claude/settings.json` (all projects) or `<project>/.claude/settings.json` (one project). Replace `/ABS/PATH` with the absolute path to `packages/hook` in your clone.

### macOS / Linux

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs PreToolUse" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "*",
        "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs PostToolUse" }]
      }
    ],
    "Notification": [
      { "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs Notification" }] }
    ],
    "Stop": [{ "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs Stop" }] }],
    "SessionStart": [
      { "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs SessionStart" }] }
    ],
    "SessionEnd": [
      { "hooks": [{ "type": "command", "command": "node /ABS/PATH/office-hook.mjs SessionEnd" }] }
    ]
  }
}
```

Example path: `node /Users/an/code/virtual-office/packages/hook/office-hook.mjs PreToolUse`.

### Windows

Use forward slashes (JSON-safe, and Node accepts them), and quote the path if it contains spaces:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs PreToolUse"
          }
        ]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs PostToolUse"
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs Notification"
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          { "type": "command", "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs Stop" }
        ]
      }
    ],
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs SessionStart"
          }
        ]
      }
    ],
    "SessionEnd": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node C:/code/virtual-office/packages/hook/office-hook.mjs SessionEnd"
          }
        ]
      }
    ]
  }
}
```

With spaces: `"command": "node \"C:/Users/My Name/virtual-office/packages/hook/office-hook.mjs\" PreToolUse"`.

Environment variables on Windows (PowerShell, persistent):

```powershell
setx OFFICE_API_URL "http://localhost:3001"
setx OFFICE_TOKEN "change-me"
setx OFFICE_MEMBER_KEY "an-laptop"
```

Restart Claude Code after changing env vars or settings.

## 4. Test without Claude Code

With the API running (`pnpm dev`):

```bash
pnpm hook:test                                   # simulates a session for agent-alpha
pnpm hook:test -- --member an-laptop --delay 500 # other member, faster
pnpm hook:test -- --end                          # also sends SessionEnd
```

It pipes fake payloads through the real hook script (exactly as Claude Code does), checks every call exits 0 with no output, then verifies through the REST API that the session and events were stored and that no file content leaked. Open the web app at the same time to watch the NPC change state.

To watch raw realtime events: `pnpm --filter @vo/api socket:watch`.

## Status mapping

| Hook event   | Status                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SessionStart | THINKING                                                                                                                                                           |
| PreToolUse   | `Bash` with test/jest/vitest/pytest/playwright → TESTING; Edit/Write/MultiEdit/NotebookEdit → CODING; Read/Grep/Glob/WebFetch/WebSearch → THINKING; other → CODING |
| PostToolUse  | unchanged                                                                                                                                                          |
| Notification | WAITING_INPUT                                                                                                                                                      |
| Stop         | IDLE                                                                                                                                                               |
| SessionEnd   | DONE (session closed)                                                                                                                                              |

Server-side: an open session with no event for 10 min becomes IDLE; other open sessions of the same member idle for 30 min are closed when a new event arrives.

## Troubleshooting

The hook is silent by design. Check the API log instead: unknown `memberKey` logs a warning and returns 404; a wrong token returns 401. You can call the hook manually to see the HTTP outcome in the API log:

```bash
echo '{"session_id":"manual-test","cwd":"/tmp"}' | node packages/hook/office-hook.mjs SessionStart
```
