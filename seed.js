'use strict';

const { PROFESSIONS } = require('./professions');
const CV = require('./cvlib');
const CH = require('./channels');

const VERSION = 4;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);

// ---- Площадки: «api» — читаем автоматически, «link» — только открываем поиск в браузере ----
function defaultAutoapply() {
  return { mode: 'assist', acknowledged: false, dailyLimit: 10, sessionLimit: 10, minDelaySec: 45, maxDelaySec: 150, longPauseFrom: 4, longPauseTo: 7, longPauseMinSec: 240, longPauseMaxSec: 600, activeFrom: 9, activeTo: 21, maxFails: 3, log: [] };
}

function defaultSites() {
  const base = [
    { id: 'hh', name: 'hh.ru', enabled: true, mode: 'browser', url: 'https://hh.ru/search/vacancy?text={q}' },
    { id: 'habr', name: 'Хабр Карьера', enabled: true, mode: 'api', url: 'https://career.habr.com/vacancies?q={q}&type=all' },
    { id: 'trudvsem', name: 'Работа России', enabled: true, mode: 'api', url: 'https://trudvsem.ru/vacancy/search?titleKeywords={q}' },
    { id: 'jooble', name: 'Jooble', enabled: false, mode: 'api', url: 'https://ru.jooble.org/SearchResult?ukw={q}' },
    { id: 'superjob', name: 'SuperJob', enabled: false, mode: 'link', url: 'https://www.superjob.ru/vacancy/search/?keywords={q}' },
    { id: 'rabota', name: 'Работа.ру', enabled: false, mode: 'link', url: 'https://www.rabota.ru/vacancy/?query={q}' },
    { id: 'zarplata', name: 'Zarplata.ru', enabled: false, mode: 'link', url: 'https://www.zarplata.ru/vacancy?text={q}' },
    { id: 'linkedin', name: 'LinkedIn', enabled: false, mode: 'link', url: 'https://www.linkedin.com/jobs/search/?keywords={q}' },
    { id: 'geekjob', name: 'GeekJob', enabled: false, mode: 'link', url: 'https://geekjob.ru/vacancies?qs={q}' },
    { id: 'avito', name: 'Авито Работа', enabled: false, mode: 'link', url: 'https://www.avito.ru/all/vakansii?q={q}' },
    { id: 'indeed', name: 'Indeed', enabled: false, mode: 'link', url: 'https://ru.indeed.com/jobs?q={q}' }
  ];
  const intl = { linkedin: 'INT', indeed: 'INT' };
  base.forEach((x) => { x.region = intl[x.id] || 'RU'; });
  return base.concat(CH.SITES.map(([id, name, region, url, on]) => ({ id, name, enabled: !!on, mode: 'link', url, region })));
}

// Публичные Telegram-каналы с вакансиями (подборка vc.ru). Доступность каждого проверяется кнопкой «Проверить».
function defaultChannels() {
  return CH.CHANNELS.map(([name, group, region, on]) => ({ name, group, region, enabled: !!on, status: null }));
}

function defaultSettings() {
  return {
    ai: { provider: 'demo', apiKey: '', baseUrl: '', model: '', localEndpoint: 'http://localhost:11434' },
    prompts: {},
    sources: { sites: defaultSites(), channels: defaultChannels(), joobleKey: '' },
    appearance: { theme: 'light', lang: 'ru' },
    privacy: { agreed: true },
    autoapply: defaultAutoapply(),
    update: { token: '', auto: true }
  };
}

function buildEmpty() {
  return {
    version: VERSION,
    demo: false,
    user: { name: '', initials: '?' },
    cv: CV.emptyCv(),
    profile: { professionIds: [], assessment: null },
    conditions: { formats: [], cities: [], relocation: false, salaryMin: null, skipNoSalary: false },
    search: { perDay: 5, lastRunAt: null, batch: [], status: {} },
    resumes: [],
    vacancies: [],
    interviews: [],
    settings: defaultSettings()
  };
}

