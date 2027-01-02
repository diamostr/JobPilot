'use strict';

/* ================= JobPilot core ================= */
window.JP = (function () {
  const state = { ui: { aiOpen: true, chat: [] } };

  const NAV = [
    { key: 'resume', label: 'Мастер резюме', icon: 'description' },
    { key: 'profession', label: 'Подбор профессии', icon: 'compass' },
    { key: 'search', label: 'Поиск работы', icon: 'search' },
    { key: 'database', label: 'Мои отклики', icon: 'database' },
    { key: 'interview', label: 'Мастер собеседования', icon: 'mic' },
    { key: 'orientation', label: 'Проф. ориентация', icon: 'trending' }
  ];
  const SETTINGS = { key: 'settings', label: 'Настройки', icon: 'sliders' };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k === 'value') n.value = attrs[k];
      else if (k === 'checked') n.checked = !!attrs[k];
      else if (k.startsWith('on') && typeof attrs[k] === 'function') n.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'dataset') Object.assign(n.dataset, attrs[k]);
      else if (attrs[k] !== false && attrs[k] != null) n.setAttribute(k, attrs[k]);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      if (kid.nodeType) { n.appendChild(kid); continue; }
      const s = String(kid);
      const ic = splitIcon(s);
      if (ic) {
        const tmp = document.createElement('template');
        tmp.innerHTML = ic.svg;
        n.appendChild(tmp.content);
        if (ic.rest) n.appendChild(document.createTextNode(ic.rest));
      } else {
        // любой другой текст — только как текст, никакого HTML
        n.appendChild(document.createTextNode(s));
      }
    }
    return n;
  }

  // Разрешаем HTML только для наших иконок: строка вида icon(...) + ' подпись'
  const ICON_RE = /^<svg class="icon(?: [a-z-]+)?" viewBox="0 0 24 24" aria-hidden="true">([\s\S]*?)<\/svg>/;
  function splitIcon(s) {
    const m = ICON_RE.exec(s);
    if (!m) return null;
    const bodies = Object.values(window.Icons || {});
    if (!bodies.includes(m[1])) return null;
    return { svg: m[0], rest: s.slice(m[0].length) };
  }

  function plural(n, one, few, many) {
    const a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return many;
    if (b === 1) return one;
    if (b >= 2 && b <= 4) return few;
    return many;
  }

  const fmt = (n) => String(Math.round(n == null ? 0 : n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const fmtMoney = (n, cur) => (n == null ? '' : fmt(n) + (cur ? ' ' + cur : ''));
  const fmtDate = (iso) => {
    try { return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); }
    catch (e) { return ''; }
  };
  const today = () => new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

  function toast(msg, type) {
    const root = $('#toast-root');
    const t = el('div', { class: 'toast' + (type ? ' ' + type : '') }, msg);
    root.appendChild(t);
    while (root.children.length > 3) root.firstChild.remove();
    const ms = type === 'warning' || type === 'error' ? 6000 : 3000;
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 200ms'; setTimeout(() => t.remove(), 200); }, ms);
  }

  function modal(opts) {
    const root = $('#modal-root');
    const backdrop = el('div', { class: 'modal-backdrop' });
    const box = el('div', { class: 'modal' });
    const head = el('div', { class: 'modal-head' });
    head.appendChild(el('h3', { class: 'h3' }, opts.title || ''));
    const closeBtn = el('button', { class: 'icon-btn', html: icon('close') });
    closeBtn.onclick = close;
    head.appendChild(closeBtn);
    const body = el('div', { class: 'modal-body' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    box.appendChild(head); box.appendChild(body);
    if (opts.actions && opts.actions.length) {
      const foot = el('div', { class: 'modal-foot' });
      opts.actions.forEach((a) => {
        const b = el('button', { class: 'btn ' + (a.class || 'btn-secondary') }, a.label);
        // onClick может вернуть false — окно останется открытым; Promise — закрываем после завершения
        b.onclick = async () => {
          const r = a.onClick ? a.onClick() : undefined;
          if (r && typeof r.then === 'function') { b.disabled = true; try { if ((await r) !== false) close(); } finally { b.disabled = false; } }
          else if (r !== false) close();
        };
        foot.appendChild(b);
      });
      box.appendChild(foot);
    }
    backdrop.appendChild(box);
    backdrop.onclick = (e) => { if (e.target === backdrop && opts.dismissable !== false) close(); };
    root.appendChild(backdrop);
    function close() { backdrop.remove(); }
    return { close, body };
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('Скопировано в буфер обмена', 'success'); }
    catch (e) { toast('Не удалось скопировать', 'error'); }
  }

  // ---- store ----
  let saveFailedShown = false;
  async function save() {
    const data = {};
    Object.keys(state).forEach((k) => { if (k !== 'ui') data[k] = state[k]; });
    try {
      const r = await window.jp.store.set(data);
      if (r && r.ok === false && !saveFailedShown) { saveFailedShown = true; toast('Не удалось сохранить данные: ' + (r.error || ''), 'error'); }
      if (r && r.ok) saveFailedShown = false;
      return r;
    } catch (e) { console.error(e); return { ok: false }; }
  }

  // Вызов ИИ: показывает предупреждение, если ИИ недоступен или это ограничение демо-режима
  async function ai(task, input, opts) {
    let res;
    try { res = await window.jp.ai({ task, input: input || {} }); }
    catch (e) { res = { ok: false, error: String(e) }; }
    if (!res || !res.ok) { toast('Ошибка ИИ: ' + ((res && res.error) || 'нет ответа'), 'error'); return null; }
    const r = res.result;
    if (r && r._warning && !(opts && opts.silent)) toast(r._warning, 'warning');
    return r;
  }

  function uid(p) { return (p || 'id') + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }

  // ---- theme ----
  function applyTheme() {
    const th = state.settings && state.settings.appearance ? state.settings.appearance.theme : 'light';
    const dark = th === 'dark' || (th === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  // ---- AI chat ----
  let chatBusy = false;
  function chatSend(text) {
    text = (text || '').trim();
    if (!text || chatBusy) return;
    chatBusy = true;
    state.ui.chat.push({ role: 'user', content: text });
    state.ui.chatPending = true;
    if (!state.ui.aiOpen) state.ui.aiOpen = true;
    render();
    window.jp.ai({ task: 'chat.reply', input: { messages: state.ui.chat.filter((m) => !m.local) } }).then((res) => {
      const r = res && res.ok ? res.result : null;
      const reply = (r && r.reply) || 'Не получилось получить ответ: ' + ((res && res.error) || 'нет ответа');
      state.ui.chat.push({ role: 'assistant', content: reply });
      if (r && r._warning) state.ui.chat.push({ role: 'assistant', content: r._warning, local: true });
    }).catch(() => {
      state.ui.chat.push({ role: 'assistant', content: 'Ошибка соединения с ИИ.', local: true });
    }).finally(() => {
      chatBusy = false; state.ui.chatPending = false;
      updateChat();
      const i = $('#ai-input'); if (i) i.placeholder = 'Спросите ИИ-ассистента…';
    });
  }

  function updateChat() {
    const msgs = $('#ai-messages');
    if (!msgs) return;
    msgs.innerHTML = '';
    fillChat(msgs);
    msgs.scrollTop = msgs.scrollHeight;
  }

  // ---- router ----
  function nav(route) { location.hash = '#/' + route; }

  function currentRoute() {
    return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  }

  function sectionLabel(key) {
    const n = NAV.find((x) => x.key === key);
    if (n) return n.label;
    if (key === 'settings') return 'Настройки';
    if (key === 'onboarding') return 'JobPilot';
    return 'JobPilot';
  }

  function render() {
    const segs = currentRoute();
    const section = segs[0] || 'resume';
    const root = $('#app');
    root.innerHTML = '';
    // смена экрана закрывает открытые диалоги
    const mr = $('#modal-root'); if (mr) mr.innerHTML = '';

    // layout
    root.appendChild(buildSidebar(section));
    const main = el('div', { class: 'main' });
    main.appendChild(buildTopbar(section));
    const content = el('div', { class: 'content' }, el('div', { class: 'content-inner', id: 'screen' }));
    main.appendChild(content);
    root.appendChild(main);
    root.appendChild(buildAiPanel());

    const screenFn = window.Screens[section];
    if (screenFn) screenFn($('#screen'), segs.slice(1));
    else $('#screen').innerHTML = '<div class="card card-pad">Раздел не найден.</div>';
  }

  function buildSidebar(active) {
    const aside = el('aside', { class: 'sidebar' });
    const top = el('div', { class: 'col', html: '' });
    const brand = el('div', { class: 'brand' },
      el('div', { class: 'brand-logo', html: icon('compass') }),
      el('span', { class: 'brand-name' }, 'JobPilot'));
    top.appendChild(brand);

    const navEl = el('nav', { class: 'nav' });
    NAV.forEach((n) => {
      const item = el('button', { class: 'nav-item' + (n.key === active ? ' active' : '') },
        el('span', { html: icon(n.icon) }),
        el('span', { class: 'nav-label' }, n.label));
      if (n.key === 'database') {
        const due = (state.vacancies || []).filter(needsDebrief).length;
        if (due) item.appendChild(el('span', { class: 'badge badge-warning badge-count tiny' }, due));
      }
      item.onclick = () => nav(n.key);
      navEl.appendChild(item);
    });
    top.appendChild(navEl);
    aside.appendChild(top);

    const foot = el('div', { class: 'sidebar-footer' });
    const settingsBtn = el('button', { class: 'nav-item' + (active === 'settings' ? ' active' : '') },
      el('span', { html: icon(SETTINGS.icon) }),
      el('span', { class: 'nav-label' }, SETTINGS.label));
    settingsBtn.onclick = () => nav('settings');
    foot.appendChild(settingsBtn);

    const user = state.user || {};
    const aiS = (state.settings && state.settings.ai) || {};
    const connected = aiS.provider && aiS.provider !== 'demo' && (aiS.provider === 'local' || !!aiS.apiKey);
    const aiFailed = connected && aiS.lastTest && aiS.lastTest.ok === false;
    const userRow = el('div', { class: 'user-row' },
      el('div', { class: 'avatar' }, user.initials || '?'),
      el('div', { class: 'user-meta' },
        el('div', { class: 'user-name truncate' }, user.name || 'Пользователь'),
        el('div', { class: 'ai-dot' },
          el('span', { class: 'dot', style: aiFailed ? 'background:var(--warning)' : connected ? 'background:var(--success)' : 'background:var(--text-faint)' }),
          el('span', { class: 'ai-dot-label' }, aiFailed ? 'Ошибка подключения ИИ' : aiS.provider && aiS.provider !== 'demo' && !connected ? 'Нет API-ключа' : connected ? ({ claude: 'Claude', openai: 'OpenAI', deepseek: 'DeepSeek', local: 'Локальная модель' }[state.settings.ai.provider] || 'ИИ') + ' подключён' : 'Демо-режим'))));
    foot.appendChild(userRow);
    aside.appendChild(foot);
    return aside;
  }

  function buildTopbar(section) {
    const bar = el('div', { class: 'topbar' });
    bar.appendChild(el('h1', {}, sectionLabel(section)));
    bar.appendChild(el('div', { class: 'spacer' }));

    // search
    const search = el('div', { class: 'searchbox' });
    search.appendChild(el('span', { html: icon('search', 'sm') }));
    const input = el('input', { type: 'text', placeholder: 'Поиск по откликам…' });
    const dd = el('div', { id: 'search-dd', style: 'position:absolute;top:40px;right:0;width:360px;z-index:50;display:none', class: 'card' });
    search.appendChild(input); search.appendChild(dd);
    input.addEventListener('input', () => runSearch(input.value, dd));
    input.addEventListener('blur', () => setTimeout(() => { dd.style.display = 'none'; }, 200));
    bar.appendChild(search);

    const bell = el('button', { class: 'icon-btn', 'aria-label': 'Уведомления', html: icon('bell') });
    bell.onclick = () => toast('Новых уведомлений нет');
    bar.appendChild(bell);

    const themeBtn = el('button', { class: 'icon-btn', 'aria-label': 'Переключить цветовую тему', html: icon('moon') });
    themeBtn.onclick = () => {
      const cur = document.documentElement.getAttribute('data-theme');
      state.settings.appearance = state.settings.appearance || {};
      state.settings.appearance.theme = cur === 'dark' ? 'light' : 'dark';
      applyTheme(); save(); render();
    };
    bar.appendChild(themeBtn);

    const aiBtn = el('button', { class: 'btn btn-ai-soft btn-sm', html: icon('sparkles', 'sm') + '<span>Ассистент</span>' });
    aiBtn.onclick = () => { state.ui.aiOpen = !state.ui.aiOpen; render(); };
    bar.appendChild(aiBtn);

    return bar;
  }

  function runSearch(q, dd) {
    q = (q || '').trim().toLowerCase();
    if (!q) { dd.style.display = 'none'; return; }
    const res = [];
    (state.vacancies || []).forEach((v) => { if (v.status && (v.title + ' ' + v.company).toLowerCase().includes(q)) res.push({ label: v.title + ' · ' + v.company, route: 'database', icon: 'send' }); });
    (state.resumes || []).forEach((r) => { if ((r.title + ' ' + (r.keywords || []).join(' ')).toLowerCase().includes(q)) res.push({ label: 'Резюме: ' + r.title, route: 'resume/variants', icon: 'description' }); });
    (state.professions || []).forEach((p) => { if ((p.name + ' ' + (p.skills || []).join(' ')).toLowerCase().includes(q)) res.push({ label: 'Профессия: ' + p.name, route: 'profession', icon: 'compass' }); });
    if (!res.length) { dd.innerHTML = '<div class="card-pad small muted">Ничего не найдено</div>'; dd.style.display = 'block'; return; }
    dd.innerHTML = '';
    res.slice(0, 8).forEach((r) => {
      const row = el('div', { class: 'row pointer', style: 'padding:10px 16px;border-bottom:1px solid var(--outline-variant)' },
        el('span', { html: icon(r.icon, 'sm'), style: 'color:var(--brand-blue)' }),
        el('span', { class: 'small truncate' }, r.label));
      row.onclick = () => { dd.style.display = 'none'; nav(r.route); };
      dd.appendChild(row);
    });
    dd.style.display = 'block';
  }

  function fillChat(msgs) {
    const chat = state.ui.chat;
    const bubble = (text) => el('div', { class: 'bubble ai' }, el('div', { class: 'who' }, 'JobPilot ИИ'), el('div', { class: 'bubble-text' }, text));
    if (!chat.length) {
      msgs.appendChild(bubble('Привет! Я ваш карьерный агент. Помогу с резюме, поиском вакансий и подготовкой к собеседованию. С чего начнём?'));
      msgs.appendChild(bubble('Попробуйте спросить: «как подогнать резюме под вакансию?»'));
    }
    chat.forEach((m) => {
      if (m.role === 'user') msgs.appendChild(el('div', { class: 'bubble user' }, m.content));
      else msgs.appendChild(bubble(m.content));
    });
    if (state.ui.chatPending) msgs.appendChild(bubble('…'));
  }

  function buildAiPanel() {
    const panel = el('aside', { class: 'ai-panel' + (state.ui.aiOpen ? '' : ' hidden') });
    const head = el('div', { class: 'ai-panel-head' },
      el('div', { class: 'title', html: icon('sparkles', 'sm') + '<span>ИИ-ассистент</span>' }),
      el('button', { class: 'icon-btn', html: icon('chevron_right'), onclick: () => { state.ui.aiOpen = false; render(); } }));
    panel.appendChild(head);

    const msgs = el('div', { class: 'ai-messages', id: 'ai-messages' });
    fillChat(msgs);
    panel.appendChild(msgs);
    setTimeout(() => { msgs.scrollTop = msgs.scrollHeight; }, 0);

    const foot = el('div', { class: 'ai-panel-foot' });
    const chips = el('div', { class: 'chips' });
    ['Как подогнать резюме?', 'Что подтянуть?', 'Как готовиться к интервью?'].forEach((c) => {
      const chip = el('button', { class: 'chip' }, c);
      chip.onclick = () => { const i = $('#ai-input'); if (i) { i.value = c; i.focus(); } };
      chips.appendChild(chip);
    });
    foot.appendChild(chips);
    const inputRow = el('div', { class: 'ai-input' });
    const inp = el('input', { type: 'text', id: 'ai-input', placeholder: chatBusy ? 'ИИ отвечает…' : 'Спросите ИИ-ассистента…' });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { chatSend(inp.value); inp.value = ''; } });
    const sendBtn = el('button', { class: 'btn btn-ai', style: 'padding:0 14px', html: icon('send', 'sm') });
    sendBtn.onclick = () => { chatSend(inp.value); inp.value = ''; };
    inputRow.appendChild(inp); inputRow.appendChild(sendBtn);
    foot.appendChild(inputRow);
    panel.appendChild(foot);
    return panel;
  }

  // ---- helpers for screens ----
  function ring(pct, color, size) {
    size = size || 48;
    const r = (size - 8) / 2;
    const c = 2 * Math.PI * r;
    const off = c * (1 - pct / 100);
    return `<div class="ring" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--surface-variant)" stroke-width="5"/>
        <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"
          stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/>
      </svg>
      <span class="val">${pct}%</span></div>`;
  }

  function scoreColor(score) {
    if (score >= 70) return 'success';
    if (score >= 40) return 'warning';
    return 'danger';
  }
  function scoreBadge(score) {
    const c = scoreColor(score);
    return `<span class="badge badge-${c} tnum">${score}%</span>`;
  }

  function statusLabel(status) {
    const map = { sent: 'Отправлено резюме', skipped: 'Не откликался', interview: 'Собеседование', rejected: 'Отказ', offer: 'Оффер' };
    return map[status] || status || '';
  }

  // Собеседование уже прошло (дата вчера или раньше), а рассказа пользователя ещё нет
  function needsDebrief(v) {
    if (!v || v.status !== 'interview' || !v.interviewDate || v.debrief) return false;
    const d = new Date(v.interviewDate + (String(v.interviewDate).length <= 10 ? 'T00:00:00' : ''));
    if (isNaN(d)) return false;
    const next = new Date(d); next.setDate(next.getDate() + 1); next.setHours(0, 0, 0, 0);
    return Date.now() >= next.getTime();
  }

  return {
    state, NAV, SETTINGS, el, esc, $, $$, fmt, plural, ai, core: window.JPCore, CV: window.JPCV, Prompts: window.JPPrompts, fmtMoney, fmtDate, today, uid,
    toast, modal, copyText, save, nav, render, applyTheme, chatSend, icon: window.icon,
    ring, scoreColor, scoreBadge, statusLabel, sectionLabel, needsDebrief
  };
})();

