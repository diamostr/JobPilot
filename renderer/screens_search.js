'use strict';

/* Поиск работы: «Старт» собирает вакансии из подключённых источников, оценивает по системному резюме,
   показывает топ нужного размера. У вакансии: идеальное резюме, сопроводительное, «Отправил», «Найти ещё». */
(function () {
  const J = window.JP;
  const UI = window.UI;
  const { state, el, toast, modal, save, icon, CV } = J;
  const { refresh } = UI;
  const DAY = 86400000;
  const KEEP_DAYS = 14;

  const find = (id) => state.vacancies.find((v) => v.id === id);
  const nowIso = () => new Date().toISOString();

  function setStatus(v, status, extra) {
    v.status = status; v.statusAt = nowIso();
    v.history = (v.history || []).concat([{ status, at: v.statusAt }]);
    if (extra) Object.assign(v, extra);
  }

  // ---------- сбор ----------
  function toVacancy(it) {
    const key = CV.vacancyUrl(it.url) || it.url || (it.title + '|' + it.company + '|' + it.source);
    return {
      id: 'v-' + CV.hashStr(key), title: it.title || 'Без названия', company: it.company || '', url: it.url || '', applyUrl: it.applyUrl || '', source: it.source || '',
      postedAt: it.postedAt || null, fetchedAt: nowIso(), snippet: it.snippet || '', salaryText: it.salaryText || '', salaryFrom: it.salaryFrom || null, salaryTo: it.salaryTo || null, salaryCurrency: it.salaryCurrency || '', salaryPeriod: it.salaryPeriod || '', requirements: it.requirements || [], requirementsComplete: it.requirementsComplete === true,
      format: it.format || CV.detectFormat((it.title || '') + ' ' + (it.snippet || '')), city: it.city || '', skills: it.skills || [], score: 0, hit: [], filtered: null,
      status: null, statusAt: null, history: [], interviewDate: null, debrief: null, resumeId: null, letter: '', manual: false
    };
  }

  function rescore(v) {
    const m = CV.matchVacancy(v, state.cv, state.profile.professionIds, state.conditions);
    v.score = m.score; v.hit = m.hit; v.filtered = m.filtered; v.reasons = m.reasons; v.eligibility = m.eligibility;
  }

  function prune() {
    const limit = Date.now() - KEEP_DAYS * DAY;
    state.vacancies = state.vacancies.filter((v) => v.status || state.search.batch.includes(v.id) || new Date(v.fetchedAt).getTime() >= limit);
  }

  // Приоритет «сегодня»: свежие вакансии получают надбавку к рейтингу
  function rank(v) {
    const age = v.postedAt ? (Date.now() - new Date(v.postedAt).getTime()) / DAY : 7;
    return v.score + (age < 1 ? 12 : age < 2 ? 7 : age < 4 ? 3 : 0);
  }
  const candidates = () => state.vacancies.filter((v) => !v.status && !v.filtered && !v.shown && v.score > 0).sort((a, b) => rank(b) - rank(a));

  async function fetchInto(days, statusOut) {
    const queries = CV.searchQueries(state.cv, state.profile.professionIds);
    const res = await window.jp.sources.search({ queries, days, onlyRemote: state.conditions.formats.length === 1 && state.conditions.formats[0] === 'remote' });
    if (!res || !res.ok) { toast('Не удалось выполнить поиск: ' + ((res && res.error) || 'нет ответа'), 'error'); return null; }
    let added = 0;
    const byId = new Map(state.vacancies.map((v) => [v.id, v]));
    const identities = new Set(state.vacancies.flatMap(CV.vacancyIdentity));
    res.items.forEach((it) => {
      const v = toVacancy(it);
      const keys = CV.vacancyIdentity(v);
      if (byId.has(v.id) || keys.some(k => identities.has(k))) return; // preserve application history; never merge by name alone
      state.vacancies.push(v); byId.set(v.id, v); keys.forEach(k => identities.add(k)); added++;
    });
    Object.assign(statusOut, res.status);
    return { added, total: res.items.length };
  }

  async function start(btn) {
    const queries = CV.searchQueries(state.cv, state.profile.professionIds);
    if (!queries.length) { toast('Укажите направление в «Подборе профессии» или желаемую должность в резюме', 'warning'); return; }
    const S = state.search; const want = S.perDay;
    await UI.busy(btn, 'Ищу вакансии…', async () => {
      const status = {};
      const days = S.lastRunAt ? Math.min(14, Math.max(2, Math.ceil((Date.now() - new Date(S.lastRunAt).getTime()) / DAY) + 1)) : 7;
      let r = await fetchInto(days, status); if (!r) return;
      state.vacancies.filter((v) => !v.status).forEach(rescore);
      let expanded = false;
      if (candidates().length < want && days < 14) { expanded = true; const r2 = await fetchInto(14, status); if (r2) state.vacancies.filter((v) => !v.status).forEach(rescore); }
      prune();
      const pick = candidates().slice(0, want);
      state.vacancies.forEach((v) => { if (S.batch.includes(v.id)) delete v.shown; });
      pick.forEach((v) => { v.shown = true; });
      S.batch = pick.map((v) => v.id); S.lastRunAt = nowIso(); S.status = status; S.lastInfo = { days: expanded ? 14 : days, expanded, found: state.vacancies.filter((v) => !v.status).length, filtered: state.vacancies.filter((v) => !v.status && v.filtered).length, wanted: want, got: pick.length };
      save(); refresh();
      if (pick.length < want) toast('Нашлось только ' + pick.length + ' из ' + want + ' подходящих вакансий — см. пояснение ниже', 'warning');
    });
  }

  async function replaceOne(v, btn) {
    setStatus(v, 'skipped'); const S = state.search;
    let next = candidates().find((x) => !S.batch.includes(x.id));
    if (!next) {
      await UI.busy(btn, 'Ищу ещё…', async () => { const st = Object.assign({}, S.status); const r = await fetchInto(14, st); if (r) { state.vacancies.filter((x) => !x.status).forEach(rescore); S.status = st; } });
      next = candidates().find((x) => !S.batch.includes(x.id));
    }
    const i = S.batch.indexOf(v.id);
    if (next) { next.shown = true; if (i >= 0) S.batch[i] = next.id; else S.batch.push(next.id); }
    else { toast('Новых подходящих вакансий пока нет. Загляните позже или расширьте условия.', 'warning'); }
    save(); refresh();
  }

  // ---------- действия над вакансией ----------
  async function idealResume(v, btn) {
    if (CV.cvIsEmpty(state.cv)) { toast('Сначала заполните системное резюме', 'warning'); return; }
    await UI.busy(btn, 'Подбираю…', async () => {
      const r = await window.Screens.bestOrCreateResume(v);
      if (!r) return;
      v.resumeId = r.resume.id; save();
      const doc = { title: r.resume.title, headline: r.resume.headline, summary: r.resume.summary, experience: r.resume.experience, skills: r.resume.skills, keywords: r.resume.keywords };
      const body = el('div', { class: 'col gap-8' }, el('div', { class: 'small' }, r.reason),
        r.resume.gaps.length ? el('div', { class: 'small', style: 'color:var(--warning)' }, 'В вакансии требуется, а в СР нет: ' + r.resume.gaps.join(', ')) : null,
        el('pre', { class: 'small', style: 'white-space:pre-wrap;max-height:46vh;overflow:auto;background:var(--surface-low);padding:12px;border-radius:8px;margin:0' }, UI.docToMarkdown(doc, state.cv)));
      modal({ title: 'Идеальное резюме: ' + v.title, body, actions: [{ label: 'Экспорт', class: 'btn-primary', onClick: () => { UI.exportModal(doc, state.cv); return false; } }, { label: 'Копировать', onClick: () => { J.copyText(UI.docToMarkdown(doc, state.cv)); return false; } }, { label: 'Открыть в редакторе', onClick: () => { state.ui.resumeId = r.resume.id; J.nav('resume/variants'); } }, { label: 'Закрыть', class: 'btn-secondary' }] });
    });
  }

  async function coverLetter(v, btn) {
    if (CV.cvIsEmpty(state.cv)) { toast('Сначала заполните системное резюме', 'warning'); return; }
    await UI.busy(btn, 'Пишу…', async () => {
      if (!v.letter) { const r = await J.ai('letter.generate', { vacancy: window.Screens.slimVacancy(v), professionIds: state.profile.professionIds }); if (!r) return; v.letter = r.coverLetter; save(); }
      const ta = el('textarea', { class: 'textarea', rows: 12, value: v.letter }); ta.addEventListener('change', () => { v.letter = ta.value; save(); });
      modal({ title: 'Сопроводительное письмо', body: ta, actions: [{ label: 'Копировать', class: 'btn-primary', onClick: () => { J.copyText(ta.value); return false; } }, { label: 'Закрыть', class: 'btn-secondary' }] });
    });
  }

  function markSent(v) {
    setStatus(v, 'sent'); save(); refresh(); toast('Добавлено в «Мои отклики» со статусом «Отправлено резюме»', 'success');
  }

  // ---------- отклики: помощник и автоотклик ----------
  const isHH = (v) => /^https:\/\/([a-z0-9-]+\.)?hh\.ru\//i.test(v.applyUrl || v.url || '');
  const A = () => state.settings.autoapply;
  const run = { running: false, preparing: false, wait: '', events: [], total: 0 };
  const dayKey = (iso) => new Date(iso).toDateString();
  const sentToday = () => A().log.filter((x) => x.status === 'sent' && dayKey(x.at) === new Date().toDateString()).length;

  function panelItems(v) {
    const c = state.cv, p = c.personal || {}; const F = window.JPFormfill;
    const items = [];
    if (v && v.letter) items.push({ label: 'Сопроводительное письмо', value: v.letter });
    const en = (x) => (F && F.hasCyr(x) ? F.translit(x) : undefined);
    const nameEn = F && F.hasCyr(p.fullName) ? (() => { const n = F.splitName(p.fullName); return F.translit([n.first, n.last].filter(Boolean).join(' ')); })() : undefined;
    [['Имя', p.fullName, nameEn], ['Телефон', p.phone], ['Email', p.email], ['Telegram', p.telegram], ['Город', p.city, en(p.city)], ['Заголовок профиля', p.headline], ['О себе', c.summary], ['Навыки', CV.allSkills(c).join(', ')], ['Ключевые слова', (c.keywords || []).join(', ')]].forEach(([l, val, e]) => { if (val && String(val).trim()) items.push({ label: l, value: String(val), en: e }); });
    return items;
  }

  async function assistant(v, btn) {
    if (CV.cvIsEmpty(state.cv)) { toast('Сначала заполните системное резюме', 'warning'); return; }
    await UI.busy(btn, 'Готовлю…', async () => {
      if (!v.letter) { const r = await J.ai('letter.generate', { vacancy: window.Screens.slimVacancy(v), professionIds: state.profile.professionIds }); if (!r) return; v.letter = r.coverLetter; save(); }
      const r = await window.jp.browser.open(v.applyUrl || v.url, { panel: panelItems(v) });
      if (!r || !r.ok) toast('Не удалось открыть окно: ' + ((r && r.error) || ''), 'error');
      else toast('Окно открыто. Слева внизу панель: «Заполнить форму» подставит данные по языку сайта, внизу можно спросить ИИ. Отправляете отклик вы', 'success');
    });
  }

  function logAuto(id, status) { const a = A(); a.log.push({ id, status, at: new Date().toISOString() }); a.log = a.log.slice(-300); }

  function handleAuto(e) {
    if (!e) return;
    if (e.type === 'start') { run.running = true; run.events = []; run.total = e.total; run.wait = ''; }
    if (e.type === 'wait') run.wait = 'Следующий отклик через ' + e.seconds + ' с (' + e.next + ' из ' + e.total + ')';
    if (e.type === 'item') {
      const v = find(e.id); const label = v ? v.title + (v.company ? ', ' + v.company : '') : e.id;
      run.events.unshift({ ok: e.status === 'sent' || e.status === 'already', text: label + ': ' + e.note });
      if (v && (e.status === 'sent' || e.status === 'already')) { setStatus(v, 'sent'); logAuto(v.id, 'sent'); }
      if (v && e.status === 'manual') v.autoNote = e.note;
      run.wait = '';
      save();
    }
    if (e.type === 'stopped' || e.type === 'finished' || e.type === 'end') {
      if (e.type !== 'end' || run.running) { run.events.unshift({ ok: e.type === 'finished', text: (e.type === 'finished' ? 'Готово: ' : 'Остановлено: ') + (e.reason || '') + (e.sent != null ? ' (отправлено ' + e.sent + ', пропущено ' + e.skipped + ', вручную ' + e.manual + ')' : '') }); }
      run.running = false; run.wait = '';
      if (e.type === 'end' && e.reason && !run.events.length) run.events.unshift({ ok: false, text: e.reason });
    }
    if ((location.hash || '').startsWith('#/search')) refresh();
  }

  async function startAuto(btn) {
    const a = A();
    if (!a.acknowledged) { toast('Включите согласие в «Настройки → Автоотклик»', 'warning'); return; }
    if (CV.cvIsEmpty(state.cv)) { toast('Сначала заполните системное резюме', 'warning'); return; }
    const todo = state.search.batch.map(find).filter(v => v && !v.status && isHH(v)).filter(v => {rescore(v); return CV.canAutoApply(v,state.cv,state.profile.professionIds,state.conditions);});
    if (!todo.length) { toast('Нет вакансий hh.ru с подтверждёнными обязательными требованиями. Используйте помощник для ручного отклика.', 'warning'); return; }
    run.preparing = true; run.events = []; refresh();
    try {
      for (const v of todo) {
        if (!v.letter) { const r = await J.ai('letter.generate', { vacancy: window.Screens.slimVacancy(v), professionIds: state.profile.professionIds }); if (r) v.letter = r.coverLetter; }
      }
      save();
      const r = await window.jp.browser.autoStart({ items: todo.map((v) => ({ id: v.id, url: v.applyUrl || v.url, letter: v.letter })), settings: a, sentToday: sentToday() });
      if (!r || !r.ok) toast((r && r.error) || 'Не удалось запустить', 'error'); else run.running = true;
    } finally { run.preparing = false; refresh(); }
  }

  function autoCard() {
    const a = A();
    if (a.mode !== 'auto') return el('div', { class: 'card card-pad row-between wrap gap-8' }, el('div', { class: 'small' }, el('b', {}, 'Отклики: полуавтомат. '), 'На карточке вакансии нажмите «Помощник отклика»: откроется окно с письмом, кнопкой «Заполнить форму» (язык сайта определяется сам) и строкой «Спросить ИИ». Автоматический режим (только hh.ru) включается в настройках.'), el('button', { class: 'btn btn-secondary', onclick: () => { state.ui.settingsTab = 'auto'; J.nav('settings'); } }, 'Включить автоотклик'));
    const todo = state.search.batch.map(find).filter(v => v && !v.status && isHH(v) && CV.canAutoApply(v,state.cv,state.profile.professionIds,state.conditions)).length;
    const left = Math.max(0, a.dailyLimit - sentToday());
    const btn = run.running
      ? el('button', { class: 'btn btn-lg', style: 'background:#d92d20;color:#fff', onclick: () => window.jp.browser.autoStop() }, '■ Стоп')
      : el('button', { class: 'btn btn-primary btn-lg' }, run.preparing ? 'Готовлю письма…' : 'Запустить автоотклик');
    if (!run.running) btn.onclick = () => { if (!run.preparing) startAuto(btn); };
    return el('div', { class: 'card card-pad col gap-8' },
      el('div', { class: 'row-between wrap gap-8' }, el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, 'Автоотклик на hh.ru'), el('div', { class: 'small muted' }, 'В подборке вакансий hh.ru: ' + todo + '. Сегодня отправлено: ' + sentToday() + ' из ' + a.dailyLimit + ' (осталось ' + left + '). Рабочие часы ' + a.activeFrom + ':00–' + a.activeTo + ':00.')), btn),
      run.running ? el('div', { class: 'small' }, run.wait || 'Работаю… Окно hh.ru не закрывайте, остановить можно кнопкой «Стоп».') : null,
      run.events.length ? el('div', { class: 'col gap-4', style: 'max-height:180px;overflow:auto' }, ...run.events.slice(0, 15).map((x) => el('div', { class: 'small', style: 'color:' + (x.ok ? 'var(--success)' : 'var(--warning)') }, (x.ok ? '✓ ' : '! ') + x.text))) : null);
  }
  if (window.jp.browser && window.jp.browser.onAuto) window.jp.browser.onAuto(handleAuto);

  // ---------- карточка ----------
  function vacancyCard(v) {
    const done = !!v.status;
    const sc = v.score >= 70 ? 'success' : v.score >= 40 ? 'warning' : 'danger';
    const link = el('a', { class: 'h4', href: '#', style: 'color:var(--brand-blue);text-decoration:none' }, v.title);
    link.onclick = (e) => { e.preventDefault(); UI.openUrl(v.applyUrl || v.url); };
    const meta = [v.company, v.source, v.city, UI.fmtLabel(v.format), v.salaryText, v.postedAt ? UI.ago(v.postedAt) : ''].filter(Boolean);
    if (v.eligibility && v.eligibility.status !== 'eligible') meta.push(v.eligibility.status === 'blocked' ? 'Не проходит обязательное требование' : 'Требования нужно проверить');
    const why = el('div', { class: 'small col gap-4', style: 'display:none;padding:10px 12px;border-radius:8px;background:var(--surface-low)' },
      el('div', {}, el('b', {}, 'Как считается: '), 'совпадение должности с вашим направлением (55%) и навыков/ключевых слов из резюме с текстом вакансии (45%). Это оценка соответствия профиля, а не вероятность получить работу.'),
      ...(v.reasons || []).map((x) => el('div', {}, '• ' + x)));
    const reviewed = v.eligibilityReviewed === CV.eligibilityReviewKey(v,state.cv,state.conditions);
    const reviewBtn = !done && !v.filtered && v.eligibility && v.eligibility.status === 'unknown' ? el('button',{class:'btn btn-secondary btn-sm'},reviewed?'Требования проверены ✓':'Я проверил требования') : null;
    if (reviewBtn) reviewBtn.onclick = () => { if (reviewed) {delete v.eligibilityReviewed;save();refresh();return;} modal({title:'Подтвердить требования?',body:el('div',{class:'small'},'Подтвердите, что сверили с оригиналом вакансии язык, опыт, право на работу, географию и условия. Это разрешает автоотклик только на эту вакансию.'),actions:[{label:'Подтверждаю',class:'btn-primary',onClick:()=>{v.eligibilityReviewed=CV.eligibilityReviewKey(v,state.cv,state.conditions);save();refresh();}},{label:'Отмена',class:'btn-secondary'}]}); };
    const whyBtn = el('button', { class: 'btn btn-ghost btn-sm', 'aria-expanded': 'false' }, 'Почему такой процент'); whyBtn.onclick = () => { why.style.display = why.style.display === 'none' ? '' : 'none'; whyBtn.setAttribute('aria-expanded', String(why.style.display !== 'none')); };
    const b = (label, cls, fn) => { const x = el('button', { class: 'btn ' + cls + ' btn-sm' }, label); x.onclick = () => fn(x); return x; };
    const actions = el('div', { class: 'row gap-8 wrap' },
      b(icon('description', 'sm') + ' Идеальное резюме' + (v.resumeId ? ' ✓' : ''), 'btn-secondary', (x) => idealResume(v, x)),
      b(icon('edit', 'sm') + ' Сопроводительное' + (v.letter ? ' ✓' : ''), 'btn-secondary', (x) => coverLetter(v, x)),
      b(icon('launch', 'sm') + ' Открыть вакансию', 'btn-ghost', () => UI.openUrl(v.applyUrl || v.url)),
      done ? null : b(icon('play', 'sm') + ' Помощник отклика', 'btn-secondary', (x) => assistant(v, x)),
      el('div', { class: 'grow' }));
    if (done) actions.appendChild(UI.statusBadge(v.status));
    else { actions.appendChild(b('Найти ещё', 'btn-ghost', (x) => replaceOne(v, x))); actions.appendChild(b(icon('check', 'sm') + ' Отправил', 'btn-primary', () => markSent(v))); }
    return el('div', { class: 'card card-pad col gap-8' },
      v.autoNote && !done ? el('div', { class: 'small', style: 'color:var(--warning)' }, 'Автоотклик: ' + v.autoNote) : null,
      el('div', { class: 'row gap-12', style: 'align-items:flex-start' },
        el('div', { html: J.ring(v.score, 'var(--' + sc + ')', 56) }),
        el('div', { class: 'col gap-4 grow' }, link, el('div', { class: 'small muted' }, meta.join(' · ')), v.snippet ? el('div', { class: 'small', style: 'display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden' }, v.snippet) : null,
          v.hit && v.hit.length ? el('div', { class: 'row wrap gap-4' }, ...v.hit.slice(0, 6).map((h) => el('span', { class: 'tag' }, h))) : null)),
      actions, el('div', {class:'row gap-8 wrap'}, whyBtn, reviewBtn), why);
  }

  // ---------- вручную ----------
  function addByLink() {
    const url = el('input', { class: 'input', placeholder: 'https://…' });
    const title = el('input', { class: 'input', placeholder: 'Название вакансии' });
    const company = el('input', { class: 'input', placeholder: 'Компания' });
    const text = el('textarea', { class: 'textarea', rows: 7, placeholder: 'Вставьте текст вакансии — по нему считается совпадение и составляется резюме' });
    modal({
      title: 'Добавить вакансию вручную', body: el('div', { class: 'col gap-12' }, el('div', { class: 'small muted' }, 'Для площадок, которые приложение не читает само (LinkedIn, SuperJob и др.).'), UI.field('Ссылка', url), UI.field('Название', title), UI.field('Компания', company), UI.field('Текст вакансии', text)),
      actions: [{ label: 'Добавить', class: 'btn-primary', onClick: () => {
        if (!title.value.trim()) { toast('Укажите название вакансии', 'warning'); return false; }
        const v = toVacancy({ title: title.value.trim(), company: company.value.trim(), url: url.value.trim() || ('manual:' + Date.now()), source: 'Добавлено вручную', snippet: text.value.trim().slice(0, 1500), postedAt: nowIso() });
        v.manual = true; v.url = /^https?:/i.test(url.value) ? url.value.trim() : '';
        const keys = CV.vacancyIdentity(v);
        if (state.vacancies.some(x=> x.id===v.id || CV.vacancyIdentity(x).some(k=>keys.includes(k)))) {toast('Эта вакансия уже есть в базе','info');return false;}
        rescore(v); v.shown = true;
        state.vacancies.unshift(v); state.search.batch.unshift(v.id); save(); refresh();
      } }, { label: 'Отмена', class: 'btn-secondary' }]
    });
  }

  // Вакансия, добавленная кнопкой из окна сайта
  function addCaptured(it) {
    if (!it || !it.title) return;
    const v = toVacancy(Object.assign({}, it, { source: it.source || 'Из окна сайта' }));
    const keys = CV.vacancyIdentity(v);
    const old = state.vacancies.find((x) => x.id === v.id || CV.vacancyIdentity(x).some(k => keys.includes(k)));
    if (old) { toast('Эта вакансия уже есть в базе', 'info'); return; }
    v.manual = true; rescore(v); v.shown = true;
    state.vacancies.unshift(v); state.search.batch.unshift(v.id); save();
    toast('Добавлено: ' + v.title + (v.company ? ', ' + v.company : '') + ' (' + v.score + '%)', 'success');
    if ((location.hash || '').startsWith('#/search')) refresh();
  }
  window.Screens.addCaptured = addCaptured;

  // ---------- экран ----------
  function controlCard() {
    const S = state.search;
    const num = el('input', { class: 'input', type: 'number', min: 1, max: 100, value: String(S.perDay), style: 'width:90px' });
    const advice = el('div', { class: 'small' });
    const showAdvice = () => { const a = CV.dailyAdvice(S.perDay); advice.textContent = a.text; advice.style.color = a.level === 'ok' ? 'var(--success)' : a.level === 'warn' ? 'var(--warning)' : 'var(--danger)'; };
    num.addEventListener('input', () => { S.perDay = Math.max(1, Math.min(100, parseInt(num.value, 10) || 1)); showAdvice(); });
    num.addEventListener('change', () => { save(); });
    const chips = el('div', { class: 'row gap-8' }, el('span', { class: 'small muted' }, 'Оптимально:'), ...[5, 7, 10].map((n) => { const c = el('button', { class: 'chip plain' }, String(n)); c.onclick = () => { S.perDay = n; num.value = n; showAdvice(); save(); }; return c; }));
    showAdvice();
    const startBtn = el('button', { class: 'btn btn-primary btn-lg' }, icon('play', 'sm') + (S.batch.length ? ' Получить новую подборку' : ' Старт'));
    startBtn.onclick = () => start(startBtn);
    const queries = CV.searchQueries(state.cv, state.profile.professionIds);
    const cond = state.conditions;
    const condText = [cond.formats.length ? cond.formats.map(UI.fmtLabel).join(' / ') : 'любой формат', cond.cities.length ? cond.cities.join(', ') : 'любой город', cond.relocation ? 'переезд возможен' : null, cond.salaryMin ? 'от ' + cond.salaryMin + ' ₽' : null].filter(Boolean).join(' · ');
    return el('div', { class: 'card card-pad col gap-12' },
      el('div', { class: 'row gap-16 wrap', style: 'align-items:flex-end' }, UI.field('Сколько откликов в день', el('div', { class: 'row gap-8' }, num, chips)), startBtn),
      advice,
      el('div', { class: 'small muted' }, 'Ищу: ' + (queries.length ? queries.join(', ') : 'направление не задано') + '. Условия: ' + condText + '. ', el('a', { href: '#/profession', style: 'color:var(--brand-blue)' }, 'Изменить')),
      el('div', { class: 'tiny muted' }, 'Первый поиск смотрит вакансии за неделю (сегодняшние в приоритете). Если подходящих меньше, чем вы просите, расширю до двух недель. Вакансии хранятся 14 дней. Дубли с одинаковой ссылкой на объявление объединяются; похожие названия сами по себе не считаются дублем.'));
  }

  function sourcesCard() {
    const S = state.search; const st = S.status || {}; const src = state.settings.sources;
    const lines = [];
    Object.keys(st).forEach((k) => {
      const x = st[k]; let label = k;
      if (k === 'habr') label = 'Хабр Карьера'; else if (k === 'trudvsem') label = 'Работа России'; else if (k === 'jooble') label = 'Jooble'; else if (k.startsWith('tg:')) label = 'Telegram @' + k.slice(3);
      lines.push({ label, ok: x.ok, text: x.ok ? 'найдено: ' + x.count : x.error });
    });
    const info = S.lastInfo;
    const body = el('div', { class: 'col gap-8' });
    if (info) body.appendChild(el('div', { class: 'small' }, 'В базе непросмотренных вакансий: ' + info.found + ', отсеяно вашими условиями: ' + info.filtered + '. Окно поиска: ' + info.days + ' дн' + (info.expanded ? ' (расширено до 2 недель, чтобы набрать нужное число)' : '') + '. Показано ' + info.got + ' из ' + info.wanted + '.'));
    const bad = lines.filter((l) => !l.ok);
    if (bad.length) body.appendChild(el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, 'Источники с ошибками'), ...bad.map((l) => el('div', { class: 'small', style: 'color:var(--warning)' }, l.label + ': ' + l.text))));
    const ok = lines.filter((l) => l.ok);
    if (ok.length) body.appendChild(el('div', { class: 'small muted' }, 'Сработали: ' + ok.map((l) => l.label + ' (' + (l.text.replace('найдено: ', '')) + ')').join(', ')));
    const queries = CV.searchQueries(state.cv, state.profile.professionIds);
    const q = encodeURIComponent(queries[0] || '');
    const links = src.sites.filter((s) => s.enabled && s.mode !== 'api');
    if (links.length) body.appendChild(el('div', { class: 'col gap-8' },
      el('div', { class: 'small muted' }, 'Эти площадки приложение само не читает. Откройте поиск в окне JobPilot и на нужной вакансии нажмите «+ Добавить в JobPilot»:'),
      el('div', { class: 'row wrap gap-8' }, ...links.map((s) => { const c = el('button', { class: 'chip' }, s.name + ' ↗'); c.onclick = async () => { const r = await window.jp.browser.open(s.url.replace('{q}', q)); if (!r || !r.ok) toast('Не удалось открыть окно: ' + ((r && r.error) || ''), 'error'); }; return c; }))));
    if (!body.children.length) return null;
    return el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, 'Что нашлось'), body);
  }

  window.Screens.search = function (root) {
    root.innerHTML = '';
    const wrap = el('div', { class: 'col gap-16' });
    if (CV.cvIsEmpty(state.cv)) wrap.appendChild(el('div', { class: 'card card-pad row-between wrap gap-8' }, el('div', { class: 'small' }, 'Поиск работает на основе системного резюме. Сначала загрузите резюме или заполните его вручную.'), el('button', { class: 'btn btn-primary btn-sm', onclick: () => J.nav('resume') }, 'Открыть Мастер резюме')));
    wrap.appendChild(controlCard());
    wrap.appendChild(autoCard());
    const sc = sourcesCard(); if (sc) wrap.appendChild(sc);
    const list = state.search.batch.map(find).filter(Boolean);
    wrap.appendChild(el('div', { class: 'row-between wrap gap-8' }, el('div', { class: 'h3' }, list.length ? 'Подборка: ' + list.length + ' ' + J.plural(list.length, 'вакансия', 'вакансии', 'вакансий') : 'Подборка'), el('button', { class: 'btn btn-secondary btn-sm', onclick: addByLink }, icon('plus', 'sm') + ' Добавить вакансию по ссылке')));
    if (!list.length) wrap.appendChild(UI.empty('Подборки пока нет', 'Укажите число откликов в день и нажмите «Старт»: я соберу вакансии из подключённых площадок и Telegram-каналов и покажу самые подходящие.'));
    list.forEach((v) => wrap.appendChild(vacancyCard(v)));
    root.appendChild(wrap);
  };
})();
