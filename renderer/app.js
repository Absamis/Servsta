const state = {
  services: [],
  states: {},
  settings: {
    launchOnBoot: false,
    autoStartServicesOnLaunch: true,
    minimizeToTray: true
  },
  activeGroup: 'All',
  search: '',
  selectedServiceId: null,
  consoleVisible: true
};

const logsCache = new Map();

const els = {
  summaryPill: document.getElementById('summaryPill'),
  searchInput: document.getElementById('searchInput'),
  startAllBtn: document.getElementById('startAllBtn'),
  stopAllBtn: document.getElementById('stopAllBtn'),
  addServiceBtn: document.getElementById('addServiceBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  groupFilters: document.getElementById('groupFilters'),
  toggleConsoleBtn: document.getElementById('toggleConsoleBtn'),
  workspace: document.getElementById('workspace'),
  servicesContainer: document.getElementById('servicesContainer'),
  consoleStatusDot: document.getElementById('consoleStatusDot'),
  consoleTitle: document.getElementById('consoleTitle'),
  consoleMeta: document.getElementById('consoleMeta'),
  consoleStartStopBtn: document.getElementById('consoleStartStopBtn'),
  consoleRestartBtn: document.getElementById('consoleRestartBtn'),
  autoScrollCheck: document.getElementById('autoScrollCheck'),
  copyLogsBtn: document.getElementById('copyLogsBtn'),
  clearLogsBtn: document.getElementById('clearLogsBtn'),
  consoleOutput: document.getElementById('consoleOutput'),
  serviceModal: document.getElementById('serviceModal'),
  serviceModalTitle: document.getElementById('serviceModalTitle'),
  closeServiceModal: document.getElementById('closeServiceModal'),
  cancelServiceModal: document.getElementById('cancelServiceModal'),
  serviceForm: document.getElementById('serviceForm'),
  svcId: document.getElementById('svcId'),
  svcName: document.getElementById('svcName'),
  svcGroup: document.getElementById('svcGroup'),
  svcCommand: document.getElementById('svcCommand'),
  svcCwd: document.getElementById('svcCwd'),
  svcMode: document.getElementById('svcMode'),
  svcPort: document.getElementById('svcPort'),
  svcAutoStart: document.getElementById('svcAutoStart'),
  browseFolderBtn: document.getElementById('browseFolderBtn'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsModal: document.getElementById('closeSettingsModal'),
  setLaunchOnBoot: document.getElementById('setLaunchOnBoot'),
  setAutoStartServices: document.getElementById('setAutoStartServices'),
  setMinimizeToTray: document.getElementById('setMinimizeToTray'),
  exportConfigBtn: document.getElementById('exportConfigBtn'),
  importConfigBtn: document.getElementById('importConfigBtn'),
  toastContainer: document.getElementById('toastContainer')
};

const PRESETS = {
  frontend: {
    name: 'Frontend App',
    group: 'Frontend',
    command: 'npm run start',
    mode: 'embedded',
    port: '3000',
    autoStart: true
  },
  vite: {
    name: 'Frontend Dev',
    group: 'Frontend',
    command: 'npm run dev',
    mode: 'embedded',
    port: '5173',
    autoStart: true
  },
  php: {
    name: 'PHP Backend',
    group: 'Backend',
    command: 'php -S 127.0.0.1:8000',
    mode: 'embedded',
    port: '8000',
    autoStart: true
  },
  laravel: {
    name: 'Laravel API',
    group: 'Backend',
    command: 'php artisan serve',
    mode: 'embedded',
    port: '8000',
    autoStart: true
  },
  ngrok: {
    name: 'Ngrok Tunnel',
    group: 'Tunnels',
    command: 'ngrok http 8000',
    mode: 'external_cmd',
    port: '4040',
    autoStart: true
  }
};

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  els.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ansiToHtml(input) {
  // Strip non-color ANSI control sequences (cursor movement, clear screen, OSC)
  const cleaned = input
    .replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[A-HJ-Za-z]/g, (seq) => (seq.endsWith('m') ? seq : ''));

  const parts = cleaned.split(/(\x1b\[[0-9;]*m)/g);
  let bold = false;
  let dim = false;
  let fgClass = '';
  let html = '';

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('\x1b[') && part.endsWith('m')) {
      const codes = part
        .slice(2, -1)
        .split(';')
        .map((n) => (n === '' ? 0 : Number(n)));

      for (const code of codes) {
        if (code === 0) {
          bold = false;
          dim = false;
          fgClass = '';
        } else if (code === 1) {
          bold = true;
        } else if (code === 2) {
          dim = true;
        } else if (code === 22) {
          bold = false;
          dim = false;
        } else if (code === 39) {
          fgClass = '';
        } else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
          fgClass = `ansi-${code}`;
        }
      }
      continue;
    }

    const escaped = escapeHtml(part);
    const classes = [bold ? 'ansi-bold' : '', dim ? 'ansi-dim' : '', fgClass]
      .filter(Boolean)
      .join(' ');
    html += classes ? `<span class="${classes}">${escaped}</span>` : escaped;
  }

  return html;
}

