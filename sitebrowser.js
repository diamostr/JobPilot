'use strict';
/* Встроенное окно сайта вакансий (hh.ru и др.): пользователь сам ищет и входит на сайте,
   а кнопка «Добавить в JobPilot» забирает открытую вакансию. Автоматического обхода сайта нет. */
const { BrowserWindow, session } = require('electron');

const isWebUrl = (u) => typeof u === 'string' && /^https?:\/\//i.test(u);

// Выполняется на странице: ставит плавающую кнопку (один раз). Клик пишет метку в консоль.
const BUTTON_JS = `(() => {
  if (document.getElementById('jp-add-btn') || !document.body) return;
  const b = document.createElement('button');
  b.id = 'jp-add-btn'; b.textContent = '+ Добавить в JobPilot';
  b.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;padding:12px 18px;font:600 14px system-ui,sans-serif;color:#fff;background:#2563eb;border:0;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.3);cursor:pointer';
  b.onclick = () => { console.log('__JP_ADD__'); const t = b.textContent; b.textContent = 'Отправляю…'; setTimeout(() => { b.textContent = t; }, 1800); };
  document.body.appendChild(b);
})()`;

// Страничная часть умной формы: сканирование полей и подстановка (работает на любом сайте)
const SMART_JS = `(() => {
  if (window.__jpScan) return;
  const els = [];
  const txt = (e) => (e && e.textContent || '').replace(/\\s+/g, ' ').trim();
  const shown = (e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && (e.offsetParent !== null || cs.position === 'fixed'); };
  const labelOf = (e) => {
    let t = '';
    if (e.id) { try { const l = document.querySelector('label[for="' + CSS.escape(e.id) + '"]'); if (l) t = txt(l); } catch (x) {} }
    if (!t) { const l = e.closest('label'); if (l) t = txt(l); }
    if (!t) t = e.getAttribute('aria-label') || '';
    if (!t) { const ids = e.getAttribute('aria-labelledby'); if (ids) t = ids.split(/\\s+/).map((i) => txt(document.getElementById(i))).join(' '); }
    if (!t && (e.type === 'checkbox' || e.type === 'radio')) { const p = e.parentElement; if (p && txt(p).length < 220) t = txt(p); }
    if (!t) { let p = e.previousElementSibling; if (p && txt(p).length < 160) t = txt(p); }
    if (!t && e.parentElement) { const l = e.parentElement.querySelector('label'); if (l) t = txt(l); }
    return t.slice(0, 240);
  };
  const groupOf = (e) => {
    const fs = e.closest('fieldset'); if (fs) { const lg = fs.querySelector('legend'); if (lg) return txt(lg).slice(0, 300); }
    let n = e;
    for (let k = 0; k < 6 && n && n !== document.body; k++, n = n.parentElement) {
      let p = n.previousElementSibling;
      for (let j = 0; p && j < 3; j++, p = p.previousElementSibling) { const t = txt(p); if (t.length >= 12 && t.length <= 400 && !p.querySelector('input,select,textarea')) return t; }
    }
    return '';
  };
  window.__jpScan = () => {
    els.length = 0; const out = []; const radios = new Map();
    document.querySelectorAll('input,textarea,select').forEach((e) => {
      const ty = (e.type || '').toLowerCase();
      if (e.closest('#jp-panel')) return;
      if (['hidden', 'submit', 'button', 'image', 'reset', 'password', 'search'].includes(ty) || e.disabled || e.readOnly) return;
      if (!shown(e) && !(ty === 'checkbox' || ty === 'radio')) return;
      if ((ty === 'checkbox' || ty === 'radio') && e.closest('[style*="display: none"],[hidden]')) return;
      const base = { name: e.name || '', id: e.id || '', placeholder: e.placeholder || '', autocomplete: e.autocomplete || '', required: !!e.required || e.getAttribute('aria-required') === 'true' };
      if (ty === 'radio') {
        const key = e.name || ('r' + out.length); let ent = radios.get(key);
        if (!ent) { ent = { i: out.length, type: 'radio', label: groupOf(e) || labelOf(e), group: '', options: [], value: '', el: [] }; Object.assign(ent, base); radios.set(key, ent); out.push(ent); els[ent.i] = ent; }
        ent.options.push(labelOf(e) || e.value); ent.el.push(e); if (e.checked) ent.value = labelOf(e) || e.value; return;
      }
      const i = out.length; let type = ty === 'checkbox' ? 'checkbox' : ty === 'file' ? 'file' : e.tagName === 'TEXTAREA' ? 'textarea' : e.tagName === 'SELECT' ? 'select' : ['email', 'tel', 'url', 'number', 'date'].includes(ty) ? ty : 'text';
      const f = Object.assign({ i, type, label: labelOf(e), group: type === 'checkbox' ? groupOf(e) : '', options: [], value: '' }, base);
      if (type === 'select') { f.options = [...e.options].map((o) => txt(o)).filter(Boolean); f.value = e.selectedIndex > 0 ? txt(e.options[e.selectedIndex]) : ''; }
      else if (type === 'checkbox') f.value = e.checked ? 'checked' : '';
      else if (type !== 'file') f.value = e.value || '';
      out.push(f); els[i] = { el: e };
    });
    return out.map((f) => { const c = Object.assign({}, f); delete c.el; return c; });
  };
  const mark = (e, color, tip) => { const t = e.closest('label') || e; t.style.outline = '2px solid ' + color; t.style.outlineOffset = '2px'; if (tip) t.title = tip; };
  const setVal = (e, v) => { const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; const d = Object.getOwnPropertyDescriptor(proto, 'value'); e.focus(); d && d.set ? d.set.call(e, v) : (e.value = v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.dispatchEvent(new Event('blur', { bubbles: true })); };
  window.__jpFillOne = (i, v) => {
    const ent = els[i]; if (!ent) return false;
    if (ent.type === 'radio') { const k = ent.options.findIndex((o) => String(o).toLowerCase() === String(v).toLowerCase()); if (k < 0) return false; if (!ent.el[k].checked) ent.el[k].click(); mark(ent.el[k], '#16a34a'); return true; }
    const e = ent.el; const ty = (e.type || '').toLowerCase();
    if (ty === 'checkbox') { const want = v === true || v === 'true'; if (e.checked !== want) e.click(); if (want) mark(e, '#16a34a'); return true; }
    if (e.tagName === 'SELECT') { const k = [...e.options].findIndex((o) => txt(o).toLowerCase() === String(v).toLowerCase()); if (k < 0) return false; e.selectedIndex = k; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); mark(e, '#16a34a'); return true; }
    if (v == null || v === '') return false;
    setVal(e, String(v)); mark(e, '#16a34a'); return true;
  };
  window.__jpWarn = (i, tip) => { const ent = els[i]; if (!ent) return; const e = ent.el ? ent.el : ent.el; const t = Array.isArray(ent.el) ? ent.el[0] : e; if (t) mark(t, '#f59e0b', tip); };
  window.__jpFocus = (i) => { const ent = els[i]; const t = ent && (Array.isArray(ent.el) ? ent.el[0] : ent.el); if (t) { t.scrollIntoView({ block: 'center' }); } };
})()`;

