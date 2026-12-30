const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_CONFIG = {
  settings: {
    launchOnBoot: false,
    autoStartServicesOnLaunch: true,
    minimizeToTray: true
  },
  services: []
};

class ServiceStore {
  constructor(userDataDir) {
    this.filePath = path.join(userDataDir, 'servsta-config.json');
    this.data = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        return structuredClone(DEFAULT_CONFIG);
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        settings: { ...DEFAULT_CONFIG.settings, ...(parsed.settings || {}) },
        services: Array.isArray(parsed.services)
          ? parsed.services.map((s) => this._normalizeService(s))
          : []
      };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  _save() {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  _normalizeService(input) {
    return {
      id: input.id || crypto.randomUUID(),
      name: String(input.name || 'Untitled Service').trim(),
      group: String(input.group || 'General').trim() || 'General',
      command: String(input.command || '').trim(),
      cwd: String(input.cwd || '').trim(),
      mode: input.mode === 'external_cmd' ? 'external_cmd' : 'embedded',
      port: input.port ? String(input.port).trim() : '',
      autoStart: Boolean(input.autoStart),
      createdAt: input.createdAt || Date.now()
    };
  }

  getAll() {
    return {
      settings: { ...this.data.settings },
      services: this.data.services.map((s) => ({ ...s }))
    };
  }

  getService(id) {
    return this.data.services.find((s) => s.id === id) || null;
  }

  upsertService(payload) {
    const existingIdx = payload.id
      ? this.data.services.findIndex((s) => s.id === payload.id)
      : -1;

    if (existingIdx >= 0) {
      const existing = this.data.services[existingIdx];
      const updated = this._normalizeService({
        ...existing,
        ...payload,
        id: existing.id,
        createdAt: existing.createdAt
      });
      this.data.services[existingIdx] = updated;
      this._save();
      return { ...updated };
    }

    const created = this._normalizeService({
      ...payload,
      id: crypto.randomUUID(),
      createdAt: Date.now()
    });
    this.data.services.push(created);
    this._save();
    return { ...created };
  }

  deleteService(id) {
    const before = this.data.services.length;
    this.data.services = this.data.services.filter((s) => s.id !== id);
    if (this.data.services.length !== before) {
      this._save();
      return true;
    }
    return false;
  }

  updateSettings(partial) {
    this.data.settings = {
      ...this.data.settings,
      ...partial
    };
    this._save();
    return { ...this.data.settings };
  }

  importServices(servicesList, replace = false) {
    if (!Array.isArray(servicesList)) {
      throw new Error('Invalid services array');
    }
    const normalized = servicesList
      .filter((s) => s && typeof s.command === 'string' && s.command.trim())
      .map((s) => this._normalizeService({ ...s, id: replace ? s.id : undefined }));

    if (replace) {
      this.data.services = normalized;
    } else {
      this.data.services.push(...normalized);
    }
    this._save();
    return this.getAll();
  }
}

module.exports = { ServiceStore };
