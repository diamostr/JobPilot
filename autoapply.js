'use strict';
/* Автоотклик на hh.ru: движок с драйвером страницы.
   Темп случайный (интервалы, длинные паузы, скорость набора), есть дневной лимит, рабочие часы,
   ручной и автоматический стоп. Капчи и неожиданные страницы не обходятся: движок останавливается. */

const SEL = {
  respond: ['[data-qa="vacancy-response-link-top"]', '[data-qa="vacancy-response-link-bottom"]'],
  respondText: '^\\s*Откликнуться\\s*$',
  done: ['[data-qa="vacancy-response-link-view-topic"]'],
  doneText: 'Вы откликнулись|Резюме доставлено|Отклик отправлен|Отклик доставлен',
  letterToggle: ['[data-qa="vacancy-response-letter-toggle"]'],
  letterToggleText: '^\\s*(Написать|Добавить)\\s+сопроводительное',
  letter: ['[data-qa="vacancy-response-popup-form-letter-input"]', 'textarea[name="text"]', '[data-qa="vacancy-response-letter-informer"] textarea', 'textarea'],
  submit: ['[data-qa="vacancy-response-submit-popup"]'],
  submitText: '^\\s*(Откликнуться|Отправить)\\s*$',
  manualText: 'тестовое задание|ответьте на вопросы|вопросы работодателя|Ответьте на несколько вопросов',
  captchaText: 'captcha|не робот|подтвердите, что вы человек|подозрительн',
  closedText: 'вакансия в архиве|вакансия закрыта|вакансия не найдена|Такой вакансии нет'
};

const DEFAULTS = {
  minDelaySec: 45, maxDelaySec: 150,            // пауза между откликами
  longPauseEvery: [4, 7], longPauseSec: [240, 600], // длинный перерыв после 4–7 откликов
  readSec: [3, 9],                               // «чтение» вакансии перед откликом
  typeMsPerChar: [30, 120],                      // скорость набора письма
  activeFrom: 9, activeTo: 21,                   // рабочие часы (местное время)
  dailyLimit: 10, sessionLimit: 10, maxFails: 3
};

const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

function normalizeSettings(s) {
  s = s || {};
  const o = Object.assign({}, DEFAULTS);
  o.minDelaySec = clamp(num(s.minDelaySec, o.minDelaySec), 15, 1800);
  o.maxDelaySec = clamp(num(s.maxDelaySec, o.maxDelaySec), o.minDelaySec, 3600);
  o.longPauseEvery = [clamp(num(s.longPauseFrom, 4), 2, 20), clamp(num(s.longPauseTo, 7), 2, 30)];
  if (o.longPauseEvery[1] < o.longPauseEvery[0]) o.longPauseEvery[1] = o.longPauseEvery[0];
  o.longPauseSec = [clamp(num(s.longPauseMinSec, 240), 30, 3600), clamp(num(s.longPauseMaxSec, 600), 30, 7200)];
  if (o.longPauseSec[1] < o.longPauseSec[0]) o.longPauseSec[1] = o.longPauseSec[0];
  o.activeFrom = clamp(num(s.activeFrom, 9), 0, 23);
  o.activeTo = clamp(num(s.activeTo, 21), 1, 24);
  o.dailyLimit = clamp(num(s.dailyLimit, 10), 1, 50);
  o.sessionLimit = clamp(num(s.sessionLimit, o.dailyLimit), 1, 50);
  o.maxFails = clamp(num(s.maxFails, 3), 1, 10);
  return o;
}

// Случайное число с «человеческим» перекосом: чаще средние значения, редко крайние
function between(rng, a, b) { const r = (rng() + rng() + rng()) / 3; return a + (b - a) * r; }
function pickInt(rng, a, b) { return Math.round(between(rng, a, b)); }

/**
 * driver: { goto(url), url(), has(sels, textRe), pageText(), click(sels, textRe) → bool, typeText(sels, text, msRange) → bool,
 *           sleep(ms), stopRequested() }
 * emit(evt): {type:'start'|'item'|'wait'|'stopped'|'finished', ...}
 */
