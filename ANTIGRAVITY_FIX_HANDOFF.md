# Handoff: Antigravity IDE "disconnected" + git-bash fix

**Date:** 2026-05-26
**Read this first**, then continue troubleshooting if the IDE still won't connect after restart.

## The problem (two symptoms, one root cause)
1. Antigravity's Claude panel showed **"Antigravity IDE disconnected"** (terminal Claude still worked).
2. A second window threw: **"Claude Code on Windows requires git-bash ... set CLAUDE_CODE_GIT_BASH_PATH"**.

**Root cause:** Claude Code on Windows needs git-bash to run. `git-bash` was installed at
`C:\Program Files\Git\bin\bash.exe` but `CLAUDE_CODE_GIT_BASH_PATH` was empty and `git` was not on PATH.
With no bash, the Claude Code extension fails to start → its websocket broker doesn't stay up →
IDE reports "disconnected." Same root cause for both errors.

**NOT the cause:** `C:\Users\ChrisGirolamo\AppData\Roaming\npm\code.cmd`. It's a benign redirect
(`code` -> Antigravity's `antigravity-ide.cmd`). Leave it alone.

## What was already fixed (persisted at User scope, survives reboot)
- `CLAUDE_CODE_GIT_BASH_PATH = C:\Program Files\Git\bin\bash.exe`
- Appended `C:\Program Files\Git\cmd` to User PATH (so `git` resolves).

Verify with:
```powershell
[Environment]::GetEnvironmentVariable("CLAUDE_CODE_GIT_BASH_PATH","User")
[Environment]::GetEnvironmentVariable("Path","User")
```

## Required manual step (in progress)
Env vars are only read at process launch, so the user must **fully quit ALL Antigravity windows
(File -> Exit, not reload) and relaunch.** This also clears zombie processes.

## Remaining cleanup task (DO THIS AFTER ANTIGRAVITY IS FULLY CLOSED)
Earlier there were ~20 `Antigravity IDE` processes and stale IDE lockfiles. Once the user confirms
Antigravity is fully quit, kill any stragglers (safe only when nothing is live):
```powershell
Get-Process "Antigravity IDE" -ErrorAction SilentlyContinue | Stop-Process -Force
# Then clear stale connection lockfiles (extension regenerates fresh ones on launch):
Get-ChildItem "$env:USERPROFILE\.claude\ide\*.lock" -ErrorAction SilentlyContinue | Remove-Item -Force
```
Stale lockfiles seen earlier: ports 11730 (OPFOR Supply), 14055 (d:\Game), 31451 (empty workspace),
all referencing renderer pid 12140.

## If still "disconnected" after a clean relaunch
- In the IDE's integrated terminal run `/ide` to re-handshake.
- Confirm a listener exists on the port in the newest `~/.claude/ide/*.lock`:
  `Get-NetTCPConnection -LocalPort <port> -State Listen`
- Confirm bash works: `& "C:\Program Files\Git\bin\bash.exe" -c "echo ok"`

## Project context
Working dir `D:\Game` = **Kayfabe**, a choice-driven wrestling RPG (Vite + React + TS, Zustand,
client-side only). See `D:\Game\CLAUDE.md`. Unrelated to this IDE fix — just the active workspace.
