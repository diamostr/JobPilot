'use strict';
/* Умная форма: язык страницы, транслитерация, подстановка по правилам (без ИИ).
   Всё чистые функции: работают в основном процессе и в тестах. Факты берутся только из резюме. */

const CYR = /[А-Яа-яЁё]/g;
const MAP = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };

function translit(s) {
  return String(s || '').split('').map((ch) => {
    const lo = ch.toLowerCase(); if (!(lo in MAP)) return ch;
    const t = MAP[lo]; return ch !== lo ? t.charAt(0).toUpperCase() + t.slice(1) : t;
  }).join('');
}
const hasCyr = (s) => (String(s || '').match(CYR) || []).length > 0;

// Язык сайта: по тексту страницы, атрибуту lang и домену. Возвращает 'ru' или 'en'.
function detectLang({ htmlLang, host, text } = {}) {
  const t = String(text || '').slice(0, 4000);
  const letters = (t.match(/[A-Za-zА-Яа-яЁё]/g) || []).length;
  const cyr = (t.match(CYR) || []).length;
  if (letters > 80) return cyr / letters > 0.3 ? 'ru' : 'en';
  if (/^(ru|uk|be|kk)\b/i.test(String(htmlLang || ''))) return 'ru';
  if (/\.(ru|su|by|kz|рф|xn--p1ai)$/i.test(String(host || ''))) return 'ru';
  return 'en';
}

function splitName(full) {
  const p = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (p.length < 2) return { first: p[0] || '', last: '' };
  // «Иванов Иван Иванович» и «Иван Иванов»: в резюме чаще «Имя Фамилия» или «Фамилия Имя Отчество»
  if (p.length >= 3) return { first: p[1], last: p[0] };
  return { first: p[0], last: p[1] };
}

// Данные для подстановки на нужном языке
function profileFor(cv, lang, cond) {
  const p = (cv && cv.personal) || {};
  const en = lang === 'en';
  const nm = splitName(p.fullName);
  const first = en && hasCyr(nm.first) ? translit(nm.first) : nm.first;
  const last = en && hasCyr(nm.last) ? translit(nm.last) : nm.last;
  const fullName = en ? [first, last].filter(Boolean).join(' ') : String(p.fullName || '');
  const city = en && hasCyr(p.city) ? translit(p.city) : String(p.city || '');
  return {
    fullName, first, last, email: p.email || '', phone: p.phone || '', telegram: p.telegram || '', linkedin: p.linkedin || '',
    github: p.github || '', portfolio: p.portfolio || '', city, headline: en ? '' : String(p.headline || ''),
    salaryMin: cond && cond.salaryMin ? String(cond.salaryMin) : '', salaryCurrency: (cond && cond.salaryCurrency) || 'RUB'
  };
}

const T = (f) => (' ' + [f.label, f.name, f.placeholder, f.id, f.autocomplete].filter(Boolean).join(' ').toLowerCase().replace(/ё/g, 'е') + ' ');

