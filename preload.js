'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jp', {
  store: {
    get: () => ipcRenderer.invoke('store:get'),
    set: (data) => ipcRenderer.invoke('store:set', data),
    demo: () => ipcRenderer.invoke('store:demo'),
    clear: () => ipcRenderer.invoke('store:clear'),
    importFile: () => ipcRenderer.invoke('store:import')
  },
  sources: {
    search: (p) => ipcRenderer.invoke('sources:search', p),
    checkChannel: (name) => ipcRenderer.invoke('sources:checkChannel', name)
  },
  tg: {
    status: () => ipcRenderer.invoke('tg:status'), setApi: (a) => ipcRenderer.invoke('tg:setApi', a), qr: () => ipcRenderer.invoke('tg:qr'), qrCancel: () => ipcRenderer.invoke('tg:qrCancel'),
    phone: (phone) => ipcRenderer.invoke('tg:phone', { phone }), code: (code) => ipcRenderer.invoke('tg:code', { code }), password: (password) => ipcRenderer.invoke('tg:password', { password }),
    logout: () => ipcRenderer.invoke('tg:logout'), join: (names) => ipcRenderer.invoke('tg:join', { names }),
    onEvent: (cb) => { const h = (e, d) => cb(d); ipcRenderer.on('tg:event', h); return () => ipcRenderer.removeListener('tg:event', h); }
  },
  browser: {
    open: (url, opts) => ipcRenderer.invoke('browser:open', url, opts),
    autoStart: (p) => ipcRenderer.invoke('auto:start', p),
    autoStop: () => ipcRenderer.invoke('auto:stop'),
    onAuto: (cb) => ipcRenderer.on('auto:event', (e, v) => cb(v)),
    clear: () => ipcRenderer.invoke('browser:clear'),
    onCaptured: (cb) => ipcRenderer.on('vacancy:captured', (e, v) => cb(v))
  },
  update: { check: () => ipcRenderer.invoke('update:check'), download: (a) => ipcRenderer.invoke('update:download', a), light: (a) => ipcRenderer.invoke('update:light', a), apply: () => ipcRenderer.invoke('update:apply') },
  ai: (payload) => ipcRenderer.invoke('ai:run', payload),
  aiTest: () => ipcRenderer.invoke('ai:test'),
  exportFile: (opts) => ipcRenderer.invoke('export:save', opts),
  openResume: () => ipcRenderer.invoke('dialog:openResume'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  version: () => ipcRenderer.invoke('app:version')
});
