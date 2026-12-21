import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { compare, discover, download, fingerprint, installer, IntegrityError, readManifest } from './update-feed.mjs';

const defaults = { auto: true, download: true, onClose: true, beta: false };
const read = async path => JSON.parse(await readFile(path, 'utf8').catch(() => 'null'));
async function save(path, value) {
  await writeFile(path + '.tmp', JSON.stringify(value), { mode: 0o600 });
  await rename(path + '.tmp', path);
}

export class Updates {
  constructor({ dir, version, notify, get, key, launch }) {
    this.dir = dir;
    this.get = get;
    this.key = key;
    this.notify = notify;
    this.launch = launch;
    this.path = join(dir, installer);
    this.preferences = join(dir, 'preferences.json');
    this.cached = join(dir, 'download.json');
    this.pending = join(dir, 'installing.json');
    this.state = { version, prefs: { ...defaults }, phase: 'idle', checked: 0, offer: null,
      progress: 0, error: null, later: false };
  }
  patch(fields) {
    this.state = { ...this.state, ...fields };
    this.notify(this.state);
  }
  get ready() { return this.state.phase === 'ready'; }
  get onClose() { return this.ready && this.state.prefs.onClose && !this.state.later; }
  allowed(m) {
    return (this.state.prefs.beta || !m.version.includes('-')) && compare(m.version, this.state.version) > 0;
  }
  async restore() {
    await mkdir(this.dir, { recursive: true });
    const saved = await read(this.preferences);
    for (const k of Object.keys(defaults)) {
      if (typeof saved?.[k] === 'boolean') this.state.prefs[k] = saved[k];
    }
    const pending = await read(this.pending);
    const cached = await read(this.cached);
    await rm(this.path + '.part', { force: true });
    if (!cached) return;
    const m = readManifest(cached, this.key);
    if (!this.allowed(m)) return this.clear();
    if (pending === m.version) {
      // A failed installer must not loop every time the current release closes.
      this.failedVersion = m.version;
      this.envelope = cached;
      this.patch({ phase: 'available', offer: m, error: 'install', later: true });
      return;
    }
    const file = await fingerprint(this.path);
    if (file.bytes !== m.bytes || file.sha256 !== m.sha256) {
      await this.clear();
      throw new IntegrityError();
    }
    this.envelope = cached;
    this.patch({ phase: 'ready', progress: 100, offer: m });
  }
  async clear() {
    this.envelope = undefined;
    this.patch({ offer: null, phase: 'idle', progress: 0, error: null, later: false });
    await rm(this.cached, { force: true });
    await rm(this.pending, { force: true });
    await rm(this.path, { force: true });
  }
  async check(manual) {
    const before = this.state.phase;
    this.patch({ phase: 'checking', error: null });
    try {
      const signed = await discover(this.state.prefs.beta, this.get, this.key);
      const m = readManifest(signed, this.key);
      const current = this.state.offer;
      this.patch({ checked: Date.now() });
      if (!this.allowed(m) || (current && compare(m.version, current.version) < 0)) {
        this.patch({ phase: current ? before : 'current' });
        return;
      }
      if (current?.version === m.version && current.sha256 !== m.sha256) throw new IntegrityError();
      if (current?.version === m.version && before === 'ready') {
        this.patch({ phase: before, later: manual ? false : this.state.later });
        return;
      }
      if (current && current.version !== m.version) await this.clear();
      this.envelope = signed;
      const retry = this.failedVersion === m.version;
      this.patch({ offer: m, phase: 'available', later: retry, error: retry ? 'install' : null });
      if (this.state.prefs.download && !retry) await this.fetchInstaller();
    } catch (err) {
      if (err instanceof IntegrityError && before === 'ready') await this.clear();
      if (this.state.phase === 'checking') this.patch({ phase: before });
      throw err;
    }
  }
  async fetchInstaller() {
    const m = readManifest(this.envelope, this.key);
    if (!this.allowed(m)) throw new IntegrityError();
    this.patch({ phase: 'downloading', progress: 0, error: null, later: false });
    try {
      await download(m, this.path, progress => this.patch({ progress }), this.get);
      await save(this.cached, this.envelope);
      await rm(this.pending, { force: true });
      this.failedVersion = undefined;
      this.patch({ phase: 'ready' });
    } catch (err) {
      this.patch({ phase: 'available', progress: 0 });
      throw err;
    }
  }
  async act(action, name, value) {
    if (this.busy || this.state.phase === 'installing') return false;
    this.busy = true;
    try {
      if (action === 'init') await this.restore();
      else if (action === 'check' || (action === 'scheduled' && this.state.prefs.auto)) {
        await this.check(action === 'check');
      } else if (action === 'download' && this.state.phase === 'available') await this.fetchInstaller();
      else if (action === 'later') this.patch({ later: true });
      else if (action === 'option' && typeof name === 'string' && Object.hasOwn(defaults, name) && typeof value === 'boolean') {
        const prefs = { ...this.state.prefs, [name]: value };
        await save(this.preferences, prefs);
        this.patch({ prefs });
        if (name === 'beta') {
          if (this.state.offer && !this.allowed(this.state.offer)) await this.clear();
          if (prefs.auto) await this.check(false);
        }
        if (name === 'download' && value && this.state.phase === 'available') await this.fetchInstaller();
      } else return false;
      return true;
    } catch (error) {
      this.patch({ error: error instanceof IntegrityError ? 'invalid' :
        action === 'option' || action === 'init' ? 'storage' : 'network' });
      return false;
    } finally { this.busy = false; }
  }
  async install(restart, safe) {
    if (!this.ready || this.busy) return false;
    this.busy = true;
    this.patch({ phase: 'installing', error: null });
    try {
      const m = readManifest(this.envelope, this.key);
      if (!this.allowed(m)) throw new IntegrityError();
      const file = await fingerprint(this.path);
      if (file.bytes !== m.bytes || file.sha256 !== m.sha256) throw new IntegrityError();
      await save(this.pending, m.version);
      if (!await safe()) {
        await rm(this.pending, { force: true });
        this.patch({ phase: 'ready', error: 'blocked' });
        return false;
      }
      await this.launch(m, restart);
      return true;
    } catch (err) {
      await rm(this.pending, { force: true }).catch(() => {});
      if (err instanceof IntegrityError) {
        await this.clear().catch(() => {});
        this.patch({ error: 'invalid' });
      } else this.patch({ phase: 'ready', error: 'install', later: true });
      return false;
    } finally { this.busy = false; }
  }
}

export function windowsLauncher(dir, root) {
  return async (m, restart) => {
    const helper = join(dir, 'ForjaUpdate.exe');
    await copyFile(join(root, 'ForjaUpdate.exe'), helper);
    const proc = spawn(helper, [String(process.pid), root, m.version, m.sha256, restart ? 'restart' : 'close'],
      { cwd: dir, detached: true, stdio: 'ignore', windowsHide: true });
    await once(proc, 'spawn');
    proc.unref();
  };
}