// A checkbox/radio expresses a choice, never implied consent. Sensitive fields need the candidate.
function isSensitive(f) {
  const t = T(f || {}) + String(f && f.group || '').toLowerCase();
  return ['checkbox','radio'].includes(f && f.type) || /work\s*(?:auth|permit)|(?:legally|eligible|authorized|authorised|right)\s*(?:to|for)\s*work|visa|sponsor|citizenship|nationality|immigrat|consent|agree|terms|privacy|data protection|background check|criminal|disabil|gender|ethnic|race|veteran|demographic|date of birth|passport|signature|разрешени[ея].*работ|гражданств|виз[ауы]|спонсор|соглас|политик.*данн|персональн.*данн|услови[яе].*использован|судим|инвалид|национальност|паспорт|подпис|дата рождения/.test(t);
}
function explicitCurrency(t) {
  if (/(?:\brub\b|₽|руб)/i.test(t)) return 'RUB';
  if (/(?:\busd\b|\$|доллар)/i.test(t)) return 'USD';
  if (/(?:\beur\b|€|евро)/i.test(t)) return 'EUR';
  return '';
}
// Правила: только однозначные поля. Всё остальное оставляем ИИ или вам.
function ruleFill(fields, prof) {
  const out = [];
  (fields || []).forEach((f) => {
    if (f.value || isSensitive(f) || f.type === 'select' || f.type === 'file') return;
    const t = T(f); let v = '';
    if (/reference|referee|supervisor|employer|company|organisation|organization|emergency contact|контакт.*рекоменд|работодател|компани|организац|руководител/.test(t)) return;
    if (f.type === 'email' || /e-?mail|эл\.? ?почт|почта/.test(t)) v = prof.email;
    else if (f.type === 'tel' || /phone|mobile|телефон|моб\.?/.test(t)) v = prof.phone;
    else if (/linkedin/.test(t)) v = prof.linkedin;
    else if (/github/.test(t)) v = prof.github;
    else if (/telegram|телеграм/.test(t)) v = prof.telegram;
    else if (/last name|surname|family name|фамили/.test(t)) v = prof.last;
    else if (/first name|given name|forename|(^|[^а-я])имя([^а-я]|$)/.test(t) && !/фамили|last/.test(t)) v = prof.first;
    else if (/full name|your name|фио|имя и фамили|ф\.и\.о/.test(t) || /autocomplete.*name/.test(t) || f.autocomplete === 'name') v = prof.fullName;
    else if (/(^|[^a-z])name([^a-z]|$)/.test(t) && f.type === 'text' && !/company|компан|user|login|file/.test(t) && !prof.__skipBareName) v = prof.fullName;
    else if (/portfolio|website|personal site|портфолио|личный сайт/.test(t)) v = prof.portfolio;
    else if (/(^|[^a-z])city([^a-z]|$)|город/.test(t) && !/relocat|переезд/.test(t)) v = prof.city;
    else if (/salary|compensation|зарплат|доход|expected pay/.test(t)) { if (explicitCurrency(t) === prof.salaryCurrency && /month|месяц|мес\./.test(t) && !/year|annual|год|hour|час|gross|net|after tax|before tax|до налог|после налог/.test(t)) v = prof.salaryMin; }
    if (v && String(v).trim()) out.push({ i: f.i, value: String(v), src: 'rule' });
  });
  return out;
}

// Склеить ответы: правила для однозначных полей важнее ИИ (имя, почта и телефон не должны «поплыть»)
function merge(ruleAns, aiAns) {
  const by = new Map();
  (aiAns || []).forEach((a) => { if (a && Number.isInteger(a.i)) by.set(a.i, { i: a.i, value: a.value == null ? null : a.value, note: String(a.note || '').slice(0, 200), src: 'ai' }); });
  (ruleAns || []).forEach((a) => by.set(a.i, a));
  return [...by.values()].sort((x, y) => x.i - y.i);
}

const clean = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

// Поля со страницы недоверенные: ограничиваем число, длину и тип
function sanitizeFields(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 80).map((f, k) => {
    if (!f || typeof f !== 'object') return null;
    const type = ['text', 'email', 'tel', 'url', 'number', 'textarea', 'select', 'radio', 'checkbox', 'date', 'file'].includes(f.type) ? f.type : 'text';
    return {
      i: Number.isInteger(f.i) ? f.i : k, type, label: clean(f.label, 240), group: clean(f.group, 300), name: clean(f.name, 60), id: clean(f.id, 60),
      placeholder: clean(f.placeholder, 80), autocomplete: clean(f.autocomplete, 30), required: !!f.required,
      options: Array.isArray(f.options) ? f.options.slice(0, 40).map((o) => clean(o, 160)).filter(Boolean) : [], value: clean(f.value, 200)
    };
  }).filter(Boolean);
}

const api = { translit, hasCyr, detectLang, splitName, profileFor, ruleFill, merge, sanitizeFields, isSensitive };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.JPFormfill = api;
