const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const EventEmitter = require('events');

const MAX_LOG_LINES = 1500;

class ProcessManager extends EventEmitter {
  constructor() {
    super();
    this.runtimes = new Map();
    this.logSeq = 0;
  }

  _ensureRuntime(serviceId) {
    if (!this.runtimes.has(serviceId)) {
      this.runtimes.set(serviceId, {
        status: 'stopped', // stopped | starting | running | stopping | crashed
        pid: null,
        startedAt: null,
        exitCode: null,
        lastError: null,
        mode: null,
        child: null,
        userStopping: false,
        logs: [],
        stopWaiters: []
      });
    }
    return this.runtimes.get(serviceId);
  }

  getState(serviceId) {
    const rt = this._ensureRuntime(serviceId);
    return {
      serviceId,
      status: rt.status,
      pid: rt.pid,
      startedAt: rt.startedAt,
      exitCode: rt.exitCode,
      lastError: rt.lastError,
      mode: rt.mode
    };
  }

  getAllStates(services) {
    const result = {};
    for (const svc of services) {
      result[svc.id] = this.getState(svc.id);
    }
    return result;
  }

  getLogs(serviceId) {
    return this._ensureRuntime(serviceId).logs;
  }

  clearLogs(serviceId) {
    const rt = this._ensureRuntime(serviceId);
    rt.logs = [];
    this.emit('logs-cleared', { serviceId });
  }

  _appendLog(serviceId, stream, text) {
    if (!text) return;
    const rt = this._ensureRuntime(serviceId);
    const entry = {
      id: ++this.logSeq,
      ts: Date.now(),
      stream,
      text
    };
    rt.logs.push(entry);
    if (rt.logs.length > MAX_LOG_LINES) {
      rt.logs.splice(0, rt.logs.length - MAX_LOG_LINES);
    }
    this.emit('log', { serviceId, entry });
  }

  _emitState(serviceId) {
    this.emit('state', this.getState(serviceId));
  }

  start(service) {
    const rt = this._ensureRuntime(service.id);
    if (rt.status === 'running' || rt.status === 'starting' || rt.status === 'stopping') {
      return this.getState(service.id);
    }

    const command = (service.command || '').trim();
    if (!command) {
      rt.status = 'crashed';
      rt.lastError = 'Command is empty';
      this._appendLog(service.id, 'system', '[Servsta] Error: Command is empty.\n');
      this._emitState(service.id);
      return this.getState(service.id);
    }

    const cwd = (service.cwd || '').trim() || os.homedir();
    if (!fs.existsSync(cwd)) {
      rt.status = 'crashed';
      rt.lastError = `Directory does not exist: ${cwd}`;
      this._appendLog(service.id, 'system', `[Servsta] Error: Directory not found: ${cwd}\n`);
      this._emitState(service.id);
      return this.getState(service.id);
    }

    rt.status = 'starting';
    rt.lastError = null;
    rt.exitCode = null;
    rt.userStopping = false;
    rt.mode = service.mode === 'external_cmd' ? 'external_cmd' : 'embedded';
    this._emitState(service.id);

    this._appendLog(
      service.id,
      'system',
      `[Servsta] Starting "${service.name}" in ${cwd}\n[Servsta] > ${command}\n`
    );

    let child;
    try {
      if (rt.mode === 'external_cmd') {
        const safeTitle = (service.name || 'Servsta').replace(/["&|<>^%]/g, '');
        child = spawn(
          'cmd.exe',
          ['/s', '/k', `"title Servsta - ${safeTitle} && ${command}"`],
          {
            cwd,
            detached: true,
            windowsHide: false,
            stdio: 'ignore',
            windowsVerbatimArguments: true
          }
        );
      } else {
        child = spawn('cmd.exe', ['/d', '/s', '/c', `"${command}"`], {
          cwd,
          windowsHide: true,
          windowsVerbatimArguments: true,
          env: {
            ...process.env,
            FORCE_COLOR: '1',
            COLORTERM: 'truecolor'
          }
        });
      }
    } catch (err) {
      rt.status = 'crashed';
      rt.lastError = err.message;
      this._appendLog(service.id, 'system', `[Servsta] Failed to spawn: ${err.message}\n`);
      this._emitState(service.id);
      return this.getState(service.id);
    }

    rt.child = child;
    rt.pid = child.pid || null;
    rt.startedAt = Date.now();
    rt.status = 'running';
    this._emitState(service.id);

    if (rt.mode === 'external_cmd') {
      this._appendLog(
        service.id,
        'system',
        `[Servsta] Opened external CMD window (PID: ${rt.pid}). Live output is shown inside that window.\n`
      );
    }

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        this._appendLog(service.id, 'stdout', chunk.toString('utf8'));
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        this._appendLog(service.id, 'stderr', chunk.toString('utf8'));
      });
    }

