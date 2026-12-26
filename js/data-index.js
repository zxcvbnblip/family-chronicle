/* ==========================================================================
   ИНДЕКСАТОР ДАННЫХ, ФОРМУЛА ПОКОЛЕНИЙ (N - 2) И САМОПРОВЕРКА ЦЕЛОСТНОСТИ
   ========================================================================== */
(function (global) {
  'use strict';

  const DIRECT = global.FAMILY_DIRECT_ANCESTORS || [];
  const EXTENDED = global.FAMILY_EXTENDED_NODES || [];
  const ENCYC = global.FAMILY_ENCYCLOPEDIA || {};

  // Отмечаем признак прямого предка
  const directIds = new Set();
  for (const p of DIRECT) {
    p.isDirect = true;
    p.isCandidate = false;
    p.isExternalBranch = false;
    directIds.add(p.id);
  }
  for (const p of EXTENDED) {
    p.isDirect = false;
    p.isCandidate = Boolean(p.isCandidate || p.status === 'candidate');
    p.isExternalBranch = Boolean(p.isExternalBranch || p.status === 'external');
  }

  const ALL_PEOPLE = [...DIRECT, ...EXTENDED];
  const BY_ID = new Map();
  for (const p of ALL_PEOPLE) {
    BY_ID.set(p.id, p);
  }

  // Строим обратные связи: childrenIds, normalized spouseIds
  const CHILDREN_MAP = new Map();
  const SPOUSES_MAP = new Map();
  for (const p of ALL_PEOPLE) {
    CHILDREN_MAP.set(p.id, []);
    SPOUSES_MAP.set(p.id, new Set(p.spouseIds || []));
  }
  for (const p of ALL_PEOPLE) {
    if (p.fatherId && BY_ID.has(p.fatherId)) {
      CHILDREN_MAP.get(p.fatherId).push(p.id);
    }
    if (p.motherId && BY_ID.has(p.motherId)) {
      CHILDREN_MAP.get(p.motherId).push(p.id);
    }
    for (const sp of (p.spouseIds || [])) {
      if (SPOUSES_MAP.has(sp)) {
        SPOUSES_MAP.get(sp).add(p.id);
      }
    }
  }

  /**
   * Точная формула степеней родства для прямых предков:
   * Поколение 0: Вы • Составитель летописи
   * Поколение 1: Отец / Мать
   * Поколение 2: Дед / Бабушка
   * Поколение 3: Прадед / Прабабушка
   * Поколение 4: Прапрадед / Прапрабабушка
   * Поколение N >= 5: (N - 2)-кратный прадед / (N - 2)-кратная прабабушка
   */
  function getKinshipTitle(person) {
    if (person.roleLabel) return person.roleLabel;
    const g = person.gen;
    const isF = person.sex === 'F';
    if (!person.isDirect) {
      return person.isCandidate ? 'Кандидат на проверке' : 'Родственник (боковая ветвь)';
    }
    if (g === 0) return 'Вы • Составитель летописи';
    if (g === 1) return isF ? 'Мать' : 'Отец';
    if (g === 2) return isF ? 'Бабушка' : 'Дед';
    if (g === 3) return isF ? 'Прабабушка' : 'Прадед';
    if (g === 4) return isF ? 'Прапрабабушка' : 'Прапрадед';
    const k = g - 2;
    if (person.sharedGold) {
      return isF ? `Дважды ${k}-кратная прабабушка` : `Дважды ${k}-кратный прадед`;
    }
    return isF ? `${k}-кратная прабабушка` : `${k}-кратный прадед`;
  }

  function getGenBandLabel(g) {
    if (g === 0) return { short: 'Пок. 0', sub: 'Вы (1998)' };
    if (g === 1) return { short: 'Пок. 1', sub: 'Родители' };
    if (g === 2) return { short: 'Пок. 2', sub: 'Деды и бабушки' };
    if (g === 3) return { short: 'Пок. 3', sub: 'Прадеды' };
    if (g === 4) return { short: 'Пок. 4', sub: 'Прапрадеды' };
    return { short: `Пок. ${g}`, sub: `${g - 2}-кр. прадеды` };
  }

  const STATUS_META = {
    confirmed: { label: 'Подтверждено документом', short: 'Документ', cls: 'status-confirmed', icon: '✓' },
    vgd: { label: 'Архивная роспись ревизий', short: 'Роспись', cls: 'status-vgd', icon: '📜' },
    family: { label: 'Семейный архив', short: 'Семья', cls: 'status-family', icon: '⌂' },
    gap: { label: 'Белое пятно (ждёт архив)', short: 'Архив', cls: 'status-gap', icon: '○' },
    candidate: { label: 'Не факт (кандидат на проверке)', short: 'Не факт', cls: 'status-candidate', icon: '⚠' },
    external: { label: 'Ветка OlenaKaidalova (FS, 0 источников)', short: 'Ветка FS', cls: 'status-external', icon: '🟣' }
  };

  function getStatusMeta(person) {
    if (person.isExternalBranch) return STATUS_META.external;
    if (person.isCandidate) return STATUS_META.candidate;
    return STATUS_META[person.status] || STATUS_META.family;
  }

  function getSectorMeta(sectorId) {
    return (ENCYC.SECTORS || []).find(s => s.id === sectorId) || ENCYC.SECTORS[0];
  }

  function getRelations(personId) {
    const p = BY_ID.get(personId);
    if (!p) return { parents: [], spouses: [], siblings: [], children: [], attached: [], lineage: [] };
    const parents = [];
    if (p.fatherId && BY_ID.has(p.fatherId)) parents.push(BY_ID.get(p.fatherId));
    if (p.motherId && BY_ID.has(p.motherId)) parents.push(BY_ID.get(p.motherId));

    const spouses = Array.from(SPOUSES_MAP.get(p.id) || [])
      .map(id => BY_ID.get(id))
      .filter(Boolean);

    const children = (CHILDREN_MAP.get(p.id) || [])
      .map(id => BY_ID.get(id))
      .filter(Boolean);

    // Братья и сёстры (общий отец или общая мать)
    const sibSet = new Set();
    for (const par of parents) {
      for (const cid of (CHILDREN_MAP.get(par.id) || [])) {
        if (cid !== p.id) sibSet.add(cid);
      }
    }
    const siblings = Array.from(sibSet).map(id => BY_ID.get(id)).filter(Boolean);

    // Привязанные кандидаты / цель гипотезы
    const attached = [];
    if (p.attachToId && BY_ID.has(p.attachToId)) {
      attached.push({ person: BY_ID.get(p.attachToId), dir: 'target', label: p.attachLabel || 'Связанный предок' });
    }
    for (const other of ALL_PEOPLE) {
      if (other.attachToId === p.id) {
        attached.push({ person: other, dir: 'candidate', label: other.attachLabel || 'Кандидат на проверке' });
      }
    }

    // Архивный мост поколений (прямой родоначальник ↔ прямой потомок через неисследованные ревизии)
    const lineage = [];
    if (p.lineageAncestorId && BY_ID.has(p.lineageAncestorId)) {
      lineage.push({
        person: BY_ID.get(p.lineageAncestorId),
        dir: 'ancestor',
        tag: 'Родоначальник',
        label: p.lineageBridgeLabel || 'Прямой родоначальник (через архивный мост)'
      });
    }
    for (const other of ALL_PEOPLE) {
      if (other.lineageAncestorId === p.id) {
        lineage.push({
          person: other,
          dir: 'descendant',
          tag: 'Прямой потомок',
          label: other.lineageBridgeLabel || 'Прямой потомок (через архивный мост)'
        });
      }
    }

    return { parents, spouses, siblings, children, attached, lineage };
  }

  // Строгий аудит целостности данных при старте
  function runIntegrityAudit() {
    const issues = [];
    const seen = new Set();

    // 1. Уникальность ID, валидность ссылок и строгая пошаговость поколений (без фейковых карточек-переписей!)
    for (const p of ALL_PEOPLE) {
      if (seen.has(p.id)) issues.push(`Дубликат ID: ${p.id}`);
      seen.add(p.id);
      if (p.sex === 'U') issues.push(`Неперсональная карточка в древе: ${p.id}`);
      if (p.fatherId) {
        if (!BY_ID.has(p.fatherId)) issues.push(`Не найден fatherId ${p.fatherId} у ${p.id}`);
        else if (BY_ID.get(p.fatherId).gen !== p.gen + 1) issues.push(`Скачок поколений fatherId у ${p.id}`);
      }
      if (p.motherId) {
        if (!BY_ID.has(p.motherId)) issues.push(`Не найден motherId ${p.motherId} у ${p.id}`);
        else if (BY_ID.get(p.motherId).gen !== p.gen + 1) issues.push(`Скачок поколений motherId у ${p.id}`);
      }
      for (const sp of (p.spouseIds || [])) {
        if (!BY_ID.has(sp)) issues.push(`Не найден spouseId ${sp} у ${p.id}`);
      }
      if (p.attachToId && !BY_ID.has(p.attachToId)) issues.push(`Не найден attachToId ${p.attachToId} у ${p.id}`);
      if (p.lineageAncestorId && !BY_ID.has(p.lineageAncestorId)) issues.push(`Не найден lineageAncestorId ${p.lineageAncestorId} у ${p.id}`);
    }

    // 2. Контроль отсутствия выдуманных дат у современной родни
    const mustBeEmptyDates = [
      'E_BOGD_EVG', 'E_VIT_BORIS', 'E_VIT_EK', 'E_VIT_AN', 'E_VIT_IL',
      'E_NIL_ANDR', 'E_NIL_POL', 'E_NIL_UL',
      'E_PSHENO_ANTON', 'E_KHAB_SERG', 'E_KHAB_LYUD', 'E_NEST_DMIT'
    ];
    for (const id of mustBeEmptyDates) {
      const p = BY_ID.get(id);
      if (!p || (p.dates && p.dates.trim() !== '')) {
        issues.push(`Нарушение запрета на выдуманную дату у ${id}`);
      }
    }

    // 3. Контроль чёрного списка (0 отсеянных тёзок в древе)
    const bannedSnippets = ['25.12.1942', 'Аристово', 'Лунданка', 'Лозное', 'Лукоянович', 'Изосимов', 'Фома Сергеев'];
    for (const p of ALL_PEOPLE) {
      const nameStr = p.name || '';
      for (const ban of bannedSnippets) {
        if (nameStr.includes(ban)) issues.push(`В древе найден отсеянный тёзка: ${nameStr}`);
      }
    }

    // 4. Контроль девичьих фамилий в основном древе (Шадрина у I115 доказана сканом 31.01.1830; Маргасова у I184 — обыском 30.01.1822, DGS 007486312 к. 807)
    const elena = BY_ID.get('I115');
    if (elena && /Севрюг/i.test(elena.name)) issues.push('Ложная фамилия Севрюгина в основном имени I115');
    const semyon = BY_ID.get('I10');
    if (semyon && /Севаст/i.test(semyon.name)) issues.push('Недоказанное отчество в основном имени I10');

    // 5. Проверка формулы поколений
    if (BY_ID.get('I33')?.gen !== 14) issues.push('Фёдор Баев должен быть в Пок. 14');
    if (BY_ID.get('I144')?.gen !== 15) issues.push('Макар Тепляков должен быть в Пок. 15');
    if (BY_ID.get('I51')?.gen !== 11 || BY_ID.get('I44')?.gen !== 11) issues.push('Общие предки Неклюдовых должны быть в Пок. 11');

    return {
      ok: issues.length === 0,
      issues,
      counts: {
        direct: DIRECT.length,
        extendedConfirmed: EXTENDED.filter(p => !p.isCandidate && !p.isExternalBranch).length,
        external: EXTENDED.filter(p => p.isExternalBranch).length,
        candidates: EXTENDED.filter(p => p.isCandidate).length,
        total: ALL_PEOPLE.length,
        elizavetas: (ENCYC.ELIZAVETAS_22 || []).length,
        families24: (ENCYC.FAMILIES_24 || []).length,
        places: (ENCYC.ATLAS_PLACES || []).length
      }
    };
  }

  global.FAMILY_DB = {
    DIRECT,
    EXTENDED,
    ALL_PEOPLE,
    BY_ID,
    CHILDREN_MAP,
    SPOUSES_MAP,
    ENCYC,
    STATUS_META,
    getKinshipTitle,
    getGenBandLabel,
    getStatusMeta,
    getSectorMeta,
    getRelations,
    runIntegrityAudit
  };
})(window);
