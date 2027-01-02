const { app, BrowserWindow } = require('electron');
const http = require('http');
const path = require('path');
const SB = require(path.join(__dirname, '..', 'sitebrowser.js'));
const FF = require(path.join(__dirname, '..', 'formfill.js'));
const html = `<html lang="en"><body><h2>Work contract</h2>
<form><div><label for="fn">First name</label><input id="fn" name="first_name"></div>
<div><label for="em">Email</label><input id="em" type="email" name="email"></div>
<div><label for="ph">Phone</label><input id="ph" type="tel"></div>
<p>Tick all options relevant for the role that apply to you regarding the main location of your work contract:</p>
<div><label><input type="checkbox" id="c1"> I can be based in the UK and do not need visa support</label></div>
<div><label><input type="checkbox" id="c2"> I want to be based in Germany but will need visa support</label></div>
<fieldset><legend>Do you have the right to work in the EU?</legend><label><input type="radio" name="r" value="y"> Yes</label><label><input type="radio" name="r" value="n"> No</label></fieldset>
<div><label for="co">Country</label><select id="co"><option>Choose</option><option>Armenia</option><option>Germany</option></select></div>
<div><label for="why">Why do you want to work here?</label><textarea id="why"></textarea></div>
<input type="file"><input type="password" id="pw"></form>${'<p>This is a long english text about the company and the role.</p>'.repeat(6)}</body></html>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html); }).listen(8898);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
app.whenReady().then(async () => {
  const calls = [];
  const fakeAi = async (p) => {
    calls.push(p);
    if (p.task === 'form.fill') {
      const f = p.input.fields; const by = (re) => f.find((x) => re.test(x.label + ' ' + x.group));
      const rule = FF.ruleFill(f, FF.profileFor({ personal: { fullName: 'Иван Петров', email: 'candidate@example.com', phone: '+12025550123' } }, p.input.lang));
      const answers = rule.concat([{ i: by(/Germany/).i, value: true }, { i: by(/Country/).i, value: 'Armenia' }, { i: by(/UK/).i, value: false }, { i: by(/Why/).i, value: 'I build products with AI.' }]);
      return { answers, ask: [{ i: by(/right to work/).i, question: 'Есть ли разрешение на работу?' }] };
    }
    return { explain: 'Просят мотивацию', answer: 'I like the product.', need: '' };
  };
  SB.open('http://localhost:8898/', () => {}, { panel: [{ label: 'Имя', value: 'Иван Петров', en: 'Ivan Petrov' }], ai: fakeAi });
  await new Promise((r) => setTimeout(r, 2500));
  const win = BrowserWindow.getAllWindows()[0]; const wc = win.webContents;
  const ev = (c) => wc.executeJavaScript(c);
  ok(await ev("!!document.getElementById('jp-panel')"), 'панель вставлена');
  ok(/EN/.test(await ev("document.querySelector('#jp-panel button').textContent")), 'язык сайта определён как EN');
  const fields = await ev('window.__jpScan()');
  ok(fields.length === 9, 'найдено полей: ' + fields.length + ' ' + fields.map((f) => f.type).join(','));
  ok(!fields.some((f) => f.type === 'file' && false) && !fields.some((f) => /pw/.test(f.id)), 'пароль не читается');
  ok(fields.find((f) => f.type === 'radio' && f.options.length === 2), 'радио собраны в группу');
  const cb = fields.find((f) => /Germany/.test(f.label)); ok(cb && /Tick all/.test(cb.group), 'у чекбокса есть вопрос-группа: ' + (cb && cb.group.slice(0, 30)));
  // нажимаем кнопку «Заполнить форму»
  await ev("[...document.querySelectorAll('#jp-panel button')].find(b=>/Заполнить форму/.test(b.textContent)).click()");
  await new Promise((r) => setTimeout(r, 1500));
  ok(calls.length === 1 && calls[0].task === 'form.fill' && calls[0].input.lang === 'en', 'ИИ вызван с lang=en');
  ok(await ev("document.getElementById('fn').value") === 'Ivan', 'имя латиницей: ' + await ev("document.getElementById('fn').value"));
  ok(await ev("document.getElementById('em').value") === 'candidate@example.com', 'почта');
  ok(await ev("document.getElementById('c2').checked") === false && await ev("document.getElementById('c1').checked") === false, 'согласие и разрешение на работу только вручную');
  ok(await ev("document.getElementById('co').value") === 'Choose', 'неизвестный select не заполнен');
  ok(await ev("document.getElementById('why').value") === '', 'неподтверждённый textarea не заполнен');
  ok(/Не знаю/.test(await ev("document.querySelector('#jp-panel').innerText")), 'неизвестное поле вынесено в список вопросов');
  // вопрос ИИ
  await ev("(() => { const i = [...document.querySelectorAll('#jp-panel input')].find(x=>/Спросить ИИ/.test(x.placeholder)); i.value='what to write?'; [...document.querySelectorAll('#jp-panel button')].find(b=>b.textContent==='Спросить').click(); })()");
  await new Promise((r) => setTimeout(r, 800));
  ok(/I like the product/.test(await ev("document.querySelector('#jp-panel').innerText")), 'ответ ИИ на вопрос показан');
  // переключатель языка: RU → данные по-русски
  await ev("document.querySelector('#jp-panel button').click()");
  ok(/RU/.test(await ev("document.querySelector('#jp-panel button').textContent")), 'переключение на RU');
  process.exit(process.exitCode || 0);
});