// Панель помощника: данные для вставки (RU/EN), «Заполнить форму», вопрос ИИ
const panelJs = (items, smart) => `(() => {
  const items = ${JSON.stringify(items || [])}; const smart = ${smart ? 'true' : 'false'};
  if ((!items.length && !smart) || document.getElementById('jp-panel') || !document.body) return;
  const detect = () => { const t = (document.body.innerText || '').slice(0, 4000); const L = (t.match(/[A-Za-zА-Яа-яЁё]/g) || []).length; const C = (t.match(/[А-Яа-яЁё]/g) || []).length; if (L > 80) return C / L > 0.3 ? 'ru' : 'en'; if (/^(ru|uk|be|kk)/i.test(document.documentElement.lang || '')) return 'ru'; if (/\\.(ru|su|by|kz|рф)$/i.test(location.hostname)) return 'ru'; return 'en'; };
  let lang = detect(); let auto = true;
  const calls = {}; let seq = 0;
  window.__jpOn = (id, data) => { if (calls[id]) { calls[id](data); delete calls[id]; } };
  const send = (msg) => new Promise((res) => { const id = ++seq; calls[id] = res; setTimeout(() => { if (calls[id]) { delete calls[id]; res({ ok: false, error: 'нет ответа' }); } }, 120000); console.log('__JP__' + JSON.stringify(Object.assign({ id }, msg))); });
  const css = (b, x) => { b.style.cssText = x; return b; };
  const el = (tag, x, t) => { const e = document.createElement(tag); if (x) e.style.cssText = x; if (t) e.textContent = t; return e; };
  const pill = 'display:block;width:100%;text-align:left;margin:0 0 6px;padding:8px 10px;color:#fff;background:rgba(186,214,247,.08);border:1px solid rgba(186,215,247,.16);border-radius:999px;cursor:pointer;font:500 12px system-ui,sans-serif';
  const inp = 'width:100%;box-sizing:border-box;padding:7px 10px;margin:0 0 6px;color:#fff;background:rgba(255,255,255,.07);border:1px solid rgba(186,215,247,.25);border-radius:10px;font:12px system-ui,sans-serif';
  const p = el('div', 'position:fixed;left:16px;bottom:16px;z-index:2147483646;width:330px;max-height:78vh;overflow:auto;background:rgba(5,6,15,.97);color:#d1e4fa;font:13px system-ui,sans-serif;border-radius:14px;box-shadow:inset 0 1px 1px rgba(216,236,248,.2),0 16px 32px rgba(0,0,0,.4);padding:10px');
  p.id = 'jp-panel';
  const head = el('div', 'display:flex;align-items:center;gap:8px;margin:2px 4px 8px');
  const h = el('div', 'font-weight:600;cursor:pointer;flex:1', 'JobPilot'); head.appendChild(h);
  const chip = el('button', 'padding:3px 10px;border-radius:999px;border:1px solid rgba(186,215,247,.3);background:transparent;color:#d1e4fa;cursor:pointer;font:600 11px system-ui');
  head.appendChild(chip); p.appendChild(head);
  const body = el('div'); p.appendChild(body);
  h.onclick = () => { body.style.display = body.style.display === 'none' ? '' : 'none'; };
  const status = el('div', 'font-size:11px;color:#9da7ba;margin:0 4px 8px;white-space:pre-wrap');
  const setLang = () => { chip.textContent = 'язык сайта: ' + lang.toUpperCase() + (auto ? ' (авто)' : ''); chip.title = 'Нажмите, чтобы переключить RU/EN'; };
  chip.onclick = () => { lang = lang === 'ru' ? 'en' : 'ru'; auto = false; setLang(); renderItems(); };
  const val = (it) => (lang === 'en' && it.en) ? it.en : it.value;
  const insert = async (text, btn, label) => {
    const a = document.activeElement; const ok = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable) && document.execCommand('insertText', false, text);
    if (!ok) { try { await navigator.clipboard.writeText(text); btn.textContent = '✓ скопировано, вставьте Ctrl+V'; } catch (e) { btn.textContent = 'Поставьте курсор в поле'; } }
    else btn.textContent = '✓ ' + label;
    setTimeout(() => { btn.textContent = label; }, 1600);
  };
  let lastFocus = null;
  document.addEventListener('focusin', (ev) => { if (!p.contains(ev.target)) lastFocus = ev.target; }, true);
  const fieldInfo = () => { const e = lastFocus; if (!e || !e.tagName) return null; const l = (e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]')) || e.closest('label'); return { type: e.tagName === 'TEXTAREA' ? 'textarea' : e.tagName === 'SELECT' ? 'select' : 'text', label: ((l && l.textContent) || e.getAttribute('aria-label') || e.placeholder || e.name || '').replace(/\\s+/g, ' ').trim().slice(0, 240), options: e.tagName === 'SELECT' ? [...e.options].map((o) => o.textContent.trim()).slice(0, 40) : [] }; };

  if (smart) {
    const fill = el('button', 'display:block;width:100%;margin:0 0 8px;padding:10px;border:0;border-radius:10px;background:#2563eb;color:#fff;font:700 13px system-ui;cursor:pointer', '⚡ Заполнить форму на странице');
    const asks = el('div');
    fill.onclick = async () => {
      fill.disabled = true; fill.textContent = 'Читаю поля…'; asks.innerHTML = '';
      const fields = window.__jpScan();
      if (!fields.length) { status.textContent = 'На странице не нашла полей формы. Откройте саму форму отклика.'; fill.disabled = false; fill.textContent = '⚡ Заполнить форму на странице'; return; }
      status.textContent = 'Нашла полей: ' + fields.length + '. Подбираю значения (' + lang.toUpperCase() + ')…';
      const r = await send({ t: 'fill', fields, lang, title: document.title, host: location.hostname });
      fill.disabled = false; fill.textContent = '⚡ Заполнить форму на странице';
      if (!r || !r.ok) { status.textContent = 'Не получилось: ' + ((r && r.error) || 'ошибка'); return; }
      let n = 0; const unsure = [];
      (r.answers || []).forEach((a) => { if (a.value === null || a.value === undefined || a.value === '') { unsure.push(a.i); return; } if (window.__jpFillOne(a.i, a.value)) n++; else unsure.push(a.i); });
      const asked = new Map((r.ask || []).map((q) => [q.i, q.question]));
      fields.forEach((f) => { if (!f.value && f.type !== 'file' && !(r.answers || []).some((a) => a.i === f.i && a.value !== null && a.value !== undefined && a.value !== '') && !unsure.includes(f.i)) unsure.push(f.i); });
      status.textContent = 'Заполнено: ' + n + '. Проверьте глазами (зелёная рамка), затем отправьте форму сами.' + (r.warning ? '\\n' + r.warning : '') + (unsure.length ? '\\nНе знаю, что вписать: ' + unsure.length + ' (ниже).' : '');
      unsure.forEach((i) => {
        const f = fields.find((x) => x.i === i); if (!f || f.type === 'file') return;
        window.__jpWarn(i, 'JobPilot: не знаю, что здесь вписать');
        const box = el('div', 'margin:0 0 8px;padding:8px;border-radius:10px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.35)');
        const q = el('div', 'font-size:12px;margin-bottom:6px;cursor:pointer', (f.group ? f.group.slice(0, 70) + ' → ' : '') + (f.label || 'поле без названия').slice(0, 120) + (f.options.length ? ' [' + f.options.slice(0, 4).join(' | ') + (f.options.length > 4 ? ' …' : '') + ']' : ''));
        q.onclick = () => window.__jpFocus(i);
        const row = el('div', 'display:flex;gap:6px');
        const t = css(document.createElement('input'), inp + ';margin:0;flex:1'); t.placeholder = (asked.get(i) || 'ваш ответ').slice(0, 80);
        const ok = el('button', 'padding:6px 10px;border:0;border-radius:8px;background:#16a34a;color:#fff;cursor:pointer;font:600 12px system-ui', 'OK');
        const ai = el('button', 'padding:6px 10px;border:0;border-radius:8px;background:#7c3aed;color:#fff;cursor:pointer;font:600 12px system-ui', 'ИИ?');
        ok.onclick = () => { if (t.value && window.__jpFillOne(i, f.type === 'checkbox' ? /^(да|yes|true|1)$/i.test(t.value.trim()) : t.value.trim())) { ok.textContent = '✓'; box.style.opacity = '.55'; } else ok.textContent = '!'; };
        ai.onclick = async () => { ai.textContent = '…'; const a = await send({ t: 'ask', q: 'Что вписать в это поле?', field: f, lang, title: document.title, host: location.hostname, text: (document.body.innerText || '').slice(0, 1500) }); ai.textContent = 'ИИ?'; if (a && a.ok) { if (a.answer) t.value = a.answer; status.textContent = (a.explain || '') + (a.need ? '\\nУточните: ' + a.need : ''); } else status.textContent = 'ИИ: ' + ((a && a.error) || 'ошибка'); };
        row.appendChild(t); row.appendChild(ok); row.appendChild(ai); box.appendChild(q); box.appendChild(row); asks.appendChild(box);
      });
    };
    body.appendChild(fill); body.appendChild(status); body.appendChild(asks);
    const qbox = el('div', 'margin:6px 0 10px');
    const qi = css(document.createElement('input'), inp); qi.placeholder = 'Спросить ИИ: что значит это поле / что ответить?';
    const qa = el('div', 'font-size:12px;white-space:pre-wrap;margin:0 0 6px');
    const qb = el('button', 'padding:6px 12px;border:0;border-radius:8px;background:#7c3aed;color:#fff;cursor:pointer;font:600 12px system-ui', 'Спросить');
    const qins = el('button', pill + ';display:none', 'Вставить ответ в поле');
    let lastAnswer = '';
    const ask = async () => {
      const q = qi.value.trim(); if (!q) return; qb.textContent = '…'; qins.style.display = 'none';
      const a = await send({ t: 'ask', q, field: fieldInfo(), lang, title: document.title, host: location.hostname, text: (document.body.innerText || '').slice(0, 1500) });
      qb.textContent = 'Спросить';
      if (!a || !a.ok) { qa.textContent = 'ИИ: ' + ((a && a.error) || 'ошибка'); return; }
      lastAnswer = a.answer || ''; qa.textContent = (a.explain || '') + (a.need ? '\\nУточните: ' + a.need : '') + (lastAnswer ? '\\n\\n' + lastAnswer : '') + (a.warning ? '\\n' + a.warning : '');
      if (lastAnswer) { qins.style.display = ''; qins.onclick = () => insert(lastAnswer, qins, 'Вставить ответ в поле'); }
    };
    qb.onclick = ask; qi.onkeydown = (e) => { if (e.key === 'Enter') ask(); };
    qbox.appendChild(qi); qbox.appendChild(qb); qbox.appendChild(qa); qbox.appendChild(qins); body.appendChild(qbox);
  }
  const hint = el('div', 'font-size:11px;color:#9da7ba;margin:0 4px 8px', 'Мои данные: поставьте курсор в поле и нажмите пункт'); body.appendChild(hint);
  const list = el('div'); body.appendChild(list);
  const renderItems = () => { list.innerHTML = ''; items.forEach((it) => { const b = el('button', pill, it.label); b.title = String(val(it)).slice(0, 200); b.onmousedown = (e) => e.preventDefault(); b.onclick = () => insert(val(it), b, it.label); list.appendChild(b); }); };
  setLang(); renderItems(); document.body.appendChild(p);
})()`;

