'use strict';

/* Общие элементы интерфейса и сборка текста резюме. */
window.Screens = window.Screens || {};
window.UI = (function () {
  const J = window.JP;
  const { state, el, esc, toast, modal, save, icon, CV } = J;

  const field = (label, control, hint) => el('div', { class: 'field' }, el('label', {}, label), control, hint ? el('div', { class: 'hint' }, hint) : null);

  function input(obj, key, opts) {
    opts = opts || {};
    const inp = el(opts.multiline ? 'textarea' : 'input', { class: opts.multiline ? 'textarea' : 'input', value: obj[key] || '', placeholder: opts.placeholder || '', type: opts.multiline ? undefined : (opts.type || 'text'), rows: opts.rows });
    inp.addEventListener('change', () => { obj[key] = opts.number ? (inp.value === '' ? null : Number(inp.value)) : inp.value.trim(); save(); if (opts.after) opts.after(); });
    return inp;
  }

  // Теги: список строк, добавление по Enter, удаление крестиком. Меняет list на месте.
  function tags(list, placeholder, after, cls) {
    const wrap = el('div', { class: 'row wrap gap-8' });
    const redraw = () => { const n = tags(list, placeholder, after, cls); wrap.replaceWith(n); };
    list.forEach((t) => {
      const tg = el('span', { class: 'tag ' + (cls || '') }, t);
      const x = el('span', { class: 'x', title: 'Удалить', html: icon('close', 'sm') });
      x.onclick = () => { const i = list.indexOf(t); if (i >= 0) list.splice(i, 1); save(); if (after) after(); redraw(); };
      tg.appendChild(x); wrap.appendChild(tg);
    });
    const inp = el('input', { class: 'input', style: 'width:210px', placeholder: placeholder || 'Добавить' });
    const add = () => {
      inp.value.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).forEach((v) => { if (!list.some((x) => x.toLowerCase() === v.toLowerCase())) list.push(v); });
      inp.value = ''; save(); if (after) after(); redraw();
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(); });
    wrap.appendChild(inp);
    return wrap;
  }

  // Сворачиваемая карточка
  function section(title, content, opts) {
    opts = opts || {};
    const key = opts.key; state.ui.open = state.ui.open || {};
    let open = key && state.ui.open[key] !== undefined ? state.ui.open[key] : opts.open !== false;
    const card = el('div', { class: 'card' });
    const head = el('div', { class: 'card-head pointer', style: 'padding:14px 20px' });
    const left = el('div', { class: 'row gap-8' }, el('span', { class: 'h4' }, title));
    if (opts.badge) left.appendChild(el('span', { class: 'badge badge-' + (opts.badgeCls || 'neutral') }, opts.badge));
    const chev = el('span', { html: icon(open ? 'chevron_up' : 'chevron_down', 'sm') });
    head.appendChild(left);
    const right = el('div', { class: 'row gap-8' });
    if (opts.actions) right.appendChild(opts.actions);
    right.appendChild(chev); head.appendChild(right);
    const body = el('div', { class: 'card-pad', style: 'padding-top:4px;' + (open ? '' : 'display:none') });
    body.appendChild(content);
    head.onclick = (e) => { if (e.target.closest('button,a,input,select')) return; open = !open; if (key) state.ui.open[key] = open; body.style.display = open ? '' : 'none'; chev.innerHTML = icon(open ? 'chevron_up' : 'chevron_down', 'sm'); };
    card.appendChild(head); card.appendChild(body);
    return card;
  }

  function confirm(title, text, onYes, label) {
    modal({ title, body: el('div', { class: 'small' }, text), actions: [{ label: label || 'Удалить', class: 'btn-danger', onClick: onYes }, { label: 'Отмена', class: 'btn-secondary' }] });
  }

  const statusBadge = (st) => {
    const cls = { sent: 'info', skipped: 'neutral', interview: 'success', rejected: 'danger', offer: 'success' }[st] || 'neutral';
    return el('span', { class: 'badge badge-' + cls }, J.statusLabel(st));
  };

  const fmtLabel = (f) => ({ remote: 'Удалённо', hybrid: 'Гибрид', office: 'Офис' }[f] || '');
  const fmtDay = (iso) => { try { return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); } catch (e) { return ''; } };
  const dayKey = (d) => (d || new Date()).toISOString().slice(0, 10);
  const ago = (iso) => {
    if (!iso) return '';
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return 'сегодня'; if (days === 1) return 'вчера';
    return days + ' ' + J.plural(days, 'день', 'дня', 'дней') + ' назад';
  };

  // ---------- Резюме: единая форма для СР и для сгенерированных резюме ----------
  // doc: { title, headline, summary, experience:[{company,role,period,bullets}], skills:[], keywords:[] }
  function docFromCv(cv) {
    return {
      title: cv.personal.headline || 'Резюме', headline: cv.personal.headline, summary: cv.summary,
      experience: cv.experience.map((j) => ({ company: j.company, role: j.role, period: j.period, bullets: j.achievements.map((a) => a.text).filter(Boolean) })),
      skills: CV.allSkills(cv), keywords: cv.keywords
    };
  }
  function contactLine(cv) { const p = cv.personal; return [p.city, p.phone, p.email, p.telegram, p.linkedin, p.github].filter(Boolean).join(' · '); }

  function docToMarkdown(doc, cv) {
    const L = ['# ' + (cv.personal.fullName || ''), doc.headline ? '**' + doc.headline + '**' : '', contactLine(cv), ''];
    if (doc.summary) L.push('## О себе', doc.summary, '');
    L.push('## Опыт работы');
    doc.experience.forEach((e) => { L.push('', '**' + [e.company, e.role].filter(Boolean).join(' — ') + '**' + (e.period ? ' (' + e.period + ')' : '')); e.bullets.filter(Boolean).forEach((b) => L.push('- ' + b)); });
    if (doc.skills.length) L.push('', '## Ключевые навыки', doc.skills.join(', '));
    if (doc.keywords && doc.keywords.length) L.push('', '## Ключевые слова', doc.keywords.join(', '));
    if (cv.education.length) { L.push('', '## Образование'); cv.education.forEach((e) => L.push('- ' + [e.place, e.degree, e.period].filter(Boolean).join(', '))); }
    if (cv.certifications.length) { L.push('', '## Сертификаты'); cv.certifications.forEach((c) => L.push('- ' + [c.name, c.org, c.date].filter(Boolean).join(', '))); }
    if (cv.languages.length) L.push('', '## Языки', cv.languages.join(', '));
    return L.join('\n').replace(/\n{3,}/g, '\n\n');
  }

  function docToHtml(doc, cv) {
    const ul = (a) => (a.length ? '<ul>' + a.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '');
    let h = '<h1>' + esc(cv.personal.fullName || '') + '</h1>' + (doc.headline ? '<p><b>' + esc(doc.headline) + '</b></p>' : '') + '<p>' + esc(contactLine(cv)) + '</p>';
    if (doc.summary) h += '<h2>О себе</h2><p>' + esc(doc.summary) + '</p>';
    h += '<h2>Опыт работы</h2>';
    doc.experience.forEach((e) => { h += '<h3>' + esc([e.company, e.role].filter(Boolean).join(' — ')) + (e.period ? ' <span class="muted">(' + esc(e.period) + ')</span>' : '') + '</h3>' + ul(e.bullets.filter(Boolean)); });
    if (doc.skills.length) h += '<h2>Ключевые навыки</h2><p>' + esc(doc.skills.join(', ')) + '</p>';
    if (cv.education.length) h += '<h2>Образование</h2>' + ul(cv.education.map((e) => [e.place, e.degree, e.period].filter(Boolean).join(', ')));
    if (cv.certifications.length) h += '<h2>Сертификаты</h2>' + ul(cv.certifications.map((c) => [c.name, c.org, c.date].filter(Boolean).join(', ')));
    if (cv.languages.length) h += '<h2>Языки</h2><p>' + esc(cv.languages.join(', ')) + '</p>';
    return h;
  }

  async function exportDoc(doc, cv, kind) {
    const base = 'Resume-' + String(doc.title || 'cv').replace(/[^\wа-яё]+/gi, '-').slice(0, 50);
    const map = { pdf: ['pdf', '.pdf', docToHtml(doc, cv)], markdown: ['markdown', '.md', docToMarkdown(doc, cv)], text: ['text', '.txt', docToMarkdown(doc, cv).replace(/[#*]/g, '')] };
    const [k, ext, content] = map[kind];
    const res = await window.jp.exportFile({ kind: k, filename: base + ext, content });
    if (res && res.ok) toast('Файл сохранён', 'success');
    else if (res && res.error) toast('Не удалось сохранить: ' + res.error, 'error');
  }

  function exportModal(doc, cv) {
    modal({
      title: 'Экспорт резюме', body: el('div', { class: 'small muted' }, 'PDF и текст читаются системами отбора резюме. Word-файл можно получить, открыв Markdown или текст в Word.'),
      actions: [
        { label: 'PDF', class: 'btn-primary', onClick: () => { exportDoc(doc, cv, 'pdf'); } },
        { label: 'Markdown', onClick: () => { exportDoc(doc, cv, 'markdown'); } },
        { label: 'Текст', onClick: () => { exportDoc(doc, cv, 'text'); } },
        { label: 'Копировать', onClick: () => { J.copyText(docToMarkdown(doc, cv)); } }
      ]
    });
  }

  function openUrl(url) { if (/^https?:\/\//i.test(url || '')) window.jp.openExternal(url); else toast('У вакансии нет ссылки', 'warning'); }

  function empty(title, text, actions) {
    return el('div', { class: 'card card-pad', style: 'text-align:center;padding:36px' },
      el('div', { class: 'h3' }, title), el('div', { class: 'small muted', style: 'margin:8px auto 16px;max-width:520px' }, text), actions || null);
  }

  // кнопка с индикатором выполнения (ИИ и сеть)
  async function busy(btn, label, fn) {
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = label; }
    try { return await fn(); } finally { if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = orig; } }
  }

  function refresh() {
    const c = document.querySelector('.content'); const t = c ? c.scrollTop : 0;
    J.render();
    const c2 = document.querySelector('.content'); if (c2) c2.scrollTop = t;
  }

  return { refresh, field, input, tags, section, confirm, statusBadge, fmtLabel, fmtDay, dayKey, ago, docFromCv, docToMarkdown, docToHtml, contactLine, exportModal, openUrl, empty, busy };
})();
