const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { ServiceStore } = require('./store');
const { ProcessManager } = require('./processManager');
const { createIconPng } = require('./icon');

let mainWindow = null;
let tray = null;
let store = null;
let processManager = null;
let isQuitting = false;
let appIcon = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });
}

function showMainWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu() {
  if (!tray || !store || !processManager) return;
  const { services } = store.getAll();
  const states = processManager.getAllStates(services);
  const runningCount = Object.values(states).filter(
    (s) => s.status === 'running' || s.status === 'starting'
  ).length;

  tray.setToolTip(`Servsta — ${runningCount} of ${services.length} running`);

  const menu = Menu.buildFromTemplate([
    { label: `Servsta (${runningCount}/${services.length} running)`, enabled: false },
    { type: 'separator' },
    { label: 'Open Servsta', click: () => showMainWindow() },
    {
      label: 'Start All Services',
      enabled: services.length > 0,
      click: () => {
        for (const svc of store.getAll().services) {
          processManager.start(svc);
        }
      }
    },
    {
      label: 'Stop All Services',
      enabled: runningCount > 0,
      click: () => {
        processManager.stopAll();
      }
    },
    { type: 'separator' },
    {
      label: 'Quit Servsta (Stop All)',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(menu);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Servsta — Service Launcher',
    backgroundColor: '#0b0f19',
    icon: appIcon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    const { settings } = store.getAll();
    if (!isQuitting && settings.minimizeToTray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  tray = new Tray(appIcon);
  tray.on('click', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  updateTrayMenu();
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function registerIpc() {
  ipcMain.handle('app:bootstrap', () => {
    const { settings, services } = store.getAll();
    return {
      settings,
      services,
      states: processManager.getAllStates(services)
    };
  });

  ipcMain.handle('service:save', (_, payload) => {
    const saved = store.upsertService(payload);
    updateTrayMenu();
    return {
      service: saved,
      state: processManager.getState(saved.id)
    };
  });

  ipcMain.handle('service:delete', async (_, id) => {
    await processManager.stop(id);
    const removed = store.deleteService(id);
    updateTrayMenu();
    return { ok: removed };
  });

  ipcMain.handle('service:start', (_, id) => {
    const svc = store.getService(id);
    if (!svc) return null;
    return processManager.start(svc);
  });

  ipcMain.handle('service:stop', (_, id) => {
    return processManager.stop(id);
  });

  ipcMain.handle('service:restart', (_, id) => {
    const svc = store.getService(id);
    if (!svc) return null;
    return processManager.restart(svc);
  });

  ipcMain.handle('service:startMany', (_, ids) => {
    const targetIds = Array.isArray(ids) ? ids : store.getAll().services.map((s) => s.id);
    const results = [];
    for (const id of targetIds) {
      const svc = store.getService(id);
      if (svc) results.push(processManager.start(svc));
    }
    return results;
  });

  ipcMain.handle('service:stopMany', async (_, ids) => {
    if (!Array.isArray(ids)) {
      await processManager.stopAll();
      return true;
    }
    await Promise.all(ids.map((id) => processManager.stop(id)));
    return true;
  });

  ipcMain.handle('service:logs', (_, id) => {
    return processManager.getLogs(id);
  });

  ipcMain.handle('service:clearLogs', (_, id) => {
    processManager.clearLogs(id);
    return true;
  });

  ipcMain.handle('dialog:pickFolder', async (_, defaultPath) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('shell:openFolder', async (_, dirPath) => {
    if (!dirPath || !fs.existsSync(dirPath)) return { ok: false, error: 'Folder not found' };
    const err = await shell.openPath(dirPath);
    return { ok: !err, error: err || null };
  });

  ipcMain.handle('shell:openCmd', (_, dirPath) => {
    return processManager.openShellInDir(dirPath);
  });

  ipcMain.handle('shell:openUrl', async (_, url) => {
    if (!/^https?:\/\//i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle('settings:update', (_, partial) => {
    const updated = store.updateSettings(partial);
    if (Object.prototype.hasOwnProperty.call(partial, 'launchOnBoot')) {
      try {
        app.setLoginItemSettings({
          openAtLogin: Boolean(updated.launchOnBoot)
        });
      } catch {
        // Ignore in dev/unpacked edge cases
      }
    }
    return updated;
  });

  ipcMain.handle('config:export', async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Servsta Services',
      defaultPath: 'servsta-services.json',
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (res.canceled || !res.filePath) return { ok: false };
    fs.writeFileSync(res.filePath, JSON.stringify(store.getAll(), null, 2), 'utf8');
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle('config:import', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Servsta Services',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (res.canceled || !res.filePaths.length) return { ok: false };
    try {
      const raw = fs.readFileSync(res.filePaths[0], 'utf8');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed.services;
      const data = store.importServices(list, false);
      updateTrayMenu();
      return {
        ok: true,
        services: data.services,
        states: processManager.getAllStates(data.services)
      };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });
}

app.whenReady().then(() => {
  appIcon = nativeImage.createFromBuffer(createIconPng(64));
  store = new ServiceStore(app.getPath('userData'));
  processManager = new ProcessManager();

  processManager.on('state', (state) => {
    sendToRenderer('process:state', state);
    updateTrayMenu();
  });

  processManager.on('log', (payload) => {
    sendToRenderer('process:log', payload);
  });

  processManager.on('logs-cleared', (payload) => {
    sendToRenderer('process:logsCleared', payload);
  });

  registerIpc();
  createWindow();
  createTray();

  const { settings, services } = store.getAll();
  if (settings.autoStartServicesOnLaunch) {
    for (const svc of services) {
      if (svc.autoStart) {
        processManager.start(svc);
      }
    }
  }
});

app.on('before-quit', async (event) => {
  if (!isQuitting) {
    isQuitting = true;
  }
  if (processManager) {
    const { services } = store.getAll();
    const states = processManager.getAllStates(services);
    const hasRunning = Object.values(states).some(
      (s) => s.status === 'running' || s.status === 'starting' || s.status === 'stopping'
    );
    if (hasRunning) {
      event.preventDefault();
      await processManager.stopAll();
      app.exit(0);
    }
  }
});

app.on('window-all-closed', () => {
  const { settings } = store.getAll();
  if (!settings.minimizeToTray) {
    isQuitting = true;
    app.quit();
  }
});