function formatUptime(startedAt) {
  if (!startedAt) return '';
  const totalSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function getServiceState(id) {
  return state.states[id] || { serviceId: id, status: 'stopped', pid: null, startedAt: null };
}

function isRunningStatus(status) {
  return status === 'running' || status === 'starting' || status === 'stopping';
}

function renderSummary() {
  const total = state.services.length;
  const running = state.services.filter((s) => isRunningStatus(getServiceState(s.id).status)).length;
  els.summaryPill.textContent = `${running} / ${total} running`;
  els.summaryPill.classList.toggle('has-running', running > 0);
  els.startAllBtn.disabled = total === 0;
  els.stopAllBtn.disabled = running === 0;
}

function renderGroupFilters() {
  const groups = new Map();
  groups.set('All', { total: state.services.length, running: 0 });

  for (const svc of state.services) {
    const g = svc.group || 'General';
    if (!groups.has(g)) groups.set(g, { total: 0, running: 0 });
    const entry = groups.get(g);
    entry.total += 1;
    if (isRunningStatus(getServiceState(svc.id).status)) {
      entry.running += 1;
      groups.get('All').running += 1;
    }
  }

  if (!groups.has(state.activeGroup)) {
    state.activeGroup = 'All';
  }

  els.groupFilters.innerHTML = '';
  for (const [name, counts] of groups.entries()) {
    const btn = document.createElement('button');
    btn.className = `filter-pill${state.activeGroup === name ? ' active' : ''}`;
    btn.textContent = `${name} (${counts.running}/${counts.total})`;
    btn.addEventListener('click', () => {
      state.activeGroup = name;
      render();
    });
    els.groupFilters.appendChild(btn);
  }
}

function getFilteredServices() {
  const q = state.search.trim().toLowerCase();
  return state.services.filter((svc) => {
    if (state.activeGroup !== 'All' && (svc.group || 'General') !== state.activeGroup) {
      return false;
    }
    if (!q) return true;
    return (
      svc.name.toLowerCase().includes(q) ||
      svc.command.toLowerCase().includes(q) ||
      svc.cwd.toLowerCase().includes(q) ||
      (svc.group || '').toLowerCase().includes(q)
    );
  });
}

function renderServices() {
  const container = els.servicesContainer;
  container.innerHTML = '';

  if (state.services.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h2>Welcome to Servsta</h2>
        <p>
          Register your frontend projects, PHP backend, ngrok tunnels, or any CMD commands once — then start or stop everything with a single click.
        </p>
        <div class="empty-actions">
          <button id="emptyAddBtn" class="btn btn-primary">＋ Add Your First Service</button>
          <button id="emptyDemoBtn" class="btn btn-ghost">Load Sample Stack (3 Frontends + PHP + Ngrok)</button>
        </div>
      </div>
    `;
    document.getElementById('emptyAddBtn').addEventListener('click', () => openServiceModal());
    document.getElementById('emptyDemoBtn').addEventListener('click', loadStarterStack);
    return;
  }

  const filtered = getFilteredServices();
  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h2>No matching services</h2>
        <p>Try clearing your search filter or switching to the "All" group.</p>
      </div>
    `;
    return;
  }

  const grouped = new Map();
  for (const svc of filtered) {
    const g = svc.group || 'General';
    if (!grouped.has(g)) grouped.set(g, []);
    grouped.get(g).push(svc);
  }

  for (const [groupName, items] of grouped.entries()) {
    const section = document.createElement('section');
    section.className = 'group-section';

    const runningInGroup = items.filter((s) => isRunningStatus(getServiceState(s.id).status)).length;
    const header = document.createElement('div');
    header.className = 'group-header';
    header.innerHTML = `
      <div class="group-title">
        <span>${escapeHtml(groupName)}</span>
        <span class="group-count">${runningInGroup}/${items.length} active</span>
      </div>
      <div class="group-actions">
        <button class="btn btn-sm btn-ghost group-start-btn">▶ Start Group</button>
        <button class="btn btn-sm btn-ghost group-stop-btn"${runningInGroup === 0 ? ' disabled' : ''}>■ Stop Group</button>
      </div>
    `;

    header.querySelector('.group-start-btn').addEventListener('click', async () => {
      await window.servsta.startMany(items.map((i) => i.id));
      toast(`Started ${groupName} group`);
    });
    header.querySelector('.group-stop-btn').addEventListener('click', async () => {
      await window.servsta.stopMany(items.map((i) => i.id));
      toast(`Stopped ${groupName} group`);
    });

    const list = document.createElement('div');
    list.className = 'service-list';

    for (const svc of items) {
      list.appendChild(createServiceCard(svc));
    }

    section.appendChild(header);
    section.appendChild(list);
    container.appendChild(section);
  }
}

function createServiceCard(svc) {
  const rt = getServiceState(svc.id);
  const running = rt.status === 'running';
  const busy = rt.status === 'starting' || rt.status === 'stopping';

  const card = document.createElement('article');
  card.className = `service-card${state.selectedServiceId === svc.id ? ' selected' : ''}`;

  const statusText =
    rt.status === 'running'
      ? `Running · PID ${rt.pid || '?'} · ${formatUptime(rt.startedAt)}`
      : rt.status === 'crashed'
      ? `Stopped with error (${rt.lastError || 'check logs'})`
      : rt.status === 'starting'
      ? 'Starting...'
      : rt.status === 'stopping'
      ? 'Stopping...'
      : 'Stopped';

  const modeBadge =
    svc.mode === 'external_cmd'
      ? `<span class="badge badge-cmd" title="Opens in a visible cmd.exe window">CMD Window</span>`
      : `<span class="badge" title="Streams logs inside Servsta">Live Console</span>`;

  const autoBadge = svc.autoStart
    ? `<span class="badge badge-auto" title="Auto-starts when Servsta opens">Auto</span>`
    : '';

  const portBadge = svc.port
    ? `<button type="button" class="badge badge-port" data-port="${escapeHtml(svc.port)}" title="Open http://localhost:${escapeHtml(svc.port)}">:${escapeHtml(svc.port)} ↗</button>`
    : '';

  card.innerHTML = `
    <div class="service-top">
      <div class="service-identity">
        <span class="status-dot status-${rt.status}"></span>
        <div class="service-name-wrap">
          <span class="service-name">${escapeHtml(svc.name)}</span>
          ${modeBadge}
          ${autoBadge}
          ${portBadge}
        </div>
      </div>
      <div class="service-primary-actions">
        ${
          running || busy
            ? `<button class="btn btn-sm btn-danger stop-btn"${rt.status === 'stopping' ? ' disabled' : ''}>■ Stop</button>
               <button class="btn btn-sm btn-ghost restart-btn"${busy ? ' disabled' : ''}>↻ Restart</button>`
            : `<button class="btn btn-sm btn-success start-btn">▶ Start</button>`
        }
      </div>
    </div>

    <div class="service-details">
      <div class="cmd-line" title="${escapeHtml(svc.command)}">$ ${escapeHtml(svc.command)}</div>
      <div class="meta-row">
        <span class="cwd-text" title="${escapeHtml(svc.cwd)}">${escapeHtml(svc.cwd || 'Default home folder')}</span>
        <span class="runtime-text${rt.status === 'crashed' ? ' error-text' : ''}">${escapeHtml(statusText)}</span>
      </div>
    </div>

    <div class="service-footer">
      <div class="service-secondary-actions">
        <button class="btn btn-sm btn-ghost logs-btn">Logs</button>
        <button class="btn btn-sm btn-ghost open-cmd-btn" title="Open an interactive CMD window in this folder">Open CMD</button>
        <button class="btn btn-sm btn-ghost open-folder-btn" title="Open project folder in Explorer">Folder</button>
      </div>
      <div class="service-secondary-actions">
        <button class="btn btn-sm btn-ghost edit-btn">Edit</button>
        <button class="btn btn-sm btn-ghost dup-btn">Duplicate</button>
        <button class="btn btn-sm btn-ghost del-btn">Delete</button>
      </div>
    </div>
  `;

  const portBtn = card.querySelector('.badge-port');
  if (portBtn) {
    portBtn.addEventListener('click', () => {
      window.servsta.openUrl(`http://localhost:${svc.port}`);
    });
  }

  const startBtn = card.querySelector('.start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', async () => {
      await selectService(svc.id);
      await window.servsta.startService(svc.id);
    });
  }

  const stopBtn = card.querySelector('.stop-btn');
  if (stopBtn) {
    stopBtn.addEventListener('click', async () => {
      await window.servsta.stopService(svc.id);
    });
  }

  const restartBtn = card.querySelector('.restart-btn');
  if (restartBtn) {
    restartBtn.addEventListener('click', async () => {
      await selectService(svc.id);
      await window.servsta.restartService(svc.id);
    });
  }

  card.querySelector('.logs-btn').addEventListener('click', async () => {
    if (!state.consoleVisible) toggleConsole(true);
    await selectService(svc.id);
  });

  card.querySelector('.open-cmd-btn').addEventListener('click', async () => {
    const res = await window.servsta.openCmdInDir(svc.cwd);
    if (!res.ok) toast(res.error || 'Could not open CMD');
  });

  card.querySelector('.open-folder-btn').addEventListener('click', async () => {
    const res = await window.servsta.openFolder(svc.cwd);
    if (!res.ok) toast(res.error || 'Folder not found');
  });

  card.querySelector('.edit-btn').addEventListener('click', () => openServiceModal(svc));

  card.querySelector('.dup-btn').addEventListener('click', () => {
    openServiceModal({
      ...svc,
      id: '',
      name: `${svc.name} (Copy)`
    });
  });

  card.querySelector('.del-btn').addEventListener('click', async () => {
    if (!confirm(`Delete "${svc.name}"?`)) return;
    await window.servsta.deleteService(svc.id);
    state.services = state.services.filter((s) => s.id !== svc.id);
    delete state.states[svc.id];
    logsCache.delete(svc.id);
    if (state.selectedServiceId === svc.id) {
      state.selectedServiceId = state.services[0]?.id || null;
      await renderConsoleHeaderAndLogs();
    }
    render();
    toast(`Deleted "${svc.name}"`);
  });

  return card;
}

