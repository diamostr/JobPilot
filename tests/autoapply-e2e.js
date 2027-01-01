const { app, BrowserWindow } = require('electron');
const http = require('http');
const SB = require(require('path').join(__dirname, '..', 'sitebrowser.js'));
const AA = require(require('path').join(__dirname, '..', 'autoapply.js'));
const pageResp = (extra) => `<html><body><h1>Вакансия</h1><a data-qa="vacancy-response-link-top" href="#" id="r">Откликнуться</a><div id="pop" style="display:none"><textarea data-qa="vacancy-response-popup-form-letter-input"></textarea><button data-qa="vacancy-response-submit-popup" id="s">Откликнуться</button></div><div id="out"></div><script>
document.getElementById('r').onclick=(e)=>{e.preventDefault();${extra||"document.getElementById('pop').style.display='block'"}};
document.getElementById('s').onclick=()=>{window.__letter=document.querySelector('textarea').value;document.getElementById('out').textContent='Резюме доставлено';fetch('/log?l='+encodeURIComponent(window.__letter))};
</script></body></html>`;
const logs = [];
const srv = http.createServer((q, r) => {
  const u = q.url; r.setHeader('content-type', 'text/html; charset=utf-8');
  if (u.startsWith('/log')) { logs.push(decodeURIComponent(u.split('l=')[1])); return r.end('ok'); }
  if (u === '/v/1' || u === '/v/6') return r.end(pageResp());
  if (u === '/v/2') return r.end('<html><body><a data-qa="vacancy-response-link-view-topic">Вы откликнулись</a></body></html>');
  if (u === '/v/3') return r.end(pageResp("document.getElementById('out').textContent='Ответьте на вопросы работодателя'"));
  if (u === '/v/4') return r.end('<html><body><h1>Страница без кнопки</h1></body></html>');
  if (u === '/v/5') return r.end('<html><body>Подтвердите, что вы не робот (captcha)</body></html>');
  r.end('<html><body>home</body></html>');
}).listen(8899);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: true, width: 900, height: 700, webPreferences: { sandbox: true } });
  await win.loadURL('http://localhost:8899/');
  let stop = false; const events = [];
  const rng = () => Math.random();
  const base = SB.makeDriver(win.webContents, rng, () => stop);
  const driver = Object.assign({}, base, { sleep: (ms) => new Promise((r) => setTimeout(r, ms * 0.02)) });
  const t0 = Date.now();
  const mk = (n) => ({ id: 'v' + n, url: 'http://localhost:8899/v/' + n, letter: 'Здравствуйте! Меня заинтересовала вакансия №' + n + '. Опыт: Jira, Confluence.' });
  const res = await AA.run({ items: [mk(1), mk(2), mk(3), mk(4), mk(5), mk(6)], settings: { dailyLimit: 10, sessionLimit: 10, minDelaySec: 15, maxDelaySec: 20 }, driver, emit: (e) => events.push(e), sentToday: 0, now: () => new Date(2026, 11, 2, 12, 0) });
  console.log('RES1', JSON.stringify(res));
  console.log('EVENTS', JSON.stringify(events.map((e) => e.type === 'item' ? e.id + ':' + e.status : e.type + (e.reason ? '(' + e.reason + ')' : e.seconds ? '(' + e.seconds + 's)' : ''))));
  console.log('LOGS', JSON.stringify(logs));
  // вне рабочих часов
  const ev2 = []; const r2 = await AA.run({ items: [mk(1)], settings: {}, driver, emit: (e) => ev2.push(e), sentToday: 0, now: () => new Date(2026, 11, 2, 3, 0) });
  console.log('RES2', r2.reason);
  // лимит
  const r3 = await AA.run({ items: [mk(1)], settings: { dailyLimit: 5 }, driver, emit: () => {}, sentToday: 5, now: () => new Date(2026, 11, 2, 12, 0) });
  console.log('RES3', r3.reason);
  // ручной стоп посреди паузы
  stop = false; const ev4 = []; setTimeout(() => { stop = true; }, 300);
  const r4 = await AA.run({ items: [mk(1), mk(6)], settings: { minDelaySec: 15, maxDelaySec: 20 }, driver: Object.assign({}, base, { sleep: (ms) => new Promise((r) => setTimeout(r, ms * 0.1)) }), emit: (e) => ev4.push(e), sentToday: 0, now: () => new Date(2026, 11, 2, 12, 0) });
  console.log('RES4', r4.reason, JSON.stringify(ev4.map((e) => e.type + ':' + (e.status || ''))));
  // Панель вставки
  stop = false; await win.loadURL('http://localhost:8899/v/1');
  await win.webContents.executeJavaScript(SB.panelJs([{ label: 'Письмо', value: 'ТЕКСТ ПИСЬМА' }, { label: 'Навыки', value: 'Jira' }]));
  await win.webContents.executeJavaScript("document.getElementById('pop').style.display='block';document.querySelector('textarea').focus()");
  await win.webContents.executeJavaScript("document.querySelector('#jp-panel button').click()");
  console.log('PANEL', await win.webContents.executeJavaScript("document.querySelector('textarea').value"));
  srv.close(); app.quit();
});
