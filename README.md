# Servsta

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Platform-Windows-0078D6.svg)](#prerequisites)
[![Built with Electron](https://img.shields.io/badge/Built%20with-Electron-47848F.svg)](https://www.electronjs.org/)

**Servsta** is a lightweight, open-source Windows desktop service and command launcher built with Electron. Register your local development commands once—frontend apps, PHP/Node backends, ngrok tunnels, or any CMD command—and start, monitor, restart, or stop them all with a single click.

---

## Why Servsta?

Every system restart usually means opening multiple Command Prompt windows, navigating into different project folders, and manually typing `npm run start`, `php artisan serve`, `ngrok http 8000`, and more. **Servsta** replaces that repetitive routine with a clean local dashboard and system tray controller.

---

## Features

- **One-Click Control**: Start, stop, or restart individual services, whole groups (e.g., `Frontend`, `Backend`, `Tunnels`), or everything at once with **Start All / Stop All**.
- **Two Launch Modes**:
  - **Built-in Live Console** (`embedded`): Runs commands via `cmd.exe` in the background and streams ANSI-colored `stdout` and `stderr` directly inside the app (retaining up to 1,500 log entries per service).
  - **External CMD Window** (`external_cmd`): Launches a visible `cmd.exe` window titled `Servsta - <Service Name>` while keeping process tracking active.
- **Full Process-Tree Cleanup**: Stopping a service uses `taskkill /PID <pid> /T /F` (with fallback termination) so child processes spawned by `npm`, `node`, `php`, or `ngrok` exit cleanly instead of leaving orphaned background tasks.
- **Groups, Filtering & Quick Templates**: Organize services by group, filter by name/command/folder, click `:port` badges to open `http://localhost:<port>` in your browser, or use built-in quick templates (`Frontend (npm run start)`, `Frontend (npm run dev)`, `PHP Server`, `Laravel Artisan`, `Ngrok Tunnel`).
- **System Tray & Windows Auto-Start**:
  - Minimize to the Windows system tray while keeping services running.
  - Tray context menu for quick **Start All**, **Stop All**, and **Quit Servsta (Stop All)**.
  - Optional **Launch Servsta when Windows starts** and **Auto-start marked services on launch**.
- **Zero-Config Local Persistence & Backup**: Saves your services and preferences locally in `servsta-config.json` (inside Electron's `userData` directory) with **Export / Import Services JSON** support.

---

## Prerequisites

- **Windows 10 / 11** (process management uses `cmd.exe` and `taskkill`)
- **Node.js** (v18+ recommended; tested on Node.js v24) and **npm**

---

## Installation & Quick Start

1. **Clone the repository**
   ```powershell
   git clone https://github.com/<your-username>/servsta.git
   cd servsta
   ```

2. **Install dependencies**
   ```powershell
   npm install
   ```

3. **Launch Servsta**
   ```powershell
   npm start
   ```
   Or double-click `Servsta.vbs` in the project folder to launch Servsta silently without keeping a CMD window open behind it.

4. **Optional: Create a Desktop Shortcut**
   - Double-click `Create-Desktop-Shortcut.bat`, **or** run:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\Create-Desktop-Shortcut.ps1
     ```

---

## Usage Guide

1. **Add a Service**: Click **＋ Add Service** (or **Load Sample Stack** on first launch).
2. **Fill in Details**:
   - **Service Name**: Display name shown on the card and tray/console header.
   - **Group**: Category name such as `Frontend`, `Backend`, `Tunnels`, `Database`, or `Tools`.
   - **Command to Run in CMD**: Any command you would type in Command Prompt (e.g., `npm run start`, `php -S 127.0.0.1:8000`, `ngrok http 8000`).
   - **Working Directory**: Project root folder (use **Browse...** for the native folder picker).
   - **Launch Mode**: Choose **Built-in Live Console** or **External CMD Window**.
   - **Local Port (Optional)**: Adds a clickable `:<port> ↗` badge to open `http://localhost:<port>`.
   - **Auto-start**: Automatically starts the service when Servsta opens (when enabled in **Settings**).
3. **Inspect Logs & Shortcuts**:
   - Click **Logs** to watch real-time output, copy logs, clear logs, or toggle auto-scroll.
   - Click **Open CMD** to open an interactive `cmd.exe` prompt inside that service's folder, or **Folder** to open it in File Explorer.
4. **Backup / Restore**: Open **⚙ Settings** to configure Windows startup, tray behavior, and **Export / Import Services JSON**.

---

## Project Structure

```text
servsta/
├── electron/
│   ├── main.js            # Electron lifecycle, single-instance lock, IPC, tray & window management
│   ├── preload.js         # Context-isolated bridge exposing window.servsta API
│   ├── processManager.js  # Process spawning, live log buffering, and Windows taskkill cleanup
│   ├── store.js           # Atomic JSON config persistence and import/export
│   └── icon.js            # Programmatic RGBA PNG icon generator for window and tray
├── renderer/
│   ├── index.html         # Main UI layout and modals
│   ├── styles.css         # Dark theme styling and ANSI color classes
│   └── app.js             # Renderer state, ANSI-to-HTML log renderer, and UI handlers
├── Servsta.vbs            # Silent Windows launcher (no background CMD window)
├── Create-Desktop-Shortcut.ps1
├── Create-Desktop-Shortcut.bat
├── package.json
├── CONTRIBUTING.md
└── LICENSE
```

---

## Security & Architecture Notes

- Renderer runs with `contextIsolation: true` and `nodeIntegration: false`, communicating strictly through the `window.servsta` preload bridge.
- A strict Content Security Policy (`default-src 'self'`) is enforced in `renderer/index.html`, and ANSI log output is HTML-escaped before rendering.
- No build step or frontend bundler is required—changes to `renderer/` or `electron/` can be tested immediately with `npm start`.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request or issue.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