async function selectService(serviceId) {
  state.selectedServiceId = serviceId;
  if (!logsCache.has(serviceId)) {
    const logs = await window.servsta.getLogs(serviceId);
    logsCache.set(serviceId, logs);
  }
  renderServices();
  await renderConsoleHeaderAndLogs();
}

async function renderConsoleHeaderAndLogs() {
  const svc = state.services.find((s) => s.id === state.selectedServiceId);
  if (!svc) {
    els.consoleStatusDot.className = 'status-dot status-stopped';
    els.consoleTitle.textContent = 'Select a service to view logs';
    els.consoleMeta.textContent = 'No service selected';
    els.consoleStartStopBtn.disabled = true;
    els.consoleRestartBtn.disabled = true;
    els.copyLogsBtn.disabled = true;
    els.clearLogsBtn.disabled = true;
    els.consoleOutput.innerHTML =
      '<div class="console-placeholder">Click <strong>Logs</strong> on any service card (or start a service) to watch live stdout &amp; stderr here.</div>';
    return;
  }

  const rt = getServiceState(svc.id);
  const running = isRunningStatus(rt.status);

  els.consoleStatusDot.className = `status-dot status-${rt.status}`;
  els.consoleTitle.textContent = svc.name;
  els.consoleMeta.textContent = `${svc.command}  •  ${svc.cwd || 'Home'}`;

  els.consoleStartStopBtn.disabled = rt.status === 'stopping';
  els.consoleStartStopBtn.textContent = running ? '■ Stop' : '▶ Start';
  els.consoleStartStopBtn.className = `btn btn-sm ${running ? 'btn-danger' : 'btn-success'}`;
  els.consoleRestartBtn.disabled = !running || rt.status === 'stopping';
  els.copyLogsBtn.disabled = false;
  els.clearLogsBtn.disabled = false;

  if (!logsCache.has(svc.id)) {
    logsCache.set(svc.id, await window.servsta.getLogs(svc.id));
  }

  const logs = logsCache.get(svc.id) || [];
  if (logs.length === 0) {
    els.consoleOutput.innerHTML =
      '<div class="console-placeholder">No logs yet. Click <strong>Start</strong> to launch this service.</div>';
    return;
  }

  els.consoleOutput.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const entry of logs) {
    frag.appendChild(createLogSpan(entry));
  }
  els.consoleOutput.appendChild(frag);
  if (els.autoScrollCheck.checked) {
    els.consoleOutput.scrollTop = els.consoleOutput.scrollHeight;
  }
}