// ---- Демо-данные: «Мария», переход из маркетинга в проектное управление ----
function buildSeed() {
  const now = Date.now();
  const iso = (d) => new Date(now - d * 86400000).toISOString();
  const base = buildEmpty();
  const cv = CV.normalizeCv({
    personal: { fullName: 'Мария Демидова', headline: 'Project Manager (IT)', city: 'Москва', relocation: false, email: 'maria@example.com', phone: '+7 900 000-00-00', telegram: '@maria_demo' },
    summary: 'Проектный менеджер с 6-летним опытом в digital: веду запуски продуктов и маркетинговых платформ с бюджетом до 12 млн ₽, команда до 9 человек. Выстроила процессы в Jira и Confluence, сократила срок вывода релиза с 6 до 3 недель.',
    experience: [
      { company: 'Digital-агентство «Пиксель»', role: 'Руководитель проектов', period: '2021 — наст. время', location: 'Москва', description: '',
        achievements: [
          { text: 'Запустила 14 digital-проектов для e-commerce с общим бюджетом 38 млн ₽, ни одного срыва дедлайна', star: { situation: 'Агентство брало до 4 проектов одновременно, сроки регулярно срывались.', task: 'Выстроить управляемую разработку и коммуникацию с клиентами.', action: 'Внедрила Scrum-спринты по 2 недели, бэклог в Jira, еженедельные демо клиенту.', result: 'Срыв дедлайнов упал с 40% до 0% на 14 проектах, NPS клиентов вырос с 6 до 9.' } },
          { text: 'Сократила цикл вывода релиза с 6 до 3 недель за счёт автоматизации согласований в Jira', star: null },
          { text: 'Руководила командой из 9 человек: дизайнеры, разработчики, QA', star: null }
        ] },
      { company: 'Ритейл-группа «Вектор»', role: 'Менеджер по маркетингу', period: '2018 — 2021', location: 'Москва', description: '',
        achievements: [
          { text: 'Увеличила онлайн-выручку на 35% за год через запуск программы лояльности', star: null },
          { text: 'Координировала работу 6 подрядчиков и бюджет 15 млн ₽ в год', star: null }
        ] }
    ],
    skills: { hard: ['Управление проектами', 'Scrum', 'Kanban', 'Управление рисками', 'Управление стейкхолдерами', 'Бюджетирование'], tools: ['Jira', 'Confluence', 'Notion', 'Miro', 'SQL (базовый)'], soft: ['Коммуникация', 'Ведение переговоров', 'Лидерство'] },
    keywords: ['Project Manager', 'руководитель проектов', 'Agile', 'Scrum', 'Jira', 'Confluence', 'управление проектами', 'стейкхолдеры', 'IT-проекты'],
    education: [{ place: 'РЭУ им. Плеханова', degree: 'Менеджмент', period: '2013 — 2018' }],
    certifications: [{ name: 'Professional Scrum Master I', org: 'Scrum.org', date: '2022' }],
    languages: ['Русский — родной', 'Английский — B2'],
    wishes: { roles: ['Project Manager', 'Product Manager'], notes: '' }
  });
  const v = (n, title, company, source, extra) => Object.assign({
    id: 'dv-' + n, title, company, url: 'https://example.com/vacancy/' + n, applyUrl: '', source, postedAt: iso(extra.age || 1), fetchedAt: iso(extra.age || 1),
    snippet: extra.snippet || '', salaryText: extra.salary || '', salaryFrom: null, salaryTo: null, format: extra.format || null, city: extra.city || '', skills: extra.skills || [],
    score: extra.score || 60, hit: extra.hit || [], status: extra.status || null, statusAt: extra.status ? iso(extra.sAge || 1) : null,
    history: extra.status ? [{ status: extra.status, at: iso(extra.sAge || 1) }] : [], interviewDate: extra.interviewDate || null, debrief: null, resumeId: null, letter: '', manual: false
  }, {});
  const vacancies = [
    v(1, 'Project Manager в fintech-продукт', 'Т-Банк', 'hh.ru', { snippet: 'Ведение проектов, Jira, Scrum, управление рисками, стейкхолдеры, бюджет. Английский B2.', format: 'hybrid', city: 'Москва', salary: 'от 250 000 ₽', score: 82, hit: ['Jira', 'Scrum', 'Управление рисками'], status: 'interview', sAge: 1, age: 4, interviewDate: new Date(now + 2 * 86400000).toISOString().slice(0, 10) }),
    v(2, 'Руководитель IT-проектов', 'Ромашка', 'Хабр Карьера', { snippet: 'Agile, Jira, Confluence, управление командой разработки.', format: 'remote', city: 'Москва', salary: '200 000 – 280 000 ₽', score: 78, hit: ['Jira', 'Confluence', 'Agile'], status: 'sent', sAge: 3, age: 5 }),
    v(3, 'Project Manager', 'Telegram @projects_jobs', 'Telegram @projects_jobs', { snippet: 'Удалёнка. Запуск продуктов, ведение стейкхолдеров, Scrum. Зарплата 220–300к.', format: 'remote', score: 70, hit: ['Scrum'], status: 'sent', sAge: 5, age: 6 }),
    v(4, 'Менеджер проектов (e-commerce)', 'Маркетплейс', 'hh.ru', { snippet: 'Бюджеты, подрядчики, запуск фич, SQL.', format: 'office', city: 'Санкт-Петербург', score: 55, hit: ['Бюджетирование'], status: 'rejected', sAge: 2, age: 9 }),
    v(5, 'Product Manager (junior)', 'Стартап Альфа', 'Telegram @product_jobs', { snippet: 'Метрики, CustDev, бэклог, Jira. Готовы взять без опыта в продукте.', format: 'remote', score: 64, hit: ['Jira'], status: 'skipped', sAge: 1, age: 2 }),
    v(6, 'Scrum-мастер / проджект', 'Логос', 'Хабр Карьера', { snippet: 'Scrum, Kanban, Jira, фасилитация.', format: 'hybrid', city: 'Москва', score: 74, hit: ['Scrum', 'Kanban', 'Jira'], age: 1 })
  ];
  base.demo = true;
  base.user = { name: 'Мария', initials: 'М' };
  base.cv = cv;
  base.profile = { professionIds: ['projectmanager'], assessment: null };
  base.conditions = { formats: ['remote', 'hybrid'], cities: ['Москва'], relocation: false, salaryMin: 200000, skipNoSalary: false };
  base.vacancies = vacancies;
  base.search.batch = ['dv-6'];
  return base;
}

