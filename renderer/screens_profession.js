'use strict';

/* Подбор профессии: ИИ сравнивает системное резюме с требованиями рынка и называет 3 лучшие должности;
   плюс условия вакансий (формат, город, переезд, зарплата). */
(function () {
  const J = window.JP;
  const UI = window.UI;
  const { state, el, toast, save, icon, CV, core } = J;
  const { field, section, refresh } = UI;

  const gradeCls = (g) => (/Senior|Lead/.test(g) ? 'success' : /Middle/.test(g) ? 'info' : /Junior/.test(g) ? 'warning' : 'neutral');

  async function assess(btn) {
    if (CV.cvIsEmpty(state.cv)) { toast('Сначала заполните системное резюме', 'warning'); J.nav('resume'); return; }
    await UI.busy(btn, 'Оцениваю…', async () => {
      const r = await J.ai('profession.assess', { professionIds: state.profile.professionIds });
      if (r && r.top) { state.profile.assessment = { at: new Date().toISOString(), top: r.top, note: r.note || '', source: r._source }; save(); refresh(); }
    });
  }

  function resultCard(t, idx, isTop) {
    const chosen = state.profile.professionIds.includes(t.id);
    const ring = el('div', { html: J.ring(t.fit, t.fit >= 60 ? 'var(--success)' : t.fit >= 35 ? 'var(--warning)' : 'var(--danger)', 64) });
    const pickBtn = t.id ? el('button', { class: 'btn ' + (chosen ? 'btn-secondary' : 'btn-primary') + ' btn-sm' }, chosen ? 'Убрать из моих направлений' : 'Выбрать направление') : null;
    if (pickBtn) pickBtn.onclick = () => { const l = state.profile.professionIds; if (chosen) l.splice(l.indexOf(t.id), 1); else l.push(t.id); save(); refresh(); };
    const rows = (t.byCompany || []).map((c) => el('div', { class: 'small row gap-8', style: 'align-items:flex-start' },
      el('div', { style: 'width:190px;flex:none', class: 'muted' }, c.company),
      el('div', { class: 'grow' }, c.grade ? el('b', {}, c.grade) : el('span', { class: 'muted' }, 'пока ниже Junior'),
        c.next && c.gaps && c.gaps.length ? el('span', { class: 'muted' }, ' · до ' + c.next + ': ' + c.gaps.join('; ')) : null)));
    return el('div', { class: 'card card-pad col gap-12' },
      el('div', { class: 'row gap-16', style: 'align-items:flex-start' }, ring,
        el('div', { class: 'col gap-4 grow' }, el('div', { class: 'row gap-8 wrap' }, isTop ? el('span', { class: 'badge badge-neutral' }, '№' + (idx + 1)) : el('span', { class: 'badge badge-ai' }, 'ваш выбор'), el('span', { class: 'h3' }, t.name), el('span', { class: 'badge badge-' + gradeCls(t.grade) }, t.grade || '')),
          t.salary ? el('div', { class: 'tiny muted' }, 'Ориентир зарплат: ' + t.salary) : null),
        pickBtn),
      el('div', { class: 'grid grid-2' },
        el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, 'Почему подходит'), ...(t.why || []).map((x) => el('div', { class: 'small' }, '• ' + x))),
        el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, 'Чего не хватает'), ...(t.gaps && t.gaps.length ? t.gaps : ['—']).map((x) => el('div', { class: 'small' }, '• ' + x)))),
      rows.length ? el('div', { class: 'col gap-4' }, el('div', { class: 'h4' }, 'Какой уровень достижим в разных компаниях'), ...rows) : null);
  }

  function directionPicker() {
    const sel = el('select', { class: 'input' }, el('option', { value: '' }, 'Выберите направление…'));
    core.CATEGORIES.forEach((cat) => {
      const g = el('optgroup', { label: cat });
      core.PROFESSIONS.filter((p) => p.category === cat).forEach((p) => g.appendChild(el('option', { value: p.id }, p.name)));
      if (g.children.length) sel.appendChild(g);
    });
    sel.onchange = () => { if (sel.value && !state.profile.professionIds.includes(sel.value)) { state.profile.professionIds.push(sel.value); save(); refresh(); } };
    const chips = el('div', { class: 'row wrap gap-8' });
    state.profile.professionIds.forEach((id) => {
      const p = core.getProfession(id); if (!p) return;
      const tg = el('span', { class: 'tag' }, p.name);
      const x = el('span', { class: 'x', html: icon('close', 'sm'), title: 'Убрать' }); x.onclick = () => { state.profile.professionIds = state.profile.professionIds.filter((i) => i !== id); save(); refresh(); };
      tg.appendChild(x); chips.appendChild(tg);
    });
    if (!state.profile.professionIds.length) chips.appendChild(el('span', { class: 'small muted' }, 'Направления не выбраны — ИИ подберёт сам.'));
    return el('div', { class: 'col gap-12' }, el('div', { class: 'small muted' }, 'Можно выбрать интересующие направления самостоятельно (даже если шансов пока мало — это ваше право). Они попадут в поиск вакансий, а в оценке ниже я покажу, чего не хватает.'), chips, field('Добавить направление', sel));
  }

  function conditionsCard() {
    const c = state.conditions;
    const fm = el('div', { class: 'row gap-8 wrap' });
    [['remote', 'Удалённо'], ['hybrid', 'Гибрид'], ['office', 'Офис']].forEach(([k, l]) => {
      const on = c.formats.includes(k);
      const chip = el('button', { class: 'chip' + (on ? '' : ' plain') }, (on ? '✓ ' : '') + l);
      chip.onclick = () => { if (c.formats.includes(k)) c.formats = c.formats.filter((x) => x !== k); else c.formats.push(k); save(); refresh(); };
      fm.appendChild(chip);
    });
    const sal = el('input', { class: 'input', type: 'number', min: 0, step: 10000, value: c.salaryMin == null ? '' : String(c.salaryMin), placeholder: 'Например: 200000' });
    sal.addEventListener('change', () => { c.salaryMin = sal.value === '' ? null : Math.max(0, parseInt(sal.value, 10) || 0); save(); });
    const body = el('div', { class: 'col gap-12' },
      el('div', { class: 'small muted' }, 'Условия применяются при поиске вакансий. Решение за вами: даже если подходящих вакансий окажется мало или не окажется вовсе, приложение ничего не «поправит» за вас, а покажет, сколько вакансий отсеяно и почему.'),
      field('Формат работы (пусто — любой)', fm),
      field('Города (где готовы работать офлайн или гибридно)', UI.tags(c.cities, 'Например: Москва')),
      el('label', { class: 'row gap-8 small' }, el('input', { type: 'checkbox', checked: !!c.relocation, onchange: (e) => { c.relocation = e.target.checked; save(); } }), 'Готов(а) к переезду — город не будет отсеивать вакансии'),
      el('div', { class: 'grid grid-2' }, field('Зарплата от, ₽', sal), el('label', { class: 'row gap-8 small', style: 'align-self:end;padding-bottom:10px' }, el('input', { type: 'checkbox', checked: !!c.skipNoSalary, onchange: (e) => { c.skipNoSalary = e.target.checked; save(); } }), 'Скрывать вакансии без указанной зарплаты')));
    return section('Условия вакансий', body, { key: 'prof-cond' });
  }

  window.Screens.profession = function (root) {
    root.innerHTML = '';
    const wrap = el('div', { class: 'col gap-16' });
    const btn = el('button', { class: 'btn btn-ai btn-lg' }, icon('sparkles', 'sm') + ' Подобрать профессию по моим навыкам');
    btn.onclick = () => assess(btn);
    wrap.appendChild(el('div', { class: 'card card-pad col gap-12' },
      el('div', { class: 'h3' }, 'На какие должности вы можете претендовать'),
      el('div', { class: 'small muted' }, 'Я сравню ваше системное резюме с типичными требованиями работодателей: стаж по специальности, покрытие обязательных навыков, результаты, тип компании. Например, для Middle обычно нужно от 2–3 лет опыта по профессии — если у вас год, это будет Junior.'),
      el('div', {}, btn)));
    const a = state.profile.assessment;
    if (a && a.top && a.top.length) {
      wrap.appendChild(el('div', { class: 'row-between wrap' }, el('div', { class: 'h3' }, 'Три самые подходящие должности'), el('div', { class: 'tiny muted' }, 'Оценка от ' + UI.fmtDay(a.at) + (a.source === 'ai' ? ' · ИИ' : ' · расчёт по каталогу без ИИ'))));
      if (a.note) wrap.appendChild(el('div', { class: 'small', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' }, a.note));
      const top3 = a.top.filter((t) => !t.chosen).slice(0, 3);
      const extra = a.top.filter((t) => t.chosen);
      const main = a.top.slice(0, 3);
      main.forEach((t, i) => wrap.appendChild(resultCard(t, i, true)));
      const others = extra.filter((t) => !main.includes(t));
      if (others.length) { wrap.appendChild(el('div', { class: 'h3' }, 'Выбранные вами направления')); others.forEach((t, i) => wrap.appendChild(resultCard(t, i, false))); }
      void top3;
    } else {
      wrap.appendChild(UI.empty('Оценки пока нет', 'Нажмите кнопку выше. Чем полнее системное резюме (навыки, места работы, достижения), тем точнее результат.'));
    }
    wrap.appendChild(section('Мои направления', directionPicker(), { key: 'prof-dirs' }));
    wrap.appendChild(conditionsCard());
    root.appendChild(wrap);
  };
})();
