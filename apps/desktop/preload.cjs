const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame && location.origin === 'http://127.0.0.1:35577') {
  let guard;
  ipcRenderer.on('update-guard', (_, id) => {
    let allowed = false;
    try { allowed = guard?.() === true; } catch {}
    ipcRenderer.send('update-guard-result', id, allowed);
  });
  contextBridge.exposeInMainWorld('forjaUpdates', {
    guard: callback => { guard = callback; },
    state: () => ipcRenderer.invoke('update', 'state'),
    option: (name, value) => ipcRenderer.invoke('update', 'option', name, value),
    check: () => ipcRenderer.invoke('update', 'check'),
    download: () => ipcRenderer.invoke('update', 'download'),
    later: () => ipcRenderer.invoke('update', 'later'),
    history: () => ipcRenderer.invoke('update', 'history'),
    install: () => ipcRenderer.invoke('update', 'install'),
    watch: callback => {
      const listener = (_, state) => callback(state);
      ipcRenderer.on('update-state', listener);
      return () => ipcRenderer.removeListener('update-state', listener);
    }
  });
}