// ---- Миграция со старой версии (данные до версии 4) ----
function migrateOld(d) {
  const base = buildEmpty();
  if (d.settings && isObj(d.settings.ai)) base.settings.ai = Object.assign(base.settings.ai, d.settings.ai);
  if (d.settings && isObj(d.settings.appearance)) base.settings.appearance = Object.assign(base.settings.appearance, d.settings.appearance);
  if (d.demo) return base; // демо-данные старой версии не переносим
  base.user = isObj(d.user) ? d.user : base.user;
  const ex = isObj(d.experience) ? d.experience : {};
  const star = (a) => (isObj(a.star) ? { situation: a.star.situation || a.star.s || '', task: a.star.task || a.star.t || '', action: a.star.action || a.star.a || '', result: a.star.result || a.star.r || '' } : null);
  base.cv = CV.normalizeCv({
    personal: { fullName: base.user.name || '', headline: arr(d.settings && d.settings.goals && d.settings.goals.roles)[0] || '' },
    experience: arr(ex.jobs).map((j) => ({ company: j.company, role: j.role, period: j.period, description: j.description, achievements: arr(j.achievements).map((a) => ({ text: a.text, star: star(a) })) })),
    skills: { hard: arr(ex.skills && ex.skills.hard), tools: [], soft: arr(ex.skills && ex.skills.soft) },
    education: arr(ex.education), certifications: arr(ex.certifications), languages: arr(ex.languages),
    wishes: { roles: arr(d.settings && d.settings.goals && d.settings.goals.roles), notes: '' }
  });
  base.profile.professionIds = arr(d.profile && d.profile.professionIds).filter((x) => typeof x === 'string');
  const g = (d.settings && d.settings.goals) || {};
  const fmtMap = { 'Офис': 'office', 'Гибрид': 'hybrid', 'Удалёнка': 'remote' };
  base.conditions = { formats: arr(g.formats).map((f) => fmtMap[f]).filter(Boolean), cities: arr(g.cities), relocation: !!g.relocation, salaryMin: g.salaryMin || null, skipNoSalary: false };
  const stMap = { sent: 'sent', viewed: 'sent', 'no-answer': 'sent', invitation: 'interview', interview: 'interview', offer: 'offer', rejected: 'rejected' };
  base.vacancies = arr(d.applications).filter(isObj).map((a) => ({
    id: 'mig-' + (a.id || CV.uid('v')), title: (a.vacancy && a.vacancy.role) || '', company: (a.vacancy && a.vacancy.company) || '', url: a.link || '', applyUrl: '', source: a.source || '',
    postedAt: a.date || null, fetchedAt: a.date || new Date().toISOString(), snippet: '', salaryText: '', salaryFrom: null, salaryTo: null, format: null, city: '', skills: [], score: 0, hit: [],
    status: stMap[a.status] || 'sent', statusAt: a.date || null, history: [{ status: stMap[a.status] || 'sent', at: a.date || new Date().toISOString() }], interviewDate: null, debrief: null, resumeId: null, letter: '', manual: true
  }));
  return base;
}