function createLogSpan(entry) {
  const span = document.createElement('span');
  span.className = `log-chunk log-${entry.stream}`;
  span.innerHTML = ansiToHtml(entry.text);
  return span;
}

function appendLogToConsole(serviceId, entry) {
  if (!logsCache.has(serviceId)) logsCache.set(serviceId, []);
  const arr = logsCache.get(serviceId);
  arr.push(entry);
  if (arr.length > 1500) arr.splice(0, arr.length - 1500);

  if (state.selectedServiceId !== serviceId) return;

  const placeholder = els.consoleOutput.querySelector('.console-placeholder');
  if (placeholder) els.consoleOutput.innerHTML = '';

  els.consoleOutput.appendChild(createLogSpan(entry));
  if (els.consoleOutput.childNodes.length > 1500) {
    els.consoleOutput.removeChild(els.consoleOutput.firstChild);
  }
  if (els.autoScrollCheck.checked) {
    els.consoleOutput.scrollTop = els.consoleOutput.scrollHeight;
  }
}

function toggleConsole(force) {
  state.consoleVisible = typeof force === 'boolean' ? force : !state.consoleVisible;
  els.workspace.classList.toggle('console-hidden', !state.consoleVisible);
  els.toggleConsoleBtn.textContent = state.consoleVisible ? 'Hide Console' : 'Show Console';
}

