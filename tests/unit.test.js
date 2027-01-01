// Запуск: node tests/unit.test.js
const assert = require('assert'); const path = require('path'); const fs = require('fs'); const os = require('os');
const FF = require('../formfill'); const U = require('../updater'); const AI = require('../ai');
let n = 0; const t = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('PASS ' + name); }, (e) => { console.log('FAIL ' + name + ': ' + e.message); process.exitCode = 1; });
(async () => {
  await t('translit', () => { assert.strictEqual(FF.translit('Щербаков Юрий'), 'Shcherbakov Yuriy'); });
  await t('язык: .de + английский текст = en', () => assert.strictEqual(FF.detectLang({ host: 'x.de', text: 'We are hiring a product manager. '.repeat(10) }), 'en'));
  await t('язык: hh.ru = ru', () => assert.strictEqual(FF.detectLang({ host: 'hh.ru', text: '' }), 'ru'));
  await t('язык: русский текст на .com = ru', () => assert.strictEqual(FF.detectLang({ host: 'x.com', text: 'Мы ищем менеджера продукта. '.repeat(10) }), 'ru'));
  await t('язык: английский текст на .ru = en', () => assert.strictEqual(FF.detectLang({ host: 'x.ru', text: 'Apply for this job today. '.repeat(10) }), 'en'));
  await t('имя: ru остаётся, en латиницей', () => {
    const cv = { personal: { fullName: 'Иван Петров', city: 'Нижний Новгород' } };
    assert.strictEqual(FF.profileFor(cv, 'ru').fullName, 'Иван Петров'); assert.strictEqual(FF.profileFor(cv, 'en').fullName, 'Ivan Petrov');
  });
  await t('правила не трогают чекбоксы, company name, файлы', () => {
    const r = FF.ruleFill([{ i: 0, type: 'checkbox', label: 'Email me' }, { i: 1, type: 'text', label: 'Company name' }, { i: 2, type: 'file', label: 'Phone' }], { email: 'a@b', phone: '1', fullName: 'X Y', first: 'X', last: 'Y' });
    assert.strictEqual(r.length, 0);
  });
  await t('поля со страницы чистятся', () => { const f = FF.sanitizeFields([{ i: 1, type: 'evil', label: 'x'.repeat(999), options: new Array(100).fill('a') }]); assert.strictEqual(f[0].type, 'text'); assert.ok(f[0].label.length <= 240 && f[0].options.length <= 40); });
  await t('demo form.fill: контакты по правилам, остальное в вопросы', () => {
    const store = { cv: { personal: { fullName: 'Иван Петров', email: 'a@b.c' } }, conditions: {} };
    const r = AI.demo['form.fill']({ lang: 'en', fields: [{ i: 0, type: 'text', label: 'First name' }, { i: 1, type: 'text', label: 'Visa status' }] }, store);
    assert.strictEqual(r.answers[0].value, 'Ivan'); assert.strictEqual(r.ask[0].i, 1);
  });
  await t('версии', () => { assert.ok(U.isNewer('0.6.0', '0.5.0') && !U.isNewer('0.5.0', '0.5.0') && U.isNewer('0.10.0', '0.9.9') && !U.isNewer('0.5.0', '0.5.1')); });
  await t('выбор файла релиза', () => {
    const a = [{ name: 'JobPilot-Setup-0.6.0.exe' }, { name: 'JobPilot-Portable-0.6.0.exe' }, { name: 'JobPilot-0.6.0-mac-arm64.dmg' }, { name: 'JobPilot-0.6.0-mac-x64.dmg' }];
    assert.strictEqual(U.pickAsset(a, { platform: 'win32' }).name, 'JobPilot-Setup-0.6.0.exe'); assert.strictEqual(U.pickAsset(a, { platform: 'win32', portable: true }).name, 'JobPilot-Portable-0.6.0.exe');
    assert.strictEqual(U.pickAsset(a, { platform: 'darwin', arch: 'x64' }).name, 'JobPilot-0.6.0-mac-x64.dmg'); assert.strictEqual(U.pickAsset(a, { platform: 'linux' }), null);
  });
  await t('check: новая версия, 404 без токена', async () => {
    const ok = async () => ({ ok: true, status: 200, json: async () => ({ tag_name: 'v0.6.0', body: 'новое', html_url: 'https://github.com/diamostr/JobPilot/releases/tag/v0.6.0', assets: [{ name: 'JobPilot-Setup-0.6.0.exe', size: 99, url: 'https://api.github.com/repos/diamostr/JobPilot/releases/assets/1' }] }) });
    const r = await U.check({ current: '0.5.0', token: 't', platform: 'win32' }, ok); assert.ok(r.ok && r.newer && r.asset.name);
    const r2 = await U.check({ current: '0.5.0', token: '', platform: 'win32' }, async () => ({ ok: false, status: 404 })); assert.ok(!r2.ok && /токен/.test(r2.error));
  });
  await t('download: чужой адрес и тип файла запрещены, размер проверяется', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jp-')); const big = Buffer.alloc(2 * 1024 * 1024, 1);
    const f = async () => ({ ok: true, arrayBuffer: async () => big });
    await assert.rejects(U.download({ apiUrl: 'https://evil.com/x', name: 'a.exe', dir }, fs, path, f));
    await assert.rejects(U.download({ apiUrl: 'https://api.github.com/repos/diamostr/JobPilot/releases/assets/1', name: 'a.sh', dir }, fs, path, f));
    await assert.rejects(U.download({ apiUrl: 'https://api.github.com/repos/diamostr/JobPilot/releases/assets/1', name: 'a.exe', dir, size: 5 * 1024 * 1024 }, fs, path, f));
    const file = await U.download({ apiUrl: 'https://api.github.com/repos/diamostr/JobPilot/releases/assets/1', name: '../../a.exe', dir, size: big.length }, fs, path, f);
    assert.strictEqual(path.dirname(file), dir);
  });
  await t('seed: старые настройки получают новые каналы и площадки, выбор пользователя цел', () => {
    const S = require('./../seed');
    const old = S.buildEmpty(); old.settings.sources.channels = [{ name: 'product_jobs', group: 'Продакт', enabled: false, status: { ok: true, at: '2026-01-01' } }, { name: 'my_own_chan', group: 'Мои каналы', enabled: true, status: null }];
    old.settings.sources.sites = old.settings.sources.sites.slice(0, 3);
    const d = S.normalize(JSON.parse(JSON.stringify(old)));
    const ch = d.settings.sources.channels; const pj = ch.find((c) => c.name === 'product_jobs');
    assert.strictEqual(pj.enabled, false); assert.ok(pj.status.ok); assert.ok(ch.length > 250); assert.ok(ch.some((c) => c.name === 'my_own_chan' && c.enabled));
    assert.ok(d.settings.sources.sites.length >= 55 && d.settings.sources.sites.every((x) => x.region));
    assert.ok(new Set(ch.map((c) => c.name.toLowerCase())).size === ch.length, 'без дублей');
  });
  await t('checkChannel: давно молчащий и пустой — нерабочие', async () => {
    const SRC = require('../sources'); const mk = (d) => '<div class="tgme_widget_message_wrap"><div data-post="x/5"></div><time datetime="' + d + '"></time><div class="tgme_widget_message_text">' + 'Вакансия product manager '.repeat(5) + '</div></div>';
    const f = (h) => async () => ({ ok: true, status: 200, text: async () => h });
    assert.strictEqual((await SRC.checkChannel('abcde', f(mk('2020-01-01T10:00:00+00:00')))).stale, true);
    assert.strictEqual((await SRC.checkChannel('abcde', f(mk(new Date().toISOString())))).ok, true);
    assert.strictEqual((await SRC.checkChannel('abcde', f('<html></html>'))).ok, false);
  });
  await t('tg: выбор разделов форума — только вакансии; без них — всё кроме флуда', () => {
    const T = require('../tg');
    const a = T.pickTopics([{ id: 1, title: 'Флудилка' }, { id: 2, title: 'CV' }, { id: 3, title: 'Вакансии' }, { id: 4, title: 'Чат' }, { id: 5, title: 'Аналитика' }]);
    assert.deepStrictEqual(a.map((x) => x.id), [3]);
    const b = T.pickTopics([{ id: 1, title: 'Флудилка' }, { id: 7, title: 'Python' }, { id: 8, title: 'Design' }, { id: 4, title: 'Чат' }]);
    assert.deepStrictEqual(b.map((x) => x.id), [7, 8]);
  });
  await t('tg: сообщение → пост, ссылки без t.me', () => {
    const T = require('../tg'); const p = T.msgToPost({ id: 9, date: 1764800000, message: 'Вакансия Product Manager https://hh.ru/vacancy/1 и t.me/x', entities: [{ url: 'https://example.com/a' }] }, 'chan', 3);
    assert.strictEqual(p.post, 'chan/3/9'); assert.ok(p.links.includes('https://hh.ru/vacancy/1') && p.links.includes('https://example.com/a')); assert.strictEqual(T.msgToPost({ id: 1, message: '' }, 'c', 0), null);
  });
  await t('чтение форума через Telegram: вакансии берутся из нужного раздела', async () => {
    const SRC = require('../sources'); const T = require('../tg');
    const now = Math.floor(Date.now() / 1000); const txt = 'Ищем Product Manager в команду, удалённо, зарплата от 250 000 руб, пишите в личные сообщения';
    const api = { channels: { GetForumTopics: function (o) { Object.assign(this, o); } } };
    const client = { getEntity: async () => ({ className: 'Channel', forum: true, megagroup: true, left: false, title: 'Products Jobs' }),
      invoke: async () => ({ topics: [{ id: 1, title: 'Флудилка' }, { id: 3, title: 'Вакансии' }] }),
      getMessages: async (e, o) => (o.replyTo === 3 ? [{ id: 50, date: now - 3600, message: txt }] : [{ id: 60, date: now, message: 'флуд ' + txt }]) };
    const tg = new T.Tg({ apiId: 1, apiHash: 'x', lib: { Api: api } }); tg.client = client; tg.ready = true;
    const web = async (url) => ({ ok: true, status: 200, text: async () => (url.includes('/s/') ? '<html></html>' : '<html></html>') });
    const r = await SRC.fetchChannel(web, 'products_jobs', 7, ['product'], 1, tg);
    assert.strictEqual(r.via, 'tg'); assert.strictEqual(r.items.length, 1); assert.ok(r.items[0].url.endsWith('products_jobs/3/50'));
  });
  await t('группа без ленты: не «нерабочая», а «нужен вход»', async () => {
    const SRC = require('../sources');
    const f = async (url) => ({ ok: true, status: 200, text: async () => (url.includes('/s/') ? '<html></html>' : '<div class="tgme_page_extra">19 145 members, 8 692 online</div>') });
    const r = await SRC.checkChannel('products_jobs', f); assert.strictEqual(r.ok, false); assert.strictEqual(r.group, true); assert.strictEqual(r.needsLogin, true);
    const g = async () => ({ ok: true, status: 200, text: async () => '<html><title>Telegram: Contact @zzzz</title></html>' });
    const r2 = await SRC.checkChannel('zzzzzz', g); assert.strictEqual(r2.group, undefined); assert.strictEqual(r2.ok, false);
  });
  await t('сбой сети не отключает канал; старые статусы сбоя сети сбрасываются', async () => {
    const SRC = require('../sources'); const S = require('./../seed');
    const dead = async () => { const e = new Error('fetch failed'); e.cause = { code: 'ENOTFOUND' }; throw e; };
    const r = await SRC.checkChannel('product_jobs', dead); assert.strictEqual(r.ok, false); assert.strictEqual(r.retry, true);
    const old = S.buildEmpty(); old.settings.sources.channels = [{ name: 'product_jobs', group: 'x', enabled: false, status: { ok: false, error: 'нет соединения (ENOTFOUND)' } }, { name: 'zzzdead', group: 'x', enabled: false, status: { ok: false, error: 'канала с таким именем нет или он удалён' } }];
    const d = S.normalize(JSON.parse(JSON.stringify(old))); const a = d.settings.sources.channels.find((c) => c.name === 'product_jobs'); const z = d.settings.sources.channels.find((c) => c.name === 'zzzdead');
    assert.strictEqual(a.status, null); assert.ok(z.status && z.enabled === false);
  });
  await t('лёгкое обновление: выбор файла по Electron, разбор и проверка asar', async () => {
    const U = require('../updater'); const fs = require('fs'); const os = require('os'); const path = require('path');
    const assets = [{ name: 'JobPilot-Setup-0.8.1.exe' }, { name: 'JobPilot-app-0.8.1-electron45.5.0.asar', url: 'u', size: 1 }];
    assert.ok(U.pickLight(assets, '45.4.1')); assert.strictEqual(U.pickLight(assets, '46.0.0'), null); assert.strictEqual(U.pickLight([], '45.0.0'), null);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jpa-')); const src = path.join(dir, 'src'); fs.mkdirSync(src);
    fs.writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'jobpilot', version: '9.9.9' })); fs.writeFileSync(path.join(src, 'main.js'), '//'); fs.writeFileSync(path.join(src, 'tg.js'), '//'); fs.writeFileSync(path.join(src, 'big.bin'), Buffer.alloc(150 * 1024, 7));
    const asar = require('@electron/asar'); const out = path.join(dir, 'a.asar'); await asar.createPackage(src, out); const buf = fs.readFileSync(out);
    assert.strictEqual(U.asarInfo(buf).version, '9.9.9');
    assert.throws(() => U.asarInfo(Buffer.alloc(200)), /не архив/);
    const fake = (b) => async () => ({ ok: true, status: 200, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) });
    const dest = path.join(dir, 'app.asar.new'); const api = 'https://api.github.com/repos/diamostr/JobPilot/releases/assets/123';
    const info = await U.downloadLight({ apiUrl: api, size: buf.length, token: 't', dest, expectVersion: '9.9.9' }, fs, fake(buf)); assert.strictEqual(info.version, '9.9.9'); assert.ok(fs.existsSync(dest));
    fs.unlinkSync(dest);
    await assert.rejects(U.downloadLight({ apiUrl: api, size: buf.length, dest, expectVersion: '1.0.0' }, fs, fake(buf)), /не совпадает/);
    await assert.rejects(U.downloadLight({ apiUrl: 'https://evil.example/x', dest }, fs, fake(buf)), /адрес/);
    await assert.rejects(U.downloadLight({ apiUrl: api, size: 5, dest }, fs, fake(buf)), /не полностью/);
    assert.ok(!fs.existsSync(dest));
  });
  console.log(n + ' тестов');
})();
