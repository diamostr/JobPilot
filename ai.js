'use strict';

// ИИ-слой JobPilot.
// Провайдеры: Claude (Anthropic), OpenAI, DeepSeek, локальная модель (OpenAI-совместимый endpoint) и «demo».
// Главное правило: ничего не выдумывать о пользователе. Демо-режим работает только с данными пользователя
// (разбор по заголовкам, подсчёт совпадений слов, шаблоны без выдуманных фактов) и честно говорит о своих
// ограничениях (_warning). Если настоящий ИИ ответил ошибкой, результат помечается _warning с причиной.

const core = require('./professions');
const CV = require('./cvlib');
const FF = require('./formfill');
const { DEFAULT_PROMPTS } = require('./prompts');
const { skillKey, hasSkill, userSkillKeys } = core;

const arr = (x) => (Array.isArray(x) ? x : []);
const uniq = (a) => { const s = new Set(); return a.filter((x) => { const k = String(x).toLowerCase(); if (!x || s.has(k)) return false; s.add(k); return true; }); };
const cvOf = (store) => CV.normalizeCv(store && store.cv);

// Компактная версия СР для промта (без служебных id)
function cvForAI(cv) {
  return {
    personal: { fullName: cv.personal.fullName, headline: cv.personal.headline, city: cv.personal.city, relocation: cv.personal.relocation },
    summary: cv.summary,
    yearsOfExperienceTotal: CV.yearsTotal(cv),
    experience: cv.experience.map((j) => ({
      company: j.company, role: j.role, period: j.period, description: j.description,
      achievements: j.achievements.map((a) => (a.star ? { text: a.text, situation: a.star.situation, task: a.star.task, action: a.star.action, result: a.star.result } : { text: a.text }))
    })),
    skills: cv.skills, keywords: cv.keywords, education: cv.education.map((e) => ({ place: e.place, degree: e.degree, period: e.period })),
    certifications: cv.certifications.map((c) => ({ name: c.name, org: c.org, date: c.date })), languages: cv.languages, desiredRoles: cv.wishes.roles
  };
}

