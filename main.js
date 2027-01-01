'use strict';

const updater = require('./updater');
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

const { runAI, testAI } = require('./ai');
const siteBrowser = require('./sitebrowser');
const { buildSeed, buildEmpty, normalize } = require('./seed');
const { searchAll, checkChannel } = require('./sources');
const { Tg } = require('./tg');

// Один экземпляр приложения — проверяем до любой инициализации
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;

const dataFile = () => path.join(app.getPath('userData'), 'jobpilot-data.json');
const backupFile = () => dataFile() + '.bak';

// ---- API-ключ шифруется средствами ОС (DPAPI на Windows, Keychain на macOS) ----
function encryptKey(data) {
  const out = JSON.parse(JSON.stringify(data));
  const ai = out.settings && out.settings.ai;
  if (ai && safeStorage.isEncryptionAvailable()) {
    if (ai.apiKey) { ai.apiKeyEnc = safeStorage.encryptString(ai.apiKey).toString('base64'); delete ai.apiKey; }
    if (ai.keys && Object.values(ai.keys).some(Boolean)) {
      ai.keysEnc = safeStorage.encryptString(JSON.stringify(ai.keys)).toString('base64');
      delete ai.keys;
    }
  }
  const src = out.settings && out.settings.sources;
  if (src && src.joobleKey && safeStorage.isEncryptionAvailable()) { src.joobleKeyEnc = safeStorage.encryptString(src.joobleKey).toString('base64'); delete src.joobleKey; }
  const up = out.settings && out.settings.update;
  if (up && up.token && safeStorage.isEncryptionAvailable()) { up.tokenEnc = safeStorage.encryptString(up.token).toString('base64'); delete up.token; }
  return out;
}
function decryptKey(data) {
  const ai = data.settings && data.settings.ai;
  if (ai && ai.apiKeyEnc) {
    try { ai.apiKey = safeStorage.decryptString(Buffer.from(ai.apiKeyEnc, 'base64')); } catch (e) { ai.apiKey = ''; }
    delete ai.apiKeyEnc;
  }
  if (ai && ai.keysEnc) {
    try { ai.keys = JSON.parse(safeStorage.decryptString(Buffer.from(ai.keysEnc, 'base64'))); } catch (e) { ai.keys = {}; }
    delete ai.keysEnc;
  }
  const upd = data.settings && data.settings.update;
  if (upd && upd.tokenEnc) { try { upd.token = safeStorage.decryptString(Buffer.from(upd.tokenEnc, 'base64')); } catch (e) { upd.token = ''; } delete upd.tokenEnc; }
  const src = data.settings && data.settings.sources;
  if (src && src.joobleKeyEnc) {
    try { src.joobleKey = safeStorage.decryptString(Buffer.from(src.joobleKeyEnc, 'base64')); } catch (e) { src.joobleKey = ''; }
    delete src.joobleKeyEnc;
  }
  return data;
}

function readJson(fp) {
  return JSON.parse(fs.readFileSync(fp, 'utf8'));
}

let loadNotice = null;

function loadStore() {
  const fp = dataFile();
  if (fs.existsSync(fp)) {
    try {
      return decryptKey(normalize(readJson(fp)));
    } catch (e) {
      // Файл повреждён: не затираем, а откладываем в сторону и пробуем резервную копию
      const broken = fp.replace(/\.json$/, '') + '.broken-' + Date.now() + '.json';
      try { fs.copyFileSync(fp, broken); } catch (_) { /* ignore */ }
      if (fs.existsSync(backupFile())) {
        try {
          const restored = decryptKey(normalize(readJson(backupFile())));
          loadNotice = 'Файл данных был повреждён — восстановлена резервная копия. Повреждённый файл сохранён: ' + path.basename(broken);
          saveStore(restored);
          return restored;
        } catch (_) { /* fallthrough */ }
      }
      loadNotice = 'Файл данных повреждён и не читается. Он сохранён как ' + path.basename(broken) + ', начат новый профиль.';
    }
  }
  const empty = buildEmpty();
  saveStore(empty);
  return empty;
}

function saveStore(data) {
  try {
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    const clean = normalize(data);
    const json = JSON.stringify(encryptKey(clean), null, 2);
    const fp = dataFile();
    const tmp = fp + '.tmp';
    fs.writeFileSync(tmp, json, 'utf8');
    if (fs.existsSync(fp)) { try { fs.copyFileSync(fp, backupFile()); } catch (_) { /* ignore */ } }
    fs.renameSync(tmp, fp);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e && e.message || e) };
  }
}

const isWebUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#F8F9FA',
    show: false,
    title: 'JobPilot',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (isWebUrl(url)) shell.openExternal(url); }
  });
}

// ---- Импорт текста резюме: TXT / MD / DOCX ----
function readZipEntry(buf, name) {
  // минимальный ZIP-ридер: центральный каталог → нужный файл → inflate
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Файл DOCX повреждён');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const fname = buf.slice(p + 46, p + 46 + nlen).toString('utf8');
    if (fname === name) {
      const lnlen = buf.readUInt16LE(local + 26), lxlen = buf.readUInt16LE(local + 28);
      const start = local + 30 + lnlen + lxlen;
      const data = buf.slice(start, start + csize);
      return method === 0 ? data : zlib.inflateRawSync(data);
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('В DOCX не найден текст документа');
}

function docxToText(fp) {
  const xml = readZipEntry(fs.readFileSync(fp), 'word/document.xml').toString('utf8');
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function pickFile(title, filters) {
  const res = await dialog.showOpenDialog(mainWindow, { title, properties: ['openFile'], filters });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
}

// ---- IPC ----
function registerIpc() {
  ipcMain.handle('store:get', () => {
    const data = loadStore();
    if (loadNotice) { data._notice = loadNotice; loadNotice = null; }
    return data;
  });
  ipcMain.handle('store:set', (e, data) => saveStore(data));
  ipcMain.handle('store:demo', () => { const seed = normalize(buildSeed()); const r = saveStore(seed); return r.ok ? seed : null; });
  ipcMain.handle('store:clear', () => { const empty = buildEmpty(); const r = saveStore(empty); return r.ok ? empty : null; });

  ipcMain.handle('store:import', async () => {
    const fp = await pickFile('Импорт данных JobPilot', [{ name: 'JSON', extensions: ['json'] }]);
    if (!fp) return { canceled: true };
    try {
      const data = normalize(readJson(fp));
      // ключ из чужого файла не переносим — он мог быть зашифрован на другом компьютере
      if (data.settings && data.settings.ai) { delete data.settings.ai.apiKeyEnc; delete data.settings.ai.keysEnc; }
      if (data.settings && data.settings.sources) { delete data.settings.sources.joobleKeyEnc; delete data.settings.sources.joobleKey; }
      const r = saveStore(data);
      if (!r.ok) return { ok: false, error: r.error };
      return { ok: true, data: decryptKey(data) };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });

  ipcMain.handle('ai:run', async (e, payload) => {
    try {
      const store = loadStore();
      const result = await runAI(payload || {}, store);
      return { ok: true, result };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  });

  // ---- Telegram-аккаунт (чтение закрытых групп и разделов) ----
  const tgFile = () => path.join(app.getPath('userData'), 'tg.json');
  const tgRead = () => { try { return JSON.parse(fs.readFileSync(tgFile(), 'utf8')); } catch (e) { return {}; } };
  const tgWrite = (o) => fs.writeFileSync(tgFile(), JSON.stringify(o));
  const enc = (v) => (v ? safeStorage.encryptString(v).toString('base64') : '');
  const dec = (v) => { try { return v ? safeStorage.decryptString(Buffer.from(v, 'base64')) : ''; } catch (e) { return ''; } };
  let tgc = null;
  const tgSend = (evt) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('tg:event', evt); };
  const tgBuild = () => { const f = tgRead(); return new Tg({ apiId: f.apiId, apiHash: dec(f.apiHashEnc), session: dec(f.sessionEnc), onSession: (str) => { const o = tgRead(); o.sessionEnc = enc(str); tgWrite(o); } }); };
  const tgGet = async () => { if (!tgc) { tgc = tgBuild(); await tgc.restore(); } return tgc; };
  const tgSafe = (fn) => async (e, a) => { try { return await fn(a || {}); } catch (err) { return { ok: false, error: String((err && (err.errorMessage || err.message)) || err) }; } };
  ipcMain.handle('tg:status', tgSafe(async () => { const f = tgRead(); const c = f.apiId && f.sessionEnc ? await tgGet() : tgc; return { ok: true, hasApi: !!(f.apiId && f.apiHashEnc), apiId: f.apiId || '', connected: !!(c && c.ready), me: c && c.ready ? c.me : null, encrypted: safeStorage.isEncryptionAvailable() }; }));
  ipcMain.handle('tg:setApi', tgSafe(async (a) => {
    if (a.reset) { if (tgc) { try { await tgc.logout(); } catch (e) { /* ничего */ } tgc = null; } try { fs.unlinkSync(tgFile()); } catch (e) { /* нет файла */ } return { ok: true }; }
    const id = parseInt(a.apiId, 10); const hash = String(a.apiHash || '').trim();
    if (!id || !/^[0-9a-f]{32}$/i.test(hash)) return { ok: false, error: 'api_id — число, api_hash — 32 символа (буквы a-f и цифры)' };
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'на этом компьютере нельзя зашифровать данные, вход в Telegram отключён' };
    if (tgc) { try { await tgc.logout(); } catch (e) { /* ничего */ } tgc = null; }
    tgWrite({ apiId: id, apiHashEnc: enc(hash), sessionEnc: '' }); return { ok: true };
  }));
  ipcMain.handle('tg:qr', tgSafe(async () => {
    const c = tgc = tgBuild(); const QR = require('qrcode');
    c.qrLogin({
      qr: async (url) => { try { tgSend({ type: 'qr', img: await QR.toDataURL(url, { width: 240, margin: 1 }) }); } catch (e) { /* ничего */ } },
      password: () => tgSend({ type: 'password' }),
      error: (m) => tgSend({ type: 'error', error: m })
    }).then((me) => tgSend({ type: 'ok', me })).catch((err) => { if (!/QR_CANCELLED/.test(String(err && err.message))) tgSend({ type: 'error', error: String((err && (err.errorMessage || err.message)) || err) }); });
    return { ok: true };
  }));
  ipcMain.handle('tg:qrCancel', tgSafe(async () => { if (tgc) tgc.cancelQr(); return { ok: true }; }));
  ipcMain.handle('tg:phone', tgSafe(async (a) => { tgc = tgBuild(); const r = await tgc.sendCode(a.phone); return { ok: true, viaApp: r.viaApp }; }));
  ipcMain.handle('tg:code', tgSafe(async (a) => { const r = await tgc.signInCode(a.code); return r.needPassword ? { ok: true, needPassword: true } : { ok: true, me: r.me }; }));
  ipcMain.handle('tg:password', tgSafe(async (a) => {
    if (tgc && tgc.givePassword(a.password)) return { ok: true, pending: true };
    const r = await tgc.signInPassword(a.password); return { ok: true, me: r.me };
  }));
  ipcMain.handle('tg:logout', tgSafe(async () => { const c = await tgGet(); await c.logout(); tgc = null; const o = tgRead(); o.sessionEnc = ''; tgWrite(o); return { ok: true }; }));
  ipcMain.handle('tg:join', tgSafe(async (a) => {
    const c = await tgGet(); if (!c.ready) return { ok: false, error: 'Telegram не подключён' };
    const names = (Array.isArray(a.names) ? a.names : []).map(String).filter((n) => /^[A-Za-z0-9_]{4,32}$/.test(n)).slice(0, 30);
    const day = new Date().toISOString().slice(0, 10); const f = tgRead(); const used = f.joinDay === day ? (f.joinN || 0) : 0; const left = Math.max(0, 20 - used);
    const todo = names.slice(0, left); const results = {}; let n = used;
    for (let i = 0; i < todo.length; i++) {
      const r = await c.join(todo[i]); results[todo[i]] = r; if (r.ok && !r.already) n++;
      tgSend({ type: 'join', name: todo[i], result: r, done: i + 1, total: todo.length });
      if (r.wait || r.full) break;
      if (i < todo.length - 1) await new Promise((res) => setTimeout(res, 15000 + Math.random() * 20000));
    }
    const g = tgRead(); g.joinDay = day; g.joinN = n; tgWrite(g);
    return { ok: true, results, skipped: names.length - todo.length, limit: 20 };
  }));

  ipcMain.handle('sources:search', async (e, p) => {
    try {
      const store = loadStore();
      const src = (store.settings && store.settings.sources) || {};
      const r = await searchAll({ queries: (p && p.queries) || [], days: (p && p.days) || 7, onlyRemote: !!(p && p.onlyRemote), sites: src.sites || [], channels: src.channels || [], joobleKey: src.joobleKey || '', tg: tgc && tgc.ready ? tgc : (tgRead().sessionEnc ? await tgGet() : null) });
      return { ok: true, items: r.items, status: r.status };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });
  ipcMain.handle('browser:open', (e, url, opts) => {
    try {
      const panel = Array.isArray(opts && opts.panel) ? opts.panel.slice(0, 40).map((p) => ({ label: String(p.label || '').slice(0, 60), value: String(p.value || '').slice(0, 6000), en: p.en ? String(p.en).slice(0, 6000) : undefined })).filter((p) => p.label && p.value) : [];
      siteBrowser.open(String(url || ''), (v) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('vacancy:captured', v); }, panel.length ? { panel, ai: (payload) => runAI(payload, loadStore()) } : { panel });
      return { ok: true };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });
  ipcMain.handle('auto:start', async (e, p) => {
    if (siteBrowser.isAutoRunning()) return { ok: false, error: 'Автоотклик уже идёт' };
    const items = Array.isArray(p && p.items) ? p.items.slice(0, 50).filter((x) => x && /^https:\/\/([a-z0-9-]+\.)?hh\.ru\//i.test(String(x.url || ''))).map((x) => ({ id: String(x.id), url: String(x.url), letter: String(x.letter || '').slice(0, 4000) })) : [];
    const send = (evt) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('auto:event', evt); };
    siteBrowser.runAuto({ items, settings: (p && p.settings) || {}, sentToday: Number(p && p.sentToday) || 0 }, send).then((r) => send({ type: 'end', ...r })).catch((err) => send({ type: 'end', reason: String(err && err.message || err) }));
    return { ok: true };
  });
  ipcMain.handle('auto:stop', () => siteBrowser.stopAuto());
  const updToken = () => { const u = (loadStore().settings || {}).update || {}; return String(u.token || ''); };
  // Лёгкое обновление: только установленная версия для Windows (не portable), папка программы доступна на запись
  const asarPath = () => path.join(process.resourcesPath, 'app.asar');
  const canLight = () => { try { if (process.platform !== 'win32' || !app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return false; fs.accessSync(process.resourcesPath, fs.constants.W_OK); return fs.existsSync(asarPath()); } catch (e) { return false; } };
  let staged = null;
  const applyStaged = (relaunch) => {
    if (!staged || !fs.existsSync(staged.file)) return false;
    const bat = path.join(app.getPath('temp'), 'jobpilot-update.bat'); const q = (x) => '"' + x + '"';
    fs.writeFileSync(bat, ['@echo off', 'set N=0', ':r', 'ping -n 2 127.0.0.1 >nul', 'copy /y ' + q(asarPath()) + ' ' + q(asarPath() + '.prev') + ' >nul 2>&1', 'move /y ' + q(staged.file) + ' ' + q(asarPath()) + ' >nul 2>&1',
      'if not errorlevel 1 goto done', 'set /a N+=1', 'if %N% lss 90 goto r', ':done', relaunch ? 'start "" ' + q(process.execPath) : 'rem', 'del "%~f0"'].join('\r\n'));
    require('child_process').spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    staged = null; return true;
  };
  app.on('will-quit', () => { try { applyStaged(false); } catch (e) { /* обновится при следующем обновлении */ } });
  ipcMain.handle('update:check', async () => updater.check({ current: app.getVersion(), token: updToken(), platform: process.platform, arch: process.arch, portable: !!process.env.PORTABLE_EXECUTABLE_DIR, electron: process.versions.electron, canLight: canLight() }));
  ipcMain.handle('update:light', async (e, a) => {
    try {
      if (!canLight()) throw new Error('лёгкое обновление здесь недоступно');
      const dest = asarPath() + '.new';
      const info = await updater.downloadLight({ apiUrl: a && a.apiUrl, size: Number(a && a.size) || 0, token: updToken(), dest, expectVersion: a && a.version }, fs);
      staged = { file: dest, version: info.version };
      return { ok: true, version: info.version };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });
  ipcMain.handle('update:apply', async () => { if (!staged) return { ok: false, error: 'нет скачанного обновления' }; applyStaged(true); setTimeout(() => app.quit(), 200); return { ok: true }; });
  ipcMain.handle('update:download', async (e, a) => {
    try {
      const file = await updater.download({ apiUrl: a && a.apiUrl, name: a && a.name, size: Number(a && a.size) || 0, token: updToken(), dir: app.getPath('downloads') }, fs, path);
      shell.showItemInFolder(file);
      return { ok: true, file };
    } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });
  ipcMain.handle('browser:clear', async () => { await siteBrowser.clearSession(); return { ok: true }; });
  ipcMain.handle('sources:checkChannel', async (e, name) => checkChannel(String(name || ''), undefined, tgc && tgc.ready ? tgc : null));

  ipcMain.handle('ai:test', async () => {
    try { return await testAI(loadStore()); } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });

  ipcMain.handle('export:save', async (e, opts) => {
    try { return await doExport(opts || {}); } catch (err) { return { ok: false, error: String(err && err.message || err) }; }
  });

  ipcMain.handle('dialog:openResume', async () => {
    const fp = await pickFile('Импорт резюме', [
      { name: 'Резюме (DOCX, TXT, MD)', extensions: ['docx', 'txt', 'md', 'markdown'] },
      { name: 'Все файлы', extensions: ['*'] }
    ]);
    if (!fp) return { canceled: true };
    const name = path.basename(fp);
    try {
      const ext = path.extname(fp).toLowerCase();
      if (ext === '.pdf') return { canceled: false, name, error: 'PDF пока не поддерживается — сохраните резюме как DOCX или TXT.' };
      if (ext === '.doc') return { canceled: false, name, error: 'Старый формат DOC не поддерживается — сохраните как DOCX.' };
      const text = ext === '.docx' ? docxToText(fp) : fs.readFileSync(fp, 'utf8');
      return { canceled: false, name, text };
    } catch (err) {
      return { canceled: false, name, error: String(err && err.message || err) };
    }
  });

  ipcMain.handle('app:openExternal', (e, url) => {
    if (isWebUrl(url)) shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle('app:version', () => ({ version: app.getVersion(), electron: process.versions.electron, dataPath: dataFile() }));
}

async function doExport(opts) {
  const { kind = 'text', filename = 'export', content = '' } = opts;
  const filters = {
    text: [{ name: 'Текстовый файл', extensions: ['txt'] }],
    markdown: [{ name: 'Markdown', extensions: ['md'] }],
    csv: [{ name: 'CSV', extensions: ['csv'] }],
    json: [{ name: 'JSON', extensions: ['json'] }],
    html: [{ name: 'HTML', extensions: ['html'] }],
    pdf: [{ name: 'PDF', extensions: ['pdf'] }]
  }[kind] || [{ name: 'Файл', extensions: ['*'] }];

  const res = await dialog.showSaveDialog(mainWindow, { title: 'Сохранить', defaultPath: filename, filters });
  if (res.canceled || !res.filePath) return { canceled: true };
  const fp = res.filePath;

  if (kind === 'pdf') {
    const buf = await htmlToPdf(content);
    fs.writeFileSync(fp, buf);
    return { ok: true, path: fp };
  }
  fs.writeFileSync(fp, content, 'utf8');
  return { ok: true, path: fp };
}

function htmlToPdf(html) {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({ show: false, width: 800, height: 1100, webPreferences: { sandbox: true, javascript: false } });
    const full = `<!doctype html><html><head><meta charset="utf-8"><style>
      body{font-family:'Segoe UI',system-ui,sans-serif;color:#1A1B23;margin:0;padding:40px;font-size:13px;line-height:1.5}
      h1{font-size:22px;margin:0 0 4px} h2{font-size:15px;margin:18px 0 6px;color:#3B5BDB}
      .muted{color:#495057} .row{display:flex;justify-content:space-between}
      ul{margin:4px 0;padding-left:18px} .tag{display:inline-block;background:#EEEDF8;border-radius:8px;padding:2px 8px;margin:2px;font-size:12px}
    </style></head><body>${html}</body></html>`;
    win.webContents.once('did-finish-load', async () => {
      try { resolve(await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })); }
      catch (e) { reject(e); }
      finally { win.destroy(); }
    });
    win.webContents.once('did-fail-load', (e, code, desc) => { win.destroy(); reject(new Error(desc)); });
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(full));
  });
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  registerIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