const STOP_JS = `(() => {
  if (document.getElementById('jp-stop-btn') || !document.body) return;
  const b = document.createElement('button'); b.id = 'jp-stop-btn'; b.textContent = '■ СТОП автоотклик';
  b.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:2147483647;padding:10px 22px;font:700 14px system-ui,sans-serif;color:#fff;background:#d92d20;border:0;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.35);cursor:pointer';
  b.onclick = () => { console.log('__JP_STOP__'); b.textContent = 'Останавливаю…'; };
  document.body.appendChild(b);
})()`;

// Выполняется на странице: достаёт вакансию из разметки (JobPosting в ld+json, затем типовые элементы).
const EXTRACT_JS = `(() => {
  const txt = (h) => { const d = document.createElement('div'); d.innerHTML = String(h || ''); return (d.textContent || '').replace(/\\s+/g, ' ').trim(); };
  const q = (sel) => { const e = document.querySelector(sel); return e ? (e.textContent || '').replace(/\\s+/g, ' ').trim() : ''; };
  const meta = (n) => { const e = document.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]'); return e ? (e.getAttribute('content') || '').trim() : ''; };
  let jp = null;
  const walk = (o) => { if (!o || jp) return; if (Array.isArray(o)) return o.forEach(walk); if (typeof o !== 'object') return; const t = o['@type']; if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) { jp = o; return; } if (o['@graph']) walk(o['@graph']); };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { walk(JSON.parse(s.textContent)); } catch (e) {} });
  const r = { url: location.href, title: '', company: '', snippet: '', salaryText: '', city: '', format: null, postedAt: null };
  if (jp) {
    r.title = txt(jp.title); r.company = txt(jp.hiringOrganization && (jp.hiringOrganization.name || jp.hiringOrganization));
    r.snippet = txt(jp.description); r.postedAt = jp.datePosted || null;
    const loc = Array.isArray(jp.jobLocation) ? jp.jobLocation[0] : jp.jobLocation;
    r.city = txt(loc && loc.address && (loc.address.addressLocality || loc.address.addressRegion));
    if (/TELECOMMUTE/i.test(String(jp.jobLocationType || ''))) r.format = 'remote';
    const bs = jp.baseSalary && jp.baseSalary.value;
    if (bs && (bs.minValue || bs.maxValue || bs.value)) r.salaryText = [bs.minValue && 'от ' + bs.minValue, bs.maxValue && 'до ' + bs.maxValue, !bs.minValue && !bs.maxValue && bs.value, jp.baseSalary.currency].filter(Boolean).join(' ');
  }
  if (!r.title) r.title = q('[data-qa="vacancy-title"]') || q('h1') || meta('og:title') || document.title;
  if (!r.company) r.company = q('[data-qa="vacancy-company-name"]') || q('[data-qa="vacancy-company__name"]') || meta('og:site_name');
  if (!r.salaryText) r.salaryText = q('[data-qa="vacancy-salary"]');
  if (!r.snippet) r.snippet = q('[data-qa="vacancy-description"]') || meta('og:description') || meta('description') || q('main') || q('article');
  if (!r.city) r.city = q('[data-qa="vacancy-view-location"]') || q('[data-qa="vacancy-view-raw-address"]');
  return r;
})()`;