// ---------- вспомогательное для демо ----------
function catalogSkillsIn(text) {
  const t = ' ' + String(text || '').toLowerCase().replace(/ё/g, 'е') + ' ';
  const out = [];
  core.PROFESSIONS.forEach((p) => p.skills.concat(p.senior || [], p.corp || []).forEach((s) => {
    core.skillOptions(s).forEach((opt) => {
      const o = opt.toLowerCase().replace(/ё/g, 'е').trim();
      if (o.length < 2) return;
      const found = o.length <= 3 ? new RegExp('[^a-zа-я0-9]' + o.replace(/[+#.]/g, '\\$&') + '[^a-zа-я0-9]').test(t) : t.includes(o);
      if (found) out.push(opt);
    });
  }));
  return uniq(out);
}
const cvHasSkill = (cv, skill) => hasSkill(userSkillKeys(CV.allSkills(cv).concat(cv.keywords)), skill);
const hasNumber = (s) => /\d/.test(String(s || ''));
const vacancyText = (v) => v ? [v.title, v.company, v.snippet, arr(v.skills).join(' ')].filter(Boolean).join('. ') : '';

const PROFILE_DEMO_WARN = 'Демо-режим: тексты собраны автоматически только из ваших данных и не переписаны. Подключите ИИ в Настройки → ИИ, чтобы получить живые формулировки.';

const demo = {
  'cv.parse'(input) {
    const r = CV.parseResumeText(input.text || '');
    return { cv: r.cv, notes: r.notes, _warning: 'ИИ не подключён: резюме разложено по заголовкам автоматически. Проверьте поля — особенно места работы и достижения.' };
  },

  'cv.summary'(input, store) {
    const cv = cvOf(store);
    const years = CV.yearsTotal(cv);
    const head = cv.personal.headline || cv.wishes.roles[0] || 'Специалист';
    const skills = CV.allSkills(cv).slice(0, 5);
    const nums = [];
    cv.experience.forEach((j) => j.achievements.forEach((a) => { if (hasNumber(a.text)) nums.push(a.text); }));
    const parts = [head + (years ? ' с опытом ' + years + ' ' + (years % 10 === 1 && years !== 11 ? 'год' : (years % 10 >= 2 && years % 10 <= 4 && (years < 10 || years > 20)) ? 'года' : 'лет') : '') + '.'];
    if (skills.length) parts.push('Ключевые компетенции: ' + skills.join(', ') + '.');
    if (nums[0]) parts.push('Результат: ' + String(nums[0]).replace(/[.;]\s*$/, '') + '.');
    return { summary: parts.join(' '), _warning: PROFILE_DEMO_WARN };
  },

  'cv.star'(input) {
    return { situation: '', task: '', action: String(input.text || ''), result: '', _warning: 'ИИ не подключён: STAR автоматически не разложить без выдумывания. Заполните ситуацию, задачу и результат с цифрами сами.' };
  },

  'cv.keywords'(input, store) {
    const cv = cvOf(store);
    const kw = [];
    const ids = input.professionIds && input.professionIds.length ? input.professionIds : [];
    ids.forEach((id) => { const p = core.getProfession(id); if (p) kw.push(p.name); });
    if (cv.personal.headline) kw.push(cv.personal.headline);
    cv.wishes.roles.forEach((r) => kw.push(r));
    CV.allSkills(cv).forEach((s) => kw.push(s));
    ids.forEach((id) => { const p = core.getProfession(id); if (p) p.skills.forEach((s) => { if (cvHasSkill(cv, s)) kw.push(core.skillLabel(s)); }); });
    return { keywords: uniq(kw).slice(0, 30), _warning: 'Демо-режим: слова взяты из ваших навыков и выбранных профессий. ИИ дополнит их тем, как это пишут работодатели.' };
  },

  'resume.tailor'(input, store) {
    const cv = cvOf(store);
    const vac = input.vacancy || null;
    const prof = input.professionId ? core.getProfession(input.professionId) : null;
    const vtext = vac ? vacancyText(vac) : (prof ? prof.name + '. ' + prof.skills.join(', ') : '');
    const terms = new Set(CV.words(vtext));
    catalogSkillsIn(vtext).forEach((s) => CV.words(s).forEach((w) => terms.add(w)));
    const score = (text) => { const w = CV.words(text); return w.filter((x) => terms.has(x)).length + (hasNumber(text) ? 0.5 : 0); };
    const experience = cv.experience.map((j) => {
      const bullets = j.achievements.map((a, i) => ({ t: a.star && a.star.result && !hasNumber(a.text) && hasNumber(a.star.result) ? a.text + ' (результат: ' + a.star.result + ')' : a.text, s: score(a.text + ' ' + (a.star ? a.star.action + ' ' + a.star.result : '')), i }))
        .filter((b) => b.t).sort((x, y) => y.s - x.s || x.i - y.i).slice(0, 5).map((b) => b.t);
      if (!bullets.length && j.description) bullets.push(j.description);
      return { company: j.company, role: j.role, period: j.period, bullets, _s: bullets.reduce((n, b) => n + score(b), 0) };
    });
    const m = vac ? CV.matchVacancy(vac, cv, input.professionIds || [], {}) : { hit: [] };
    const matched = vac ? m.hit : CV.allSkills(cv).filter((s) => terms.size && CV.words(s).some((w) => terms.has(w)));
    const skills = uniq(matched.concat(CV.allSkills(cv)));
    const gaps = catalogSkillsIn(vtext).filter((s) => !cvHasSkill(cv, s));
    const title = vac ? vac.title : (prof ? prof.name : (cv.personal.headline || 'Резюме'));
    const summary = cv.summary || demo['cv.summary']({}, store).summary;
    return {
      title, headline: vac ? vac.title : (prof ? prof.name : cv.personal.headline), summary,
      experience: experience.map(({ _s, ...e }) => e), skills, keywords: uniq(matched.concat(cv.keywords)).slice(0, 25),
      matched, gaps: gaps.slice(0, 8),
      _warning: 'Демо-режим: опыт отсортирован и отобран по совпадению слов с вакансией, формулировки не переписаны. ИИ перепишет пункты языком вакансии, не добавляя новых фактов.'
    };
  },

  'letter.generate'(input, store) {
    const cv = cvOf(store);
    const v = input.vacancy || {};
    const m = CV.matchVacancy(v, cv, input.professionIds || [], {});
    const ach = []; cv.experience.forEach((j) => j.achievements.forEach((a) => { if (hasNumber(a.text)) ach.push(a.text); }));
    const years = CV.yearsTotal(cv);
    const lines = ['Здравствуйте!', '', 'Меня заинтересовала вакансия «' + (v.title || 'вашей компании') + '»' + (v.company ? ' в ' + v.company : '') + '.'];
    if (m.hit.length) lines.push('В моём опыте есть то, что вы ищете: ' + m.hit.slice(0, 4).join(', ') + '.');
    if (ach[0]) lines.push('Например: ' + String(ach[0]).replace(/[.;]\s*$/, '') + '.');
    lines.push('Буду рад(а) рассказать подробнее на собеседовании.', '', 'С уважением,', cv.personal.fullName || '');
    return { coverLetter: lines.join('\n').trim(), _warning: 'Демо-режим: письмо собрано из шаблона и ваших реальных данных. ИИ напишет живой текст под вакансию.' };
  },

  'profession.assess'(input, store) {
    const cv = cvOf(store);
    const skills = CV.allSkills(cv);
    const wanted = arr(input.professionIds);
    const list = core.PROFESSIONS.map((p) => {
      const years = CV.yearsForProfession(cv, p);
      const ev = core.evaluateProfession(p, { skills, years });
      const fit = Math.round(ev.coverage * 0.75 + Math.min(years, 3) / 3 * 25);
      const prod = ev.byCompany.find((c) => c.company.id === 'product');
      return { id: p.id, name: p.name, category: p.category, salary: p.salary, years, fit, coverage: ev.coverage, ev, prodGrade: prod.grade ? prod.grade.name : null, prod };
    }).sort((a, b) => b.fit - a.fit);
    const pick = list.slice(0, 3);
    wanted.forEach((id) => { if (!pick.some((x) => x.id === id)) { const it = list.find((x) => x.id === id); if (it) pick.push(it); } });
    const top = pick.map((it) => {
      const grade = it.prodGrade || (it.coverage >= 25 ? 'Junior (с оговорками)' : 'Пока ниже Junior');
      const why = [];
      if (it.ev.matched.length) why.push('Совпадают навыки: ' + it.ev.matched.slice(0, 5).map(core.skillLabel).join(', '));
      why.push(it.years ? 'Релевантный стаж по вашему резюме: ' + it.years + ' г.' : 'Релевантного стажа по этой профессии в резюме не найдено (учитываются места работы, где встречаются слова профессии)');
      const gaps = [];
      it.prod.gaps.forEach((g) => { if (g.kind === 'skill') gaps.push('Навыки: ' + g.items.map(core.skillLabel).join(', ')); else if (g.kind === 'years') gaps.push('Стажа не хватает примерно на ' + g.years + ' г.'); else if (g.kind === 'senior') gaps.push('Для Senior: ' + g.items.map(core.skillLabel).join(', ')); else if (g.kind === 'lead') gaps.push('Опыт менторства или управления командой'); });
      if (!gaps.length && !it.prod.next) gaps.push('Высокий уровень достигнут, добавлять нечего');
      return {
        id: it.id, name: it.name, grade, fit: Math.max(0, Math.min(100, it.fit)), salary: it.salary, why, gaps,
        byCompany: it.ev.byCompany.map((c) => ({ company: c.company.name, grade: c.grade ? c.grade.name : null, next: c.next ? c.next.name : null, gaps: c.gaps.map((g) => (g.kind === 'years' ? 'стаж +' + g.years + ' г.' : (g.items || []).map(core.skillLabel).join(', '))).filter(Boolean) })),
        chosen: wanted.includes(it.id)
      };
    });
    return { top, note: skills.length ? '' : 'В СР нет навыков — добавьте их в Мастере резюме, иначе оценка будет нулевой.', _warning: 'Расчёт по встроенному каталогу требований (без ИИ). Подключите ИИ — он сравнит ваше резюме с реальными вакансиями и даст развёрнутые пояснения.' };
  },

  'interview.questions'(input, store) {
    const cv = cvOf(store);
    const v = input.vacancy || {};
    const vt = vacancyText(v);
    const skills = catalogSkillsIn(vt).slice(0, 5);
    const q = [];
    const add = (type, text, checks) => q.push({ id: CV.uid('q'), type, q: text, checks: checks || '' });
    add('О себе', 'Расскажите о себе и своём профессиональном пути за 2 минуты.', 'Структура, связь опыта с этой вакансией');
    add('Мотивация', 'Почему вы откликнулись именно на эту позицию' + (v.company ? ' в ' + v.company : '') + ' и что вы о нас знаете?', 'Знание компании, осознанность выбора');
    add('Мотивация', 'Почему вы ушли или хотите уйти с текущего места работы?', 'Отсутствие негатива, мотивация роста');
    skills.forEach((s) => add('Профессиональный', 'Расскажите про ваш реальный опыт с «' + s + '»: какие задачи решали, какой был результат?', 'Конкретика, роль кандидата, результат'));
    if (!skills.length) add('Профессиональный', 'Какие из требований вакансии вы закрываете лучше всего и чем это подтверждено?', 'Соответствие требованиям');
    add('Поведенческий (STAR)', 'Опишите ситуацию, когда проект срывал сроки. Что вы сделали и чем закончилось?', 'STAR, ответственность, результат');
    add('Поведенческий (STAR)', 'Расскажите о конфликте в команде или со стейкхолдером и как вы его разрешили.', 'Коммуникация, зрелость');
    add('Поведенческий (STAR)', 'Расскажите о своей самой серьёзной профессиональной ошибке. Какие выводы вы сделали?', 'Самокритика, выводы');
    add('Кейс', 'Вам дали задачу, по которой нет чётких требований и мало времени. Как вы будете действовать по шагам?', 'Структура мышления, уточнение требований');
    const gaps = catalogSkillsIn(vt).filter((s) => !cvHasSkill(cv, s));
    if (gaps[0]) add('Слабое место', 'В вакансии требуется «' + gaps[0] + '», а в вашем резюме этого нет. Как вы будете восполнять?', 'Честность, план обучения');
    else add('Слабое место', 'Какая сторона вашего опыта сейчас самая слабая для этой роли и что вы с этим делаете?', 'Самооценка, план развития');
    add('Условия', 'Какие у вас ожидания по зарплате и формату работы? Чем вы готовы поступиться?', 'Реалистичность, гибкость');
    add('Вопрос к работодателю', 'Какие вопросы вы зададите нам в конце собеседования?', 'Интерес к роли и команде');
    return { questions: q, _warning: 'Демо-режим: вопросы составлены по шаблонам и требованиям из текста вакансии. ИИ подберёт вопросы, характерные именно для этой компании и роли.' };
  },

  'interview.evaluate'(input, store) {
    const items = arr(input.answers).map((a) => {
      const text = String(a.a || '').trim();
      const w = CV.words(text).length;
      let s = 0; const issues = []; const add = [];
      if (w < 8) { s = 0; issues.push('Ответа по сути нет.'); }
      else {
        s = w >= 25 ? 2 : 1;
        if (w >= 60) s += 1;
        if (w > 220) { s -= 1; issues.push('Слишком длинно: на интервью это больше 2 минут речи.'); }
        if (hasNumber(text)) s += 2; else { issues.push('Нет цифр и измеримого результата.'); add.push('добавьте конкретную цифру или факт результата'); }
        if (/(^|[^а-яё])я([^а-яё]|$)|\bI\b/i.test(text) || /(сделал|внедрил|запустил|провел|провёл|организовал|разработал|договорил|снизил|увеличил|сократил)(а|и)?/i.test(text)) s += 1; else { issues.push('Не видно вашей личной роли («я сделал»).'); add.push('покажите свою роль и действия'); }
        if (/в результате|в итоге|итог|получилось|результат|удалось|привело/i.test(text)) s += 1; else { issues.push('Не назван результат.'); add.push('закончите результатом'); }
        if (/ситуаци|задач[аи]|контекст|было так/i.test(text) || /сначала|затем|после этого|далее/i.test(text)) s += 1; else add.push('выстройте структуру: ситуация → задача → действия → результат');
        if (/командный игрок|стрессоустойчив|быстро обучаюсь|ответственный|целеустремл/i.test(text)) { s -= 1; issues.push('Общие штампы вместо доказательств.'); }
        const rel = CV.words(a.q).filter((x) => x.length > 4 && !/^(расск|опиши|назов|объяс|какие|почем)/.test(x));
        if (rel.length && !rel.some((x) => text.toLowerCase().includes(x.slice(0, 5)))) { s -= 1; issues.push('Ответ слабо связан с вопросом.'); }
        s = Math.max(0, Math.min(7, s));
      }
      return { id: a.id, score: s, mistake: issues.join(' ') || 'Явных формальных ошибок не найдено, но без ИИ содержание ответа проверить нельзя.', improve: add.length ? add.join('; ') + '.' : '', better: '' };
    });
    const percent = items.length ? Math.round(items.reduce((n, x) => n + x.score, 0) / items.length * 10) : 0;
    return { items, overall: { percent, summary: 'Оценка по формальным признакам (длина, цифры, структура, личная роль). Верность содержания без ИИ проверить нельзя, поэтому максимум за ответ — 7 из 10.' }, _warning: 'Демо-режим: строгая оценка по существу доступна только с подключённым ИИ (Настройки → ИИ).' };
  },

  'interview.debrief'(input) {
    return {
      analysis: 'Без подключённого ИИ подробный разбор невозможен. Вот что стоит сделать самостоятельно:\n\n1. Выпишите вопросы, на которые вы отвечали неуверенно, и перепишите ответы по схеме «ситуация → задача → действия → результат».\n2. Отметьте, на каких требованиях вакансии вас «поймали», и добавьте их в план обучения.\n3. Если интервьюер не назвал сроков, отправьте короткое благодарственное письмо и уточните следующий шаг.\n\nВаш рассказ сохранён в карточке вакансии.',
      strengths: [], weaknesses: [], nextSteps: ['Переписать слабые ответы по STAR', 'Отправить благодарственное письмо', 'Уточнить сроки решения'],
      _warning: 'ИИ не подключён — разбор общий. Подключите ИИ в Настройки → ИИ.'
    };
  },

  'form.fill'(input, store) {
    const fields = FF.sanitizeFields(input.fields);
    const prof = FF.profileFor(cvOf(store), input.lang === 'ru' ? 'ru' : 'en', store && store.conditions);
    const answers = FF.ruleFill(fields, prof);
    const done = new Set(answers.map((a) => a.i));
    const ask = fields.filter((f) => !done.has(f.i) && !f.value && f.type !== 'file').map((f) => ({ i: f.i, question: f.label || f.group || 'поле без названия' }));
    return { answers, ask, _warning: 'ИИ не подключён: подставлены только контакты и имя по правилам. Остальное заполните сами или подключите ИИ (Настройки → ИИ).' };
  },

  'form.ask'(input, store) {
    return { explain: 'Без подключённого ИИ объяснить поле не могу.', answer: '', need: '', _warning: 'Подключите ИИ в Настройки → ИИ, чтобы спрашивать про поля формы.' };
  },

  'chat.reply'(input) {
    const last = (input.messages && input.messages.length && input.messages[input.messages.length - 1].content) || '';
    const t = last.toLowerCase();
    let reply;
    if (/резюме/i.test(t)) reply = 'Откройте «Мастер резюме»: загрузите Word-файл или заполните системное резюме вручную. На его основе создаются резюме под вакансии и площадки.';
    else if (/професси|направлен|кем стать|грейд|уров/i.test(t)) reply = 'В «Подборе профессии» я сравню ваши навыки с требованиями рынка и покажу три самые подходящие должности и уровень.';
    else if (/вакан|поиск|отклик/i.test(t)) reply = 'В «Поиске работы» укажите, сколько откликов в день вам нужно, и нажмите «Старт»: я соберу вакансии и покажу лучшие.';
    else if (/интервью|собесед/i.test(t)) reply = 'В «Мастере собеседования» выберите вакансию: я подготовлю вопросы, вы ответите письменно, а я строго оценю ответы.';
    else reply = 'Я карьерный помощник JobPilot. Сейчас включён демо-режим и я подсказываю по разделам. Для живого диалога подключите ИИ в Настройки → ИИ.';
    return { reply };
  }
};
async function httpJson(url, opts, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs || 90000);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    const text = await res.text();
    if (!res.ok) {
      let msg = text.slice(0, 200);
      try { const j = JSON.parse(text); msg = (j.error && (j.error.message || j.error)) || msg; } catch (_) { /* ignore */ }
      const human = {
        400: 'запрос отклонён — проверьте название модели',
        401: 'неверный API-ключ',
        402: 'недостаточно средств на балансе — пополните счёт у провайдера',
        403: 'доступ запрещён для этого ключа',
        404: 'модель или адрес не найдены — проверьте название модели',
        422: 'неверные параметры запроса',
        429: 'слишком много запросов или исчерпан лимит — подождите немного',
        500: 'ошибка на стороне провайдера — попробуйте позже',
        503: 'сервер провайдера перегружен — попробуйте позже'
      }[res.status];
      throw new Error((human ? human + ' (' : '') + 'HTTP ' + res.status + ': ' + String(msg).slice(0, 160) + (human ? ')' : ''));
    }
    return JSON.parse(text);
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('ИИ не ответил за отведённое время');
    if (/fetch failed|ECONNREFUSED|ENOTFOUND|EAI_AGAIN/i.test(String(e.message) + String(e.cause && e.cause.code))) throw new Error('нет соединения с сервером ИИ — проверьте интернет (для локальной модели — адрес и что она запущена)');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Claude требует чередования ролей и первого сообщения от пользователя
function normalizeChat(messages) {
  const out = [];
  (messages || []).slice(-20).forEach((m) => {
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const content = String(m.content || '');
    if (!content) return;
    if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += '\n' + content;
    else out.push({ role, content });
  });
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

async function callClaude(cfg, system, messages) {
  const data = await httpJson('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: cfg.model || 'claude-sonnet-5-5', max_tokens: 4000, system, messages })
  });
  return (data.content || []).map((b) => b.text || '').join('');
}

function localUrl(cfg) {
  let base = String(cfg.localEndpoint || 'http://localhost:11434').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/.test(base)) return base;
  if (!/\/v1$/.test(base)) base += '/v1';
  return base + '/chat/completions';
}

const DEFAULT_MODELS = { claude: 'claude-sonnet-5-5', openai: 'gpt-4o-mini', deepseek: 'deepseek-flash', local: 'llama3.1' };

async function callOpenAICompatible(cfg, system, messages, url, needKey) {
  const headers = { 'content-type': 'application/json' };
  if (cfg.apiKey) headers.authorization = 'Bearer ' + cfg.apiKey;
  else if (needKey) throw new Error('не указан API-ключ');
  const data = await httpJson(url, {
    method: 'POST', headers,
    body: JSON.stringify({ model: cfg.model || DEFAULT_MODELS[cfg.provider] || 'llama3.1', messages: [{ role: 'system', content: system }].concat(messages), stream: false })
  }, cfg.provider === 'deepseek' ? 180000 : 90000);
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  // у «думающих» моделей рассуждение приходит отдельно (reasoning_content) — берём только итоговый ответ
  return (msg && (msg.content || '')) || '';
}

async function callProvider(settings, system, messages) {
  const p = settings.provider;
  if (p === 'claude') {
    if (!settings.apiKey) throw new Error('не указан API-ключ');
    return callClaude(settings, system, messages);
  }
  if (p === 'openai') return callOpenAICompatible(settings, system, messages, 'https://api.openai.com/v1/chat/completions', true);
  if (p === 'deepseek') return callOpenAICompatible(settings, system, messages, 'https://api.deepseek.com/chat/completions', true);
  if (p === 'local') return callOpenAICompatible(settings, system, messages, localUrl(settings), false);
  throw new Error('неизвестный провайдер');
}

function extractJson(text) {
  if (!text) throw new Error('пустой ответ');
  const t = text.replace(/```json|```/g, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
  return JSON.parse(t);
}


function summaryFor(store) { return cvForAI(cvOf(store)); }

function withDemo(task, input, store, warning) {
  const fn = demo[task];
  const r = fn ? fn(input, store) : { error: 'unknown task ' + task };
  return Object.assign({}, r, { _source: 'demo', _warning: warning || r._warning });
}

// ---- Промты и форматы ответа ----
const TASK_TO_PROMPT = {
  'cv.parse': 'resume', 'cv.summary': 'resume', 'cv.star': 'resume', 'cv.keywords': 'resume', 'resume.tailor': 'resume',
  'letter.generate': 'letter', 'profession.assess': 'profession',
  'interview.questions': 'interview', 'interview.evaluate': 'interview', 'interview.debrief': 'debrief', 'chat.reply': 'chat', 'form.fill': 'form', 'form.ask': 'form'
};

const CV_JSON = '{"personal":{"fullName":"","headline":"желаемая или текущая должность","city":"","relocation":false,"email":"","phone":"","telegram":"","linkedin":"","github":"","portfolio":""},"summary":"","experience":[{"company":"","role":"","period":"как в тексте","location":"","description":"","achievements":[{"text":"достижение одной строкой","star":null}]}],"skills":{"hard":[],"tools":[],"soft":[]},"keywords":[],"education":[{"place":"","degree":"","period":""}],"certifications":[{"name":"","org":"","date":""}],"languages":[],"wishes":{"roles":[],"notes":""}}';

const FORMATS = {
  'cv.parse': 'Задача: разложи текст резюме из input.text по полям системного резюме. Переноси только то, что есть в тексте; чего нет — оставляй пустой строкой или пустым списком. Не придумывай цифры, даты, компании. Достижения — отдельными строками по каждому месту работы. Навыки разнеси: hard — профессиональные знания и методики, tools — программы и инструменты, soft — личные качества. Верни строго JSON: {"cv":' + CV_JSON + ',"notes":["что не удалось определить"]}.',
  'cv.summary': 'Задача: напиши summary («кто ты») по СР, 3–4 предложения, по правилам мастера резюме. Если input.targetRole задан — подчеркни релевантное для этой роли. Верни строго JSON: {"summary":"..."}.',
  'cv.star': 'Задача: разложи достижение из input.text по технике STAR, используя только факты из текста и контекста (input.context). Не придумывай цифры: если их нет, оставь result без цифры и верни в "needNumbers" вопросы, какие цифры уточнить. Верни строго JSON: {"situation":"...","task":"...","action":"...","result":"...","needNumbers":["..."]}.',
  'cv.keywords': 'Задача: подбери 15–25 ключевых слов для ATS и ИИ-фильтров под направления из input.professionIds/input.roles. Только то, что подтверждено СР. Дай и русский, и общепринятый английский вариант там, где работодатели используют оба. Верни строго JSON: {"keywords":["..."]}.',
  'resume.tailor': 'Задача: собери резюме под вакансию input.vacancy (или под направление input.direction, если вакансии нет) строго из фактов СР. Выпиши ключевые функции вакансии в "functions", подними релевантный опыт, перепиши пункты языком вакансии (без новых фактов и цифр), нерелевантное сократи. Верни строго JSON: {"title":"название резюме","headline":"желаемая должность","summary":"...","experience":[{"company":"как в СР","role":"как в СР","period":"как в СР","bullets":["..."]}],"skills":["..."],"keywords":["..."],"functions":["ключевые функции вакансии"],"matched":["что из СР отвечает вакансии"],"gaps":["чего требует вакансия, а в СР нет"]}.',
  'letter.generate': 'Задача: сопроводительное письмо под input.vacancy, 80–140 слов, только факты из СР. Верни строго JSON: {"coverLetter":"..."}.',
  'profession.assess': 'Задача: оцени соответствие СР должностям. input.catalog — каталог должностей (id, name, skills). Если input.professionIds не пуст, обязательно включи эти направления в результат. Верни строго JSON: {"top":[{"id":"id из каталога, если есть","name":"...","grade":"Junior|Middle|Senior|Lead|Пока ниже Junior","fit":0-100,"why":["почему подходит"],"gaps":["чего не хватает до следующего уровня"],"byCompany":[{"company":"Стартап|Продуктовая IT-компания|Аутсорс / агентство|Корпорация / финтех / банк","grade":"доступный уровень или null","next":"следующий уровень","gaps":["что не хватает"]}],"salary":"ориентир зарплат"}],"note":"общий вывод"}. Сначала три лучших, затем выбранные пользователем.',
  'interview.questions': 'Задача: составь ' + 14 + ' вопросов для интервью по вакансии input.vacancy и СР. Верни строго JSON: {"questions":[{"type":"О себе|Мотивация|Профессиональный|Поведенческий (STAR)|Кейс|Слабое место|Условия|Вопрос к работодателю","q":"текст вопроса","checks":"что проверяет интервьюер"}]}.',
  'interview.evaluate': 'Задача: строго оцени письменные ответы кандидата из input.answers (id, q, type, a) по критериям интервьюера. Верни строго JSON: {"items":[{"id":"id вопроса","score":0-10,"mistake":"главная ошибка ответа","improve":"что добавить","better":"скелет сильного ответа только из фактов СР или пусто"}],"overall":{"percent":0-100,"summary":"итог: главные слабые места"}}.',
  'form.fill': 'Задача: заполни поля формы input.fields (i, type, label, group, options, required, value) по данным кандидата, язык сайта input.lang. Поля с уже заполненным value не трогай. Верни строго JSON: {"answers":[{"i":0,"value":"строка | true/false для чекбокса | точная строка из options для select/radio | null если данных нет","note":"коротко, откуда ответ или почему не уверена"}],"ask":[{"i":0,"question":"что спросить у кандидата, если в данных нет ответа"}]}. Для группы чекбоксов «отметьте всё подходящее» отмечай только то, что подтверждается данными кандидата (город, виза, релокация из условий).',
  'form.ask': 'Задача: ответь на вопрос кандидата input.question по полю формы input.field и странице input.page (заголовок и фрагмент текста). Объясни коротко, что просят, и предложи готовый ответ в поле "answer" на языке сайта input.lang, только по фактам из резюме; если данных не хватает, скажи, что именно уточнить. Верни строго JSON: {"explain":"что это за поле, 1-2 предложения по-русски","answer":"готовый текст для вставки или пустая строка","need":"чего не хватает в данных, или пустая строка"}.',
  'interview.debrief': 'Задача: разбери собеседование по рассказу кандидата input.notes и вакансии input.vacancy. Верни строго JSON: {"analysis":"развёрнутый разбор","strengths":["..."],"weaknesses":["..."],"nextSteps":["..."]}.'
};

const VALIDATE = {
  'cv.parse': (r) => r.cv && typeof r.cv === 'object',
  'cv.summary': (r) => typeof r.summary === 'string' && r.summary.trim(),
  'cv.star': (r) => typeof r.action === 'string',
  'cv.keywords': (r) => Array.isArray(r.keywords) && r.keywords.length,
  'resume.tailor': (r) => typeof r.summary === 'string' && Array.isArray(r.experience),
  'letter.generate': (r) => typeof r.coverLetter === 'string' && r.coverLetter.trim(),
  'profession.assess': (r) => Array.isArray(r.top) && r.top.length,
  'interview.questions': (r) => Array.isArray(r.questions) && r.questions.length,
  'interview.evaluate': (r) => Array.isArray(r.items) && r.items.length,
  'interview.debrief': (r) => typeof r.analysis === 'string',
  'form.fill': (r) => Array.isArray(r.answers),
  'form.ask': (r) => typeof r.explain === 'string' || typeof r.answer === 'string'
};

function systemPromptFor(task, store) {
  const key = TASK_TO_PROMPT[task] || 'chat';
  const custom = store && store.settings && store.settings.prompts && store.settings.prompts[key];
  const base = (custom && String(custom).trim()) || DEFAULT_PROMPTS[key] || DEFAULT_PROMPTS.chat;
  return FORMATS[task] ? base + '\n\n' + FORMATS[task] : base;
}

// Дополняем результат ИИ фактами, которые модель не должна менять
function postProcess(task, result, input, store) {
  const cv = cvOf(store);
  if (task === 'cv.parse') {
    const parsed = CV.normalizeCv(result.cv);
    return { cv: parsed, notes: arr(result.notes), _source: 'ai' };
  }
  if (task === 'resume.tailor') {
    // An LLM is not a source of applicant facts. Only rank exact, applicant-owned facts.
    // Rewording and unsupported claims must be edited/approved by the user separately.
    const fallback = demo['resume.tailor'](input, store);
    const canon = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const takeVerified = (proposed, originals) => {
      const lookup = new Map(originals.filter(Boolean).map(x => [canon(x), x]));
      return uniq(arr(proposed).map(x => lookup.get(canon(x))).filter(Boolean));
    };
    const used = new Set();
    const exp = [];
    for (const e of arr(result.experience)) {
      if (!e || typeof e !== 'object') continue;
      const j = cv.experience.find((j, i) => !used.has(i) && canon(j.company) === canon(e.company) && canon(j.role) === canon(e.role) && canon(j.period) === canon(e.period));
      if (!j) continue;
      const i = cv.experience.indexOf(j); used.add(i);
      const source = fallback.experience[i];
      const evidence = source.bullets.concat(j.description || '', j.achievements.map(a => a.text));
      const bullets = takeVerified(e.bullets, evidence);
      exp.push({ company: j.company, role: j.role, period: j.period, bullets: bullets.length ? bullets : source.bullets });
    }
    fallback.experience.forEach((e, i) => { if (!used.has(i)) exp.push(e); });
    const all = CV.allSkills(cv);
    const skills = uniq(takeVerified(result.skills, all).concat(all));
    const keywords = uniq(takeVerified(result.keywords, all.concat(cv.keywords)).concat(cv.keywords));
    return Object.assign({}, fallback, {
      experience: exp, skills, keywords, functions: arr(result.functions).map(String),
      matched: takeVerified(result.matched, all.concat(cv.keywords)), gaps: fallback.gaps,
      _source: 'ai', _warning: 'Подобраны только подтверждённые формулировки из системного резюме. Новые факты и переписывание без подтверждения исключены; при необходимости отредактируйте в редакторе.'
    });
  }
  if (task === 'interview.questions') {
    return { questions: result.questions.filter((q) => q && q.q).map((q) => ({ id: CV.uid('q'), type: String(q.type || ''), q: String(q.q), checks: String(q.checks || '') })), _source: 'ai' };
  }
  if (task === 'interview.evaluate') {
    const items = result.items.map((x) => ({ id: x.id, score: Math.max(0, Math.min(10, Math.round(Number(x.score) || 0))), mistake: String(x.mistake || ''), improve: String(x.improve || ''), better: String(x.better || '') }));
    const percent = Math.round(items.reduce((n, x) => n + x.score, 0) / Math.max(1, items.length) * 10);
    return { items, overall: { percent, summary: String(result.overall && result.overall.summary || '') }, _source: 'ai' };
  }
  if (task === 'form.fill') {
    const fields = FF.sanitizeFields(input.fields);
    const lang = input.lang === 'ru' ? 'ru' : 'en';
    // Only deterministic, known facts may be entered automatically.
    // AI answers are never evidence for authorization, consent or other unknowns.
    const answers = FF.ruleFill(fields, FF.profileFor(cv, lang, store && store.conditions));
    const have = new Set(answers.map(a => a.i));
    const ask = fields.filter(f => !have.has(f.i) && !f.value && f.type !== 'file')
      .map(f => ({ i: f.i, question: 'Заполните вручную: ' + (f.label || f.group || f.name || 'поле без названия') }));
    return { answers, ask, _source: 'rule', _warning: 'Автоматически заполнены только подтверждённые поля. Остальные требуют вашей проверки.' };
  }
  if (task === 'form.ask') {
    const f = input.field || {};
    const answer = FF.isSensitive(f) ? '' : String(result.answer || '');
    return { explain: String(result.explain || ''), answer, need: FF.isSensitive(f) ? 'Нужен ваш личный подтверждённый ответ.' : String(result.need || ''), _source: 'ai' };
  }
  if (task === 'profession.assess') {
    const top = result.top.filter((t) => t && t.name).map((t) => {
      const cat = core.getProfession(t.id);
      return {
        id: cat ? cat.id : (t.id || ''), name: cat ? cat.name : String(t.name), grade: String(t.grade || ''), fit: Math.max(0, Math.min(100, Math.round(Number(t.fit) || 0))),
        salary: String(t.salary || (cat && cat.salary) || ''), why: arr(t.why).map(String), gaps: arr(t.gaps).map(String),
        byCompany: arr(t.byCompany).map((c) => ({ company: String(c.company || ''), grade: c.grade || null, next: c.next || null, gaps: arr(c.gaps).map(String) })),
        chosen: arr(input.professionIds).includes(cat ? cat.id : t.id)
      };
    });
    return { top, note: String(result.note || ''), _source: 'ai' };
  }
  return Object.assign({}, result, { _source: 'ai' });
}

// ---- Точка входа ----
async function runAI(payload, store) {
  const { task } = payload || {};
  const input = (payload && payload.input) || {};
  store = store || {};
  const settings = (store.settings && store.settings.ai) || {};
  const provider = settings.provider || 'demo';
  if (!demo[task]) throw new Error('неизвестная задача ' + task);
  if (task === 'form.fill') return postProcess(task, {}, input, store);
  if (task === 'form.ask' && FF.isSensitive(input.field || {})) return { explain: 'Это поле требует личного подтверждённого ответа.', answer: '', need: 'Заполните вручную.', _source: 'rule' };
  if (provider === 'demo') return withDemo(task, input, store);

  try {
    const system = systemPromptFor(task, store);
    if (task === 'chat.reply') {
      const msgs = normalizeChat(input.messages);
      if (!msgs.length) throw new Error('пустой диалог');
      msgs[0].content = 'Контекст пользователя (системное резюме): ' + JSON.stringify(summaryFor(store)) + '\n\n' + msgs[0].content;
      const text = await callProvider(settings, system, msgs);
      return { reply: text.trim(), _source: 'ai' };
    }
    const body = { task, input };
    if (task !== 'cv.parse') body.cv = summaryFor(store);
    if (task === 'form.fill' || task === 'form.ask') {
      body.conditions = store.conditions || {};
      body.input = Object.assign({}, input, { fields: FF.sanitizeFields(input.fields) });
      body.input.profile = FF.profileFor(cvOf(store), input.lang === 'ru' ? 'ru' : 'en', store.conditions);
    }
    if (task === 'profession.assess') body.input = Object.assign({}, input, { catalog: core.PROFESSIONS.map((p) => ({ id: p.id, name: p.name, category: p.category, skills: p.skills.map(core.skillLabel) })) });
    const text = await callProvider(settings, system, [{ role: 'user', content: JSON.stringify(body, null, 2) }]);
    const parsed = extractJson(text);
    if (VALIDATE[task] && !VALIDATE[task](parsed)) throw new Error('ИИ вернул ответ в неожиданном формате');
    return postProcess(task, parsed, input, store);
  } catch (e) {
    return withDemo(task, input, store, 'ИИ недоступен (' + String(e && e.message || e) + '). Показан результат демо-режима.');
  }
}

async function testAI(store) {
  const settings = (store.settings && store.settings.ai) || {};
  if (!settings.provider || settings.provider === 'demo') return { ok: true, demo: true };
  const started = Date.now();
  const text = await callProvider(settings, 'Ответь одним словом.', [{ role: 'user', content: 'Скажи «готово».' }]);
  return { ok: true, sample: String(text).slice(0, 60), ms: Date.now() - started, model: settings.model || DEFAULT_MODELS[settings.provider] };
}

module.exports = { runAI, testAI, DEFAULT_MODELS, demo };
