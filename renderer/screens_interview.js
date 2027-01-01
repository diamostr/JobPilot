'use strict';

/* Мои отклики (база), Мастер собеседования, разбор прошедшего собеседования, Проф. ориентация (заглушка). */
(function () {
  const J = window.JP;
  const UI = window.UI;
  const { state, el, toast, modal, save, icon, uid, CV } = J;
  const { refresh } = UI;

  const nowIso = () => new Date().toISOString();
  const interacted = () => state.vacancies.filter((v) => v.status);
  const slim = (v) => window.Screens.slimVacancy(v);

  function setStatus(v, status, extra) {
    v.status = status; v.statusAt = nowIso(); v.history = (v.history || []).concat([{ status, at: v.statusAt }]);
    if (status !== 'interview') v.interviewDate = null;
    if (extra) Object.assign(v, extra);
    save();
  }

  // ---------- смена статуса ----------
  function changeStatus(v, status) {
    if (status === v.status) return;
    if (status !== 'interview') { setStatus(v, status); refresh(); return; }
    const date = el('input', { class: 'input', type: 'date', value: v.interviewDate || '' });
    modal({
      title: 'Собеседование: ' + v.title,
      body: el('div', { class: 'col gap-12' }, UI.field('Дата собеседования (по желанию)', date, 'На следующий день после этой даты я спрошу, как всё прошло, и разберу ваш рассказ.')),
      actions: [{ label: 'Сохранить', class: 'btn-primary', onClick: () => { setStatus(v, 'interview', { interviewDate: date.value || null }); refresh(); } }, { label: 'Отмена', class: 'btn-secondary' }]
    });
  }

  // ---------- разбор прошедшего собеседования ----------
  function debriefModal(v) {
    const ta = el('textarea', { class: 'textarea', rows: 9, placeholder: 'Какие вопросы задавали? Что получилось, что нет? Как отреагировал интервьюер? Что обещали дальше?' });
    modal({
      title: 'Как прошло собеседование: ' + v.company + ' — ' + v.title, body: el('div', { class: 'col gap-8' }, el('div', { class: 'small muted' }, 'Расскажите своими словами. ИИ разберёт, что сработало, где вы просели и что сделать дальше.'), ta),
      actions: [{ label: 'Разобрать', class: 'btn-primary', onClick: async () => {
        if (ta.value.trim().length < 20) { toast('Напишите хотя бы пару предложений', 'warning'); return false; }
        const r = await J.ai('interview.debrief', { vacancy: slim(v), notes: ta.value.trim() });
        if (!r) return false;
        v.debrief = { notes: ta.value.trim(), analysis: r.analysis || '', strengths: r.strengths || [], weaknesses: r.weaknesses || [], nextSteps: r.nextSteps || [], at: nowIso() };
        save(); refresh(); showDebrief(v);
      } }, { label: 'Позже', class: 'btn-secondary' }]
    });
  }
  function showDebrief(v) {
    const d = v.debrief; if (!d) return;
    const list = (t, a) => (a && a.length ? el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, t), ...a.map((x) => el('div', { class: 'small' }, '• ' + x))) : null);
    modal({ title: 'Разбор собеседования', body: el('div', { class: 'col gap-12', style: 'max-height:60vh;overflow:auto' }, el('div', { class: 'small', style: 'white-space:pre-wrap' }, d.analysis), list('Что получилось', d.strengths), list('Где просели', d.weaknesses), list('Что делать дальше', d.nextSteps)), actions: [{ label: 'Закрыть', class: 'btn-primary' }] });
  }
  let asked = false;
  function checkDebriefs() {
    if (asked) return; const v = state.vacancies.find(J.needsDebrief); if (!v) return; asked = true;
    modal({ title: 'Как прошло собеседование?', body: el('div', { class: 'small' }, 'Вы были на собеседовании: ' + v.company + ' — ' + v.title + '. Расскажете, как всё прошло? Я разберу и подскажу, что улучшить.'), actions: [{ label: 'Рассказать', class: 'btn-primary', onClick: () => { setTimeout(() => debriefModal(v), 0); } }, { label: 'Позже', class: 'btn-secondary' }] });
  }

  // ---------- Мои отклики ----------
  const FILTERS = [['all', 'Все'], ['sent', 'Отправлено резюме'], ['interview', 'Собеседование'], ['rejected', 'Отказ'], ['offer', 'Оффер'], ['skipped', 'Не откликался']];

  function row(v) {
    const sel = el('select', { class: 'input', style: 'width:190px' });
    ['sent', 'interview', 'rejected', 'offer', 'skipped'].forEach((s) => { const o = el('option', { value: s }, J.statusLabel(s)); if (v.status === s) o.selected = true; sel.appendChild(o); });
    sel.onchange = () => changeStatus(v, sel.value);
    const link = el('a', { href: '#', class: 'h4', style: 'color:var(--brand-blue);text-decoration:none' }, v.title); link.onclick = (e) => { e.preventDefault(); UI.openUrl(v.applyUrl || v.url); };
    const meta = [v.company, v.source, 'статус от ' + UI.fmtDay(v.statusAt), v.score ? 'совпадение ' + v.score + '%' : ''].filter(Boolean).join(' · ');
    const acts = el('div', { class: 'row gap-8 wrap' });
    if (v.status === 'interview') {
      const prep = el('button', { class: 'btn btn-primary btn-sm' }, icon('mic', 'sm') + ' Подготовиться'); prep.onclick = () => J.nav('interview/' + v.id); acts.appendChild(prep);
      acts.appendChild(el('span', { class: 'small' }, v.interviewDate ? 'Дата: ' + UI.fmtDay(v.interviewDate) : 'Дата не указана'));
      const dt = el('button', { class: 'btn btn-ghost btn-sm' }, v.interviewDate ? 'Изменить дату' : 'Указать дату'); dt.onclick = () => { const was = v.status; v.status = null; changeStatus(v, 'interview'); v.status = was; }; acts.appendChild(dt);
      if (J.needsDebrief(v)) { const b = el('button', { class: 'btn btn-secondary btn-sm' }, 'Рассказать, как прошло'); b.onclick = () => debriefModal(v); acts.appendChild(b); }
      else if (v.debrief) { const b = el('button', { class: 'btn btn-ghost btn-sm' }, 'Разбор собеседования'); b.onclick = () => showDebrief(v); acts.appendChild(b); }
    }
    if (v.letter) { const b = el('button', { class: 'btn btn-ghost btn-sm' }, 'Письмо'); b.onclick = () => J.copyText(v.letter); acts.appendChild(b); }
    const st = state.ui.dbOpen === v.id;
    const hist = el('div', { class: 'small muted', style: st ? '' : 'display:none' }, (v.history || []).map((h) => J.statusLabel(h.status) + ' — ' + UI.fmtDay(h.at)).join(' → '));
    const hb = el('button', { class: 'btn btn-ghost btn-sm' }, 'История'); hb.onclick = () => { hist.style.display = hist.style.display === 'none' ? '' : 'none'; }; acts.appendChild(hb);
    return el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'row-between wrap gap-8', style: 'align-items:flex-start' }, el('div', { class: 'col gap-4 grow' }, link, el('div', { class: 'small muted' }, meta)), sel), acts, hist);
  }

  window.Screens.database = function (root) {
    root.innerHTML = '';
    const wrap = el('div', { class: 'col gap-16' });
    const f = state.ui.dbFilter || 'all';
    const all = interacted();
    const due = all.filter(J.needsDebrief);
    if (due.length) wrap.appendChild(el('div', { class: 'card card-pad row-between wrap gap-8', style: 'border-left:4px solid var(--warning)' }, el('div', { class: 'small' }, 'Собеседование уже прошло: ' + due[0].company + ' — ' + due[0].title + '. Расскажите, как всё прошло.'), el('button', { class: 'btn btn-primary btn-sm', onclick: () => debriefModal(due[0]) }, 'Рассказать')));
    const tabs = el('div', { class: 'row wrap gap-8' });
    FILTERS.forEach(([k, l]) => { const n = k === 'all' ? all.length : all.filter((v) => v.status === k).length; const c = el('button', { class: 'chip' + (f === k ? '' : ' plain') }, l + ' · ' + n); c.onclick = () => { state.ui.dbFilter = k; refresh(); }; tabs.appendChild(c); });
    wrap.appendChild(tabs);
    const order = { interview: 0, offer: 1, sent: 2, rejected: 3, skipped: 4 };
    const list = all.filter((v) => f === 'all' || v.status === f).sort((a, b) => order[a.status] - order[b.status] || new Date(b.statusAt) - new Date(a.statusAt));
    if (!list.length) wrap.appendChild(UI.empty(all.length ? 'В этой категории пусто' : 'Откликов пока нет', 'Здесь появляются вакансии, с которыми вы работали: после «Отправил» статус «Отправлено резюме» ставится сам. Получили ответ — поменяйте статус на «Собеседование» или «Отказ». Остальные найденные вакансии хранятся в базе 14 дней и здесь не показываются.'));
    list.forEach((v) => wrap.appendChild(row(v)));
    root.appendChild(wrap);
  };

  // ---------- Мастер собеседования ----------
  const sessionOf = (v) => state.interviews.find((i) => i.vacancyId === v.id);

  function pickScreen(root) {
    const wrap = el('div', { class: 'col gap-16' });
    wrap.appendChild(el('div', { class: 'small muted' }, 'Выберите вакансию, к которой готовитесь. Вакансии со статусом «Собеседование» — сверху. Можно потренироваться и на любой другой с «Отправлено резюме».'));
    const order = { interview: 0, sent: 1 };
    const list = interacted().filter((v) => ['interview', 'sent'].includes(v.status)).sort((a, b) => order[a.status] - order[b.status] || new Date(b.statusAt) - new Date(a.statusAt));
    if (!list.length) { wrap.appendChild(UI.empty('Нет вакансий для подготовки', 'Вакансии появятся здесь после того, как вы отметите «Отправил» в разделе «Поиск работы».', el('button', { class: 'btn btn-primary', onclick: () => J.nav('search') }, 'Перейти к поиску'))); root.appendChild(wrap); return; }
    list.forEach((v) => {
      const s = sessionOf(v); const b = el('button', { class: 'btn btn-primary btn-sm' }, s ? 'Продолжить' : 'Начать подготовку'); b.onclick = () => J.nav('interview/' + v.id);
      wrap.appendChild(el('div', { class: 'card card-pad row-between wrap gap-8' }, el('div', { class: 'col gap-4' }, el('div', { class: 'row gap-8' }, el('span', { class: 'h4' }, v.title), UI.statusBadge(v.status)), el('div', { class: 'small muted' }, [v.company, v.interviewDate ? 'собеседование ' + UI.fmtDay(v.interviewDate) : '', s && s.result ? 'последний результат: ' + s.result.overall.percent + '%' : ''].filter(Boolean).join(' · '))), b));
    });
    root.appendChild(wrap);
  }

  async function genQuestions(v, btn) {
    if (CV.cvIsEmpty(state.cv)) { toast('Для точных вопросов заполните системное резюме', 'warning'); }
    await UI.busy(btn, 'Готовлю вопросы…', async () => {
      const r = await J.ai('interview.questions', { vacancy: slim(v) });
      if (!r || !r.questions) return;
      let s = sessionOf(v);
      if (!s) { s = { id: uid('int'), vacancyId: v.id, questions: [], result: null, createdAt: nowIso() }; state.interviews.push(s); }
      s.questions = r.questions.map((q) => Object.assign({ answer: '' }, q)); s.result = null; save(); refresh();
    });
  }

  async function evaluate(v, s, btn) {
    const answered = s.questions.filter((q) => (q.answer || '').trim());
    if (!answered.length) { toast('Ответьте хотя бы на один вопрос', 'warning'); return; }
    await UI.busy(btn, 'Оцениваю строго…', async () => {
      const r = await J.ai('interview.evaluate', { vacancy: slim(v), answers: s.questions.map((q) => ({ id: q.id, q: q.q, type: q.type, a: q.answer || '' })) });
      if (!r || !r.items) return;
      s.result = { items: r.items, overall: r.overall, at: nowIso(), source: r._source, answered: answered.length, total: s.questions.length }; save(); refresh();
    });
  }

  function resultCard(s) {
    const o = s.result.overall; const p = o.percent;
    const open = state.ui.intReview === s.id;
    const card = el('div', { class: 'card card-pad col gap-12' },
      el('div', { class: 'row gap-16 wrap', style: 'align-items:center' }, el('div', { html: J.ring(p, p >= 75 ? 'var(--success)' : p >= 50 ? 'var(--warning)' : 'var(--danger)', 84) }),
        el('div', { class: 'col gap-4 grow' }, el('div', { class: 'h3' }, 'Оценка подготовки: ' + p + '%'), el('div', { class: 'small muted' }, 'Отвечено вопросов: ' + s.result.answered + ' из ' + s.result.total + '. Неотвеченные считаются нулём.'), o.summary ? el('div', { class: 'small' }, o.summary) : null),
        el('button', { class: 'btn btn-secondary' }, open ? 'Скрыть разбор' : 'Разбор: где ошибки')));
    card.querySelector('button').onclick = () => { state.ui.intReview = open ? null : s.id; refresh(); };
    return card;
  }

  function sessionScreen(root, v) {
    const s = sessionOf(v);
    const wrap = el('div', { class: 'col gap-16' });
    wrap.appendChild(el('div', { class: 'row-between wrap gap-8' }, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => J.nav('interview') }, icon('arrow_back', 'sm') + ' К списку'),
      el('div', { class: 'row gap-8' }, UI.statusBadge(v.status), el('span', { class: 'h4' }, v.title + ' · ' + (v.company || v.source)))));
    wrap.appendChild(el('div', { class: 'small', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' }, 'Отвечайте письменно, как на настоящем собеседовании: с примерами и цифрами. Оценка строгая — задача подготовить вас, а не поддержать.'));
    const gen = el('button', { class: s && s.questions.length ? 'btn btn-secondary btn-sm' : 'btn btn-primary btn-lg' }, icon('sparkles', 'sm') + (s && s.questions.length ? ' Новые вопросы' : ' Подготовить вопросы'));
    gen.onclick = () => { if (s && s.questions.some((q) => q.answer)) UI.confirm('Заменить вопросы?', 'Текущие ответы будут потеряны.', () => genQuestions(v), 'Заменить'); else genQuestions(v, gen); };
    if (!s || !s.questions.length) { wrap.appendChild(UI.empty('Вопросы ещё не подготовлены', 'Я прочитаю вакансию и ваше резюме и составлю вопросы, как на типичном собеседовании: о себе, по требованиям вакансии, поведенческие, кейсы и неудобные.', gen)); root.appendChild(wrap); return; }
    if (s.result) wrap.appendChild(resultCard(s));
    const reviewOpen = s.result && state.ui.intReview === s.id;
    s.questions.forEach((q, i) => {
      const ta = el('textarea', { class: 'textarea', rows: 5, value: q.answer || '', placeholder: 'Ваш ответ…' }); ta.addEventListener('change', () => { q.answer = ta.value; save(); });
      const it = s.result && s.result.items.find((x) => x.id === q.id);
      const card = el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'row gap-8' }, el('span', { class: 'badge badge-neutral' }, (i + 1) + ' · ' + q.type), it ? el('span', { class: 'badge badge-' + (it.score >= 7 ? 'success' : it.score >= 5 ? 'warning' : 'danger') }, it.score + '/10') : null), el('div', { class: 'h4' }, q.q), q.checks ? el('div', { class: 'tiny muted' }, 'Проверяет: ' + q.checks) : null, ta);
      if (reviewOpen && it) card.appendChild(el('div', { class: 'col gap-4', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' },
        it.mistake ? el('div', { class: 'small' }, el('b', {}, 'Ошибка: '), it.mistake) : null, it.improve ? el('div', { class: 'small' }, el('b', {}, 'Что добавить: '), it.improve) : null, it.better ? el('div', { class: 'small' }, el('b', {}, 'Каким мог быть ответ: '), it.better) : null));
      wrap.appendChild(card);
    });
    const ev = el('button', { class: 'btn btn-primary btn-lg' }, icon('check', 'sm') + (s.result ? ' Проверить заново' : ' Проверить ответы'));
    ev.onclick = () => evaluate(v, s, ev);
    wrap.appendChild(el('div', { class: 'row gap-8 wrap' }, ev, gen));
    root.appendChild(wrap);
  }

  window.Screens.interview = function (root, params) {
    root.innerHTML = '';
    const v = params && params[0] ? state.vacancies.find((x) => x.id === params[0]) : null;
    if (v) sessionScreen(root, v); else pickScreen(root);
  };

  // ---------- Проф. ориентация (заглушка) ----------
  window.Screens.orientation = function (root) {
    root.innerHTML = '';
    const slots = ['Яндекс Практикум', 'Skillbox', 'Нетология', 'Stepik', 'Coursera'];
    root.appendChild(el('div', { class: 'col gap-16' },
      el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h3' }, 'Скоро: обучение под вашу цель'), el('div', { class: 'small muted' }, 'Здесь появятся подборки курсов и материалов под навыки, которых не хватает для выбранной профессии, в том числе по партнёрским ссылкам образовательных платформ. Раздел в разработке.')),
      el('div', { class: 'grid grid-3' }, ...slots.map((s) => el('div', { class: 'card card-pad col gap-4', style: 'opacity:.7' }, el('div', { class: 'h4' }, s), el('div', { class: 'small muted' }, 'Партнёрская ссылка — скоро'), el('span', { class: 'badge badge-neutral', style: 'align-self:flex-start' }, 'заглушка'))))));
  };

  window.Screens.checkDebriefs = checkDebriefs;
})();