function openServiceModal(svc = null) {
  const isEdit = Boolean(svc && svc.id);
  els.serviceModalTitle.textContent = isEdit ? `Edit "${svc.name}"` : 'Add Service';
  els.svcId.value = svc?.id || '';
  els.svcName.value = svc?.name || '';
  els.svcGroup.value = svc?.group || 'Frontend';
  els.svcCommand.value = svc?.command || '';
  els.svcCwd.value = svc?.cwd || '';
  els.svcMode.value = svc?.mode || 'embedded';
  els.svcPort.value = svc?.port || '';
  els.svcAutoStart.checked = Boolean(svc?.autoStart);
  els.serviceModal.classList.remove('hidden');
  els.svcName.focus();
}

function closeServiceModal() {
  els.serviceModal.classList.add('hidden');
}

function openSettingsModal() {
  els.setLaunchOnBoot.checked = Boolean(state.settings.launchOnBoot);
  els.setAutoStartServices.checked = Boolean(state.settings.autoStartServicesOnLaunch);
  els.setMinimizeToTray.checked = Boolean(state.settings.minimizeToTray);
  els.settingsModal.classList.remove('hidden');
}

function closeSettingsModal() {
  els.settingsModal.classList.add('hidden');
}

async function loadStarterStack() {
  const samples = [
    { name: 'Frontend Web 1', group: 'Frontend', command: 'npm run start', cwd: 'C:\\projects\\frontend-1', mode: 'embedded', port: '3000', autoStart: true },
    { name: 'Frontend Web 2', group: 'Frontend', command: 'npm run start', cwd: 'C:\\projects\\frontend-2', mode: 'embedded', port: '3001', autoStart: true },
    { name: 'Frontend Web 3', group: 'Frontend', command: 'npm run start', cwd: 'C:\\projects\\frontend-3', mode: 'embedded', port: '3002', autoStart: true },
    { name: 'PHP Backend API', group: 'Backend', command: 'php artisan serve', cwd: 'C:\\projects\\php-backend', mode: 'embedded', port: '8000', autoStart: true },
    { name: 'Ngrok Tunnel', group: 'Tunnels', command: 'ngrok http 8000', cwd: 'C:\\projects\\php-backend', mode: 'external_cmd', port: '4040', autoStart: true }
  ];

  for (const sample of samples) {
    const { service, state: svcState } = await window.servsta.saveService(sample);
    state.services.push(service);
    state.states[service.id] = svcState;
  }
  state.selectedServiceId = state.services[0]?.id || null;
  render();
  await renderConsoleHeaderAndLogs();
  toast('Starter stack added — click Edit on each to set your real folder paths!');
}

