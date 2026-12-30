# Contributing to Servsta

Thank you for your interest in contributing to **Servsta**! Whether you are fixing a bug, improving the UI, adding platform capabilities, or tightening documentation, your help is appreciated.

---

## Code of Conduct

Please be respectful, constructive, and welcoming in all issues, pull requests, and discussions. Focus feedback on the code and user experience.

---

## Ways to Contribute

- **Report Bugs**: Open an issue with clear reproduction steps and environment details.
- **Suggest Enhancements**: Share ideas for workflow improvements, presets, or UI ergonomics.
- **Submit Pull Requests**: Fix bugs, improve Windows process management, or polish the dashboard.
- **Improve Documentation**: Clarify setup steps, examples, or architecture notes.

---

## Development Setup

1. **Fork and clone the repository**
   ```powershell
   git clone https://github.com/<your-username>/servsta.git
   cd servsta
   ```

2. **Install dependencies**
   ```powershell
   npm install
   ```

3. **Run the app locally**
   ```powershell
   npm start
   ```

4. **Check JavaScript syntax**
   Servsta uses plain Node.js CommonJS in `electron/` and vanilla ES scripts in `renderer/` with no bundler required. You can syntax-check all files with:
   ```powershell
   node --check electron/main.js
   node --check electron/preload.js
   node --check electron/processManager.js
   node --check electron/store.js
   node --check electron/icon.js
   node --check renderer/app.js
   ```

---

## Architecture Overview

| File | Responsibility |
| --- | --- |
| `electron/main.js` | App lifecycle, single-instance lock, IPC handlers, system tray, and window behavior |
| `electron/preload.js` | Safe `contextBridge` API (`window.servsta`) exposed to the renderer |
| `electron/processManager.js` | Spawns `cmd.exe` in `embedded` or `external_cmd` mode, buffers logs, and kills process trees via `taskkill` |
| `electron/store.js` | Atomic read/write persistence (`servsta-config.json` in `userData`) and JSON import/export |
| `electron/icon.js` | Generates the window and system tray PNG icon with pure Node.js (`zlib`) |
| `renderer/index.html` | Dashboard layout, live console panel, Add/Edit Service modal, and Settings modal |
| `renderer/styles.css` | Dark theme styles and ANSI SGR color classes |
| `renderer/app.js` | UI state management, ANSI-to-HTML escaping/rendering, and IPC event wiring |

---

## Coding Guidelines

- **Keep Electron security intact**:
  - Maintain `contextIsolation: true` and `nodeIntegration: false` in `electron/main.js`.
  - Expose only minimal, explicit IPC channels via `electron/preload.js`.
  - Escape untrusted/process output before injecting into the DOM (see `escapeHtml` / `ansiToHtml` in `renderer/app.js`).
- **Keep dependencies minimal**: Avoid adding heavy runtime dependencies or build toolchains unless clearly justified.
- **Handle Windows process trees carefully**:
  - Ensure child processes spawned through `cmd.exe` are cleanly terminated with `taskkill /PID <pid> /T /F` so tools like `npm`, `node`, `php`, and `ngrok` do not linger after stopping.
  - Validate directories (`fs.existsSync`) before spawning commands so missing paths produce clear UI errors instead of uncaught exceptions.
- **Preserve existing comments and style**: Match the existing formatting (2-space indentation, single quotes in JS, clean helper functions).

---

## Pull Request Process

1. Create a feature or fix branch from `main`:
   ```powershell
   git checkout -b feat/my-improvement
   ```
   Use descriptive prefixes such as `feat/`, `fix/`, `docs/`, or `refactor/`.
2. Make focused, minimal changes scoped to the task.
3. Verify your changes locally:
   - Run `node --check` on modified `.js` files.
   - Launch Servsta with `npm start` and test:
     - Adding/editing/deleting a service
     - Starting and stopping in **Built-in Live Console** mode (verifying logs appear and the process terminates cleanly)
     - Starting and stopping in **External CMD Window** mode
     - **Start All** / **Stop All** and tray behavior if touched
4. Open a Pull Request describing:
   - What changed and why
   - How you tested it on Windows
   - Screenshots or short screen recordings for UI changes

---

## Reporting Issues

When opening a bug report, please include:
- Windows version (e.g., Windows 11 23H2)
- Node.js version (`node -v`)
- Exact command and launch mode (`embedded` vs `external_cmd`) if process-related
- Steps to reproduce and any error text from the Live Console or terminal