window.addEventListener('DOMContentLoaded', async () => {
  const store = await window.jp.store.get();
  let notice = null;
  if (store) {
    notice = store._notice; delete store._notice;
    Object.keys(store).forEach((k) => { if (k !== 'ui') JP.state[k] = store[k]; });
  }
  if (window.innerWidth < 1280) JP.state.ui.aiOpen = false;
  if (!JP.state.settings) JP.state.settings = { appearance: { theme: 'light' }, ai: { provider: 'demo' } };
  if (!JP.state.ui) JP.state.ui = { aiOpen: true, chat: [] };
  JP.applyTheme();
  window.addEventListener('hashchange', JP.render);
  if (window.jp.browser && window.jp.browser.onCaptured) window.jp.browser.onCaptured((v) => { try { window.Screens.addCaptured(v); } catch (e) { console.error(e); } });
  JP.render();
  if (window.Screens.updateStartupCheck) setTimeout(() => { try { window.Screens.updateStartupCheck(); } catch (e) { /* нет сети */ } }, 4000);
  if (window.Screens.channelsAutoCheck) setTimeout(() => { try { window.Screens.channelsAutoCheck(); } catch (e) { console.error(e); } }, 9000);
  if (window.Screens.checkDebriefs) try { window.Screens.checkDebriefs(); } catch (e) { console.error(e); }
  if (notice) JP.modal({ title: 'Восстановление данных', body: JP.el('div', { class: 'small' }, notice), actions: [{ label: 'Понятно', class: 'btn-primary' }] });
});
