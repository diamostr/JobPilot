'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CHANNELS } = require('../channels');
const { buildEmpty, normalize } = require('../seed');

const requested = ["forchiefs","vakansii_top_manager","vacancyCRC","vacanciesbest","ExecCareer","executive_jobs","forproducts","product_jobs","hireproproduct","foranalysts","data_analysis_jobs","analytics_jobs","jobs_for_it_analyst","datasciencejobs","devops_jobs","javascript_jobs","ru_pythonjobs","java_jobs","javadevjob","golangjob","mobile_jobs","mobiledevjob","forallqa","it_vakansii_jobs","fordesigner","uiux_jobs","designer_vacancies","uxui_designer_vacancies","design_jobs_uxui","forallmarketing","dnative_job","vakansii_0","rabota_freelancee","vakansiitelegramm","prvacant","forallmedia","perezvonyu","mskeventjob"];
const added = new Set(["forchiefs","vakansii_top_manager","vacancyCRC","vacanciesbest","ExecCareer","executive_jobs","data_analysis_jobs","analytics_jobs","jobs_for_it_analyst","javadevjob","mobiledevjob","designer_vacancies","uxui_designer_vacancies","forallmarketing","vakansii_0","rabota_freelancee","vakansiitelegramm","prvacant","forallmedia","perezvonyu","mskeventjob"].map(n => n.toLowerCase()));

test('imported Telegram sources are in the catalog once', () => {
  const names = CHANNELS.map(([name]) => name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
  for (const name of requested) assert.ok(names.includes(name.toLowerCase()), name);
  assert.equal(CHANNELS.filter(([,group]) => group === 'Топ-менеджмент').length >= 6, true);
});

test('existing settings gain new sources without resetting toggles or custom channels', () => {
  const data = buildEmpty();
  const sources = data.settings.sources;
  sources.channels = sources.channels.filter(c => !added.has(c.name.toLowerCase()));
  // A user who imported one of the new sources already must keep their choices.
  sources.channels.push({ name: 'FORCHIEFS', enabled: false, group: 'Мои каналы', region: 'RU', status: { ok: true } });
  sources.channels.push({ name: 'my_custom_channel', enabled: true, group: 'Мои каналы', region: 'RU', status: null });
  sources.channels.forEach(c => { if (!['my_custom_channel', 'FORCHIEFS'].includes(c.name)) c.enabled = !c.enabled; });
  const previous = structuredClone(sources.channels);
  const updated = normalize(data);
  const result = updated.settings.sources.channels;
  assert.equal(result.length, CHANNELS.length + 1);
  assert.equal(new Set(result.map(c => c.name.toLowerCase())).size, result.length);
  for (const c of previous) {
    const current = result.find(n => n.name.toLowerCase() === c.name.toLowerCase());
    assert.equal(current.enabled, c.enabled, c.name);
    assert.equal(current.group, c.group, c.name);
    assert.deepEqual(current.status, c.status, c.name);
  }
  assert.deepEqual(normalize(updated).settings.sources.channels, result);
});
