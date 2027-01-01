(function (root) {
'use strict';
// Каталог IT-профессий. Используется в «Подборе профессии», «Проф. ориентации»
// и в «Мастере резюме» (варианты резюме раскрывают навыки выбранной профессии).

const PROFESSIONS = [
  { id: 'frontend', name: 'Frontend-разработчик', category: 'Разработка', demand: 'высокий', salary: '120 000 – 350 000 ₽', blurb: 'Создаёт интерфейсы и клиентскую часть веб-приложений.', skills: ['HTML/CSS', 'JavaScript', 'TypeScript', 'React | Vue.js', 'адаптивная вёрстка', 'SPA', 'REST API', 'Webpack', 'Git'], senior: ['архитектура фронтенда', 'производительность', 'тестирование (Jest)', 'код-ревью', 'менторство'], corp: ['тестирование (Jest)', 'CI/CD', 'доступность (a11y)'], roadmap: 'frontend' },
  { id: 'backend', name: 'Backend-разработчик', category: 'Разработка', demand: 'высокий', salary: '150 000 – 400 000 ₽', blurb: 'Строит серверную логику, API и работу с данными.', skills: ['Python | Go | Java | Node.js', 'SQL', 'PostgreSQL', 'REST API', 'микросервисы', 'Docker', 'Git'], senior: ['архитектура', 'System Design', 'высокие нагрузки', 'код-ревью', 'менторство'], corp: ['безопасность приложений', 'CI/CD', 'Kafka'], roadmap: 'backend' },
  { id: 'fullstack', name: 'Fullstack-разработчик', category: 'Разработка', demand: 'высокий', salary: '160 000 – 420 000 ₽', blurb: 'Ведёт продукт целиком — от интерфейса до базы данных.', skills: ['JavaScript/TypeScript', 'React', 'Node.js', 'SQL', 'REST API', 'Docker', 'Git'], senior: ['архитектура', 'System Design', 'производительность', 'код-ревью', 'менторство'], corp: ['CI/CD', 'тестирование', 'безопасность приложений'], roadmap: 'full-stack' },
  { id: 'devops', name: 'DevOps-инженер', category: 'Инфраструктура', demand: 'высокий', salary: '180 000 – 450 000 ₽', blurb: 'Автоматизирует доставку, инфраструктуру и мониторинг.', skills: ['Linux', 'Docker', 'Kubernetes', 'CI/CD', 'Terraform | Ansible', 'мониторинг', 'AWS/GCP', 'Git'], senior: ['архитектура инфраструктуры', 'высокая доступность', 'безопасность', 'менторство'], corp: ['ITIL/процессы', 'безопасность', 'аудит'], roadmap: 'devops' },
  { id: 'qa', name: 'QA-инженер (тестировщик)', category: 'Качество', demand: 'высокий', salary: '100 000 – 280 000 ₽', blurb: 'Находит ошибки и гарантирует качество продукта.', skills: ['тест-дизайн', 'автотесты', 'Playwright | Selenium', 'API-тестирование', 'баг-трекинг', 'SQL', 'Git'], senior: ['стратегия тестирования', 'нагрузочное тестирование', 'CI/CD', 'менторство'], corp: ['нагрузочное тестирование', 'ГОСТ/регламенты', 'CI/CD'], roadmap: 'qa' },
  { id: 'datascientist', name: 'Data Scientist', category: 'Данные', demand: 'высокий', salary: '180 000 – 450 000 ₽', blurb: 'Извлекает из данных модели и прогнозы для бизнеса.', skills: ['Python', 'SQL', 'машинное обучение', 'Pandas', 'NumPy', 'статистика', 'ML-модели', 'Git'], senior: ['MLOps', 'глубокое обучение', 'A/B-тесты', 'менторство'], corp: ['MLOps', 'валидация моделей', 'Spark'], roadmap: 'ai-data-scientist' },
  { id: 'dataanalyst', name: 'Data Analyst', category: 'Данные', demand: 'высокий', salary: '120 000 – 300 000 ₽', blurb: 'Анализирует метрики и помогает принимать решения.', skills: ['SQL', 'Python', 'Excel', 'Tableau | Power BI', 'A/B-тесты', 'статистика'], senior: ['продуктовая аналитика', 'дашборды', 'построение метрик', 'менторство'], corp: ['Power BI', 'DWH', 'регламентная отчётность'], roadmap: 'data-analyst' },
  { id: 'dataengineer', name: 'Data Engineer', category: 'Данные', demand: 'высокий', salary: '170 000 – 420 000 ₽', blurb: 'Строит пайплайны и хранилища данных.', skills: ['Python', 'SQL', 'ETL', 'Apache Airflow', 'Spark', 'хранилища данных', 'Docker'], senior: ['архитектура данных', 'Kafka', 'высокие нагрузки', 'менторство'], corp: ['DWH', 'Greenplum', 'безопасность данных'], roadmap: 'data-engineer' },
  { id: 'productmanager', name: 'Product Manager (IT)', category: 'Управление', demand: 'высокий', salary: '180 000 – 450 000 ₽', blurb: 'Отвечает за продукт, его ценность и метрики.', skills: ['продуктовая аналитика', 'метрики', 'A/B-тесты', 'бэклог', 'CustDev', 'SQL', 'Figma'], senior: ['стратегия продукта', 'unit-экономика', 'управление командой', 'менторство'], corp: ['управление стейкхолдерами', 'регламенты', 'unit-экономика'], roadmap: 'product-manager' },
  { id: 'projectmanager', name: 'Project Manager (IT)', category: 'Управление', demand: 'высокий', salary: '160 000 – 400 000 ₽', blurb: 'Ведёт команды и проекты, укладывается в сроки.', skills: ['Agile/Scrum', 'Jira', 'управление рисками', 'стейкхолдеры', 'Roadmapping', 'Kanban'], senior: ['управление портфелем', 'бюджетирование', 'управление командой', 'менторство'], corp: ['бюджетирование', 'PMBOK', 'отчётность'], roadmap: null },
  { id: 'uxui', name: 'UX/UI-дизайнер', category: 'Дизайн', demand: 'средний', salary: '100 000 – 300 000 ₽', blurb: 'Проектирует удобные и красивые интерфейсы.', skills: ['Figma', 'прототипирование', 'дизайн-системы', 'UX-исследования', 'юзабилити', 'UI-анимация'], senior: ['дизайн-лидерство', 'UX-стратегия', 'исследования', 'менторство'], corp: ['доступность (a11y)', 'дизайн-системы', 'гайдлайны'], roadmap: 'ux-design' },
  { id: 'sysanalyst', name: 'Системный аналитик', category: 'Аналитика', demand: 'высокий', salary: '140 000 – 350 000 ₽', blurb: 'Собирает требования и проектирует системы.', skills: ['сбор требований', 'UML', 'BPMN', 'SQL', 'REST API', 'технические задания'], senior: ['архитектура', 'интеграции', 'System Design', 'менторство'], corp: ['ГОСТ/регламенты', 'интеграции', 'BPMN'], roadmap: null },
  { id: 'mobile', name: 'Мобильный разработчик', category: 'Разработка', demand: 'высокий', salary: '150 000 – 400 000 ₽', blurb: 'Разрабатывает iOS- и Android-приложения.', skills: ['Swift | Kotlin', 'мобильные SDK', 'REST API', 'App Store / Google Play', 'Git'], senior: ['архитектура приложений', 'производительность', 'CI/CD', 'менторство'], corp: ['безопасность приложений', 'CI/CD', 'тестирование'], roadmap: null },
  { id: 'security', name: 'Специалист по кибербезопасности', category: 'Инфраструктура', demand: 'высокий', salary: '170 000 – 450 000 ₽', blurb: 'Защищает системы и данные от атак.', skills: ['сети', 'Linux', 'SIEM', 'пентест', 'безопасность приложений', 'аудит безопасности'], senior: ['архитектура безопасности', 'реагирование на инциденты', 'менторство'], corp: ['ГОСТ/регламенты', '152-ФЗ', 'PCI DSS'], roadmap: 'cyber-security' },
  { id: 'ones', name: '1С-разработчик', category: 'Разработка', demand: 'высокий', salary: '130 000 – 320 000 ₽', blurb: 'Внедряет и дорабатывает учётные системы на 1С.', skills: ['1С:Предприятие', 'язык 1С', 'SQL', 'интеграции', 'ERP', 'бухгалтерский учёт'], senior: ['архитектура 1С', 'высокие нагрузки', 'менторство'], corp: ['ERP', 'регламентная отчётность', 'интеграции'], roadmap: null },
  { id: 'gamedev', name: 'Game-разработчик', category: 'Разработка', demand: 'средний', salary: '120 000 – 350 000 ₽', blurb: 'Создаёт игры и интерактивные миры.', skills: ['Unity | Unreal Engine', 'C# | C++', 'геймдизайн', '3D-математика', 'Git'], senior: ['архитектура игр', 'оптимизация', 'менторство'], corp: ['тестирование', 'CI/CD', 'Git'], roadmap: 'game-developer' }
];


const CATEGORIES = Array.from(new Set(PROFESSIONS.map((p) => p.category)));

function getProfession(id) { return PROFESSIONS.find((p) => p.id === id) || null; }
function professionSkills(id) { const p = getProfession(id); return p ? p.skills : []; }

// ---- Сопоставление навыков без ложных совпадений («Go» ≠ «Django», «Java» ≠ «JavaScript») ----
const ALIASES = {
  js: 'javascript', ts: 'typescript', reactjs: 'react', vue: 'vuejs', vue3: 'vuejs', node: 'nodejs',
  postgres: 'postgresql', k8s: 'kubernetes', golang: 'go', jest: 'тестированиеjest', unittests: 'тестирование',
  scrum: 'agilescrum', agile: 'agilescrum', html: 'htmlcss', css: 'htmlcss', ci: 'cicd', cd: 'cicd',
  javascripttypescript: 'javascript', mentoring: 'менторство', 'наставничество': 'менторство'
};
function skillKey(s) {
  const k = String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9+#]/g, '');
  return ALIASES[k] || k;
}
function hasSkill(userKeys, skill) {
  const k = skillKey(skill);
  if (userKeys.has(k)) return true;
  // составные навыки вида «JavaScript/TypeScript», «AWS/GCP»: достаточно любого из вариантов
  const parts = String(skill).split(/[\/,|]| или /).map(skillKey).filter(Boolean);
  return parts.length > 1 && parts.some((p) => userKeys.has(p));
}
function userSkillKeys(skills) {
  const set = new Set();
  (skills || []).forEach((s) => {
    set.add(skillKey(s));
    String(s).split(/[\/,]/).forEach((p) => { const k = skillKey(p); if (k) set.add(k); });
  });
  return set;
}

// ---- Стаж по периодам «2019 — 2022», «2022 — наст. время» ----
function yearsFromJobs(jobs, now) {
  const cur = (now || new Date()).getFullYear();
  let total = 0;
  (jobs || []).forEach((j) => {
    const p = String(j.period || '');
    const ys = (p.match(/(19|20)\d{2}/g) || []).map(Number);
    if (!ys.length) return;
    const start = ys[0];
    const end = ys.length > 1 ? ys[1] : (/наст|сейчас|по н|н\.в|present|now/i.test(p) ? cur : start);
    total += Math.max(0, end - start);
  });
  return total;
}

const GRADES = [
  { id: 'junior', name: 'Junior', cov: 0.4, years: 0, senior: 0, lead: false },
  { id: 'middle', name: 'Middle', cov: 0.6, years: 2, senior: 0, lead: false },
  { id: 'senior', name: 'Senior', cov: 0.8, years: 5, senior: 2, lead: false },
  { id: 'lead', name: 'Lead', cov: 0.85, years: 7, senior: 3, lead: true }
];

const COMPANY_TYPES = [
  { id: 'startup', name: 'Стартап', short: 'в стартапе', yearsAdj: -1, covAdj: -0.1, corpNeed: 0, note: 'Ценят широту и самостоятельность, к стажу мягче.' },
  { id: 'product', name: 'Продуктовая IT-компания', short: 'в продуктовой компании', yearsAdj: 0, covAdj: 0, corpNeed: 0, note: 'Базовые требования рынка, сильный упор на стек.' },
  { id: 'outsource', name: 'Аутсорс / агентство', short: 'в аутсорсе', yearsAdj: 0, covAdj: -0.05, corpNeed: 0, note: 'Нужна широта стека и быстрая адаптация к проектам.' },
  { id: 'corp', name: 'Корпорация / финтех / банк', short: 'в корпорации или финтехе', yearsAdj: 1, covAdj: 0.05, corpNeed: 0.5, note: 'Выше требования к стажу, процессам, тестированию и безопасности.' }
];

const LEAD_KEYS = ['менторство', 'управлениекомандой', 'лидерство', 'тимлидство', 'наставничество'].map(skillKey);

function gradeCheck(prof, keys, years, ct, g) {
  const core = prof.skills || [];
  const matched = core.filter((s) => hasSkill(keys, s));
  const missing = core.filter((s) => !hasSkill(keys, s));
  const cov = core.length ? matched.length / core.length : 0;
  const seniorHave = (prof.senior || []).filter((s) => hasSkill(keys, s));
  const seniorMissing = (prof.senior || []).filter((s) => !hasSkill(keys, s));
  const corpHave = (prof.corp || []).filter((s) => hasSkill(keys, s));
  const corpMissing = (prof.corp || []).filter((s) => !hasSkill(keys, s));
  const needCov = Math.min(1, Math.max(0.3, g.cov + ct.covAdj));
  const needYears = Math.max(0, g.years + (g.years > 0 ? ct.yearsAdj : 0));
  const needSenior = g.senior;
  const needCorp = ct.corpNeed ? ({ junior: 0, middle: 0, senior: 1, lead: 2 })[g.id] : 0;
  const hasLead = LEAD_KEYS.some((k) => keys.has(k));
  const gaps = [];
  const covShort = Math.max(0, Math.ceil(needCov * core.length) - matched.length);
  // ключевой навык профессии (язык/фреймворк/инструмент) обязателен на любом уровне
  const keyMissing = core.length && !hasSkill(keys, core[0]);
  let skillItems = missing.slice(0, covShort);
  if (keyMissing && !skillItems.includes(core[0])) skillItems = [core[0]].concat(skillItems);
  if (skillItems.length) gaps.push({ kind: 'skill', items: skillItems });
  if (seniorHave.length < needSenior) gaps.push({ kind: 'senior', items: seniorMissing.slice(0, needSenior - seniorHave.length) });
  if (corpHave.length < needCorp) gaps.push({ kind: 'corp', items: corpMissing.slice(0, needCorp - corpHave.length) });
  if (g.lead && !hasLead) gaps.push({ kind: 'lead', items: ['опыт менторства или управления командой'] });
  if (years < needYears) gaps.push({ kind: 'years', years: needYears - years });
  return { ok: gaps.length === 0, gaps, cov, matched, missing, needYears };
}

function evaluateProfession(prof, profile) {
  const keys = userSkillKeys(profile.skills);
  const years = profile.years || 0;
  const byCompany = COMPANY_TYPES.map((ct) => {
    let reached = null; let next = null; let nextCheck = null;
    for (const g of GRADES) {
      const c = gradeCheck(prof, keys, years, ct, g);
      if (c.ok) reached = g; else { next = g; nextCheck = c; break; }
    }
    return { company: ct, grade: reached, next, gaps: nextCheck ? nextCheck.gaps : [] };
  });
  const base = gradeCheck(prof, keys, years, COMPANY_TYPES[1], GRADES[0]);
  return {
    profession: { id: prof.id, name: prof.name, category: prof.category, salary: prof.salary, roadmap: prof.roadmap || null },
    coverage: Math.round(base.cov * 100), matched: base.matched, missing: base.missing,
    seniorHave: (prof.senior || []).filter((s) => hasSkill(keys, s)),
    byCompany
  };
}

function evaluateAll(profile, opts) {
  const res = PROFESSIONS.map((p) => evaluateProfession(p, profile));
  res.sort((a, b) => b.coverage - a.coverage);
  const keep = new Set((opts && opts.include) || []);
  return res.filter((r, i) => keep.has(r.profession.id) || (i < ((opts && opts.top) || 4) && r.coverage >= 20));
}

// Навыки, которых не хватает до целевого уровня в типе компании
function gapsFor(profId, gradeId, companyId, profile) {
  const prof = getProfession(profId); if (!prof) return null;
  const g = GRADES.find((x) => x.id === gradeId) || GRADES[1];
  const ct = COMPANY_TYPES.find((x) => x.id === companyId) || COMPANY_TYPES[1];
  const c = gradeCheck(prof, userSkillKeys(profile.skills), profile.years || 0, ct, g);
  const skills = [];
  c.gaps.forEach((gp) => { if (gp.items && gp.kind !== 'lead') gp.items.forEach((s) => skills.push({ skill: s, kind: gp.kind })); });
  // для полноты плана добавляем остальные недостающие базовые навыки
  c.missing.forEach((s) => { if (!skills.some((x) => x.skill === s)) skills.push({ skill: s, kind: 'extra' }); });
  return { ok: c.ok, gaps: c.gaps, skills, years: c.needYears };
}

function skillLabel(s) { return String(s).split(' | ').join(' или '); }
function skillOptions(s) { return String(s).split(' | '); }

const api = { skillLabel, skillOptions, PROFESSIONS, CATEGORIES, GRADES, COMPANY_TYPES, getProfession, professionSkills, skillKey, hasSkill, userSkillKeys, yearsFromJobs, evaluateProfession, evaluateAll, gapsFor };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.JPCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
