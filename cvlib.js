'use strict';
/* Системное резюме (СР): структура, проверка полноты, разбор текста резюме без ИИ, подбор вакансий.
   UMD: работает и в окне приложения, и в Node (тесты). */
(function (root) {
const core = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./professions') : root.JPCore;

const uid = (p) => (p || 'id') + '-' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const arr = (x) => (Array.isArray(x) ? x : []);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const str = (x) => (x == null ? '' : String(x));

// ---------- Структура СР ----------
function emptyCv() {
  return {
    personal: { fullName: '', headline: '', city: '', relocation: false, email: '', phone: '', telegram: '', linkedin: '', github: '', portfolio: '' },
    summary: '',
    experience: [],      // {id, company, role, period, location, description, achievements:[{id,text,star:{situation,task,action,result}|null}]}
    skills: { hard: [], tools: [], soft: [] },
    keywords: [],        // ключевые слова для ATS / ИИ-фильтров
    education: [],       // {id, place, degree, period}
    certifications: [],  // {id, name, org, date}
    languages: [],
    wishes: { roles: [], notes: '' },
    source: { file: '', importedAt: '', method: '' }
  };
}

function normalizeCv(cv) {
  const b = emptyCv();
  const c = isObj(cv) ? cv : {};
  const out = Object.assign(b, c);
  out.personal = Object.assign(emptyCv().personal, isObj(c.personal) ? c.personal : {});
  out.summary = str(c.summary);
  out.skills = { hard: arr(c.skills && c.skills.hard).map(str).filter(Boolean), tools: arr(c.skills && c.skills.tools).map(str).filter(Boolean), soft: arr(c.skills && c.skills.soft).map(str).filter(Boolean) };
  out.keywords = arr(c.keywords).map(str).filter(Boolean);
  out.languages = arr(c.languages).map(str).filter(Boolean);
  out.experience = arr(c.experience).filter(isObj).map((j) => ({
    id: j.id || uid('job'), company: str(j.company), role: str(j.role), period: str(j.period), location: str(j.location), description: str(j.description),
    achievements: arr(j.achievements).map((a) => (typeof a === 'string' ? { text: a } : a)).filter(isObj).map((a) => ({
      id: a.id || uid('ach'), text: str(a.text),
      star: isObj(a.star) ? { situation: str(a.star.situation), task: str(a.star.task), action: str(a.star.action), result: str(a.star.result) } : null
    })).filter((a) => a.text || a.star)
  }));
  out.education = arr(c.education).filter(isObj).map((e) => ({ id: e.id || uid('ed'), place: str(e.place), degree: str(e.degree), period: str(e.period) }));
  out.certifications = arr(c.certifications).filter(isObj).map((e) => ({ id: e.id || uid('cert'), name: str(e.name), org: str(e.org), date: str(e.date) }));
  out.wishes = { roles: arr(c.wishes && c.wishes.roles).map(str).filter(Boolean), notes: str(c.wishes && c.wishes.notes) };
  out.source = Object.assign({ file: '', importedAt: '', method: '' }, isObj(c.source) ? c.source : {});
  return out;
}

const allSkills = (cv) => [].concat(cv.skills.hard, cv.skills.tools, cv.skills.soft);

function cvIsEmpty(cv) {
  return !cv.personal.fullName && !cv.summary && !cv.experience.length && !allSkills(cv).length && !cv.education.length;
}

// Проверка полноты: что нужно заполнить, чтобы резюме и подбор работали хорошо
function completeness(cv) {
  const jobs = cv.experience;
  const ach = jobs.reduce((n, j) => n + j.achievements.length, 0);
  const withNums = jobs.reduce((n, j) => n + j.achievements.filter((a) => /\d/.test(a.text + ' ' + (a.star ? a.star.result : ''))).length, 0);
  const checks = [
    { key: 'name', label: 'Имя и контакты', ok: !!(cv.personal.fullName && (cv.personal.email || cv.personal.phone || cv.personal.telegram)), w: 10 },
    { key: 'headline', label: 'Желаемая должность', ok: !!(cv.personal.headline || cv.wishes.roles.length), w: 10 },
    { key: 'summary', label: 'Summary — кто вы', ok: cv.summary.trim().length >= 60, w: 15 },
    { key: 'jobs', label: 'Места работы с периодами', ok: jobs.length > 0 && jobs.every((j) => j.company && j.period), w: 15 },
    { key: 'ach', label: 'Достижения по местам работы', ok: ach >= Math.max(2, jobs.length), w: 15 },
    { key: 'nums', label: 'Достижения с цифрами и результатом', ok: withNums >= 2, w: 15 },
    { key: 'skills', label: 'Ключевые навыки (от 5)', ok: allSkills(cv).length >= 5, w: 10 },
    { key: 'kw', label: 'Ключевые слова для ATS', ok: cv.keywords.length >= 5, w: 5 },
    { key: 'edu', label: 'Образование', ok: cv.education.length > 0, w: 5 }
  ];
  const total = checks.reduce((n, c) => n + c.w, 0);
  const done = checks.filter((c) => c.ok).reduce((n, c) => n + c.w, 0);
  return { percent: Math.round(done / total * 100), checks };
}

// ---------- Стаж ----------
const yearsTotal = (cv) => core.yearsFromJobs(cv.experience);

const STOP = new Set(['и', 'в', 'на', 'по', 'для', 'с', 'the', 'and', 'of', 'to', 'a']);
function words(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9+#]+/).filter((w) => w.length > 2 && !STOP.has(w)); }

// Стаж именно по профессии: считаем только места работы, где в должности, описании или достижениях встречаются слова профессии
function professionTerms(prof) {
  const t = new Set(words(prof.name).filter((w) => !['разработчик', 'инженер', 'специалист', 'менеджер'].includes(w) || prof.name.split(' ').length === 1));
  const first = words(prof.name)[0];
  if (first) t.add(first);
  (prof.skills || []).slice(0, 4).forEach((s) => String(s).split(' | ').forEach((x) => words(x).forEach((w) => t.add(w))));
  return t;
}
function yearsForProfession(cv, prof) {
  const terms = professionTerms(prof);
  const rel = cv.experience.filter((j) => {
    const text = words(j.role + ' ' + j.description + ' ' + j.achievements.map((a) => a.text).join(' '));
    return text.some((w) => terms.has(w));
  });
  return core.yearsFromJobs(rel);
}

// ---------- Разбор текста резюме без ИИ ----------
const SECTION_RE = [
  ['summary', /^(о себе|обо мне|summary|profile|профиль|кратко о себе|цель)(?![а-яёa-z])/],
  ['experience', /^(опыт работы|опыт|work experience|experience|места работы|профессиональный опыт|карьера)(?![а-яёa-z])/],
  ['education', /^(образование|education)(?![а-яёa-z])/],
  ['skills', /^(ключевые навыки|навыки|skills|hard skills|soft skills|технологии|стек|профессиональные навыки|компетенции)(?![а-яёa-z])/],
  ['certs', /^(сертификаты|курсы|certificates|courses|повышение квалификации|дополнительное образование)(?![а-яёa-z])/],
  ['languages', /^(языки|languages|знание языков)(?![а-яёa-z])/]
];
const MONTH = '(?:янв(?:ар[ья])?|фев(?:рал[ья])?|мар(?:т[а]?)?|апр(?:ел[ья])?|ма[йя]|июн[ья]?|июл[ья]?|авг(?:уст[а]?)?|сен(?:тябр[ья])?|окт(?:ябр[ья])?|ноя(?:бр[ья])?|дек(?:абр[ья])?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[а-я.]*';
const DATE = `(?:(?:0?[1-9]|1[0-2])[./]\\s?)?(?:19|20)\\d{2}|${MONTH}\\s*(?:19|20)\\d{2}`;
const END = `(?:${DATE}|(?:по\\s*)?наст[а-я.]*(?:\\s*время)?|н\\.?\\s?в\\.?|сейчас|present|now|current)`;
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:[-–—]|по|до|to)\\s*(${END})`, 'i');
const BULLET_RE = /^\s*(?:[-–—•*·▪●◦]|\d+[.)])\s+/;
const SOFT_HINT = /коммуник|переговор|лидер|команд|тайм|самоорган|стрессо|обучаем|адаптив|критическ|эмпат|наставнич|менторств|клиентоориент|ответственн|проактив|презентац|управлени[ея] (?:людьми|командой|стейкхолдер)/i;

function cleanLine(s) { return s.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim(); }

function parseResumeText(text) {
  const notes = [];
  const cv = emptyCv();
  const lines = String(text || '').split(/\r?\n/).map(cleanLine);
  const joined = lines.join('\n');

  // контакты
  const email = joined.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  if (email) cv.personal.email = email[0];
  const phone = joined.match(/(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/);
  if (phone) cv.personal.phone = phone[0].trim();
  const tg = joined.match(/(?:t\.me\/|telegram[:\s]+@?|tg[:\s]+@?|(?:^|\s)@)([A-Za-z0-9_]{4,32})/i);
  if (tg) cv.personal.telegram = '@' + tg[1];
  const li = joined.match(/(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[^\s,;)]+/i);
  if (li) cv.personal.linkedin = li[0];
  const gh = joined.match(/(?:https?:\/\/)?github\.com\/[^\s,;)]+/i);
  if (gh) cv.personal.github = gh[0];

  // разделы
  let cur = 'head';
  const sec = { head: [], summary: [], experience: [], education: [], skills: [], certs: [], languages: [] };
  lines.forEach((ln) => {
    if (!ln) { if (sec[cur]) sec[cur].push(''); return; }
    const norm = ln.toLowerCase().replace(/[:：]\s*$/, '').trim();
    if (norm.length < 40) {
      const hit = SECTION_RE.find(([, re]) => re.test(norm));
      if (hit && (norm.length <= 30 || /:$/.test(ln))) { cur = hit[0]; return; }
    }
    sec[cur].push(ln);
  });

  // имя и должность — из шапки
  const head = sec.head.filter(Boolean);
  const nameLine = head.find((l) => /^[А-ЯЁA-Z][а-яёa-z-]+(\s+[А-ЯЁA-Z][а-яёa-z-]+){1,3}$/.test(l) && l.length < 50);
  if (nameLine) cv.personal.fullName = nameLine;
  const headline = head.find((l) => l !== nameLine && l.length < 80 && !/@|\+?\d{3}|http|linkedin|github/i.test(l) && !RANGE_RE.test(l));
  if (headline) cv.personal.headline = headline;
  const city = joined.match(/(?:город|г\.|проживаю|локация)[:\s]+([А-ЯЁA-Z][а-яёa-z -]{2,30})/i);
  if (city) cv.personal.city = city[1].trim();
  if (/готов[а]? к переезд|релокаци/i.test(joined)) cv.personal.relocation = true;

  cv.summary = sec.summary.filter(Boolean).join(' ').slice(0, 900);

  // опыт: новое место начинается со строки с диапазоном дат
  let job = null; let prev = null;
  const push = () => { if (job && (job.company || job.role || job.period)) cv.experience.push(job); job = null; };
  const expLines = sec.experience.length ? sec.experience : [];
  expLines.forEach((ln, i) => {
    if (!ln) return;
    const m = ln.match(RANGE_RE);
    const isBullet = BULLET_RE.test(ln);
    if (m && !isBullet) {
      push();
      job = { id: uid('job'), company: '', role: '', period: m[0].replace(/\s+/g, ' ').trim(), location: '', description: '', achievements: [] };
      const rest = ln.replace(m[0], ' ').replace(/[|·,;()]+/g, ' | ').split(/\s+[|–—-]\s+|\s\|\s/).map((x) => x.trim()).filter((x) => x.length > 1);
      let parts = rest;
      if (!parts.length && prev) parts = prev.split(/\s+[|–—-]\s+|\s\|\s|,\s/).map((x) => x.trim()).filter(Boolean);
      if (parts[0]) job.company = parts[0];
      if (parts[1]) job.role = parts[1];
      prev = null;
      return;
    }
    // короткая строка прямо перед строкой с датами — заголовок следующего места работы
    const nxt = expLines.slice(i + 1).find((x) => x);
    if (!isBullet && nxt && !BULLET_RE.test(nxt) && RANGE_RE.test(nxt) && ln.length < 90) { prev = ln; return; }
    if (!job) { prev = ln; return; }
    if (isBullet) { job.achievements.push({ id: uid('ach'), text: ln.replace(BULLET_RE, '').trim(), star: null }); return; }
    if (!job.role && ln.length < 80 && !job.achievements.length) { job.role = ln; return; }
    if (!job.company && ln.length < 80 && !job.achievements.length) { job.company = ln; return; }
    // обычный текст: если рядом нет маркеров — это описание или достижение
    if (ln.length > 25) job.description += (job.description ? ' ' : '') + ln;
  });
  push();
  cv.experience.forEach((j) => {
    // длинное описание без маркеров режем на предложения-достижения, если пунктов нет
    if (!j.achievements.length && j.description) {
      const sents = j.description.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 20);
      if (sents.length > 1) { j.achievements = sents.slice(0, 6).map((t) => ({ id: uid('ach'), text: t, star: null })); j.description = ''; }
    }
  });
  if (!cv.experience.length && sec.experience.some(Boolean)) notes.push('Не удалось автоматически разделить опыт по местам работы — добавьте места вручную.');

  // навыки
  const skillItems = sec.skills.filter(Boolean).join(', ').split(/[,;•·|\n]+|\s[–—-]\s/).map((s) => s.replace(BULLET_RE, '').replace(/^[^:]{3,25}:\s*/, '').trim()).filter((s) => s && s.length < 40);
  const seen = new Set();
  skillItems.forEach((s) => {
    const k = s.toLowerCase(); if (seen.has(k)) return; seen.add(k);
    (SOFT_HINT.test(s) ? cv.skills.soft : cv.skills.hard).push(s);
  });

  // образование
  sec.education.filter(Boolean).forEach((ln) => {
    const m = ln.match(/((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}|наст[а-я. ]*))?/);
    const clean = ln.replace(/((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}|наст[а-я. ]*))?/, '').replace(/^[\s,;.\-–—|:]+|[\s,;.\-–—|:]+$/g, '').trim();
    if (clean.length < 3) { if (m && cv.education.length && !cv.education[cv.education.length - 1].period) cv.education[cv.education.length - 1].period = m[0]; return; }
    const parts = clean.split(/\s*[,|–—]\s*/).filter(Boolean);
    cv.education.push({ id: uid('ed'), place: parts[0], degree: parts.slice(1).join(', '), period: m ? m[0] : '' });
  });
  sec.certs.filter(Boolean).forEach((ln) => {
    const t = ln.replace(BULLET_RE, '').trim(); if (t.length < 3) return;
    const y = t.match(/(?:19|20)\d{2}/);
    const parts = t.replace(/(?:19|20)\d{2}/, '').split(/\s*[,|–—]\s*/).map((x) => x.trim()).filter(Boolean);
    cv.certifications.push({ id: uid('cert'), name: parts[0] || t, org: parts[1] || '', date: y ? y[0] : '' });
  });
  cv.languages = sec.languages.filter(Boolean).join(', ').split(/[,;\n•]+/).map((x) => x.replace(BULLET_RE, '').trim()).filter(Boolean);

  if (!cv.personal.fullName) notes.push('Имя не определено — впишите вручную.');
  if (!cv.summary) notes.push('Раздел «О себе» не найден — его можно сгенерировать.');
  if (!cv.skills.hard.length && !cv.skills.soft.length) notes.push('Раздел навыков не найден.');
  return { cv, notes };
}

// ---------- Вакансии: условия, формат, совпадение с СР ----------
const FORMAT_RE = { remote: /удал[её]нн|удал[её]нк|remote|из дома|дистанцион|work from home|wfh/i, hybrid: /гибрид|hybrid/i, office: /(?<![а-яёa-z])офис|on-?site|в офисе|office/i };
function detectFormat(text) {
  const t = String(text || '');
  if (FORMAT_RE.hybrid.test(t)) return 'hybrid';
  if (FORMAT_RE.remote.test(t)) return 'remote';
  if (FORMAT_RE.office.test(t)) return 'office';
  return null;
}

// Слова, по которым ищем: названия должностей из выбранных направлений и пожеланий
function searchQueries(cv, professionIds) {
  const q = [];
  (professionIds || []).forEach((id) => { const p = core.getProfession(id); if (p) q.push(p.name.replace(/\s*\(.*\)/, '').replace(/[-/]/g, ' ').trim()); });
  cv.wishes.roles.forEach((r) => q.push(r));
  if (!q.length && cv.personal.headline) q.push(cv.personal.headline);
  const seen = new Set();
  return q.filter((x) => { const k = x.toLowerCase(); if (!x || seen.has(k)) return false; seen.add(k); return true; });
}

const RU_EN = { 'продакт': 'product', 'проджект': 'project', 'менеджер': 'manager', 'аналитик': 'analyst', 'тестировщик': 'qa', 'разработчик': 'developer', 'дизайнер': 'designer' };
function termSet(s) {
  const out = new Set();
  words(s).forEach((w) => { out.add(w); if (RU_EN[w]) out.add(RU_EN[w]); });
  return out;
}

// Only remove known marketing identifiers; keep identity and query parameters intact.
function vacancyUrl(u) {
  try {
    const x = new URL(u);
    if (!['https:', 'http:'].includes(x.protocol)) return '';
    for (const k of Array.from(x.searchParams.keys())) {
      if (/^utm_/i.test(k) || /^(fbclid|gclid|msclkid)$/i.test(k)) x.searchParams.delete(k);
    }
    x.searchParams.sort();
    x.hash = '';
    return x.href;
  } catch (_) { return ''; }
}
function vacancyIdentity(v) {
  // Exact own advert URL, or explicit job-specific provider URLs across aggregates.
  const keys = new Set([vacancyUrl(v.url)].filter(Boolean));
  [v.url, v.applyUrl].forEach(raw => {
    const u = vacancyUrl(raw);
    if (!u) return;
    const x = new URL(u);
    if (/^(?:jobs\.ashbyhq\.com|jobs\.lever\.co|(?:job-)?boards\.greenhouse\.io)$/.test(x.hostname) &&
      /[0-9a-f]{8}-[0-9a-f-]{20,}|\/jobs\/\d+|\/\d{5,}$/.test(x.pathname)) keys.add(u);
    if (/^(?:[a-z0-9-]+\.)?hh\.ru$/.test(x.hostname) && /^\/vacancy\/\d+/.test(x.pathname)) keys.add('hh:' + x.pathname.match(/\d+/)[0]);
  });
  return [...keys];
}
function currency(s) {
  const t = String(s || '').toUpperCase();
  if (/(?:\b(?:RUB|RUR)\b|₽|РУБ)/.test(t)) return 'RUB';
  if (/(?:\bUSD\b|US\$|ДОЛЛАР США)/.test(t)) return 'USD';
  if (/^[\s\d.,-]*\$[\s\d.,-]*$/.test(t)) return ''; // dollar symbol alone is ambiguous
  if (/(?:\bEUR\b|€|ЕВРО)/.test(t)) return 'EUR';
  return '';
}
function salaryPeriod(v) {
  const t = String(v.salaryPeriod || v.salaryText || '').toLowerCase();
  if (/month|месяц|мес\.?|^monthly$/.test(t)) return 'month';
  if (/year|annual|год/.test(t)) return 'year';
  if (/hour|час/.test(t)) return 'hour';
  return '';
}
function eligibilityReviewKey(v, cv, c={}) {
  return hashStr(JSON.stringify([v.title,v.company,v.url,v.applyUrl,v.snippet,v.requirements,v.salaryFrom,v.salaryTo,v.salaryCurrency,v.salaryPeriod,cv.languages,cv.experience,c]));
}
function canAutoApply(v, cv, ids, c) {
  const m = matchVacancy(v, cv, ids, c);
  return !m.filtered && (m.eligibility.status === 'eligible' || (m.eligibility.status === 'unknown' && v.eligibilityReviewed === eligibilityReviewKey(v, cv, c)));
}
function eligibility(v, cv, c = {}) {
  const unknown = [], blocked = [];
  // Explicit requirements are distinct from profile-match score. Prose is not assumed to prove eligibility.
  const txt = String(v.snippet || '');
  const req = Array.isArray(v.requirements) ? v.requirements.slice() : [];
  if (/work authorization|authorized to work|authorised to work|right to work|work permit|visa sponsorship|разрешение на работу|гражданство/i.test(txt)) req.push({ type:'workAuthorization', label:'право на работу / виза' });
  if (/time\s*zone|(?:\+|±)\s*\d+\s*h(?:ours?)?\s*(?:of\s*)?(?:CET|UTC|GMT)|часов[оы][йе] пояс/i.test(txt)) req.push({ type:'timezone', label:'часовой пояс' });
  const lang = txt.match(/(?:english|английск[а-я]*)(?:\s*(?:level|уровень))?[:\s-]*(A[12]|B[12]|C[12]|advanced|fluent|upper.intermediate)/i)
    || txt.match(/(advanced|fluent|upper.intermediate)\s+(?:english|английский)/i);
  if (lang) req.push({type:'language',name:'English',level:lang[1],label:'английский ' + lang[1]});
  const exp = txt.match(/(?:at least\s+|minimum(?: of)?\s+)?(\d+)\s*(?:\+|[-–]\d+)?\s*(?:years?|лет|года)\s*(?:of\s+)?(?:[A-Za-zА-Яа-яЁё-]+\s+){0,4}(?:experience|опыта)/i);
  if (exp) req.push({type:'experience',years:Number(exp[1]),label:exp[0]});
  const level = x => ({a1:1,a2:2,b1:3,b2:4,c1:5,c2:6,advanced:5,fluent:5,'upper-intermediate':4,'upper intermediate':4})[String(x||'').toLowerCase()] || null;
  for (const r of req) {
    if (!r || typeof r !== 'object') continue;
    const label = r.label || r.type;
    if (r.type === 'language') {
      const expected = level(r.level);
      const line = arr(cv.languages).find(x => r.name === 'English' ? /english|английск/i.test(x) : !!r.name && String(x).toLowerCase().includes(String(r.name).toLowerCase()));
      const actual = line && (line.match(/\b(A[12]|B[12]|C[12]|advanced|fluent|upper.intermediate)\b/i)||[])[1];
      if (expected && level(actual) && level(actual) < expected) blocked.push(label);
      else if (!expected || !level(actual)) unknown.push(label);
    } else if (r.type === 'experience' && r.scope === 'total' && Number.isFinite(r.years) && cv.experience.length && yearsTotal(cv) < r.years) blocked.push(label);
    else unknown.push(label);
  }
  if (c.salaryMin && (v.salaryFrom || v.salaryTo)) {
    const cur = currency(v.salaryCurrency || v.salaryText);
    if (!cur || cur !== (currency(c.salaryCurrency) || 'RUB') || salaryPeriod(v) !== 'month') unknown.push('зарплата: валюта или период не сопоставимы');
  }
  // Most feeds omit hard requirements; an absence is not an employer confirmation.
  if (!req.length || v.requirementsComplete !== true) unknown.push('обязательные требования работодателя не подтверждены');
  return { status: blocked.length ? 'blocked' : unknown.length ? 'unknown' : 'eligible', blocked: [...new Set(blocked)], unknown: [...new Set(unknown)] };
}

function matchVacancy(v, cv, professionIds, conditions) {
  const text = (v.title + ' ' + (v.snippet || '') + ' ' + (v.skills || []).join(' ')).toLowerCase().replace(/ё/g, 'е');
  const tWords = new Set(words(text));
  const reasons = []; const missing = [];

  // 1. навыки и ключевые слова СР, встретившиеся в вакансии
  const skills = Array.from(new Set(allSkills(cv).concat(cv.keywords)));
  const hit = [];
  skills.forEach((s) => {
    const k = String(s).toLowerCase().replace(/ё/g, 'е').trim();
    if (k.length < 2) return;
    const found = k.length <= 3 ? new RegExp('(^|[^a-zа-я0-9])' + k.replace(/[+#.]/g, '\\$&') + '([^a-zа-я0-9]|$)', 'i').test(text) : text.includes(k) || words(k).every((w) => tWords.has(w) || text.includes(w.slice(0, Math.max(4, w.length - 2))));
    if (found) hit.push(s);
  });
  // 2. совпадение должности вакансии с целевыми ролями
  const roleTerms = new Set();
  searchQueries(cv, professionIds).forEach((q) => termSet(q).forEach((w) => roleTerms.add(w)));
  const titleWords = termSet(v.title);
  const roleHits = Array.from(roleTerms).filter((w) => titleWords.has(w));
  const roleScore = roleTerms.size ? Math.min(1, roleHits.length / Math.min(roleTerms.size, 2)) : 0;
  const skillScore = skills.length ? Math.min(1, hit.length / Math.min(8, Math.max(3, skills.length * 0.5))) : 0;
  let score = Math.round((roleScore * 55 + skillScore * 45));
  if (roleHits.length) reasons.push('Должность совпадает с вашим направлением');
  else reasons.push('В названии вакансии нет вашего направления');
  if (hit.length) reasons.push('Совпали навыки и слова из СР: ' + hit.slice(0, 6).join(', '));
  else reasons.push('Навыки из СР в тексте вакансии не найдены');
  if (v.snippet && v.snippet.length < 80) reasons.push('Описание вакансии короткое — оценка приблизительная');

  // 3. условия
  const c = conditions || {};
  const eligibilityResult = eligibility(v, cv, c);
  const filtered = filterReason(v, c) || (eligibilityResult.blocked.length ? 'обязательные требования: ' + eligibilityResult.blocked.join(', ') : null);
  if (eligibilityResult.unknown.length) reasons.push('Требуется проверка: ' + eligibilityResult.unknown.join(', '));
  score = Math.max(0, Math.min(100, score));
  return { score, hit, reasons, filtered, eligibility: eligibilityResult };
}

// Условия вакансий (удалёнка, город, релокация, зарплата). Возвращает причину отказа или null.
function filterReason(v, c) {
  c = c || {};
  const fmts = arr(c.formats);
  if (fmts.length && v.format && !fmts.includes(v.format)) return 'формат «' + ({ remote: 'удалённо', hybrid: 'гибрид', office: 'офис' }[v.format]) + '» не подходит';
  const cities = arr(c.cities).map((x) => x.toLowerCase());
  if (cities.length && v.format !== 'remote' && v.city && !cities.some((x) => v.city.toLowerCase().includes(x) || x.includes(v.city.toLowerCase())) && !c.relocation) return 'город «' + v.city + '» не в вашем списке';
  if (c.salaryMin && v.salaryTo && currency(v.salaryCurrency || v.salaryText) === (currency(c.salaryCurrency) || 'RUB') && salaryPeriod(v) === 'month' && Number(v.salaryTo) < Number(c.salaryMin)) return 'зарплата ниже ожиданий';
  if (c.salaryMin && !v.salaryFrom && !v.salaryTo && c.skipNoSalary) return 'зарплата не указана';
  return null;
}

// Рекомендации по количеству откликов в день
function dailyAdvice(n) {
  if (n <= 0) return { level: 'bad', text: 'Укажите хотя бы 1 отклик в день.' };
  if (n < 3) return { level: 'warn', text: 'Маловато: при откликах 1–2 в день поиск может затянуться. Для старта обычно хватает 5–10.' };
  if (n <= 10) return { level: 'ok', text: 'Хороший темп: время хватает на подгонку резюме и письма под каждую вакансию.' };
  if (n <= 20) return { level: 'warn', text: 'Много: до каждой вакансии вы не успеете адаптировать резюме, отклик станет шаблонным. Оптимально 5–10 в день.' };
  return { level: 'bad', text: 'Слишком много. Массовые отклики не работают: качество падает, а со стороны это выглядит как отчаяние. Рекомендуем 5–10 в день, итоговое решение за вами.' };
}

function hashStr(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

const api = { uid, emptyCv, normalizeCv, cvIsEmpty, allSkills, completeness, yearsTotal, yearsForProfession, parseResumeText, detectFormat, searchQueries, matchVacancy, filterReason, dailyAdvice, hashStr, words, vacancyUrl, vacancyIdentity, currency, salaryPeriod, eligibility, eligibilityReviewKey, canAutoApply };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.JPCV = api;
})(typeof window !== 'undefined' ? window : globalThis);