// ---- Приведение любых данных (старых, импортированных, частично битых) к рабочей форме ----
const STATUSES = ['sent', 'skipped', 'interview', 'rejected', 'offer'];

function normalize(data) {
  if (!isObj(data)) throw new Error('Файл не похож на данные JobPilot');
  if (!(data.version >= VERSION) || !data.cv) data = migrateOld(data);
  const base = buildEmpty();
  const d = Object.assign({}, data);
  d.version = VERSION;
  d.user = isObj(d.user) ? d.user : base.user;
  d.cv = CV.normalizeCv(d.cv);
  d.profile = Object.assign({}, base.profile, isObj(d.profile) ? d.profile : {});
  d.profile.professionIds = arr(d.profile.professionIds).filter((x) => typeof x === 'string');
  d.conditions = Object.assign({}, base.conditions, isObj(d.conditions) ? d.conditions : {});
  d.conditions.formats = arr(d.conditions.formats).filter((x) => ['remote', 'hybrid', 'office'].includes(x));
  d.conditions.cities = arr(d.conditions.cities).map(String).filter(Boolean);
  d.search = Object.assign({}, base.search, isObj(d.search) ? d.search : {});
  d.search.perDay = Math.max(1, Math.min(100, parseInt(d.search.perDay, 10) || 5));
  d.search.batch = arr(d.search.batch);
  d.search.status = isObj(d.search.status) ? d.search.status : {};

  const st = isObj(d.settings) ? d.settings : {};
  d.settings = Object.assign({}, base.settings, st);
  ['ai', 'appearance', 'privacy', 'autoapply', 'update'].forEach((k) => { d.settings[k] = Object.assign({}, base.settings[k], isObj(st[k]) ? st[k] : {}); });
  d.settings.prompts = isObj(st.prompts) ? st.prompts : {};
  if (!['assist', 'auto'].includes(d.settings.autoapply.mode)) d.settings.autoapply.mode = 'assist';
  d.settings.autoapply.log = arr(d.settings.autoapply.log).filter((x) => isObj(x) && x.id && x.at).slice(-300);
  if (!['demo', 'claude', 'openai', 'deepseek', 'local'].includes(d.settings.ai.provider)) d.settings.ai.provider = 'demo';
  if (d.settings.ai.keys !== undefined && !isObj(d.settings.ai.keys)) d.settings.ai.keys = {};
  const src = isObj(st.sources) ? st.sources : {};
  const defSites = defaultSites();
  const defMode = {}; const defRegion = {}; defSites.forEach((s) => { defMode[s.id] = s.mode; defRegion[s.id] = s.region; });
  // способ работы известных площадок задаёт приложение (hh.ru раньше был «api», теперь — встроенное окно)
  const modeOf = (s) => defMode[s.id] || (s.mode === 'browser' ? 'browser' : s.mode === 'api' ? 'api' : 'link');
  const sites = arr(src.sites).filter((s) => isObj(s) && s.id && s.name);
  // новые площадки из обновления добавляем в конец
  defSites.forEach((s) => { if (!sites.some((x) => x.id === s.id)) sites.push(s); });
  d.settings.sources = { sites: sites.map((s) => ({ id: String(s.id), name: String(s.name), enabled: !!s.enabled, mode: modeOf(s), url: String(s.url || ''), region: defRegion[s.id] || String(s.region || ''), custom: s.custom ? true : undefined })), channels: [], channelsCheckedAt: src.channelsCheckedAt ? String(src.channelsCheckedAt) : null, joobleKey: String(src.joobleKey || ''), joobleKeyEnc: src.joobleKeyEnc ? String(src.joobleKeyEnc) : undefined };
  const chs = arr(src.channels).filter((c) => isObj(c) && c.name);
  // новые каналы из обновления добавляем в конец, выбор пользователя (включён/выключен) не трогаем
  const defCh = defaultChannels(); const defByName = {}; defCh.forEach((c) => { defByName[c.name.toLowerCase()] = c; });
  const have = new Set(chs.map((c) => String(c.name).toLowerCase()));
  const allCh = src.channels ? chs.concat(defCh.filter((c) => !have.has(c.name.toLowerCase()))) : defCh;
  d.settings.sources.channels = allCh.map((c) => { const nm = String(c.name).replace(/^@|https?:\/\/t\.me\//, ''); const df = defByName[nm.toLowerCase()]; let status = isObj(c.status) ? c.status : null; let enabled = !!c.enabled;
    // версии до 0.8 отключали каналы и при сбое сети, и группы без публичной ленты: такие статусы сбрасываем, каналы вернутся к выбору по умолчанию и проверятся заново
    if (status && !status.ok && !status.stale && !status.group && /нет соединения|не ответил|HTTP \d|fetch|ECONN|ENOTFOUND|ETIMEDOUT|подождать|нет публичного веб-просмотра/i.test(String(status.error || ''))) { status = null; if (df) enabled = df.enabled; }
    return { name: nm, group: String(c.group || (df && df.group) || 'Мои каналы'), region: String(c.region || (df && df.region) || ''), enabled, status, tgJoined: c.tgJoined ? true : undefined }; });

  d.vacancies = arr(d.vacancies).filter((v) => isObj(v) && v.id).map((v) => Object.assign({
    title: '', company: '', url: '', applyUrl: '', source: '', postedAt: null, fetchedAt: new Date().toISOString(), snippet: '', salaryText: '', salaryFrom: null, salaryTo: null, format: null, city: '', skills: [], score: 0, hit: [],
    status: null, statusAt: null, history: [], interviewDate: null, debrief: null, resumeId: null, letter: '', manual: false
  }, v, { status: STATUSES.includes(v.status) ? v.status : null, skills: arr(v.skills), hit: arr(v.hit), history: arr(v.history) }));
  d.resumes = arr(d.resumes).filter(isObj).map((r) => Object.assign({ id: CV.uid('res'), kind: 'general', title: '', vacancyId: null, professionId: null, headline: '', summary: '', experience: [], skills: [], keywords: [], matched: [], gaps: [], functions: [], createdAt: new Date().toISOString() }, r, { experience: arr(r.experience).map((e) => Object.assign({}, e, { bullets: arr(e.bullets) })), skills: arr(r.skills), keywords: arr(r.keywords), matched: arr(r.matched), gaps: arr(r.gaps), functions: arr(r.functions) }));
  d.interviews = arr(d.interviews).filter((i) => isObj(i) && i.vacancyId).map((i) => Object.assign({ id: CV.uid('int'), questions: [], result: null, createdAt: new Date().toISOString() }, i, { questions: arr(i.questions) }));
  d.professions = PROFESSIONS; // каталог — часть приложения
  delete d.ui;
  ['experience', 'applications', 'learning'].forEach((k) => { delete d[k]; });
  return d;
}

module.exports = { buildSeed, buildEmpty, normalize, defaultSites, defaultChannels, STATUSES, VERSION };