    child.on('error', (err) => {
      rt.lastError = err.message;
      this._appendLog(service.id, 'system', `[Servsta] Process error: ${err.message}\n`);
    });

    child.on('exit', (code, signal) => {
      const wasUserStopping = rt.userStopping;
      rt.child = null;
      rt.pid = null;
      rt.startedAt = null;
      rt.exitCode = code;
      rt.userStopping = false;

      if (wasUserStopping || code === 0) {
        rt.status = 'stopped';
        this._appendLog(
          service.id,
          'system',
          `[Servsta] Process stopped${code !== null ? ` (exit code ${code})` : signal ? ` (${signal})` : ''}.\n`
        );
      } else {
        rt.status = 'crashed';
        rt.lastError = `Exited with code ${code ?? signal ?? 'unknown'}`;
        this._appendLog(
          service.id,
          'system',
          `[Servsta] Process exited unexpectedly (code ${code ?? signal ?? 'unknown'}).\n`
        );
      }

      this._emitState(service.id);

      const waiters = rt.stopWaiters.splice(0, rt.stopWaiters.length);
      for (const resolve of waiters) {
        resolve(this.getState(service.id));
      }
    });

    return this.getState(service.id);
  }

  stop(serviceId) {
    const rt = this._ensureRuntime(serviceId);
    if (!rt.child && rt.status !== 'running' && rt.status !== 'starting') {
      rt.status = 'stopped';
      rt.pid = null;
      rt.startedAt = null;
      this._emitState(serviceId);
      return Promise.resolve(this.getState(serviceId));
    }

    if (rt.status === 'stopping') {
      return new Promise((resolve) => {
        rt.stopWaiters.push(resolve);
      });
    }

    rt.userStopping = true;
    rt.status = 'stopping';
    this._emitState(serviceId);
    this._appendLog(serviceId, 'system', `[Servsta] Stopping process (PID: ${rt.pid})...\n`);

    const pid = rt.pid;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (rt.status === 'stopping') {
          rt.child = null;
          rt.pid = null;
          rt.startedAt = null;
          rt.status = 'stopped';
          rt.userStopping = false;
          this._emitState(serviceId);
          resolve(this.getState(serviceId));
        }
      }, 4500);

      rt.stopWaiters.push((state) => {
        clearTimeout(timer);
        resolve(state);
      });

      if (pid) {
        const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true
        });
        killer.on('error', () => {
          try {
            if (rt.child) rt.child.kill();
          } catch {
            // ignore
          }
        });
        killer.on('exit', (code) => {
          if (code !== 0 && rt.child) {
            try {
              rt.child.kill();
            } catch {
              // ignore
            }
          }
          if (rt.child === null && rt.status === 'stopping') {
            clearTimeout(timer);
            rt.status = 'stopped';
            rt.pid = null;
            rt.startedAt = null;
            rt.userStopping = false;
            this._emitState(serviceId);
            resolve(this.getState(serviceId));
          }
        });
      }
    });
  }

  async restart(service) {
    await this.stop(service.id);
    return this.start(service);
  }

  async stopAll() {
    const activeIds = [];
    for (const [id, rt] of this.runtimes.entries()) {
      if (rt.status === 'running' || rt.status === 'starting' || rt.status === 'stopping') {
        activeIds.push(id);
      }
    }
    await Promise.all(activeIds.map((id) => this.stop(id)));
  }

  openShellInDir(cwd) {
    const dir = (cwd || '').trim() || os.homedir();
    if (!fs.existsSync(dir)) {
      return { ok: false, error: `Directory does not exist: ${dir}` };
    }
    try {
      const child = spawn('cmd.exe', ['/k'], {
        cwd: dir,
        detached: true,
        windowsHide: false,
        stdio: 'ignore'
      });
      child.unref();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
}

module.exports = { ProcessManager };