const cut = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

// Данные со страницы недоверенные: ограничиваем длину и тип
function sanitize(raw, host) {
  if (!raw || typeof raw !== 'object') return null;
  const title = cut(raw.title, 200);
  if (!title) return null;
  const fmt = ['remote', 'hybrid', 'office'].includes(raw.format) ? raw.format : null;
  const t = raw.postedAt ? new Date(raw.postedAt).getTime() : NaN;
  return {
    title, company: cut(raw.company, 120), url: isWebUrl(raw.url) ? cut(raw.url, 500) : '', source: cut(host || '', 60),
    snippet: cut(raw.snippet, 4000), salaryText: cut(raw.salaryText, 80), city: cut(raw.city, 80), format: fmt,
    postedAt: isNaN(t) ? null : new Date(t).toISOString()
  };
}

let win = null;
let currentPanel = []; let currentAi = null;
let autoRunning = false; let stopFlag = false;

const FF = require('./formfill');
const reply = (wc, id, data) => { if (!wc.isDestroyed()) wc.executeJavaScript('window.__jpOn && window.__jpOn(' + JSON.stringify(id) + ',' + JSON.stringify(data) + ')').catch(() => {}); };
// Сообщения со страницы недоверенные: только известные виды, ограничение размера и типа
async function handleSmart(wc, raw) {
  let m; try { m = JSON.parse(raw); } catch (e) { return; }
  if (!m || typeof m !== 'object' || !Number.isInteger(m.id)) return;
  if (!currentAi) return reply(wc, m.id, { ok: false, error: 'ИИ недоступен' });
  const lang = m.lang === 'ru' ? 'ru' : 'en';
  const page = { title: cut(m.title, 200), host: cut(m.host, 80), text: cut(m.text, 1500) };
  try {
    if (m.t === 'fill') {
      const fields = FF.sanitizeFields(m.fields);
      const r = await currentAi({ task: 'form.fill', input: { fields, lang, page } });
      const allowed = new Map(fields.filter(f => !f.value && !FF.isSensitive(f) && f.type !== 'file' && f.type !== 'select').map(f => [f.i, f]));
      const answers = (r.answers || []).filter(a => a && a.src === 'rule' && allowed.has(a.i));
      return reply(wc, m.id, { ok: true, answers, ask: r.ask || [], warning: r._warning || '' });
    }
    if (m.t === 'ask') {
      const f = FF.sanitizeFields(m.field ? [m.field] : [])[0] || null;
      const r = await currentAi({ task: 'form.ask', input: { question: cut(m.q, 500), field: f, lang, page } });
      return reply(wc, m.id, { ok: true, explain: r.explain || '', answer: r.answer || '', need: r.need || '', warning: r._warning || '' });
    }
  } catch (e) { reply(wc, m.id, { ok: false, error: String(e && e.message || e).slice(0, 200) }); }
}

