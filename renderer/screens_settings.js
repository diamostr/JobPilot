'use strict';

/* Настройки: ИИ, площадки, Telegram-каналы, подключения, промты, данные. */
(function () {
  const J = window.JP;
  const UI = window.UI;
  const { state, el, toast, modal, save, icon } = J;
  const field = UI.field;

  async function loadDemo() {
    modal({
      title: 'Загрузить демо-данные?', body: el('div', { class: 'small muted' }, 'Текущие данные будут заменены демонстрационным профилем «Алексей». Сначала можно сделать экспорт.'),
      actions: [{ label: 'Загрузить', class: 'btn-primary', onClick: async () => { const r = await window.jp.store.demo(); if (r) { replaceState(r); toast('Демо-данные загружены', 'success'); } } }, { label: 'Отмена', class: 'btn-secondary' }]
    });
  }

  function replaceState(d) {
    Object.keys(state).forEach((k) => { if (k !== 'ui') delete state[k]; });
    Object.keys(d).forEach((k) => { if (k !== 'ui') state[k] = d[k]; });
    state.ui = { aiOpen: state.ui ? state.ui.aiOpen : true, chat: [] };
    J.applyTheme(); J.render();
  }


  function move(list, i, d) { const j = i + d; if (j < 0 || j >= list.length) return; const t = list[i]; list[i] = list[j]; list[j] = t; save(); UI.refresh(); }

  function orderButtons(list, i) {
    return el('div', { class: 'row', style: 'gap:2px' },
      el('button', { class: 'icon-btn', title: 'Выше (приоритетнее)', html: icon('chevron_up', 'sm'), onclick: () => move(list, i, -1) }),
      el('button', { class: 'icon-btn', title: 'Ниже', html: icon('chevron_down', 'sm'), onclick: () => move(list, i, 1) }));
  }

  function joobleInstruction() {
    modal({
      title: 'Как получить ключ Jooble', body: el('div', { class: 'col gap-8 small' },
        el('div', {}, 'Jooble собирает вакансии с разных сайтов. Для личного пользования ключ бесплатный.'),
        el('ol', { style: 'padding-left:20px;margin:0', class: 'col gap-4' },
          el('li', {}, 'Откройте https://jooble.org/api/about и нажмите «Get API key» (или «Получить ключ»).'),
          el('li', {}, 'Укажите свою почту и согласитесь с условиями. Ключ придёт на почту.'),
          el('li', {}, 'Вставьте ключ в поле «Ключ Jooble» и включите площадку Jooble на вкладке «Площадки».')),
        el('div', { class: 'muted' }, 'Есть ли среди вакансий Jooble объявления с hh.ru, заранее не знаю: это видно только по результатам.')),
      actions: [{ label: 'Открыть страницу Jooble', class: 'btn-primary', onClick: () => { UI.openUrl('https://jooble.org/api/about'); return false; } }, { label: 'Закрыть', class: 'btn-secondary' }]
    });
  }

  function tgInstruction() {
    modal({
      title: 'Как подключить Telegram-каналы', body: el('div', { class: 'col gap-8 small' },
        el('div', {}, 'Бот и ключи не нужны. Приложение читает публичные каналы через их веб-версию (t.me/s/название), как это делает браузер.'),
        el('ol', { style: 'padding-left:20px;margin:0', class: 'col gap-4' },
          el('li', {}, 'Откройте канал в Telegram и посмотрите его адрес: t.me/название. Название — это то, что после t.me/.'),
          el('li', {}, 'В «Настройки → Telegram-каналы» впишите название (без @) и нажмите «Добавить».'),
          el('li', {}, 'Нажмите «Проверить»: если у канала есть публичный веб-просмотр, появится зелёная отметка.'),
          el('li', {}, 'Порядок в списке — приоритет. Стрелками переместите самые полезные каналы наверх.')),
        el('div', { class: 'muted' }, 'Ограничения: закрытые каналы, чаты и группы без публичной страницы не читаются. Telegram может быть недоступен без VPN — тогда проверка вернёт ошибку соединения.')),
      actions: [{ label: 'Понятно', class: 'btn-primary' }]
    });
  }

  const REGIONS = { RU: 'Россия и СНГ', KZ: 'Казахстан', AM: 'Армения', GE: 'Грузия', VN: 'Вьетнам', TH: 'Таиланд', SEA: 'Юго-Восточная Азия', EU: 'Европа', AE: 'ОАЭ', IL: 'Израиль', US: 'США', INT: 'Удалёнка и релокация' };
  const regionName = (r) => REGIONS[r] || (r ? r : 'Без региона');

  function sitesTab(box) {
    const S = state.settings.sources;
    const col = el('div', { class: 'col gap-12' }, el('div', { class: 'h4' }, 'Площадки с вакансиями (' + S.sites.length + ')'),
      el('div', { class: 'small muted' }, 'Площадки сгруппированы по странам. Включайте нужные кнопками. Порядок включённых — приоритет (стрелки). «Читается» — приложение опрашивает само. Остальные открываются в окне JobPilot, где вакансия добавляется кнопкой «+ Добавить в JobPilot». Если поиск на сайте не подставился из запроса, введите его на сайте сами.'));
    const order = Object.keys(REGIONS).concat(['']); const regs = [...new Set(S.sites.map((x) => x.region || ''))].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    regs.forEach((r) => {
      const list = S.sites.filter((x) => (x.region || '') === r); const on = list.filter((x) => x.enabled).length;
      const head = el('div', { class: 'row-between' }, el('div', { class: 'h4' }, regionName(r) + ' (' + on + '/' + list.length + ')'), el('div', { class: 'row gap-8' },
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { list.forEach((x) => { x.enabled = true; }); save(); UI.refresh(); } }, 'Включить все'),
        el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { list.forEach((x) => { x.enabled = false; }); save(); UI.refresh(); } }, 'Выключить')));
      const chips = el('div', { class: 'row wrap gap-8' });
      list.forEach((x) => { const c = el('button', { class: 'chip' + (x.enabled ? '' : ' plain'), title: x.mode === 'api' ? 'читается приложением' : 'открывается в окне JobPilot' }, (x.enabled ? '✓ ' : '') + x.name + (x.mode === 'api' ? ' ⚡' : '')); c.onclick = () => { x.enabled = !x.enabled; save(); UI.refresh(); }; chips.appendChild(c); });
      col.appendChild(el('div', { class: 'col gap-8' }, head, chips));
    });
    col.appendChild(el('div', { class: 'h4', style: 'margin-top:8px' }, 'Приоритет включённых'));
    S.sites.forEach((s, i) => { if (!s.enabled) return; col.appendChild(el('div', { class: 'card row-between', style: 'padding:8px 16px' },
      el('div', { class: 'row gap-8' }, el('span', { class: 'tnum muted' }, String(i + 1)), el('span', { class: 'h4' }, s.name), el('span', { class: 'badge badge-' + (s.mode === 'api' ? 'success' : 'neutral') }, s.mode === 'api' ? 'читается' : s.mode === 'browser' ? 'окно + кнопка' : 'в окне JobPilot'), el('span', { class: 'tiny muted' }, regionName(s.region))),
      el('div', { class: 'row gap-8' }, orderButtons(S.sites, i), s.custom ? el('button', { class: 'icon-btn', html: icon('trash', 'sm'), title: 'Удалить', onclick: () => { S.sites = S.sites.filter((x) => x !== s); save(); UI.refresh(); } }) : null))); });
    const name = el('input', { class: 'input', placeholder: 'Название площадки' }); const url = el('input', { class: 'input grow', placeholder: 'Ссылка поиска, где вместо запроса {q}' });
    col.appendChild(el('div', { class: 'row gap-8 wrap' }, name, url, el('button', { class: 'btn btn-secondary', onclick: () => { if (!name.value.trim() || !/^https?:\/\//.test(url.value.trim())) { toast('Укажите название и ссылку, начинающуюся с https://', 'warning'); return; } S.sites.push({ id: J.uid('site'), name: name.value.trim(), enabled: true, mode: 'link', url: url.value.trim(), custom: true, region: 'INT' }); save(); UI.refresh(); } }, 'Добавить площадку')));
    box.appendChild(col);
  }

  // Проверка каналов: по 3 параллельно, результат сохраняется; нерабочие отключаются сами
  let chRun = null;
  async function checkChannels(list, onStep) {
    if (chRun) return chRun; const S = state.settings.sources; const queue = list.slice(); const total = queue.length; let done = 0;
    chRun = (async () => {
      const worker = async () => { while (queue.length) { const c = queue.shift(); let r; try { r = await window.jp.sources.checkChannel(c.name); } catch (e) { r = { ok: false, error: 'проверка не удалась' }; } c.status = Object.assign({}, r, { at: new Date().toISOString() }); if (!r.ok && !r.group && !r.retry) c.enabled = false; done++; if (onStep) onStep(done, total); if (done % 20 === 0) save(); } };
      await Promise.all([worker(), worker(), worker()]);
      S.channelsCheckedAt = new Date().toISOString(); save();
    })().finally(() => { chRun = null; });
    return chRun;
  }
  function staleList() { const t = Date.now() - 14 * 86400000; return state.settings.sources.channels.filter((c) => !c.status || !c.status.at || c.status.retry || new Date(c.status.at).getTime() < t); }
  async function channelsAutoCheck() {
    const list = staleList(); if (!list.length || chRun) return;
    toast('Проверяю каналы Telegram (' + list.length + '): нерабочие отключу сама', 'info');
    await checkChannels(list, (d, t) => { state.ui.chProg = d + '/' + t; if (d === t) state.ui.chProg = ''; if ((location.hash || '').includes('settings') && state.ui.settingsTab === 'channels' && d % 10 === 0) UI.refresh(); });
    const ch = state.settings.sources.channels; const bad = ch.filter((c) => c.status && !c.status.ok && !c.status.group && !c.status.retry).length; const grp = ch.filter((c) => c.status && c.status.group).length; const later = ch.filter((c) => c.status && c.status.retry).length;
    toast('Каналы проверены. Нерабочих: ' + bad + ' (отключены)' + (grp ? '; групп, где нужен вход Telegram: ' + grp : '') + (later ? '; не удалось проверить (сеть): ' + later : ''), 'success');
    if ((location.hash || '').includes('settings')) UI.refresh();
  }

  // ---- Вход в Telegram: закрытые каналы, группы и разделы ----
  function tgState() { return state.ui.tg = Object.assign({ st: null, step: 'idle', img: '', err: '', busy: false, join: '' }, state.ui.tg || {}); }
  function tgRefresh() { if (state.ui.settingsTab === 'channels') UI.refresh(); }
  function tgInit() {
    if (state.ui.tgSub || !window.jp.tg) return; state.ui.tgSub = true;
    window.jp.tg.onEvent((d) => {
      const t = tgState();
      if (d.type === 'qr') { t.step = 'qr'; t.img = d.img; }
      else if (d.type === 'password') t.step = 'password';
      else if (d.type === 'ok') { t.step = 'idle'; t.err = ''; t.st = Object.assign({}, t.st, { connected: true, hasApi: true, me: d.me }); tgAfterLogin(); }
      else if (d.type === 'error') { t.err = d.error || 'ошибка'; t.step = 'idle'; }
      else if (d.type === 'join') { t.join = 'Вступаю: ' + d.done + '/' + d.total + ' (@' + d.name + (d.result.ok ? ' — ок' : ' — ' + (d.result.error || 'не удалось')) + ')'; const c = state.settings.sources.channels.find((x) => x.name === d.name); if (c && d.result.ok) { c.tgJoined = true; } }
      tgRefresh();
    });
    window.jp.tg.status().then((r) => { if (r && r.ok) { tgState().st = r; tgRefresh(); } });
  }
  async function tgAfterLogin() {
    const list = state.settings.sources.channels.filter((c) => c.status && (c.status.needsLogin || c.status.group));
    toast('Telegram подключён. Перепроверяю группы и закрытые каналы: ' + list.length, 'success'); save();
    if (list.length) { await checkChannels(list, () => {}); toast('Группы перепроверены', 'success'); tgRefresh(); }
  }
  function needJoin() { return state.settings.sources.channels.filter((c) => c.enabled && !c.tgJoined && c.status && (c.status.needsLogin || (c.status.tg && c.status.joined === false))); }

  function tgPanel(box) {
    tgInit(); const t = tgState(); const st = t.st || {}; const card = el('div', { class: 'card col gap-8' });
    const run = async (fn) => { t.busy = true; t.err = ''; tgRefresh(); try { await fn(); } catch (e) { t.err = String(e && e.message || e); } t.busy = false; tgRefresh(); };
    card.appendChild(el('div', { class: 'row-between wrap gap-8' }, el('div', { class: 'h4' }, 'Аккаунт Telegram'), st.connected ? el('span', { class: 'badge badge-success' }, 'подключён: ' + ((st.me && st.me.name) || '') + (st.me && st.me.username ? ' @' + st.me.username : '')) : el('span', { class: 'badge badge-neutral' }, 'не подключён')));
    if (t.err) card.appendChild(el('div', { class: 'small', style: 'color:var(--danger)' }, t.err));
    if (!st.hasApi) {
      card.appendChild(el('div', { class: 'small muted' }, 'Чтобы читать закрытые каналы и группы с разделами, нужен вход под вашим аккаунтом. Один раз получите ключи приложения Telegram: my.telegram.org → API development tools → создайте приложение (название любое). Скопируйте api_id и api_hash. Они сохраняются на этом компьютере в зашифрованном виде.'));
      const id = el('input', { class: 'input', placeholder: 'api_id (число)', style: 'max-width:180px' }); const hash = el('input', { class: 'input grow', placeholder: 'api_hash (32 символа)' });
      card.appendChild(el('div', { class: 'row gap-8 wrap' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => UI.openUrl('https://my.telegram.org/apps') }, 'Открыть my.telegram.org'), id, hash,
        el('button', { class: 'btn btn-primary', onclick: () => run(async () => { const r = await window.jp.tg.setApi({ apiId: id.value, apiHash: hash.value }); if (!r.ok) throw new Error(r.error); t.st = (await window.jp.tg.status()); }) }, 'Сохранить')));
    } else if (!st.connected) {
      if (t.step === 'idle') {
        const ph = el('input', { class: 'input', placeholder: '+7 999 123-45-67', style: 'max-width:220px' });
        card.appendChild(el('div', { class: 'small muted' }, 'Войти можно двумя способами. QR: откройте Telegram на телефоне → Настройки → Устройства → Подключить устройство и наведите камеру. Или по номеру: придёт код в Telegram.'));
        card.appendChild(el('div', { class: 'row gap-8 wrap' }, el('button', { class: 'btn btn-primary', disabled: t.busy, onclick: () => run(async () => { const r = await window.jp.tg.qr(); if (!r.ok) throw new Error(r.error); t.step = 'qr'; }) }, 'Войти по QR'), ph,
          el('button', { class: 'btn btn-secondary', disabled: t.busy, onclick: () => run(async () => { const r = await window.jp.tg.phone(ph.value); if (!r.ok) throw new Error(r.error); t.step = 'code'; }) }, 'Получить код')));
        card.appendChild(el('button', { class: 'btn btn-ghost btn-sm', onclick: () => run(async () => { await window.jp.tg.setApi({ reset: true }); t.st = await window.jp.tg.status(); }) }, 'Сменить api_id / api_hash'));
      } else if (t.step === 'qr') {
        card.appendChild(el('div', { class: 'row gap-12 wrap' }, t.img ? el('img', { src: t.img, width: 200, height: 200, style: 'background:#fff;border-radius:8px;padding:6px' }) : el('div', { class: 'muted' }, 'Готовлю QR…'),
          el('div', { class: 'col gap-8 small' }, el('div', {}, 'Telegram на телефоне → Настройки → Устройства → Подключить устройство → наведите на код. Код обновляется сам.'), el('button', { class: 'btn btn-secondary btn-sm', onclick: () => { window.jp.tg.qrCancel(); t.step = 'idle'; t.img = ''; tgRefresh(); } }, 'Отмена'))));
      } else if (t.step === 'code') {
        const code = el('input', { class: 'input', placeholder: 'Код из Telegram', style: 'max-width:200px' });
        card.appendChild(el('div', { class: 'row gap-8 wrap' }, code, el('button', { class: 'btn btn-primary', disabled: t.busy, onclick: () => run(async () => { const r = await window.jp.tg.code(code.value); if (!r.ok) throw new Error(r.error); if (r.needPassword) t.step = 'password'; else { t.step = 'idle'; t.st = await window.jp.tg.status(); tgAfterLogin(); } }) }, 'Войти'),
          el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { t.step = 'idle'; tgRefresh(); } }, 'Назад')));
      } else if (t.step === 'password') {
        const pw = el('input', { class: 'input', type: 'password', placeholder: 'Облачный пароль Telegram', style: 'max-width:260px' });
        card.appendChild(el('div', { class: 'row gap-8 wrap' }, pw, el('button', { class: 'btn btn-primary', disabled: t.busy, onclick: () => run(async () => { const r = await window.jp.tg.password(pw.value); if (!r.ok) throw new Error(r.error); if (!r.pending) { t.step = 'idle'; t.st = await window.jp.tg.status(); tgAfterLogin(); } }) }, 'Подтвердить')));
        card.appendChild(el('div', { class: 'tiny muted' }, 'У аккаунта включена двухэтапная проверка. Пароль нигде не сохраняется.'));
      }
    } else {
      const nj = needJoin();
      card.appendChild(el('div', { class: 'small muted' }, 'Закрытые каналы, группы и разделы теперь читаются через ваш аккаунт. Вступление идёт медленно и не больше 20 каналов в день, иначе Telegram может ограничить аккаунт. Каналы, в которые вступить нельзя (по приглашению), добавьте в «Импорт списком» вместе со ссылкой-приглашением позже.'));
      if (t.join) card.appendChild(el('div', { class: 'small' }, t.join));
      card.appendChild(el('div', { class: 'row gap-8 wrap' },
        el('button', { class: 'btn btn-primary', disabled: t.busy || !nj.length, onclick: () => run(async () => { const r = await window.jp.tg.join(nj.map((c) => c.name)); if (!r.ok) throw new Error(r.error); save(); t.join = 'Готово. Вступил в ' + Object.values(r.results).filter((x) => x.ok).length + ' из ' + Object.keys(r.results).length + (r.skipped ? '. Остальные ' + r.skipped + ' — завтра (лимит ' + r.limit + ' в день)' : ''); }) }, 'Вступить в нужные каналы (' + nj.length + ')'),
        el('button', { class: 'btn btn-secondary', onclick: () => { const l = state.settings.sources.channels.filter((c) => c.status && !c.status.ok && !c.status.stale); checkChannels(l, () => {}).then(() => { toast('Перепроверено: ' + l.length, 'success'); tgRefresh(); }); } }, 'Перепроверить нерабочие'),
        el('button', { class: 'btn btn-ghost', onclick: () => run(async () => { await window.jp.tg.logout(); t.st = await window.jp.tg.status(); t.join = ''; }) }, 'Выйти из Telegram')));
    }
    box.appendChild(card);
  }

  function channelsTab(box) {
    const S = state.settings.sources; const f = state.ui.ch = Object.assign({ q: '', region: '', group: '', st: '', limit: 60 }, state.ui.ch || {});
    const all = S.channels; const okN = all.filter((c) => c.status && c.status.ok).length, badN = all.filter((c) => c.status && !c.status.ok && !c.status.group && !c.status.retry).length, grpN = all.filter((c) => c.status && c.status.group).length, newN = all.filter((c) => !c.status).length, onN = all.filter((c) => c.enabled).length;
    const col = el('div', { class: 'col gap-12' });
    tgPanel(col);
    const checkBtn = el('button', { class: 'btn btn-secondary btn-sm' }, chRun ? 'Проверяю ' + (state.ui.chProg || '…') : 'Проверить все (' + all.length + ')');
    checkBtn.onclick = () => { if (chRun) return; checkBtn.disabled = true; checkChannels(all.slice(), (d, t) => { checkBtn.textContent = 'Проверяю ' + d + '/' + t; }).then(() => { toast('Готово: нерабочие отключены', 'success'); UI.refresh(); }); };
    col.appendChild(el('div', { class: 'row-between wrap gap-8' }, el('div', { class: 'h4' }, 'Telegram-каналы с вакансиями'), el('div', { class: 'row gap-8' },
      el('button', { class: 'btn btn-secondary btn-sm', onclick: tgInstruction }, icon('info', 'sm') + ' Как подключить'),
      el('button', { class: 'btn btn-secondary btn-sm', onclick: importChannels }, 'Импорт списком'), checkBtn)));
    col.appendChild(el('div', { class: 'small muted' }, 'Всего ' + all.length + ' · рабочих ' + okN + ' · нерабочих ' + badN + ' · группы с входом ' + grpN + ' · не проверено ' + newN + ' · включено ' + onN + '. Приложение само проверяет каналы при запуске (раз в 14 дней), закрытые и давно молчащие отключает и запоминает. Каналы с открытым веб-просмотром читаются сразу. Закрытые каналы и группы с разделами читаются после входа в Telegram (блок выше).'));
    // фильтры
    const regs = [...new Set(all.map((c) => c.region || ''))]; const groups = [...new Set(all.map((c) => c.group))];
    const sel = (opts, val, on) => { const x = el('select', { class: 'input', style: 'max-width:200px' }, opts.map(([v, l]) => { const o = el('option', { value: v }, l); if (v === val) o.selected = true; return o; })); x.onchange = () => { on(x.value); f.limit = 60; UI.refresh(); }; return x; };
    const q = el('input', { class: 'input', placeholder: 'Поиск по названию', value: f.q, style: 'max-width:200px' }); q.oninput = () => { f.q = q.value; f.limit = 60; clearTimeout(q._t); q._t = setTimeout(() => { UI.refresh(); }, 250); };
    col.appendChild(el('div', { class: 'row gap-8 wrap' }, q,
      sel([['', 'Все страны']].concat(regs.map((r) => [r, regionName(r)])), f.region, (v) => { f.region = v; }),
      sel([['', 'Все группы']].concat(groups.map((g) => [g, g])), f.group, (v) => { f.group = v; }),
      sel([['', 'Любой статус'], ['ok', 'Рабочие'], ['bad', 'Нерабочие'], ['grp', 'Группы (нужен вход)'], ['new', 'Не проверены'], ['on', 'Включённые']], f.st, (v) => { f.st = v; })));
    const shown = all.filter((c) => (!f.q || c.name.toLowerCase().includes(f.q.toLowerCase())) && (!f.region || (c.region || '') === f.region) && (!f.group || c.group === f.group) &&
      (!f.st || (f.st === 'ok' && c.status && c.status.ok) || (f.st === 'bad' && c.status && !c.status.ok && !c.status.group && !c.status.retry) || (f.st === 'grp' && c.status && c.status.group) || (f.st === 'new' && !c.status) || (f.st === 'on' && c.enabled)));
    col.appendChild(el('div', { class: 'row gap-8 wrap' }, el('span', { class: 'small muted' }, 'Показано ' + shown.length + ': '),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { shown.forEach((c) => { if (!c.status || c.status.ok) c.enabled = true; }); save(); UI.refresh(); } }, 'Включить показанные (кроме нерабочих)'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { shown.forEach((c) => { c.enabled = false; }); save(); UI.refresh(); } }, 'Выключить показанные'),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { const bad = all.filter((c) => c.status && !c.status.ok && !c.status.group && !c.status.retry); S.channels = all.filter((c) => !bad.includes(c)); save(); UI.refresh(); toast('Удалено нерабочих: ' + bad.length, 'success'); } }, 'Удалить нерабочие из списка')));
    shown.slice(0, f.limit).forEach((c) => {
      const st = c.status; const KIND = { forum: 'группа с разделами', group: 'группа', channel: 'канал' };
      const badge = !st ? el('span', { class: 'badge badge-neutral' }, 'не проверялся') : st.ok ? el('span', { class: 'badge badge-success', title: st.lastAt ? 'последний пост ' + st.lastAt.slice(0, 10) : '' }, st.kind ? 'рабочий · ' + (KIND[st.kind] || st.kind) : 'рабочий') : st.group ? el('span', { class: 'badge badge-warning', title: st.error }, 'группа: нужен вход Telegram') : st.retry ? el('span', { class: 'badge badge-neutral', title: st.error }, 'проверить позже') : el('span', { class: 'badge badge-danger', title: st.error }, st.stale ? 'молчит' : 'не читается');
      const chk = el('button', { class: 'btn btn-ghost btn-sm' }, 'Проверить'); chk.onclick = () => UI.busy(chk, '…', async () => { const r = await window.jp.sources.checkChannel(c.name); c.status = Object.assign({}, r, { at: new Date().toISOString() }); if (!r.ok && !r.group && !r.retry) c.enabled = false; save(); UI.refresh(); });
      const i = all.indexOf(c);
      col.appendChild(el('div', { class: 'card row-between wrap gap-8', style: 'padding:8px 16px' },
        el('div', { class: 'row gap-8 wrap' }, el('button', { class: 'chip' + (c.enabled ? '' : ' plain'), onclick: () => { c.enabled = !c.enabled; save(); UI.refresh(); } }, (c.enabled ? '✓ ' : '') + '@' + c.name), el('span', { class: 'tiny muted' }, c.group + ' · ' + regionName(c.region)), badge, st && !st.ok && !st.group ? el('span', { class: 'tiny', style: 'color:var(--warning)' }, st.error) : null),
        el('div', { class: 'row gap-8' }, chk, orderButtons(S.channels, i), el('button', { class: 'icon-btn', html: icon('trash', 'sm'), title: 'Удалить', onclick: () => { S.channels = S.channels.filter((x) => x !== c); save(); UI.refresh(); } }))));
    });
    if (shown.length > f.limit) col.appendChild(el('div', {}, el('button', { class: 'btn btn-secondary', onclick: () => { f.limit += 100; UI.refresh(); } }, 'Показать ещё (' + (shown.length - f.limit) + ')')));
    const inp = el('input', { class: 'input', placeholder: 'Название канала, например product_jobs' });
    const add = () => { const n = inp.value.trim().replace(/^@|^https?:\/\/t\.me\/(s\/)?/, ''); if (!/^[A-Za-z0-9_]{4,32}$/.test(n)) { toast('Название канала: латиница, цифры и _, от 4 символов', 'warning'); return; } if (S.channels.some((c) => c.name.toLowerCase() === n.toLowerCase())) { toast('Такой канал уже есть', 'warning'); return; } S.channels.unshift({ name: n, group: 'Мои каналы', region: 'RU', enabled: true, status: null }); save(); UI.refresh(); };
    col.appendChild(el('div', { class: 'row gap-8' }, inp, el('button', { class: 'btn btn-secondary', onclick: add }, 'Добавить')));
    box.appendChild(col);
  }

  // Импорт: вставьте ссылки или @имена через пробел, запятую или с новой строки
  function importChannels() {
    const ta = el('textarea', { class: 'textarea', rows: 10, placeholder: '@product_jobs\nhttps://t.me/forproducts\nt.me/s/pmclub, juno_jobs' });
    modal({ title: 'Импорт каналов списком', body: el('div', { class: 'col gap-8' }, el('div', { class: 'small muted' }, 'Вставьте @имена или ссылки t.me. Новые каналы добавятся и сразу проверятся; нерабочие отключатся.'), ta),
      actions: [{ label: 'Добавить', class: 'btn-primary', onClick: () => {
        const S = state.settings.sources; const names = [...new Set(ta.value.split(/[\s,;]+/).map((x) => x.trim().replace(/^@/, '').replace(/^(https?:\/\/)?t\.me\/(s\/)?/i, '').replace(/[/?#].*$/, '')).filter((x) => /^[A-Za-z0-9_]{4,32}$/.test(x)))];
        const fresh = names.filter((n) => !S.channels.some((c) => c.name.toLowerCase() === n.toLowerCase()));
        const added = fresh.map((n) => ({ name: n, group: 'Мои каналы', region: 'RU', enabled: true, status: null })); S.channels = added.concat(S.channels); save();
        toast('Добавлено: ' + added.length + (names.length - added.length ? ' (уже были: ' + (names.length - added.length) + ')' : ''), 'success'); UI.refresh();
        if (added.length) checkChannels(added, () => {}).then(() => { toast('Новые каналы проверены', 'success'); UI.refresh(); });
      } }, { label: 'Отмена', class: 'btn-secondary' }] });
  }

  function connectionsTab(box) {
    const S = state.settings.sources;
    const tok = el('input', { class: 'input grow', type: 'password', value: S.joobleKey || '', placeholder: 'ключ Jooble', autocomplete: 'off', spellcheck: 'false' });
    tok.addEventListener('change', () => { S.joobleKey = tok.value.replace(/\s+/g, ''); tok.value = S.joobleKey; save(); toast(S.joobleKey ? 'Ключ Jooble сохранён' : 'Ключ Jooble удалён', 'success'); });
    const eye = el('button', { class: 'icon-btn', html: icon('eye', 'sm'), onclick: () => { tok.type = tok.type === 'password' ? 'text' : 'password'; } });
    const open = el('button', { class: 'btn btn-primary btn-sm' }, 'Открыть hh.ru в окне JobPilot');
    open.onclick = async () => { const r = await window.jp.browser.open('https://hh.ru/'); if (!r || !r.ok) toast('Не удалось открыть окно: ' + ((r && r.error) || ''), 'error'); };
    const forget = el('button', { class: 'btn btn-ghost btn-sm' }, 'Выйти со всех сайтов в окне');
    forget.onclick = async () => { await window.jp.browser.clear(); toast('Вход на сайтах в окне JobPilot сброшен', 'success'); };
    box.appendChild(el('div', { class: 'col gap-16', style: 'max-width:680px' },
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'hh.ru и другие сайты без API (SuperJob, LinkedIn…)'),
        el('div', { class: 'small muted' }, 'hh.ru закрыл API для соискателей и запрещает автоматический сбор, поэтому приложение само его не читает. Вместо этого сайт открывается в окне JobPilot: вы ищете и входите сами (данные для входа приложению не передаются), а на нужной вакансии нажимаете плавающую кнопку «+ Добавить в JobPilot». Вакансия попадает в раздел «Поиск работы» с процентом совпадения, резюме и письмом.'),
        el('div', { class: 'row gap-8 wrap' }, open, forget)),
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'Работа России'), el('div', { class: 'small muted' }, 'Подключение не требуется: официальный открытый портал trudvsem.ru. Вакансий IT там меньше, чем на коммерческих площадках.')),
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'Jooble'), el('div', { class: 'small muted' }, 'Агрегатор вакансий, нужен бесплатный ключ.'),
        el('div', { class: 'row gap-8' }, tok, eye), el('div', {}, el('button', { class: 'btn btn-secondary btn-sm', onclick: joobleInstruction }, icon('info', 'sm') + ' Инструкция: как получить ключ')),
        el('div', { class: 'tiny muted' }, S.joobleKey ? 'Ключ сохранён (хранится на этом компьютере в зашифрованном виде).' : 'Ключ не задан.')),
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'Хабр Карьера'), el('div', { class: 'small muted' }, 'Подключение не требуется: читается публичный список вакансий. Если формат сайта изменится, в результатах поиска появится ошибка.')),
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'Telegram'), el('div', { class: 'small muted' }, 'Бот не нужен: публичные каналы читаются через веб-версию. Часть каналов перепубликует вакансии с hh.ru. Список настраивается на вкладке «Telegram-каналы».'), el('div', {}, el('button', { class: 'btn btn-secondary btn-sm', onclick: tgInstruction }, icon('info', 'sm') + ' Инструкция')))));
  }

  function autoTab(box) {
    const A = state.settings.autoapply;
    const col = el('div', { class: 'col gap-16', style: 'max-width:720px' });
    col.appendChild(el('div', { class: 'h4' }, 'Отклики на вакансии'));
    const modes = el('div', { class: 'row gap-8 wrap' });
    [['assist', 'Полуавтомат', 'Открываю вакансию, подставляю письмо и данные, а нажимаете вы'], ['auto', 'Автоматический', 'Само открывает вакансии hh.ru, пишет письмо и нажимает «Откликнуться»']].forEach(([k, l, h]) => {
      const c = el('button', { class: 'card card-pad col gap-4', style: 'text-align:left;cursor:pointer;flex:1;min-width:260px;border:2px solid ' + (A.mode === k ? 'var(--brand-blue)' : 'transparent') }, el('div', { class: 'h4' }, (A.mode === k ? '● ' : '○ ') + l), el('div', { class: 'small muted' }, h));
      c.onclick = () => { A.mode = k; save(); UI.refresh(); }; modes.appendChild(c);
    });
    col.appendChild(modes);
    col.appendChild(el('div', { class: 'small', style: 'padding:12px 14px;border-radius:10px;background:var(--surface-low)' },
      el('b', {}, 'Что нужно знать об автоматическом режиме. '),
      'Он работает только на hh.ru и только в окне JobPilot, где вы вошли сами (пароль и код приложение не вводит). Правила сайтов запрещают автоматизацию, поэтому есть риск проверок и ограничений аккаунта. Приложение не обходит капчи и проверки: при их появлении оно останавливается. Темп случайный, есть дневной лимит и рабочие часы, но это снижает риск, а не убирает его. Селекторы hh.ru проверены на тестовых страницах, но не на живом сайте: если разметка отличается, вакансия пропускается и помечается для ручного отклика.'));
    const num = (label, key, min, max, hint) => { const i = el('input', { class: 'input', type: 'number', min, max, value: String(A[key]), style: 'width:110px' }); i.addEventListener('change', () => { A[key] = Math.max(min, Math.min(max, Number(i.value) || min)); i.value = A[key]; if (key === 'minDelaySec' && A.maxDelaySec < A.minDelaySec) A.maxDelaySec = A.minDelaySec; save(); }); return field(label, i, hint); };
    col.appendChild(el('div', { class: 'card card-pad col gap-12' }, el('div', { class: 'h4' }, 'Темп и ограничения'),
      el('div', { class: 'row gap-16 wrap' }, num('Откликов в день, не больше', 'dailyLimit', 1, 50, 'Рекомендуем 5–10'), num('За один запуск, не больше', 'sessionLimit', 1, 50)),
      el('div', { class: 'row gap-16 wrap' }, num('Пауза между откликами от, сек', 'minDelaySec', 15, 1800), num('до, сек', 'maxDelaySec', 15, 3600, 'Каждая пауза случайная в этих пределах')),
      el('div', { class: 'row gap-16 wrap' }, num('Длинный перерыв после, откликов от', 'longPauseFrom', 2, 20), num('до', 'longPauseTo', 2, 30)),
      el('div', { class: 'row gap-16 wrap' }, num('Длина перерыва от, сек', 'longPauseMinSec', 30, 3600), num('до, сек', 'longPauseMaxSec', 30, 7200)),
      el('div', { class: 'row gap-16 wrap' }, num('Работать с, час', 'activeFrom', 0, 23, 'Вне этих часов не откликаюсь'), num('до, час', 'activeTo', 1, 24)),
      num('Остановиться после неудач подряд', 'maxFails', 1, 10, 'Автоматический стоп при ошибках, капче или просьбе войти')));
    const ack = el('input', { type: 'checkbox' }); ack.checked = !!A.acknowledged; ack.onchange = () => { A.acknowledged = ack.checked; save(); };
    col.appendChild(el('label', { class: 'row gap-8 small', style: 'cursor:pointer' }, ack, 'Я понимаю риски автоматических откликов и включаю автоматический режим на свою ответственность'));
    col.appendChild(el('div', { class: 'tiny muted' }, 'Остановить можно в любой момент: красной кнопкой «СТОП» в окне hh.ru или кнопкой «Стоп» в разделе «Поиск работы». Автоматически останавливается при капче, просьбе войти, серии неудач, окончании лимита и выходе за рабочие часы.'));
    box.appendChild(col);
  }

  function promptsTab(box) {
    const P = window.JPPrompts; const S = state.settings;
    const col = el('div', { class: 'col gap-16' }, el('div', { class: 'small muted' }, 'Это системные промты, по которым работает ИИ. Можно править под себя; формат ответа приложение добавляет само. «Сбросить» вернёт стандартный текст.'));
    Object.keys(P.PROMPT_LABELS).forEach((k) => {
      const ta = el('textarea', { class: 'textarea', rows: 12, value: (S.prompts[k] || '') || P.DEFAULT_PROMPTS[k] });
      ta.addEventListener('change', () => { const v = ta.value.trim(); if (!v || v === P.DEFAULT_PROMPTS[k].trim()) delete S.prompts[k]; else S.prompts[k] = v; save(); });
      const reset = el('button', { class: 'btn btn-ghost btn-sm', onclick: () => { delete S.prompts[k]; save(); ta.value = P.DEFAULT_PROMPTS[k]; toast('Промт сброшен', 'success'); } }, 'Сбросить');
      col.appendChild(field(P.PROMPT_LABELS[k] + (S.prompts[k] ? ' (изменён)' : ''), el('div', { class: 'col gap-4' }, ta, el('div', {}, reset))));
    });
    box.appendChild(col);
  }

  function settings(root) {
    root.innerHTML = '';
    root.appendChild(el('div', { class: 'col gap-4' }, el('div', { class: 'h1' }, 'Настройки'), el('div', { class: 'muted small' }, 'Подключение ИИ, площадки и Telegram-каналы, промты и данные.')));
    const tabs = el('div', { class: 'tabs', style: 'margin-top:12px;flex-wrap:wrap' });
    const names = [['ai', 'ИИ'], ['sites', 'Площадки'], ['channels', 'Telegram-каналы'], ['connections', 'Подключения'], ['auto', 'Автоотклик'], ['prompts', 'Промты'], ['data', 'Данные'], ['ui', 'Интерфейс'], ['about', 'О программе']];
    const active = state.ui.settingsTab || 'ai';
    names.forEach(([k, l]) => tabs.appendChild(el('button', { class: 'tab' + (active === k ? ' active' : ''), onclick: () => { state.ui.settingsTab = k; J.render(); } }, l)));
    root.appendChild(tabs);
    const box = el('div', { class: 'card card-pad', style: 'margin-top:16px;max-width:900px' });
    root.appendChild(box);
    const S = state.settings;
    if (active === 'ai') {
      const ai = S.ai;
      ai.keys = ai.keys || {};
      const PROVIDERS = {
        demo: { name: 'Демо-режим (без ключа)' },
        claude: { name: 'Claude (Anthropic)', keyPh: 'sk-ant-…', keyPrefix: 'sk-ant-', models: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'] },
        openai: { name: 'OpenAI', keyPh: 'sk-…', keyPrefix: 'sk-', models: ['gpt-4o-mini', 'gpt-4o'] },
        deepseek: { name: 'DeepSeek', keyPh: 'sk-…', keyPrefix: 'sk-', models: ['deepseek-flash', 'deepseek-v4-pro'], keyUrl: 'https://platform.deepseek.com/api_keys', note: 'Ключ создаётся в личном кабинете DeepSeek (раздел API keys). Запросы оплачиваются с баланса аккаунта — если баланс нулевой, DeepSeek вернёт ошибку 402.' },
        local: { name: 'Локальная модель (Ollama, LM Studio…)', keyPh: 'обычно не нужен', models: [] }
      };
      const prov = el('select', { class: 'input' });
      Object.entries(PROVIDERS).forEach(([v, p]) => { const o = el('option', { value: v }, p.name); if (ai.provider === v) o.selected = true; prov.appendChild(o); });
      prov.onchange = () => {
        // у каждого провайдера свой ключ и своя модель: при переключении не путаем их
        if (ai.provider && ai.provider !== 'demo') { ai.keys[ai.provider] = ai.apiKey || ''; ai.keys[ai.provider + ':model'] = ai.model || ''; }
        ai.provider = prov.value;
        ai.apiKey = ai.keys[ai.provider] || '';
        ai.model = ai.keys[ai.provider + ':model'] || '';
        ai.lastTest = null;
        save(); J.render();
      };
      const P = PROVIDERS[ai.provider] || PROVIDERS.demo;
      const col = el('div', { class: 'col gap-16', style: 'max-width:560px' });
      col.appendChild(field('Провайдер', prov, ai.provider === 'demo' ? 'Демо-режим работает без ключа: тексты собираются только из ваших данных, без «додумывания».' : null));

      const status = el('div', { class: 'small' });
      const showStatus = () => {
        const t = ai.lastTest;
        if (!t) { status.textContent = ai.provider === 'demo' ? '' : 'Подключение ещё не проверялось.'; status.style.color = 'var(--text-muted)'; return; }
        status.textContent = t.ok ? `Подключено ✓ ${t.model ? 'Модель: ' + t.model + '. ' : ''}Ответ за ${(t.ms / 1000).toFixed(1)} с.` : 'Не удалось подключиться: ' + t.error;
        status.style.color = t.ok ? 'var(--success)' : 'var(--danger)';
      };
      const runTest = async (btn) => {
        if (btn) btn.disabled = true;
        status.textContent = 'Проверяю подключение…'; status.style.color = 'var(--text-muted)';
        await save();
        const r = await window.jp.aiTest();
        if (btn) btn.disabled = false;
        ai.lastTest = r && r.ok ? { ok: true, ms: r.ms || 0, model: r.model || '', at: new Date().toISOString() } : { ok: false, error: (r && r.error) || 'нет ответа', at: new Date().toISOString() };
        await save();
        showStatus();
        J.render(); // обновить индикатор в меню
      };

      if (ai.provider !== 'demo') {
        if (P.note) col.appendChild(el('div', { class: 'small', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' }, P.note));
        const keyInp = el('input', { class: 'input grow', type: 'password', value: ai.apiKey || '', placeholder: P.keyPh, autocomplete: 'off', spellcheck: 'false' });
        const keyWarn = el('div', { class: 'tiny', style: 'color:var(--warning)' });
        const checkKey = (v) => {
          keyWarn.textContent = v && P.keyPrefix && !v.startsWith(P.keyPrefix) ? `Похоже, это не ключ ${P.name}: обычно он начинается с «${P.keyPrefix}».` : '';
        };
        const applyKey = () => {
          // убираем то, что часто прилипает при копировании: пробелы, кавычки, «Bearer»
          const v = keyInp.value.replace(/^\s*(bearer\s+)?/i, '').replace(/["'\s]/g, '');
          keyInp.value = v;
          if (v === (ai.apiKey || '')) return false;
          ai.apiKey = v; ai.keys[ai.provider] = v; ai.lastTest = null;
          checkKey(v);
          save();
          return true;
        };
        keyInp.addEventListener('change', () => { if (applyKey() && ai.apiKey) runTest(testBtn); });
        keyInp.addEventListener('paste', () => setTimeout(() => { if (applyKey() && ai.apiKey) runTest(testBtn); }, 0));
        const eye = el('button', { class: 'icon-btn', title: 'Показать / скрыть ключ', html: icon('eye', 'sm') });
        eye.onclick = () => { keyInp.type = keyInp.type === 'password' ? 'text' : 'password'; };
        const clear = el('button', { class: 'icon-btn', title: 'Удалить ключ', html: icon('trash', 'sm') });
        clear.onclick = () => { keyInp.value = ''; ai.apiKey = ''; ai.keys[ai.provider] = ''; ai.lastTest = null; save(); J.render(); };
        const keyRow = el('div', { class: 'row gap-8' }, keyInp, eye, clear);
        const keyField = field('API-ключ' + (ai.provider === 'local' ? ' (обычно не нужен)' : ''), keyRow, 'Ключ хранится только на этом компьютере в зашифрованном виде и не попадает в экспорт. После вставки подключение проверится автоматически.');
        keyField.appendChild(keyWarn);
        if (P.keyUrl) keyField.appendChild(el('button', { class: 'btn btn-ghost btn-sm', style: 'align-self:flex-start', onclick: () => window.jp.openExternal(P.keyUrl) }, icon('launch', 'sm') + ' Получить ключ ' + P.name.split(' ')[0]));
        checkKey(ai.apiKey);
        col.appendChild(keyField);

        if (P.models.length) {
          const mSel = el('select', { class: 'input' });
          const cur = ai.model || P.models[0];
          P.models.forEach((m, i) => { const o = el('option', { value: m }, m + (i === 0 ? ' — по умолчанию' : '')); if (m === cur) o.selected = true; mSel.appendChild(o); });
          const custom = el('option', { value: '__custom' }, 'Другая модель…');
          if (ai.model && !P.models.includes(ai.model)) custom.selected = true;
          mSel.appendChild(custom);
          const mInp = el('input', { class: 'input', value: ai.model && !P.models.includes(ai.model) ? ai.model : '', placeholder: 'Точное название модели', style: (ai.model && !P.models.includes(ai.model)) ? '' : 'display:none' });
          mSel.onchange = () => {
            if (mSel.value === '__custom') { mInp.style.display = ''; mInp.focus(); return; }
            mInp.style.display = 'none';
            ai.model = mSel.value === P.models[0] ? '' : mSel.value; ai.keys[ai.provider + ':model'] = ai.model; ai.lastTest = null; save(); showStatus();
          };
          mInp.onchange = () => { ai.model = mInp.value.trim(); ai.keys[ai.provider + ':model'] = ai.model; ai.lastTest = null; save(); showStatus(); };
          col.appendChild(field('Модель', el('div', { class: 'col gap-8' }, mSel, mInp), ai.provider === 'deepseek' ? 'deepseek-flash — быстрая и недорогая, подходит для всех задач приложения.' : null));
        } else {
          col.appendChild(field('Модель', el('input', { class: 'input', value: ai.model || '', placeholder: 'llama3.1', onchange: (e) => { ai.model = e.target.value.trim(); ai.lastTest = null; save(); } })));
        }
        if (ai.provider === 'local') col.appendChild(field('Адрес локальной модели', el('input', { class: 'input', value: ai.localEndpoint || '', placeholder: 'http://localhost:11434', onchange: (e) => { ai.localEndpoint = e.target.value.trim(); ai.lastTest = null; save(); } }), 'OpenAI-совместимый сервер: Ollama — http://localhost:11434, LM Studio — http://localhost:1234'));
      }
      const testBtn = el('button', { class: 'btn btn-primary', style: 'align-self:flex-start' }, 'Проверить подключение');
      testBtn.onclick = () => runTest(testBtn);
      if (ai.provider !== 'demo' && ai.provider !== 'local' && !ai.apiKey) testBtn.disabled = true;
      col.appendChild(el('div', { class: 'col gap-8' }, testBtn, status));
      showStatus();
      box.appendChild(col);
    } else if (active === 'sites') { sitesTab(box);
    } else if (active === 'channels') { channelsTab(box);
    } else if (active === 'connections') { connectionsTab(box);
    } else if (active === 'auto') { autoTab(box);
    } else if (active === 'prompts') { promptsTab(box);
    } else if (active === 'data') {
      const wrap = el('div', { class: 'col gap-12', style: 'max-width:600px' }, el('div', { class: 'h4' }, 'Данные и приватность'), el('div', { class: 'small muted' }, 'Все данные хранятся локально на этом компьютере. При каждом сохранении делается резервная копия.'));
      const row = el('div', { class: 'row gap-8 wrap' });
      row.appendChild(el('button', { class: 'btn btn-secondary', onclick: async () => {
        const data = JSON.parse(JSON.stringify(state)); delete data.ui;
        if (data.settings && data.settings.ai) { data.settings.ai.apiKey = ''; delete data.settings.ai.keys; delete data.settings.ai.apiKeyEnc; delete data.settings.ai.keysEnc; data.settings.ai.lastTest = null; }
        if (data.settings && data.settings.sources) { data.settings.sources.joobleKey = ''; delete data.settings.sources.joobleKeyEnc; }
        if (data.settings && data.settings.update) { delete data.settings.update.token; delete data.settings.update.tokenEnc; }
        const r = await window.jp.exportFile({ kind: 'json', filename: 'jobpilot-backup.json', content: JSON.stringify(data, null, 2) });
        if (r && r.ok) toast('Экспорт сохранён (без API-ключа)', 'success');
      } }, icon('download', 'sm') + ' Экспорт JSON'));
      row.appendChild(el('button', { class: 'btn btn-secondary', onclick: () => modal({
        title: 'Импортировать данные?', body: el('div', { class: 'small muted' }, 'Текущие данные будут заменены данными из файла. API-ключ останется прежним.'),
        actions: [{ label: 'Выбрать файл', class: 'btn-primary', onClick: async () => {
          const key = S.ai.apiKey, keys = S.ai.keys, provider = S.ai.provider, model = S.ai.model, hh = S.sources.joobleKey;
          const r = await window.jp.store.importFile();
          if (!r || r.canceled) return;
          if (!r.ok) { toast('Не удалось импортировать: ' + r.error, 'error'); return; }
          Object.assign(r.data.settings.ai, { apiKey: key, keys, provider, model }); r.data.settings.sources.joobleKey = hh; replaceState(r.data); save(); toast('Данные импортированы', 'success');
        } }, { label: 'Отмена', class: 'btn-secondary' }]
      }) }, icon('folder', 'sm') + ' Импорт JSON'));
      row.appendChild(el('button', { class: 'btn btn-secondary', onclick: loadDemo }, icon('sparkles', 'sm') + ' Загрузить демо-данные'));
      row.appendChild(el('button', { class: 'btn btn-danger', onclick: () => modal({
        title: 'Очистить все данные?', body: el('div', { class: 'small muted' }, 'Будут удалены системное резюме, резюме, вакансии, отклики и тренировки. Настройки ИИ сохранятся. Действие нельзя отменить.'),
        actions: [{ label: 'Очистить', class: 'btn-danger', onClick: async () => {
          const ai = JSON.parse(JSON.stringify(S.ai)); const sources = JSON.parse(JSON.stringify(S.sources));
          const r = await window.jp.store.clear();
          if (r) { r.settings.ai = ai; r.settings.sources = sources; replaceState(r); save(); toast('Данные очищены'); }
        } }, { label: 'Отмена', class: 'btn-secondary' }]
      }) }, icon('trash', 'sm') + ' Очистить всё'));
      wrap.appendChild(row);
      box.appendChild(wrap);
    } else if (active === 'ui') {
      const ap = S.appearance;
      const th = el('select', { class: 'input' }, [['light', 'Светлая'], ['dark', 'Тёмная'], ['system', 'Как в системе']].map(([v, l]) => { const o = el('option', { value: v }, l); if (ap.theme === v) o.selected = true; return o; }));
      th.onchange = () => { ap.theme = th.value; save(); J.applyTheme(); J.render(); };
      const name = el('input', { class: 'input', value: state.user.name || '', placeholder: 'Как к вам обращаться' });
      name.onchange = () => { state.user.name = name.value.trim(); state.user.initials = (state.user.name || '?').split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase() || '?'; save(); J.render(); };
      box.appendChild(el('div', { class: 'col gap-16', style: 'max-width:520px' }, field('Тема', th), field('Имя', name, 'Показывается внизу бокового меню.')));
    } else if (active === 'about') {
      const U = S.update = Object.assign({ token: '', auto: true }, S.update || {});
      const info = el('div', { class: 'col gap-8 small' }, el('div', { class: 'muted' }, 'Загрузка…'));
      const upd = el('div', { class: 'col gap-8 small', style: 'margin-top:16px' });
      box.appendChild(info); box.appendChild(el('div', { class: 'h4', style: 'margin-top:20px' }, 'Обновления с GitHub')); box.appendChild(upd);
      window.jp.version().then((v) => {
        info.innerHTML = '';
        info.appendChild(el('div', { class: 'h4' }, 'JobPilot ' + (v.version || '')));
        info.appendChild(el('div', { class: 'muted' }, 'Electron ' + (v.electron || '')));
        if (v.dataPath) info.appendChild(el('div', { class: 'muted' }, 'Файл данных: ' + v.dataPath));
      });
      upd.appendChild(el('div', { class: 'muted' }, 'Автообновление отключено в открытой исходной версии. Токен GitHub не требуется.'));
    }
  }

  // Проверка и загрузка обновлений
  async function checkUpdate(out, btn, silent) {
    if (btn) { btn.disabled = true; btn.textContent = 'Проверяю…'; }
    const r = await window.jp.update.check();
    if (btn) { btn.disabled = false; btn.textContent = 'Проверить обновления'; }
    if (!out) return r;
    out.innerHTML = '';
    if (!r.ok) { out.appendChild(el('div', { style: 'color:var(--warning)' }, 'Не удалось проверить: ' + r.error)); return r; }
    if (!r.newer) { out.appendChild(el('div', {}, 'Установлена последняя версия: ' + r.current + '.')); return r; }
    out.appendChild(el('div', { class: 'h4' }, 'Доступна версия ' + r.latest + ' (у вас ' + r.current + ')'));
    if (r.notes) out.appendChild(el('div', { class: 'muted', style: 'white-space:pre-wrap;max-height:160px;overflow:auto' }, r.notes));
    if (r.light) {
      const mb = Math.max(1, Math.round((r.light.size || 0) / 1048576));
      const go = el('button', { class: 'btn btn-primary' }, 'Обновить до ' + r.latest + ' (' + mb + ' МБ)');
      go.onclick = async () => {
        go.disabled = true; go.textContent = 'Скачиваю…'; const d = await window.jp.update.light({ apiUrl: r.light.apiUrl, size: r.light.size, version: r.latest });
        if (!d.ok) { go.disabled = false; go.textContent = 'Обновить до ' + r.latest; out.appendChild(el('div', { style: 'color:var(--warning)' }, 'Не получилось: ' + d.error)); return; }
        go.remove(); out.appendChild(el('div', { class: 'small' }, 'Версия ' + d.version + ' скачана. Применится при закрытии приложения, или перезапустите сейчас.'));
        out.appendChild(el('button', { class: 'btn btn-primary', onclick: () => window.jp.update.apply() }, 'Перезапустить и обновить'));
      };
      out.appendChild(go); return r;
    }
    if (!r.asset) { out.appendChild(el('div', {}, 'Для вашей системы файла в релизе нет. ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); UI.openUrl(r.page); } }, 'Открыть страницу релиза'))); return r; }
    const dl = el('button', { class: 'btn btn-primary' }, 'Скачать ' + r.asset.name + ' (' + Math.round((r.asset.size || 0) / 1048576) + ' МБ)');
    dl.onclick = async () => {
      dl.disabled = true; dl.textContent = 'Скачиваю…';
      const d = await window.jp.update.download({ apiUrl: r.asset.apiUrl, name: r.asset.name, size: r.asset.size });
      dl.disabled = false; dl.textContent = 'Скачать ещё раз';
      if (d.ok) out.appendChild(el('div', { class: 'small' }, 'Файл в папке «Загрузки» (показан в проводнике). Закройте JobPilot и запустите его' + (/\.dmg$/i.test(r.asset.name) ? ': перетащите приложение в «Программы», при первом запуске — правой кнопкой «Открыть» (приложение без подписи Apple).' : ': установщик заменит старую версию, данные сохранятся.')));
      else out.appendChild(el('div', { style: 'color:var(--warning)' }, 'Не скачалось: ' + d.error));
    };
    out.appendChild(dl);
    return r;
  }

  // Тихая проверка при запуске: если есть новая версия, подсказка один раз за сеанс
  async function startupCheck() {
    const U = (state.settings && state.settings.update) || {};
    if (U.auto === false || !U.token) return;
    const r = await window.jp.update.check();
    if (!(r && r.ok && r.newer)) return;
    if (r.light && U.autoInstall !== false) {
      const d = await window.jp.update.light({ apiUrl: r.light.apiUrl, size: r.light.size, version: r.latest });
      if (d.ok) { modal({ title: 'Обновление ' + d.version + ' готово', body: el('div', { class: 'small' }, 'Оно уже скачано. Применится при закрытии приложения. Можно перезапустить сейчас: окно закроется и откроется снова через пару секунд.'), actions: [{ label: 'Перезапустить сейчас', class: 'btn-primary', onClick: () => { window.jp.update.apply(); } }, { label: 'Позже', class: 'btn-secondary' }] }); return; }
    }
    toast('Доступна версия ' + r.latest + '. Настройки → О программе → «Проверить обновления»', 'info');
  }

  window.Screens.settings = settings;
  window.Screens.updateStartupCheck = startupCheck;
  window.Screens.channelsAutoCheck = channelsAutoCheck;
})();