function render() {
  renderSummary();
  renderGroupFilters();
  renderServices();
}

// Wire up events
els.searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  renderServices();
});

els.startAllBtn.addEventListener('click', async () => {
  await window.servsta.startMany(state.services.map((s) => s.id));
  toast('Starting all services...');
});

els.stopAllBtn.addEventListener('click', async () => {
  await window.servsta.stopMany();
  toast('Stopped all running services');
});

els.addServiceBtn.addEventListener('click', () => openServiceModal());
els.toggleConsoleBtn.addEventListener('click', () => toggleConsole());

els.consoleStartStopBtn.addEventListener('click', async () => {
  const id = state.selectedServiceId;
  if (!id) return;
  const rt = getServiceState(id);
  if (isRunningStatus(rt.status)) {
    await window.servsta.stopService(id);
  } else {
    await window.servsta.startService(id);
  }
});

els.consoleRestartBtn.addEventListener('click', async () => {
  if (!state.selectedServiceId) return;
  await window.servsta.restartService(state.selectedServiceId);
});

els.copyLogsBtn.addEventListener('click', async () => {
  if (!state.selectedServiceId) return;
  const logs = logsCache.get(state.selectedServiceId) || [];
  const text = logs.map((l) => l.text).join('');
  await navigator.clipboard.writeText(text);
  toast('Logs copied to clipboard');
});

els.clearLogsBtn.addEventListener('click', async () => {
  if (!state.selectedServiceId) return;
  await window.servsta.clearLogs(state.selectedServiceId);
});

// Service modal events
els.closeServiceModal.addEventListener('click', closeServiceModal);
els.cancelServiceModal.addEventListener('click', closeServiceModal);

document.querySelectorAll('.chip-btn[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const preset = PRESETS[btn.dataset.preset];
    if (!preset) return;
    if (!els.svcName.value.trim()) els.svcName.value = preset.name;
    els.svcGroup.value = preset.group;
    els.svcCommand.value = preset.command;
    els.svcMode.value = preset.mode;
    els.svcPort.value = preset.port;
    els.svcAutoStart.checked = preset.autoStart;
  });
});

