'use strict';

/* Мастер резюме: системное резюме (СР), резюме под вакансии, данные для площадок. */
(function () {
  const J = window.JP;
  const UI = window.UI;
  const { state, $, el, esc, toast, modal, save, icon, uid, CV, core } = J;
  const { field, input, tags, section, confirm, refresh } = UI;
  const cv = () => state.cv;

  // ---------- СР: импорт ----------
  function mergeCv(base, add) {
    const out = CV.normalizeCv(JSON.parse(JSON.stringify(base)));
    const a = CV.normalizeCv(add);
    Object.keys(a.personal).forEach((k) => { if (!out.personal[k] && a.personal[k]) out.personal[k] = a.personal[k]; });
    if (!out.summary) out.summary = a.summary;
    a.experience.forEach((j) => { if (!out.experience.some((x) => x.company.toLowerCase() === j.company.toLowerCase() && x.period === j.period)) out.experience.push(j); });
    ['hard', 'tools', 'soft'].forEach((k) => a.skills[k].forEach((s) => { if (!out.skills[k].some((x) => x.toLowerCase() === s.toLowerCase())) out.skills[k].push(s); }));
    a.keywords.forEach((s) => { if (!out.keywords.includes(s)) out.keywords.push(s); });
    a.education.forEach((e) => { if (!out.education.some((x) => x.place === e.place && x.degree === e.degree)) out.education.push(e); });
    a.certifications.forEach((c) => { if (!out.certifications.some((x) => x.name === c.name)) out.certifications.push(c); });
    a.languages.forEach((l) => { if (!out.languages.includes(l)) out.languages.push(l); });
    return out;
  }

  async function importText(text, fileName) {
    if (!String(text || '').trim()) { toast('В файле нет текста', 'warning'); return; }
    const r = await J.ai('cv.parse', { text: text.slice(0, 40000) }, { silent: true });
    if (!r || !r.cv) return;
    const parsed = CV.normalizeCv(r.cv);
    parsed.source = { file: fileName || 'вставленный текст', importedAt: new Date().toISOString(), method: r._source === 'ai' ? 'ИИ' : 'по заголовкам (без ИИ)' };
    const apply = (mode) => {
      state.cv = mode === 'merge' ? mergeCv(cv(), parsed) : parsed;
      if (!state.cv.source.file) state.cv.source = parsed.source;
      if (!state.user.name && state.cv.personal.fullName) { state.user.name = state.cv.personal.fullName.split(' ')[0]; state.user.initials = state.cv.personal.fullName.split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase(); }
      save(); refresh();
    };
    const notes = (r.notes || []).slice();
    if (r._warning) notes.unshift(r._warning);
    const counts = 'Найдено: мест работы — ' + parsed.experience.length + ', навыков — ' + CV.allSkills(parsed).length + ', образование — ' + parsed.education.length + '.';
    const body = el('div', { class: 'col gap-8' }, el('div', { class: 'small' }, counts), ...notes.map((n) => el('div', { class: 'small', style: 'color:var(--warning)' }, n)));
    if (CV.cvIsEmpty(cv())) {
      apply('replace'); modal({ title: 'Резюме разложено по полям', body, actions: [{ label: 'Проверить поля', class: 'btn-primary' }] });
    } else {
      body.appendChild(el('div', { class: 'small muted' }, 'В системном резюме уже есть данные. Что сделать?'));
      modal({ title: 'Импорт резюме', body, actions: [{ label: 'Заменить всё', class: 'btn-danger', onClick: () => apply('replace') }, { label: 'Добавить недостающее', class: 'btn-primary', onClick: () => apply('merge') }, { label: 'Отмена', class: 'btn-secondary' }] });
    }
  }

  async function importFile(btn) {
    const r = await window.jp.openResume();
    if (!r || r.canceled) return;
    if (r.error) { toast(r.error, 'error'); return; }
    await UI.busy(btn, 'Разбираю…', () => importText(r.text, r.name));
  }

  function pasteModal() {
    const ta = el('textarea', { class: 'textarea', rows: 14, placeholder: 'Вставьте текст резюме…' });
    modal({ title: 'Вставить текст резюме', body: ta, actions: [{ label: 'Разложить по полям', class: 'btn-primary', onClick: async () => { if (!ta.value.trim()) return false; await importText(ta.value, 'вставленный текст'); } }, { label: 'Отмена', class: 'btn-secondary' }] });
  }

  // ---------- СР: редактор ----------
  function importCard() {
    const c = CV.completeness(cv());
    const empty = CV.cvIsEmpty(cv());
    const importBtn = el('button', { class: 'btn btn-primary' }, icon('folder', 'sm') + ' Загрузить резюме (Word, TXT)');
    importBtn.onclick = () => importFile(importBtn);
    const pasteBtn = el('button', { class: 'btn btn-secondary', onclick: pasteModal }, icon('copy', 'sm') + ' Вставить текст');
    if (empty) {
      return el('div', { class: 'card card-pad col gap-12' },
        el('div', { class: 'h3' }, 'С чего начнём?'),
        el('div', { class: 'small muted' }, 'Загрузите готовое резюме в Word — я разложу его по полям системного резюме (СР). На СР опираются подбор профессии, поиск вакансий и резюме под каждую вакансию. Можно и заполнить всё вручную ниже.'),
        el('div', { class: 'row gap-8 wrap' }, importBtn, pasteBtn),
        el('div', { class: 'tiny muted' }, 'Формат .doc и PDF пока не читаются — сохраните резюме как DOCX или TXT.'));
    }
    const list = el('div', { class: 'col gap-4' }, ...c.checks.map((ch) => el('div', { class: 'small row gap-8', style: ch.ok ? 'color:var(--success)' : 'color:var(--text-muted)' }, el('span', { html: icon(ch.ok ? 'check' : 'plus', 'sm') }), ch.label)));
    return el('div', { class: 'card card-pad' }, el('div', { class: 'row gap-16 wrap', style: 'align-items:flex-start' },
      el('div', { html: J.ring(c.percent, c.percent >= 80 ? 'var(--success)' : c.percent >= 50 ? 'var(--warning)' : 'var(--danger)', 72) }),
      el('div', { class: 'col gap-8 grow', style: 'min-width:240px' },
        el('div', { class: 'h4' }, 'Заполненность системного резюме: ' + c.percent + '%'),
        el('div', { class: 'small muted' }, cv().source.file ? 'Источник: ' + cv().source.file + ' (' + cv().source.method + ')' : 'Заполнено вручную.'),
        el('div', { class: 'row gap-8 wrap' }, importBtn, pasteBtn)),
      list));
  }

  const grid2 = (...k) => el('div', { class: 'grid grid-2' }, ...k);

  function contactsSection() {
    const p = cv().personal;
    const body = el('div', { class: 'col gap-12' },
      grid2(field('Имя и фамилия', input(p, 'fullName')), field('Желаемая должность (заголовок резюме)', input(p, 'headline', { placeholder: 'Например: Project Manager' }))),
      grid2(field('Город', input(p, 'city')), field('Телефон', input(p, 'phone'))),
      grid2(field('Email', input(p, 'email')), field('Telegram', input(p, 'telegram', { placeholder: '@username' }))),
      grid2(field('LinkedIn', input(p, 'linkedin')), field('GitHub / портфолио', input(p, 'github'))),
      el('label', { class: 'row gap-8 small' }, el('input', { type: 'checkbox', checked: !!p.relocation, onchange: (e) => { p.relocation = e.target.checked; save(); } }), 'Готов(а) к переезду'),
      field('Должности, на которые вы хотите откликаться', tags(cv().wishes.roles, 'Например: Product Manager'), 'Используются при поиске вакансий вместе с выбранными в «Подборе профессии».'));
    return section('Контакты и цель', body, { key: 'cv-contacts' });
  }

  function summarySection() {
    const ta = el('textarea', { class: 'textarea', rows: 5, value: cv().summary, placeholder: 'Кто вы, сколько лет опыта, в какой сфере, 2–3 сильные стороны и главный результат с цифрой.' });
    ta.addEventListener('change', () => { cv().summary = ta.value.trim(); save(); });
    const gen = el('button', { class: 'btn btn-ai-soft btn-sm' }, icon('sparkles', 'sm') + ' Сгенерировать');
    gen.onclick = () => UI.busy(gen, 'Пишу…', async () => {
      const r = await J.ai('cv.summary', { targetRole: cv().personal.headline });
      if (r && r.summary) { cv().summary = r.summary; save(); ta.value = r.summary; }
    });
    return section('Summary — кто вы', el('div', { class: 'col gap-8' }, ta, el('div', { class: 'row gap-8' }, gen, el('span', { class: 'tiny muted' }, '3–4 предложения. ИИ пишет только по вашим данным; без ИИ — шаблон из навыков и достижения с цифрой.'))), { key: 'cv-summary' });
  }

  function achievementRow(job, a) {
    const box = el('div', { class: 'col gap-8', style: 'padding:10px 12px;border-radius:10px;background:var(--surface-low)' });
    const ta = el('textarea', { class: 'textarea', rows: 2, value: a.text, placeholder: 'Что сделали и какой результат: «Сократил срок релиза с 6 до 3 недель…»' });
    ta.addEventListener('change', () => { a.text = ta.value.trim(); save(); });
    const hasNum = /\d/.test(a.text);
    const row = el('div', { class: 'row gap-8 wrap' });
    const starBtn = el('button', { class: 'btn btn-ghost btn-sm' }, a.star ? 'Скрыть STAR' : 'STAR');
    starBtn.onclick = () => { if (!a.star) a.star = { situation: '', task: '', action: '', result: '' }; a._open = !a._open; refresh(); };
    const aiBtn = el('button', { class: 'btn btn-ai-soft btn-sm' }, icon('sparkles', 'sm') + ' Разложить по STAR');
    aiBtn.onclick = () => UI.busy(aiBtn, 'Раскладываю…', async () => {
      if (!a.text.trim()) { toast('Сначала напишите достижение', 'warning'); return; }
      const r = await J.ai('cv.star', { text: a.text, context: { company: job.company, role: job.role } });
      if (r) { a.star = { situation: r.situation || '', task: r.task || '', action: r.action || '', result: r.result || '' }; a._open = true; save(); refresh(); if (r.needNumbers && r.needNumbers.length) toast('Уточните цифры: ' + r.needNumbers.join('; '), 'warning'); }
    });
    const del = el('button', { class: 'icon-btn', title: 'Удалить достижение', html: icon('trash', 'sm') });
    del.onclick = () => { job.achievements = job.achievements.filter((x) => x !== a); save(); refresh(); };
    row.appendChild(starBtn); row.appendChild(aiBtn); row.appendChild(el('div', { class: 'grow' }));
    if (a.text && !hasNum && !(a.star && /\d/.test(a.star.result))) row.appendChild(el('span', { class: 'tiny', style: 'color:var(--warning)' }, 'Нет цифр — добавьте результат в числах'));
    row.appendChild(del);
    box.appendChild(ta); box.appendChild(row);
    if (a.star && a._open) {
      const S = a.star;
      box.appendChild(el('div', { class: 'grid grid-2' },
        field('Ситуация', input(S, 'situation', { multiline: true, rows: 2 })), field('Задача', input(S, 'task', { multiline: true, rows: 2 })),
        field('Действия (что сделали вы)', input(S, 'action', { multiline: true, rows: 2 })), field('Результат (с цифрами)', input(S, 'result', { multiline: true, rows: 2 }))));
    }
    return box;
  }

  function jobCard(job) {
    const head = grid2(field('Компания', input(job, 'company')), field('Должность', input(job, 'role')));
    const row2 = grid2(field('Период', input(job, 'period', { placeholder: '03.2021 — наст. время' })), field('Город / формат', input(job, 'location')));
    const del = el('button', { class: 'btn btn-ghost btn-sm' }, icon('trash', 'sm') + ' Удалить место работы');
    del.onclick = () => confirm('Удалить место работы?', 'Будут удалены и все достижения этого места.', () => { state.cv.experience = state.cv.experience.filter((j) => j !== job); save(); refresh(); });
    const add = el('button', { class: 'btn btn-secondary btn-sm' }, icon('plus', 'sm') + ' Добавить достижение');
    add.onclick = () => { job.achievements.push({ id: uid('ach'), text: '', star: null }); save(); refresh(); };
    return el('div', { class: 'card card-pad col gap-12', style: 'background:var(--surface)' }, head, row2,
      field('Чем занимались (кратко, по желанию)', input(job, 'description', { multiline: true, rows: 2 })),
      el('div', { class: 'h4' }, 'Достижения (техника STAR, с реальными цифрами)'),
      ...job.achievements.map((a) => achievementRow(job, a)), el('div', { class: 'row gap-8' }, add, del));
  }

  function experienceSection() {
    const body = el('div', { class: 'col gap-12' }, el('div', { class: 'small muted' }, 'Для каждого места работы опишите достижения: что было, какая задача, что сделали вы, к какому результату пришли. Цифры (%, сроки, деньги, размер команды) резко повышают шансы пройти отбор.'),
      ...cv().experience.map(jobCard));
    const add = el('button', { class: 'btn btn-secondary' }, icon('plus', 'sm') + ' Добавить место работы');
    add.onclick = () => { cv().experience.push({ id: uid('job'), company: '', role: '', period: '', location: '', description: '', achievements: [] }); save(); refresh(); };
    body.appendChild(add);
    return section('Опыт работы', body, { key: 'cv-exp', badge: String(cv().experience.length) });
  }

  function skillsSection() {
    const s = cv().skills;
    const body = el('div', { class: 'col gap-12' },
      field('Профессиональные навыки и методологии', tags(s.hard, 'Например: Scrum, управление рисками'), 'Что вы умеете делать.'),
      field('Инструменты', tags(s.tools, 'Например: Jira, Confluence, SQL, Figma'), 'Программы и сервисы, с которыми работали.'),
      field('Личные качества (soft skills)', tags(s.soft, 'Например: ведение переговоров'), 'Только те, которые можете подтвердить примером.'));
    const ids = state.profile.professionIds;
    const sugg = [];
    ids.forEach((id) => { const p = core.getProfession(id); if (p) p.skills.forEach((x) => core.skillOptions(x).forEach((o) => { if (!sugg.includes(o)) sugg.push(o); })); });
    const own = new Set(CV.allSkills(cv()).map((x) => core.skillKey(x)));
    const free = sugg.filter((x) => !own.has(core.skillKey(x)));
    if (free.length) {
      const box = el('div', { class: 'row wrap gap-8' });
      free.slice(0, 16).forEach((x) => { const b = el('button', { class: 'chip plain', title: 'Нажмите, только если реально владеете' }, '+ ' + x); b.onclick = () => { (/[a-zA-Z]/.test(x) && x.length < 20 ? s.tools : s.hard).push(x); save(); refresh(); }; box.appendChild(b); });
      body.appendChild(el('div', { class: 'col gap-8' }, el('div', { class: 'small muted' }, 'Типичные навыки выбранных профессий. Добавляйте только то, чем реально владеете:'), box));
    }
    return section('Ключевые навыки', body, { key: 'cv-skills', badge: String(CV.allSkills(cv()).length) });
  }

  function keywordsSection() {
    const gen = el('button', { class: 'btn btn-ai-soft btn-sm' }, icon('sparkles', 'sm') + ' Подобрать ключевые слова');
    gen.onclick = () => UI.busy(gen, 'Подбираю…', async () => {
      const r = await J.ai('cv.keywords', { professionIds: state.profile.professionIds, roles: cv().wishes.roles });
      if (r && r.keywords) { r.keywords.forEach((k) => { if (!cv().keywords.some((x) => x.toLowerCase() === k.toLowerCase())) cv().keywords.push(k); }); save(); refresh(); }
    });
    const body = el('div', { class: 'col gap-12' },
      el('div', { class: 'small muted' }, 'Многие работодатели пропускают резюме через автоматические фильтры (ATS) и ИИ-алгоритмы: они ищут в тексте слова из вакансии — названия должностей, инструменты, методологии. Эти слова попадут в summary, навыки и пункты опыта. Добавляйте и русский, и английский вариант («управление проектами / Project Management»).'),
      tags(cv().keywords, 'Ключевое слово'), el('div', {}, gen));
    return section('Ключевые слова для ATS и ИИ-фильтров', body, { key: 'cv-kw', badge: String(cv().keywords.length) });
  }

  function listRows(list, fields, mk, addLabel) {
    const box = el('div', { class: 'col gap-8' });
    list.forEach((it) => {
      const row = el('div', { class: 'row gap-8 wrap' });
      fields.forEach(([k, ph, w]) => row.appendChild(el('div', { style: 'flex:' + (w || 1) + ';min-width:140px' }, input(it, k, { placeholder: ph }))));
      const del = el('button', { class: 'icon-btn', html: icon('trash', 'sm'), title: 'Удалить' });
      del.onclick = () => { const i = list.indexOf(it); if (i >= 0) list.splice(i, 1); save(); refresh(); };
      row.appendChild(del); box.appendChild(row);
    });
    const add = el('button', { class: 'btn btn-secondary btn-sm', style: 'align-self:flex-start' }, icon('plus', 'sm') + ' ' + addLabel);
    add.onclick = () => { list.push(mk()); save(); refresh(); };
    box.appendChild(add);
    return box;
  }

  function otherSection() {
    const body = el('div', { class: 'col gap-16' },
      field('Образование', listRows(cv().education, [['place', 'Учебное заведение', 2], ['degree', 'Специальность', 2], ['period', 'Годы', 1]], () => ({ id: uid('ed'), place: '', degree: '', period: '' }), 'Добавить образование')),
      field('Сертификаты и курсы', listRows(cv().certifications, [['name', 'Название', 2], ['org', 'Организация', 2], ['date', 'Год', 1]], () => ({ id: uid('cert'), name: '', org: '', date: '' }), 'Добавить сертификат')),
      field('Языки', tags(cv().languages, 'Например: Английский — B2')));
    return section('Образование, сертификаты, языки', body, { key: 'cv-other', open: false });
  }

  function cvTab(root) {
    root.appendChild(importCard());
    root.appendChild(contactsSection());
    root.appendChild(summarySection());
    root.appendChild(experienceSection());
    root.appendChild(skillsSection());
    root.appendChild(keywordsSection());
    root.appendChild(otherSection());
  }

  // ---------- Резюме под вакансию / направление ----------
  const pseudoCv = (r) => CV.normalizeCv({ skills: { hard: r.skills, tools: [], soft: [] }, keywords: r.keywords, personal: { headline: r.headline }, wishes: { roles: [r.headline] } });

  // «Идеальное резюме»: берём подходящее из созданных или делаем новое
  async function bestOrCreate(vac) {
    const own = state.resumes.find((r) => r.vacancyId === vac.id);
    if (own) return { resume: own, created: false, reason: 'Резюме под эту вакансию уже создано.' };
    const ownScore = CV.matchVacancy(vac, cv(), state.profile.professionIds, {}).score;
    let best = null;
    state.resumes.filter((r) => r.kind === 'general').forEach((r) => { const m = CV.matchVacancy(vac, pseudoCv(r), state.profile.professionIds, {}); if (!best || m.score > best.score) best = { r, score: m.score }; });
    if (best && best.score >= 60 && best.score >= ownScore - 5) return { resume: best.r, created: false, reason: 'Подошло уже созданное резюме «' + best.r.title + '» (совпадение ' + best.score + '%).' };
    const r = await J.ai('resume.tailor', { vacancy: slimVacancy(vac), professionIds: state.profile.professionIds });
    if (!r) return null;
    const res = makeResume(r, { kind: 'vacancy', vacancyId: vac.id });
    return { resume: res, created: true, reason: 'Создано новое резюме под вакансию.' };
  }

  const slimVacancy = (v) => ({ title: v.title, company: v.company, snippet: v.snippet, skills: v.skills, city: v.city, format: v.format, salary: v.salaryText });

  function makeResume(r, extra) {
    const res = Object.assign({
      id: uid('res'), kind: 'general', title: r.title || 'Резюме', vacancyId: null, professionId: null, headline: r.headline || '', summary: r.summary || '',
      experience: (r.experience || []).map((e) => ({ company: e.company, role: e.role, period: e.period, bullets: e.bullets || [] })), skills: r.skills || [], keywords: r.keywords || [],
      matched: r.matched || [], gaps: r.gaps || [], functions: r.functions || [], createdAt: new Date().toISOString(), source: r._source || 'demo'
    }, extra);
    state.resumes.unshift(res); save();
    return res;
  }

  function createModal(after) {
    if (CV.cvIsEmpty(cv())) { toast('Сначала заполните системное резюме', 'warning'); J.nav('resume'); return; }
    const mode = el('select', { class: 'input' }, el('option', { value: 'dir' }, 'Под направление (профессию)'), el('option', { value: 'vac' }, 'Под вакансию из базы'));
    const dirSel = el('select', { class: 'input' });
    const dirs = []; state.profile.professionIds.forEach((id) => { const p = core.getProfession(id); if (p) dirs.push({ v: 'p:' + id, l: p.name, id, name: p.name }); });
    cv().wishes.roles.forEach((r) => dirs.push({ v: 'r:' + r, l: r, name: r }));
    if (!dirs.length) dirs.push({ v: 'r:', l: cv().personal.headline || 'Моя специальность', name: cv().personal.headline || 'Моя специальность' });
    dirs.forEach((d) => dirSel.appendChild(el('option', { value: d.v }, d.l)));
    const vacs = state.vacancies.slice().sort((a, b) => (b.status ? 1 : 0) - (a.status ? 1 : 0) || b.score - a.score).slice(0, 60);
    const vacSel = el('select', { class: 'input' }); vacs.forEach((v) => vacSel.appendChild(el('option', { value: v.id }, v.title + ' · ' + (v.company || v.source))));
    const dirBox = field('Направление', dirSel); const vacBox = field('Вакансия', vacSel, vacs.length ? '' : 'В базе пока нет вакансий — сначала запустите поиск.');
    vacBox.style.display = 'none';
    mode.onchange = () => { dirBox.style.display = mode.value === 'dir' ? '' : 'none'; vacBox.style.display = mode.value === 'vac' ? '' : 'none'; };
    modal({
      title: 'Создать резюме', body: el('div', { class: 'col gap-12' }, field('Под что составляем', mode), dirBox, vacBox, el('div', { class: 'tiny muted' }, 'Резюме собирается из системного резюме: опыт и навыки подбираются под выбранную цель, новые факты не добавляются.')),
      actions: [{ label: 'Создать', class: 'btn-primary', onClick: async () => {
        let r; let extra;
        if (mode.value === 'vac') {
          const v = state.vacancies.find((x) => x.id === vacSel.value); if (!v) { toast('Выберите вакансию', 'warning'); return false; }
          r = await J.ai('resume.tailor', { vacancy: slimVacancy(v), professionIds: state.profile.professionIds }); extra = { kind: 'vacancy', vacancyId: v.id };
        } else {
          const d = dirs.find((x) => x.v === dirSel.value) || dirs[0];
          r = await J.ai('resume.tailor', { direction: d.name, professionId: d.id || null, professionIds: state.profile.professionIds }); extra = { kind: 'general', professionId: d.id || null };
          if (r && !r.title) r.title = d.name;
        }
        if (!r) return false;
        const res = makeResume(r, extra); if (after) after(res); else { state.ui.resumeId = res.id; J.nav('resume/variants'); }
      } }, { label: 'Отмена', class: 'btn-secondary' }]
    });
  }

  function resumeTitleOf(r) { return r.title + (r.kind === 'vacancy' ? '' : ''); }

  function variantsTab(root) {
    const head = el('div', { class: 'row-between wrap gap-8' }, el('div', { class: 'small muted' }, 'Здесь резюме под направления и под конкретные вакансии. Одно и то же системное резюме показывается по-разному, в зависимости от того, что важно работодателю.'),
      el('button', { class: 'btn btn-primary', onclick: () => createModal() }, icon('plus', 'sm') + ' Создать резюме'));
    root.appendChild(head);
    if (!state.resumes.length) { root.appendChild(UI.empty('Резюме пока нет', 'Создайте резюме под направление, а под вакансии оно будет собираться кнопкой «Идеальное резюме» в поиске.')); return; }
    const sel = state.resumes.find((r) => r.id === state.ui.resumeId) || state.resumes[0];
    const layout = el('div', { class: 'editor-grid' });
    const list = el('div', { class: 'col gap-8' });
    state.resumes.forEach((r) => {
      const vac = r.vacancyId ? state.vacancies.find((v) => v.id === r.vacancyId) : null;
      const card = el('div', { class: 'card card-pad pointer', style: 'padding:12px 14px;' + (r.id === sel.id ? 'outline:2px solid var(--brand-blue)' : '') },
        el('div', { class: 'h4 truncate' }, r.title), el('div', { class: 'tiny muted' }, (r.kind === 'vacancy' ? 'Под вакансию' + (vac ? ': ' + vac.company : '') : 'Под направление') + ' · ' + UI.fmtDay(r.createdAt)));
      card.onclick = () => { state.ui.resumeId = r.id; refresh(); };
      list.appendChild(card);
    });
    layout.appendChild(list);
    layout.appendChild(resumeEditor(sel));
    root.appendChild(layout);
  }

  function resumeEditor(r) {
    const box = el('div', { class: 'col gap-12' });
    const doc = () => ({ title: r.title, headline: r.headline, summary: r.summary, experience: r.experience, skills: r.skills, keywords: r.keywords });
    const bar = el('div', { class: 'row gap-8 wrap' },
      el('button', { class: 'btn btn-primary btn-sm', onclick: () => UI.exportModal(doc(), cv()) }, icon('download', 'sm') + ' Экспорт'),
      el('button', { class: 'btn btn-secondary btn-sm', onclick: () => J.copyText(UI.docToMarkdown(doc(), cv())) }, icon('copy', 'sm') + ' Копировать'),
      el('button', { class: 'btn btn-secondary btn-sm', onclick: () => J.nav('resume/platforms') }, 'Данные для площадок'),
      el('div', { class: 'grow' }),
      el('button', { class: 'btn btn-ghost btn-sm', onclick: () => confirm('Удалить резюме?', 'Системное резюме не изменится.', () => { state.resumes = state.resumes.filter((x) => x !== r); save(); refresh(); }) }, icon('trash', 'sm') + ' Удалить'));
    box.appendChild(bar);
    if (r.source === 'demo') box.appendChild(el('div', { class: 'small', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' }, 'Резюме собрано без ИИ: опыт отсортирован по совпадению слов с целью, формулировки не переписаны. С подключённым ИИ пункты будут переписаны языком вакансии.'));
    if (r.matched.length || r.gaps.length || r.functions.length) {
      const info = el('div', { class: 'card card-pad col gap-8' });
      if (r.functions.length) info.appendChild(el('div', { class: 'small' }, el('b', {}, 'Ключевые функции вакансии: '), r.functions.join('; ')));
      if (r.matched.length) info.appendChild(el('div', { class: 'small' }, el('b', {}, 'Совпадает с вашим опытом: '), r.matched.join(', ')));
      if (r.gaps.length) info.appendChild(el('div', { class: 'small', style: 'color:var(--warning)' }, el('b', {}, 'Требуется, но нет в СР: '), r.gaps.join(', '), '. В резюме это не добавлено.'));
      box.appendChild(info);
    }
    box.appendChild(el('div', { class: 'card card-pad col gap-12' },
      grid2(field('Название резюме', input(r, 'title')), field('Желаемая должность', input(r, 'headline'))),
      field('О себе', input(r, 'summary', { multiline: true, rows: 5 })),
      el('div', { class: 'h4' }, 'Опыт'),
      ...r.experience.map((e) => el('div', { class: 'col gap-8' }, el('div', { class: 'small' }, el('b', {}, [e.company, e.role].filter(Boolean).join(' — ')), e.period ? ' · ' + e.period : ''),
        (() => { const ta = el('textarea', { class: 'textarea', rows: Math.max(3, e.bullets.length + 1), value: e.bullets.join('\n') }); ta.addEventListener('change', () => { e.bullets = ta.value.split('\n').map((x) => x.replace(/^[•\-–]\s*/, '').trim()).filter(Boolean); save(); }); return ta; })())),
      field('Навыки', tags(r.skills, 'Навык')), field('Ключевые слова', tags(r.keywords, 'Слово'))));
    return box;
  }

  // ---------- Данные для площадок ----------
  function platformDirections() {
    const opts = [];
    state.profile.professionIds.forEach((id) => {
      const p = core.getProfession(id); if (!p) return;
      const ex = state.resumes.find((r) => r.kind === 'general' && r.professionId === id);
      opts.push({ label: p.name, sub: ex ? 'есть резюме' : 'резюме будет создано', resume: ex, create: { direction: p.name, professionId: id } });
    });
    state.resumes.filter((r) => !opts.some((o) => o.resume === r)).forEach((r) => opts.push({ label: r.title, sub: r.kind === 'vacancy' ? 'резюме под вакансию' : 'резюме', resume: r }));
    return opts;
  }

  async function showPlatform(pl, resume) {
    const doc = resume ? { title: resume.title, headline: resume.headline, summary: resume.summary, experience: resume.experience, skills: resume.skills, keywords: resume.keywords } : UI.docFromCv(cv());
    const blocks = pl.build({ doc, cv: cv(), cond: state.conditions }).map((b) => Object.assign({}, b, { items: b.items.filter((i) => i.value && String(i.value).trim()) })).filter((b) => b.items.length);
    const body = el('div', { class: 'col gap-12', style: 'max-height:62vh;overflow:auto;padding-right:6px' });
    body.appendChild(el('div', { class: 'small', style: 'padding:10px 12px;border-radius:8px;background:var(--surface-low)' }, pl.note));
    body.appendChild(el('div', { class: 'h4' }, 'Куда зайти и что нажать'));
    body.appendChild(el('ol', { class: 'small col gap-4', style: 'padding-left:20px;margin:0' }, ...pl.steps.map((s) => el('li', {}, s))));
    body.appendChild(el('div', { class: 'tiny muted' }, 'Названия окон и полей на площадках иногда меняются — если не нашли поле, ищите похожее по смыслу.'));
    body.appendChild(el('div', { class: 'h4' }, 'Данные для вставки' + (resume ? ' (из резюме «' + resume.title + '»)' : ' (из системного резюме)')));
    blocks.forEach((b) => {
      const card = el('div', { class: 'card card-pad col gap-8', style: 'padding:12px 14px' }, el('div', { class: 'small' }, el('b', {}, b.section)));
      b.items.forEach((it) => {
        const copy = el('button', { class: 'icon-btn', title: 'Копировать', html: icon('copy', 'sm') }); copy.onclick = () => J.copyText(it.value);
        card.appendChild(el('div', { class: 'row gap-8', style: 'align-items:flex-start' }, el('div', { class: 'grow' }, el('div', { class: 'tiny muted' }, it.label), el('div', { class: 'small', style: 'white-space:pre-wrap' }, it.value)), copy));
      });
      body.appendChild(card);
    });
    const all = blocks.map((b) => '=== ' + b.section + ' ===\n' + b.items.map((i) => i.label + ':\n' + i.value).join('\n\n')).join('\n\n');
    modal({ title: 'Данные для ' + pl.name, body, actions: [{ label: 'Скопировать всё', class: 'btn-primary', onClick: () => { J.copyText(all); return false; } }, { label: 'Открыть в окне и вставлять', onClick: async () => { const items = []; blocks.forEach((b) => b.items.forEach((i) => items.push({ label: b.section + ': ' + i.label, value: String(i.value) }))); const x = await window.jp.browser.open(pl.url, { panel: items }); if (!x || !x.ok) toast('Не удалось открыть окно', 'error'); return false; } }, { label: 'Открыть ' + pl.name, onClick: () => { UI.openUrl(pl.url); return false; } }, { label: 'Закрыть', class: 'btn-secondary' }] });
  }

  async function startPlatform(pl, btn) {
    if (CV.cvIsEmpty(cv())) { toast('Сначала заполните системное резюме', 'warning'); return; }
    const opts = platformDirections();
    if (opts.length <= 1) { await showPlatform(pl, opts[0] ? opts[0].resume || null : null); return; }
    const list = el('div', { class: 'col gap-8' });
    const m = modal({ title: 'Для какого резюме заполняем ' + pl.name + '?', body: list, actions: [{ label: 'Отмена', class: 'btn-secondary' }] });
    const pick = async (o) => {
      m.close();
      let resume = o ? o.resume : null;
      if (o && !resume && o.create) {
        const r = await J.ai('resume.tailor', Object.assign({ professionIds: state.profile.professionIds }, o.create));
        if (!r) return; if (!r.title) r.title = o.label; resume = makeResume(r, { kind: 'general', professionId: o.create.professionId });
      }
      await showPlatform(pl, resume);
    };
    opts.forEach((o) => { const b = el('button', { class: 'btn btn-secondary', style: 'justify-content:space-between;width:100%' }, el('span', {}, o.label), el('span', { class: 'tiny muted' }, o.sub)); b.onclick = () => pick(o); list.appendChild(b); });
    const base = el('button', { class: 'btn btn-ghost', style: 'width:100%' }, 'Базовое системное резюме'); base.onclick = () => pick(null); list.appendChild(base);
  }

  function platformsTab(root) {
    root.appendChild(el('div', { class: 'small muted' }, 'Приложение знает, какие поля нужны на каждой площадке. Нажмите кнопку — получите инструкцию, куда зайти, названия окон и готовые данные для вставки. Если у вас несколько направлений, я спрошу, для какого заполняем. Позже ИИ сможет заполнять площадки сам, через встроенный браузер.'));
    const grid = el('div', { class: 'grid grid-2' });
    window.PLATFORMS.forEach((pl) => {
      const b = el('button', { class: 'btn btn-primary btn-sm' }, 'Данные для ' + pl.name);
      b.onclick = () => startPlatform(pl, b);
      grid.appendChild(el('div', { class: 'card card-pad col gap-8' }, el('div', { class: 'h4' }, pl.name), el('div', { class: 'small muted' }, pl.note), el('div', { class: 'row gap-8' }, b, el('button', { class: 'btn btn-ghost btn-sm', onclick: () => UI.openUrl(pl.url) }, icon('launch', 'sm') + ' Открыть сайт'))));
    });
    root.appendChild(grid);
  }

  // ---------- вход ----------
  window.Screens.resume = function (root, params) {
    const tab = (params && params[0]) || 'cv';
    root.innerHTML = '';
    const wrap = el('div', { class: 'col gap-16' });
    const tabs = el('div', { class: 'tabs' });
    [['cv', 'Системное резюме'], ['variants', 'Резюме под вакансии'], ['platforms', 'Данные для площадок']].forEach(([k, l]) => tabs.appendChild(el('button', { class: 'tab' + (tab === k ? ' active' : ''), onclick: () => J.nav(k === 'cv' ? 'resume' : 'resume/' + k) }, l)));
    wrap.appendChild(tabs);
    const box = el('div', { class: 'col gap-12' });
    wrap.appendChild(box); root.appendChild(wrap);
    if (tab === 'variants') variantsTab(box); else if (tab === 'platforms') platformsTab(box); else cvTab(box);
  };
  window.Screens.bestOrCreateResume = bestOrCreate;
  window.Screens.slimVacancy = slimVacancy;
})();
