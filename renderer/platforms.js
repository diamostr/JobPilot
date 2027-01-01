'use strict';

/* Шаблоны площадок: куда зайти и какие поля заполнить. Встроенного браузера пока нет —
   приложение готовит данные, пользователь вставляет их сам. Названия полей на площадках
   со временем меняются, поэтому в инструкции есть соответствующее предупреждение. */
window.PLATFORMS = (function () {
  const T = (label, value, multiline) => ({ label, value: value || '', multiline: !!multiline });
  const bullets = (b) => (b || []).filter(Boolean).map((x) => '• ' + x).join('\n');
  const fmtWork = (c) => (c.formats || []).map((f) => ({ remote: 'удалённая работа', hybrid: 'гибридный формат', office: 'офис' }[f])).filter(Boolean).join(', ');

  // d = { doc, cv, cond } ; doc.experience[] {company, role, period, bullets[]}
  const expBlocks = (d, fields) => d.doc.experience.map((e, i) => ({
    section: 'Место работы ' + (i + 1) + ': ' + (e.company || ''),
    items: fields(e)
  }));
  const eduItems = (d) => d.cv.education.map((e) => T('Образование', [e.place, e.degree, e.period].filter(Boolean).join(', ')));
  const certItems = (d) => d.cv.certifications.map((c) => T('Сертификат / курс', [c.name, c.org, c.date].filter(Boolean).join(', ')));

  return [
    {
      id: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com/in/',
      note: 'В LinkedIn один профиль на человека, отдельных резюме под вакансии нет. Если у вас несколько направлений, подгоняйте заголовок и раздел «О себе» под то, что важнее в данный момент. Для откликов можно загружать отдельные PDF-резюме.',
      steps: [
        'Откройте свой профиль: LinkedIn → ваше фото → «Посмотреть профиль».',
        'Нажмите карандаш в верхнем блоке: заполните «Заголовок» (Headline), «Город» и «Контактная информация».',
        'В блоке «О себе» (About) вставьте текст summary.',
        'Раздел «Опыт» → «+» → «Добавить должность»: для каждого места заполните поля из блоков ниже.',
        'Разделы «Образование», «Лицензии и сертификаты», «Навыки» (добавьте не менее 5, закрепите 3 главных), «Языки».',
        'Откройте «Вакансии» → «Настройки отклика», чтобы загрузить PDF-резюме для быстрых откликов.'
      ],
      build: (d) => [
        { section: 'Верхний блок (карандаш)', items: [T('Заголовок (Headline)', d.doc.headline || d.cv.personal.headline), T('Город', d.cv.personal.city), T('Email (контактная информация)', d.cv.personal.email), T('Телефон', d.cv.personal.phone)] },
        { section: 'О себе (About)', items: [T('Текст', d.doc.summary, true)] },
        ...expBlocks(d, (e) => [T('Должность (Title)', e.role), T('Компания (Company)', e.company), T('Период (Start / End date)', e.period), T('Описание (Description)', bullets(e.bullets), true)]),
        { section: 'Образование и сертификаты', items: [...eduItems(d), ...certItems(d)] },
        { section: 'Навыки (Skills)', items: [T('Добавьте по одному', d.doc.skills.slice(0, 40).join('\n'), true)] },
        { section: 'Языки', items: [T('Языки', d.cv.languages.join('\n'), true)] }
      ]
    },
    {
      id: 'hh', name: 'hh.ru', url: 'https://hh.ru/applicant/resumes',
      note: 'На hh.ru можно создать несколько резюме под разные направления. Поле «Желаемая должность» работает как поисковый запрос для рекрутёров — формулируйте его так, как пишут в вакансиях.',
      steps: [
        'Откройте «Мои резюме» (hh.ru → Резюме → Мои резюме) и нажмите «Создать резюме».',
        'Заполните блок «Контакты»: телефон, email, город, готовность к переезду.',
        'Блок «Желаемая должность и зарплата»: должность, специализация, занятость, график, зарплата.',
        'Блок «Опыт работы»: для каждого места компания, должность, период и «Обязанности и достижения».',
        'Блок «Ключевые навыки»: добавляйте навыки тегами (до 30).',
        'Блок «О себе» — вставьте summary. Затем «Образование», «Повышение квалификации и курсы», «Знание языков».'
      ],
      build: (d) => [
        { section: 'Контакты', items: [T('Телефон', d.cv.personal.phone), T('Email', d.cv.personal.email), T('Город проживания', d.cv.personal.city), T('Готовность к переезду', d.cv.personal.relocation || d.cond.relocation ? 'готов(а) к переезду' : 'не готов(а)')] },
        { section: 'Желаемая должность и зарплата', items: [T('Желаемая должность', d.doc.headline || d.cv.personal.headline), T('Зарплата', d.cond.salaryMin ? 'от ' + d.cond.salaryMin + ' ₽' : ''), T('График / формат работы', fmtWork(d.cond))] },
        ...expBlocks(d, (e) => [T('Название организации', e.company), T('Должность', e.role), T('Период работы', e.period), T('Обязанности и достижения', bullets(e.bullets), true)]),
        { section: 'Ключевые навыки', items: [T('Навыки (по одному тегом)', d.doc.skills.slice(0, 30).join('\n'), true)] },
        { section: 'Обо мне', items: [T('Текст', d.doc.summary, true)] },
        { section: 'Образование и курсы', items: [...eduItems(d), ...certItems(d)] },
        { section: 'Знание языков', items: [T('Языки', d.cv.languages.join('\n'), true)] }
      ]
    },
    {
      id: 'habr', name: 'Хабр Карьера', url: 'https://career.habr.com/',
      note: 'На Хабр Карьере один профиль. Важно выбрать специализацию и квалификацию, по ним вас находят рекрутёры.',
      steps: [
        'Войдите и откройте «Мой профиль» → «Редактировать».',
        'Заполните «Специализация», «Квалификация» (уровень), желаемую зарплату и формат работы.',
        'Блок «О себе» — вставьте summary.',
        'Блок «Навыки» — добавьте теги навыков (они участвуют в поиске).',
        'Блок «Опыт работы» → «Добавить»: компания, должность, период и описание.',
        'Заполните «Образование» и «Курсы».'
      ],
      build: (d) => [
        { section: 'Основное', items: [T('Специализация', d.doc.headline || d.cv.personal.headline), T('Желаемая зарплата', d.cond.salaryMin ? 'от ' + d.cond.salaryMin + ' ₽' : ''), T('Формат работы', fmtWork(d.cond)), T('Город', d.cv.personal.city)] },
        { section: 'О себе', items: [T('Текст', d.doc.summary, true)] },
        { section: 'Навыки', items: [T('Навыки (по одному)', d.doc.skills.slice(0, 30).join('\n'), true)] },
        ...expBlocks(d, (e) => [T('Компания', e.company), T('Должность', e.role), T('Период', e.period), T('Описание', bullets(e.bullets), true)]),
        { section: 'Образование и курсы', items: [...eduItems(d), ...certItems(d)] }
      ]
    },
    {
      id: 'superjob', name: 'SuperJob', url: 'https://www.superjob.ru/resume/create/',
      note: 'На SuperJob можно создавать несколько резюме. Заголовок резюме — это желаемая должность.',
      steps: [
        'Откройте «Резюме» → «Создать резюме».',
        'Укажите желаемую должность, зарплату, занятость и город.',
        'Добавьте опыт работы: организация, должность, период, обязанности и достижения.',
        'Заполните «Образование», «Навыки» и «О себе».',
        'Проверьте контакты и включите видимость для работодателей.'
      ],
      build: (d) => [
        { section: 'Желаемая работа', items: [T('Должность', d.doc.headline || d.cv.personal.headline), T('Зарплата', d.cond.salaryMin ? 'от ' + d.cond.salaryMin + ' ₽' : ''), T('Занятость / график', fmtWork(d.cond)), T('Город', d.cv.personal.city)] },
        ...expBlocks(d, (e) => [T('Организация', e.company), T('Должность', e.role), T('Период', e.period), T('Обязанности и достижения', bullets(e.bullets), true)]),
        { section: 'Образование и курсы', items: [...eduItems(d), ...certItems(d)] },
        { section: 'Навыки', items: [T('Навыки', d.doc.skills.slice(0, 30).join(', '), true)] },
        { section: 'О себе', items: [T('Текст', d.doc.summary, true)] },
        { section: 'Контакты', items: [T('Телефон', d.cv.personal.phone), T('Email', d.cv.personal.email)] }
      ]
    },
    {
      id: 'zarplata', name: 'Zarplata.ru', url: 'https://www.zarplata.ru/',
      note: 'Структура резюме на Zarplata.ru похожа на hh.ru: те же блоки и поля.',
      steps: [
        'Откройте «Мои резюме» → «Создать резюме».',
        'Заполните контакты, желаемую должность и зарплату.',
        'Добавьте опыт работы, ключевые навыки, образование и «О себе» по блокам ниже.'
      ],
      build: (d) => [
        { section: 'Контакты и желаемая работа', items: [T('Телефон', d.cv.personal.phone), T('Email', d.cv.personal.email), T('Город', d.cv.personal.city), T('Желаемая должность', d.doc.headline || d.cv.personal.headline), T('Зарплата', d.cond.salaryMin ? 'от ' + d.cond.salaryMin + ' ₽' : '')] },
        ...expBlocks(d, (e) => [T('Организация', e.company), T('Должность', e.role), T('Период', e.period), T('Обязанности и достижения', bullets(e.bullets), true)]),
        { section: 'Навыки', items: [T('Ключевые навыки', d.doc.skills.slice(0, 30).join('\n'), true)] },
        { section: 'О себе', items: [T('Текст', d.doc.summary, true)] },
        { section: 'Образование', items: [...eduItems(d), ...certItems(d)] }
      ]
    }
  ];
})();
