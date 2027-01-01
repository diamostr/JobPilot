'use strict';
/* Проверка и загрузка обновлений из GitHub Releases (diamostr/JobPilot).
   Репозиторий приватный: для проверки нужен токен GitHub (fine-grained, только чтение содержимого этого репозитория).
   Лёгкое обновление (Windows, обычная установка): скачивается только app.asar (несколько МБ), main.js подменяет его после закрытия приложения.
   Для portable, macOS и смены версии Electron — как раньше: скачивается установщик, запускаете вы. */
const REPO = 'diamostr/JobPilot';

const verParts = (v) => String(v || '').replace(/^v/i, '').split('-')[0].split('.').map((x) => parseInt(x, 10) || 0);
function isNewer(latest, current) {
  const a = verParts(latest), b = verParts(current);
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) > (b[i] || 0)) return true; if ((a[i] || 0) < (b[i] || 0)) return false; }
  return false;
}

// Какой файл из релиза нужен этой системе
function pickAsset(assets, { platform, arch, portable }) {
  const list = Array.isArray(assets) ? assets : [];
  const by = (re) => list.find((a) => a && re.test(a.name || ''));
  if (platform === 'win32') return (portable ? by(/Portable.*\.exe$/i) : by(/Setup.*\.exe$/i)) || by(/\.exe$/i) || null;
  if (platform === 'darwin') return by(new RegExp('mac-' + (arch === 'arm64' ? 'arm64' : 'x64') + '\\.dmg$', 'i')) || by(/\.dmg$/i) || null;
  return null;
}

const headers = (token, accept) => Object.assign({ 'User-Agent': 'JobPilot-updater', Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, token ? { Authorization: 'Bearer ' + token } : {});

// Лёгкий файл кода: JobPilot-app-<версия>-electron<версия Electron>.asar; подходит, если версия Electron та же по мажору
function pickLight(assets, electron) {
  const maj = String(electron || '').split('.')[0];
  const a = (Array.isArray(assets) ? assets : []).find((x) => x && /^JobPilot-app-[\d.]+-electron(\d+)[\d.]*\.asar$/.test(x.name || '') && RegExp.$1 === maj);
  return a || null;
}

async function check({ current, token, platform, arch, portable, electron, canLight }, fetchFn) {
  // Clean open-source snapshot: no live release endpoint until one is configured.
  if (!fetchFn) return { ok: false, error: 'Автообновление отключено в исходной версии.' };
  const f = fetchFn || fetch;
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await f('https://api.github.com/repos/' + REPO + '/releases/latest', { headers: headers(token), signal: ctl.signal });
    if (res.status === 404) return { ok: false, error: token ? 'релизы не найдены: проверьте токен (нужен доступ к репозиторию ' + REPO + ')' : 'репозиторий закрытый: вставьте токен GitHub в настройках обновления' };
    if (res.status === 401 || res.status === 403) return { ok: false, error: res.status === 403 ? 'GitHub отклонил запрос (лимит или права токена)' : 'токен GitHub не подошёл' };
    if (!res.ok) return { ok: false, error: 'GitHub ответил ' + res.status };
    const j = await res.json();
    const latest = String(j.tag_name || '').replace(/^v/i, '');
    const asset = pickAsset(j.assets, { platform, arch, portable });
    return { ok: true, current, latest, newer: isNewer(latest, current), notes: String(j.body || '').slice(0, 1500), page: String(j.html_url || ''), asset: asset ? { name: asset.name, size: asset.size, apiUrl: asset.url } : null, light: canLight && platform === 'win32' ? ((x) => (x ? { name: x.name, size: x.size, apiUrl: x.url } : null))(pickLight(j.assets, electron)) : null };
  } catch (e) {
    return { ok: false, error: e && e.name === 'AbortError' ? 'GitHub не ответил за 15 секунд' : 'нет соединения с GitHub' };
  } finally { clearTimeout(t); }
}

// Скачивает файл установщика. Адрес принимаем только из ответа GitHub API нашего репозитория.
async function download({ apiUrl, name, token, dir, size }, fs, path, fetchFn) {
  if (!fetchFn) throw new Error('Автообновление отключено в исходной версии.');
  const f = fetchFn || fetch;
  if (!new RegExp('^https://api\\.github\\.com/repos/' + REPO + '/releases/assets/\\d+$').test(String(apiUrl || ''))) throw new Error('неожиданный адрес загрузки');
  const safe = path.basename(String(name || '')).replace(/[^\w.\-]+/g, '_');
  if (!/\.(exe|dmg|zip)$/i.test(safe)) throw new Error('неожиданный тип файла');
  const res = await f(apiUrl, { headers: headers(token, 'application/octet-stream'), redirect: 'follow' });
  if (!res.ok) throw new Error('GitHub ответил ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024 * 1024 || (size && Math.abs(buf.length - size) > 1024)) throw new Error('файл скачался не полностью');
  const target = path.join(dir, safe);
  fs.writeFileSync(target, buf);
  return target;
}

// Разбор заголовка asar: возвращает версию из package.json внутри архива и список файлов верхнего уровня
function asarInfo(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 64 || buf.readUInt32LE(0) !== 4) throw new Error('это не архив приложения');
  const hs = buf.readUInt32LE(4), len = buf.readUInt32LE(12);
  if (len <= 0 || 16 + len > buf.length || hs > buf.length) throw new Error('повреждённый заголовок архива');
  const head = JSON.parse(buf.slice(16, 16 + len).toString('utf8'));
  const f = head.files && head.files['package.json'];
  if (!f || !head.files['main.js'] || !head.files['tg.js']) throw new Error('в архиве нет файлов приложения');
  const start = 8 + hs + Number(f.offset);
  if (start + f.size > buf.length) throw new Error('архив обрезан');
  const pkg = JSON.parse(buf.slice(start, start + f.size).toString('utf8'));
  return { version: String(pkg.version || ''), name: String(pkg.name || ''), files: Object.keys(head.files) };
}

// Скачивает лёгкий app.asar во временный файл рядом с рабочим и проверяет его. Адрес — только из ответа GitHub API нашего репозитория.
async function downloadLight({ apiUrl, size, token, dest, expectVersion }, fs, fetchFn) {
  if (!fetchFn) throw new Error('Автообновление отключено в исходной версии.');
  const f = fetchFn || fetch;
  if (!new RegExp('^https://api\\.github\\.com/repos/' + REPO + '/releases/assets/\\d+$').test(String(apiUrl || ''))) throw new Error('неожиданный адрес загрузки');
  const res = await f(apiUrl, { headers: headers(token, 'application/octet-stream'), redirect: 'follow' });
  if (!res.ok) throw new Error('GitHub ответил ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100 * 1024 || (size && Math.abs(buf.length - size) > 64)) throw new Error('файл скачался не полностью');
  const info = asarInfo(buf);
  if (info.name !== 'jobpilot') throw new Error('архив не от JobPilot');
  if (expectVersion && info.version !== String(expectVersion).replace(/^v/i, '')) throw new Error('версия в архиве (' + info.version + ') не совпадает с релизом');
  fs.writeFileSync(dest, buf);
  return info;
}

module.exports = { isNewer, pickAsset, pickLight, check, download, downloadLight, asarInfo, REPO };