async function run({ items, settings, driver, emit, rng, sentToday, now }) {
  rng = rng || Math.random;
  const st = normalizeSettings(settings);
  const left = Math.max(0, Math.min(st.dailyLimit - (sentToday || 0), st.sessionLimit));
  const queue = (items || []).slice(0, left);
  const res = { sent: 0, skipped: 0, manual: 0, reason: '' };
  emit({ type: 'start', total: queue.length, limitLeft: left });
  if (!queue.length) { res.reason = left ? 'нет вакансий в очереди' : 'дневной лимит уже исчерпан'; emit({ type: 'finished', reason: res.reason, ...res }); return res; }

  const stop = (reason) => { res.reason = reason; emit({ type: 'stopped', reason, ...res }); return res; };
  const sleep = async (ms) => { let t = 0; while (t < ms) { if (driver.stopRequested()) return false; const step = Math.min(400, ms - t); await driver.sleep(step); t += step; } return !driver.stopRequested(); };
  const hour = () => (now ? now() : new Date()).getHours() + (now ? now() : new Date()).getMinutes() / 60;
  const inHours = () => hour() >= st.activeFrom && hour() < st.activeTo;
  const bad = (t, re) => new RegExp(re, 'i').test(t);

  let fails = 0, untilLong = pickInt(rng, st.longPauseEvery[0], st.longPauseEvery[1]), done = 0;
  for (let i = 0; i < queue.length; i++) {
    const it = queue[i];
    if (driver.stopRequested()) return stop('остановлено вручную');
    if (!inHours()) return stop('вне рабочих часов (' + st.activeFrom + ':00–' + st.activeTo + ':00)');
    try {
      await driver.goto(it.url);
      if (!(await sleep(between(rng, 2500, 5000)))) return stop('остановлено вручную');
      let text = await driver.pageText();
      if (bad(text, SEL.captchaText) || /\/account\/login|\/login/.test(driver.url())) return stop('hh.ru просит проверку или вход: войдите в окне вручную и запустите снова');
      if (bad(text, SEL.closedText)) { res.skipped++; emit({ type: 'item', id: it.id, status: 'skipped', note: 'вакансия закрыта' }); continue; }
      if (await driver.has(SEL.done, SEL.doneText)) { res.skipped++; emit({ type: 'item', id: it.id, status: 'already', note: 'вы уже откликались' }); continue; }
      if (!(await sleep(between(rng, DEFAULTS.readSec[0] * 1000, DEFAULTS.readSec[1] * 1000)))) return stop('остановлено вручную');

      if (!(await driver.click(SEL.respond, SEL.respondText))) { res.manual++; fails++; emit({ type: 'item', id: it.id, status: 'manual', note: 'не нашла кнопку отклика (другой формат страницы или отклик на сайте работодателя)' }); if (fails >= st.maxFails) return stop('подряд ' + fails + ' неудач: останавливаюсь'); continue; }
      if (!(await sleep(between(rng, 1500, 3500)))) return stop('остановлено вручную');
      text = await driver.pageText();
      if (bad(text, SEL.captchaText)) return stop('hh.ru просит проверку (капча): пройдите её вручную');
      if (await driver.has(SEL.done, SEL.doneText)) { res.sent++; done++; fails = 0; emit({ type: 'item', id: it.id, status: 'sent', note: 'отклик отправлен' }); }
      else {
        if (bad(text, SEL.manualText)) { res.manual++; emit({ type: 'item', id: it.id, status: 'manual', note: 'у работодателя вопросы или тест: ответьте вручную' }); continue; }
        if (it.letter) {
          await driver.click(SEL.letterToggle, SEL.letterToggleText);
          await sleep(between(rng, 600, 1500));
          const ok = await driver.typeText(SEL.letter, it.letter, st.typeMs || DEFAULTS.typeMsPerChar);
          if (!ok) { res.manual++; fails++; emit({ type: 'item', id: it.id, status: 'manual', note: 'не нашла поле письма' }); if (fails >= st.maxFails) return stop('подряд ' + fails + ' неудач: останавливаюсь'); continue; }
          if (!(await sleep(between(rng, 1200, 3000)))) return stop('остановлено вручную');
        }
        if (driver.stopRequested()) return stop('остановлено вручную');
        if (!(await driver.click(SEL.submit, SEL.submitText))) { res.manual++; fails++; emit({ type: 'item', id: it.id, status: 'manual', note: 'не нашла кнопку отправки' }); if (fails >= st.maxFails) return stop('подряд ' + fails + ' неудач: останавливаюсь'); continue; }
        await sleep(between(rng, 2000, 4000));
        text = await driver.pageText();
        if (bad(text, SEL.captchaText)) return stop('hh.ru просит проверку (капча): пройдите её вручную');
        if (bad(text, SEL.doneText) || await driver.has(SEL.done, SEL.doneText)) { res.sent++; done++; fails = 0; emit({ type: 'item', id: it.id, status: 'sent', note: 'отклик отправлен' }); }
        else { res.manual++; fails++; emit({ type: 'item', id: it.id, status: 'manual', note: 'не увидела подтверждения: проверьте вручную' }); if (fails >= st.maxFails) return stop('подряд ' + fails + ' неудач: останавливаюсь'); }
      }
    } catch (e) {
      fails++; emit({ type: 'item', id: it.id, status: 'manual', note: 'ошибка: ' + String(e && e.message || e).slice(0, 120) });
      if (fails >= st.maxFails) return stop('подряд ' + fails + ' ошибок: останавливаюсь');
    }
    if (i < queue.length - 1) {
      let wait;
      if (done > 0 && done >= untilLong) { wait = between(rng, st.longPauseSec[0], st.longPauseSec[1]) * 1000; untilLong = done + pickInt(rng, st.longPauseEvery[0], st.longPauseEvery[1]); }
      else wait = between(rng, st.minDelaySec, st.maxDelaySec) * 1000;
      emit({ type: 'wait', seconds: Math.round(wait / 1000), next: i + 2, total: queue.length });
      if (!(await sleep(wait))) return stop('остановлено вручную');
    }
  }
  res.reason = 'очередь обработана';
  emit({ type: 'finished', ...res });
  return res;
}

module.exports = { run, normalizeSettings, DEFAULTS, SEL, between };