els.browseFolderBtn.addEventListener('click', async () => {
  const picked = await window.servsta.pickFolder(els.svcCwd.value);
  if (picked) els.svcCwd.value = picked;
});

els.serviceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    id: els.svcId.value || undefined,
    name: els.svcName.value.trim(),
    group: els.svcGroup.value.trim() || 'General',
    command: els.svcCommand.value.trim(),
    cwd: els.svcCwd.value.trim(),
    mode: els.svcMode.value,
    port: els.svcPort.value.trim(),
    autoStart: els.svcAutoStart.checked
  };

  const { service, state: svcState } = await window.servsta.saveService(payload);
  const idx = state.services.findIndex((s) => s.id === service.id);
  if (idx >= 0) {
    state.services[idx] = service;
  } else {
    state.services.push(service);
  }
  state.states[service.id] = svcState;
  if (!state.selectedServiceId) state.selectedServiceId = service.id;

  closeServiceModal();
  render();
  await renderConsoleHeaderAndLogs();
  toast(`Saved "${service.name}"`);
});

// Settings modal events
els.settingsBtn.addEventListener('click', openSettingsModal);
els.closeSettingsModal.addEventListener('click', closeSettingsModal);

async function saveSettingChange(key, value) {
  state.settings = await window.servsta.updateSettings({ [key]: value });
  toast('Settings saved');
}

els.setLaunchOnBoot.addEventListener('change', (e) => saveSettingChange('launchOnBoot', e.target.checked));
els.setAutoStartServices.addEventListener('change', (e) =>
  saveSettingChange('autoStartServicesOnLaunch', e.target.checked)
);
els.setMinimizeToTray.addEventListener('change', (e) => saveSettingChange('minimizeToTray', e.target.checked));

els.exportConfigBtn.addEventListener('click', async () => {
  const res = await window.servsta.exportConfig();
  if (res.ok) toast('Exported services configuration');
});

els.importConfigBtn.addEventListener('click', async () => {
  const res = await window.servsta.importConfig();
  if (res.ok) {
    state.services = res.services;
    state.states = res.states;
    render();
    toast('Imported services configuration');
  } else if (res.error) {
    toast(`Import failed: ${res.error}`);
  }
});

// Close modals on backdrop click or Escape
[els.serviceModal, els.settingsModal].forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.classList.add('hidden');
  });
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeServiceModal();
    closeSettingsModal();
  }
});

// Live IPC listeners
window.servsta.onStateChange(async (newState) => {
  state.states[newState.serviceId] = newState;
  renderSummary();
  renderGroupFilters();
  renderServices();
  if (state.selectedServiceId === newState.serviceId) {
    const rt = getServiceState(newState.serviceId);
    const running = isRunningStatus(rt.status);
    els.consoleStatusDot.className = `status-dot status-${rt.status}`;
    els.consoleStartStopBtn.disabled = rt.status === 'stopping';
    els.consoleStartStopBtn.textContent = running ? '■ Stop' : '▶ Start';
    els.consoleStartStopBtn.className = `btn btn-sm ${running ? 'btn-danger' : 'btn-success'}`;
    els.consoleRestartBtn.disabled = !running || rt.status === 'stopping';
  }
});

window.servsta.onLog(({ serviceId, entry }) => {
  appendLogToConsole(serviceId, entry);
});

window.servsta.onLogsCleared(({ serviceId }) => {
  logsCache.set(serviceId, []);
  if (state.selectedServiceId === serviceId) {
    renderConsoleHeaderAndLogs();
  }
});

// Refresh uptime counters every second for running services
setInterval(() => {
  const hasRunning = state.services.some((s) => getServiceState(s.id).status === 'running');
  if (hasRunning) renderServices();
}, 1000);

// Bootstrap
(async function init() {
  const data = await window.servsta.getBootstrap();
  state.services = data.services || [];
  state.states = data.states || {};
  state.settings = data.settings || state.settings;
  state.selectedServiceId = state.services[0]?.id || null;
  render();
  await renderConsoleHeaderAndLogs();
})();