function open(url, onCaptured, opts) {
  opts = opts || {}; currentPanel = opts.panel || []; currentAi = typeof opts.ai === 'function' ? opts.ai : null;
  if (!isWebUrl(url)) throw new Error('Некорректная ссылка');
  if (win && !win.isDestroyed()) { win.loadURL(url); win.focus(); return; }
  win = new BrowserWindow({
    width: 1200, height: 860, title: 'JobPilot — окно сайта', parent: undefined, show: true,
    webPreferences: { partition: 'persist:sites', contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const wc = win.webContents;
  const inject = () => { if (wc.isDestroyed()) return; if (!autoRunning) wc.executeJavaScript(BUTTON_JS).catch(() => {}); if (autoRunning) wc.executeJavaScript(STOP_JS).catch(() => {}); if ((currentPanel.length || currentAi) && !autoRunning) wc.executeJavaScript(SMART_JS).then(() => wc.executeJavaScript(panelJs(currentPanel, !!currentAi))).catch(() => {}); };
  wc.on('dom-ready', inject); wc.on('did-navigate-in-page', inject); wc.on('did-finish-load', inject);
  wc.setWindowOpenHandler(({ url: u }) => { if (isWebUrl(u)) setImmediate(() => { if (!win.isDestroyed()) win.loadURL(u); }); return { action: 'deny' }; });
  wc.on('console-message', async (a, b, c) => {
    const message = (a && typeof a.message === 'string') ? a.message : c;
    if (message === '__JP_STOP__') { stopFlag = true; return; }
    if (typeof message === 'string' && message.startsWith('__JP__')) { handleSmart(wc, message.slice(6)); return; }
    if (message !== '__JP_ADD__') return;
    try {
      const raw = await wc.executeJavaScript(EXTRACT_JS);
      const host = (() => { try { return new URL(wc.getURL()).hostname.replace(/^www\./, ''); } catch (e) { return ''; } })();
      const v = sanitize(raw, host);
      if (!v) { wc.executeJavaScript("alert('Не удалось распознать вакансию на этой странице. Откройте страницу самой вакансии.')").catch(() => {}); return; }
      onCaptured(v);
      wc.executeJavaScript("(() => { const b = document.getElementById('jp-add-btn'); if (b) b.textContent = '✓ Добавлено'; })()").catch(() => {});
    } catch (e) { /* страница закрылась */ }
  });
  session.fromPartition('persist:sites').setPermissionRequestHandler((w, p, cb) => cb(false));
  win.on('closed', () => { win = null; });
  win.loadURL(url);
}

// ---------- драйвер для автоотклика ----------
const FIND_JS = `(sels, re) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  for (const s of sels) { const e = [...document.querySelectorAll(s)].find(vis); if (e) return e; }
  if (re) { const rx = new RegExp(re, 'i'); const e = [...document.querySelectorAll('button,a,[role=button],span')].find((x) => vis(x) && rx.test((x.textContent || '').trim()) && (x.textContent || '').length < 60); if (e) return e; }
  return null;
}`;

function makeDriver(wc, rng, isStopped) {
  const ev = (code) => wc.executeJavaScript(code);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rectOf = async (sels, re) => ev(`(() => { const f = ${FIND_JS}; const e = f(${JSON.stringify(sels)}, ${JSON.stringify(re || '')}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  return {
    stopRequested: isStopped,
    sleep,
    url: () => wc.getURL(),
    async goto(u) { await new Promise((res) => { const done = () => { wc.removeListener('did-finish-load', done); wc.removeListener('did-fail-load', done); res(); }; wc.once('did-finish-load', done); wc.once('did-fail-load', done); wc.loadURL(u); setTimeout(res, 25000); }); },
    pageText: () => ev('document.body ? document.body.innerText.slice(0, 20000) : ""'),
    async has(sels, re) { return !!(await ev(`(() => { const f = ${FIND_JS}; return !!f(${JSON.stringify(sels)}, ${JSON.stringify(re || '')}); })()`)); },
    async click(sels, re) {
      const r = await rectOf(sels, re); if (!r) return false;
      await sleep(250 + rng() * 600);
      const x = Math.round(r.x + r.w * (0.25 + rng() * 0.5)), y = Math.round(r.y + r.h * (0.3 + rng() * 0.4));
      wc.sendInputEvent({ type: 'mouseMove', x: x - 20, y: y - 10 }); await sleep(60 + rng() * 120);
      wc.sendInputEvent({ type: 'mouseMove', x, y }); await sleep(80 + rng() * 160);
      wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); await sleep(50 + rng() * 90);
      wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      return true;
    },
    async typeText(sels, text, msRange) {
      const ok = await ev(`(() => { const f = ${FIND_JS}; const e = f(${JSON.stringify(sels)}); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.focus(); return document.activeElement === e; })()`);
      if (!ok) return false;
      const [a, b] = msRange || [30, 120]; let i = 0; const s = String(text);
      while (i < s.length) {
        if (isStopped()) return true;
        const n = 1 + Math.floor(rng() * 5); const chunk = s.slice(i, i + n); i += n;
        wc.insertText(chunk);
        await sleep((a + rng() * (b - a)) * chunk.length * (rng() < 0.04 ? 6 : 1));
      }
      return true;
    }
  };
}

async function runAuto({ items, settings, sentToday }, emit, parentUrl) {
  if (autoRunning) throw new Error('Автоотклик уже запущен');
  const autoapply = require('./autoapply');
  autoRunning = true; stopFlag = false;
  try {
    open('https://hh.ru/', () => {}, {});
    await new Promise((r) => setTimeout(r, 1500));
    const wc = win.webContents;
    wc.executeJavaScript(STOP_JS).catch(() => {});
    const driver = makeDriver(wc, Math.random, () => stopFlag || !win || win.isDestroyed());
    const res = await autoapply.run({ items, settings, driver, emit, sentToday });
    return res;
  } finally { autoRunning = false; if (win && !win.isDestroyed()) win.webContents.executeJavaScript("(() => { const b = document.getElementById('jp-stop-btn'); if (b) b.remove(); })()").catch(() => {}); }
}
function stopAuto() { stopFlag = true; return { ok: true }; }
const isAutoRunning = () => autoRunning;

function clearSession() { return session.fromPartition('persist:sites').clearStorageData(); }

module.exports = { handleSmart, SMART_JS, open, runAuto, stopAuto, isAutoRunning, makeDriver, panelJs, clearSession, sanitize, EXTRACT_JS, BUTTON_JS };
