import { app, ipcMain, shell } from 'electron';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { Updates, windowsLauncher } from './updates.mjs';
import { releases, validVersion } from './update-feed.mjs';

const root = dirname(process.execPath);
export async function isInstalled() {
  if (process.platform !== 'win32' || !app.isPackaged || !validVersion(app.getVersion())) return false;
  const installed = await readFile(join(root, 'forja-installed.txt'), 'utf8').catch(() => '');
  return installed.trim() === app.getVersion();
}

export function attachUpdates(window, origin) {
  const dir = join(app.getPath('userData'), 'updates');
  const trusted = event => !window.isDestroyed() && event.sender === window.webContents
    && event.senderFrame && event.senderFrame === window.webContents.mainFrame
    && new URL(event.senderFrame.url).origin === origin;
  const send = (name, data) => {
    if (!window.isDestroyed() && window.webContents.getURL().startsWith(origin + '/'))
      window.webContents.send(name, data);
  };
  const manager = new Updates({ version: app.getVersion(), dir, launch: windowsLauncher(dir, root),
    notify: state => send('update-state', state) });
  const init = manager.act('init');

  // Ask for a fresh safety check immediately before handing over to Windows.
  // If the app is still booting or the renderer cannot answer, defer installation.
  function safe() {
    return new Promise(resolve => {
      const id = randomUUID();
      function finish(value) {
        clearTimeout(timeout);
        ipcMain.off('update-guard-result', receive);
        resolve(value);
      }
      function receive(event, ticket, allowed) {
        if (id === ticket && trusted(event)) finish(allowed === true);
      }
      const timeout = setTimeout(() => finish(false), 1800);
      ipcMain.on('update-guard-result', receive);
      send('update-guard', id);
    });
  }

  let closing = false, handedOff = false;
  async function apply(restart) {
    if (closing) return false;
    closing = true;
    handedOff = await manager.install(restart, safe);
    closing = false;
    if (!window.isDestroyed() && (handedOff || !restart)) {
      window.off('close', close);
      window.close();
    }
    return handedOff;
  }
  function close(event) {
    if (handedOff || (!closing && !manager.onClose)) return;
    event.preventDefault();
    if (!closing) void apply(false);
  }
  window.on('close', close);

  ipcMain.handle('update', async (event, action, name, value) => {
    if (!trusted(event)) throw new Error('invalid sender');
    await init;
    if (action === 'state') return manager.state;
    if (action === 'history') return shell.openExternal(releases);
    if (action === 'install') return apply(true);
    if (action === 'option' && (typeof name !== 'string' || typeof value !== 'boolean')) return false;
    if (['option', 'download', 'later', 'check'].includes(action)) return manager.act(action, name, value);
    return false;
  });
  const check = async () => { await init; await manager.act('scheduled'); };
  const first = setTimeout(check, 5000);
  const daily = setInterval(check, 24 * 60 * 60 * 1000);
  window.once('closed', () => {
    clearTimeout(first);
    clearInterval(daily);
    ipcMain.removeHandler('update');
  });
}
