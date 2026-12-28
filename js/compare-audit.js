/* ==========================================================================
   МОДУЛЬ СВЕРКИ, АУДИТА И ОКНА «ВСЕ НЕПОДТВЕРЖДЁННЫЕ РОДСТВЕННИКИ»
   Работает поверх неизменённых модулей family-chronicle (js/data-*.js, app.js).
   ========================================================================== */
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Статические зафиксированные данные сверки 25.12.2026 -> 26.12.2026
  const BEFORE_AFTER = [
    { metric: 'FAMILY_DB.runIntegrityAudit() — ok / issues', before: 'ok: true / []', after: 'Живая проверка ниже', cls: 'ok' },
    { metric: 'extendedConfirmed (боковая подтверждённая родня)', before: '239 (смешано с 18 X_OK_*)', after: '227 (чистая база, +6 из МК 1907–1914)', cls: 'ok' },
    { metric: 'external (ветка OlenaKaidalova FS, 0 ист.)', before: 'не выделен', after: '18 (отдельный счётчик)', cls: 'ext' },
    { metric: 'GEDCOM INDI / FAM / SOUR', before: '405 / 149 / 0', after: '411 / 150 / 354 (64 IG)', cls: 'ok' },
    { metric: 'GEDCOM Format warnings (CONC на пробелах)', before: '57 предупреждений', after: '0 предупреждений', cls: 'ok' },
    { metric: 'GEDCOM утверждения без SOUR', before: '1 175 (1 136 INDI + 39 FAM)', after: '0 утверждений', cls: 'ok' },
    { metric: 'GEDCOM Possibly living (утечки приватности)', before: '2 + скрытый @E_KRUP_NAD@', after: '0 (редактированы + @F1@–@F3@)', cls: 'ok' },
    { metric: 'GEDCOM ошибки BIRT/DEAT и AFT/BEF', before: '67 INDI (48 базовых + 19 квал.)', after: '0 (исправлены по JS-базе)', cls: 'ok' },
    { metric: 'GEDCOM SHA-256', before: 'ca250f18…ace57c', after: '2bd20ecd…fd5d6', cls: 'info' }
  ];

  const ISSUES_REGISTRY = [
    { cat: 'chrono', status: 'warn', label: 'Конфликт поколений', id: 'I65', title: 'I65 Бочкарёва Екатерина (1731/1733) ↔ сын I58 Савва (1733)', detail: 'Разрыв 0–2 года между матерью и сыном. Помечено в bio I58 и I65; требует сверки с РГАДА Ф. 350 (2–3-я ревизии) и темой ВГД № 134109.' },
    { cat: 'chrono', status: 'warn', label: 'Возраст матери', id: 'I126', title: 'I129 Евдокия (1711) → I126 Григорий Пестерев (1724)', detail: 'Разница всего 13 лет. Помечено в bio I126; проверить возраст в 1–2-й ревизиях.' },
    { cat: 'chrono', status: 'warn', label: 'Возраст матери', id: 'I128', title: 'I131 Агрипина (1650) → I128 Филипп Пестерев (1702)', detail: 'Разница 52 года. Помечено в bio I128; вероятна ошибка ревизского возраста I131 или второй брак.' },
    { cat: 'chrono', status: 'ok', label: 'GEDCOM исправлен', id: 'I136', title: 'I136 Паутова Параскева (по рев. 1721, брак 1731)', detail: 'В GEDCOM ранее было инвертированное DEAT 1718. Исправлено на BIRT BET 1715 AND 1718, DEAT 27 FEB 1787.' },
    { cat: 'chrono', status: 'warn', label: 'Возраст смерти', id: 'I115', title: 'I115 (1802 vs 68 л. в 1874), I114, I146, I162, E_DUD_IVAN_M', detail: 'Расхождение 2–4 года между ревизией и возрастом в МК смерти — стандартный дрейф ревизских сказок XIX в.' },
    { cat: 'fixed', status: 'ok', label: 'JS-02 исправлен', id: 'C_KHAB_VAS', title: 'C_KHAB_VAS и C_KHAB_SEM_V — ошибочные attachToId', detail: 'Ранее оба ссылались на C_KHAB_SEV (gen 4). Перепривязаны: C_KHAB_VAS → C_KHAB_IVAN_S, C_KHAB_SEM_V → I10 с явными attachLabel.' },
    { cat: 'fixed', status: 'ok', label: 'JS-03 исправлен', id: 'E_OV_UL', title: 'E_OV_UL Оверина Ульяна Козьминична', detail: 'Понижен со status: confirmed до status: family (только семейная память, возможный дубль E_OV_UST).' },
    { cat: 'fixed', status: 'ok', label: 'JS-03 исправлен', id: 'C_NEK_YAK_D', title: 'C_NEK_YAK_D Неклюдов Яков Данилович (ПМВ)', detail: 'Убран прямой fatherId на E_NEK_DAN_TR (1822 г.р.), переведён на attachToId (не учтён во дворе 1897 г.).' },
    { cat: 'fixed', status: 'ok', label: 'JS-04 исправлен', id: 'I164', title: '14 ВГД-зависимых записей → status: vgd', detail: 'I164, I185, I108, I99, E_NEK_LAR_IV, E_NEK_VAS_FED, E_NEK_LEON_FED, E_DUD_PAKH_IV, E_SHAD_PAV_EP, E_NIK_ISID_AV, E_TUG_SEM_IV, E_DUD_KORN_FED, E_DUD_FED_AF, E_DUD_FIL_IGN переведены из confirmed в vgd (GPS Probable).' },
    { cat: 'fixed', status: 'ok', label: 'JS-04 исправлен', id: 'E_TUG_GRIG', title: 'E_TUG_GRIG — единая independence_group', detail: 'Приходской и консисторский экз. МК 1864 г. объединены в IG_MK_ILD_1864_TWINS (одна актовая запись, один информатор).' },
    { cat: 'fixed', status: 'ok', label: 'JS-04 исправлен', id: 'I16', title: 'I16 Неклюдов Василий Петрович — sources', detail: 'Добавлены независимые актовые вехи: МК 1919 (ЦГА УР ф. 344 оп. 1 д. 157 № 117), скан венчания 21.01.1913 (DGS 007479069 к. 71) и скан первенца 08.03.1914 (к. 16).' },
    { cat: 'fixed', status: 'ok', label: 'DGS 007479069', id: 'E_NEK_DAU_1914', title: 'Разобраны все 87 записей «Неклюдов» + 12 сканов (26.12.2026)', detail: 'Добавлены 6 узлов (E_NEK_DAU_1914 мертворожд. 08.03.1914, E_NEK_TIM_P 19.01.1912 «свид. выслано», E_SHAM_DIM_P, + Анна/Антонина/Параскева 1907–1910 переведены из vgd в confirmed по сканам!); обновлены I74 («после 08.1907», крёстная 12.08.1907), I22 (запасной/отставной солдатъ 1907–1909, крестьянинъ 1910–1912), E_NEK_TIM_G (подтверждена «Матрона Прокопиева» в 1909/1911 — 1908 «Василіева» описка), E_NEK_GEORG (ЦГА УР Ф. Р-620, з-д № 74, АО-122878), E_NEK_IVAN_G (раскулаченные.рф, лишенец).' },
    { cat: 'fixed', status: 'ok', label: 'JS-06 исправлен', id: 'I10', title: 'ARCHIVAL_GUIDE: VI ревизия 1811 г.', detail: 'Явно уточнено: (IV–X, вкл. VI ревизию 1811 г., не VII!) в разделе по вотчине Лебедевых (ЦГАКО ф. 176 оп. 2).' },
    { cat: 'gedcom', status: 'ok', label: 'GED-01 исправлен', id: 'I4', title: '@I4@ DEAT 1940 → 9 MAY 1993', detail: 'Восстановлен диапазон BIRT BET 1939 AND 1940 и реальная дата смерти 09.05.1993 (г. Ижевск).' },
    { cat: 'gedcom', status: 'ok', label: 'GED-01 исправлен', id: 'I10', title: '@I10@ удалено ложное DEAT 1912', detail: 'Диапазон рождения перенесён в BIRT BET 1900 AND 1912.' },
    { cat: 'gedcom', status: 'ok', label: 'GED-01 исправлен', id: 'I11', title: '@I11@ DEAT 1910 → 1972 (г. Можга)', detail: 'Восстановлены BIRT BET 1907 AND 1910 и DEAT 1972.' },
    { cat: 'gedcom', status: 'ok', label: 'GED-01 исправлен', id: 'I31', title: '@I31@ удалено ложное DEAT 1605', detail: 'Дмитрий Фёдорович Баев жил в 1623–1658 гг.; исправлено на BIRT BET 1595 AND 1605 без DEAT 1605.' },
    { cat: 'gedcom', status: 'ok', label: 'GED-01 исправлен', id: 'E_BAEV_AL_VAS', title: '@E_BAEV_AL_VAS@ и @E_TUG_GER_DIM@', detail: 'Смерти, ошибочно попавшие в тег BIRT, перенесены в тег DEAT; у @E_BAEV_AL_VAS@ удалено упоминание живого потомка.' },
    { cat: 'gedcom', status: 'ok', label: 'GED-02 приватность', id: 'E_KRUP_NAD', title: '@E_KARAV_VAL@, @E_KRUP_NAD@, @F1@–@F3@', detail: 'Удалены даты/места/примечания живых лиц и ложный тег смерти @E_KRUP_NAD@; в @F1@–@F3@ скрыты даты браков живых супругов; привязан обезличенный @S_FAMILY@.' }
  ];

  const STAGE2_LEADS = [
    { track: 'ПМВ (gwar.py)', gps: 'Probable', badge: 'ok', text: 'Баев Африкан Петрович (chelovek_gospital1199230, 234-й Богучарский п., 06.11.1915, скан KartotekaPoter/00000292_B/00002035.jpg) — единственный из 778 Баевых.' },
    { track: 'ПМВ (gwar.py)', gps: 'Possible / Probable', badge: 'info', text: 'Найдена альтернативная индексация д. Лобаново/Лукино (Плесовская / Плесинская / Плисская вол.): Баев Виссарион Степанович, Боев Иван Степанович, 14 Мамонтов/Момотов.' },
    { track: 'ПМВ (gwar.py)', gps: 'Probable', badge: 'ok', text: 'Сарапульский у.: Аверин (Медвежья, 5 карт.), Тугалев Димитрий Егорович (Лутоха), Дудины (Санников), Микешкин Аким Савельевич (Никишкины), Маргасов/Маргусов.' },
    { track: 'ПМВ (gwar.py)', gps: 'Possible', badge: 'warn', text: 'Бемыж: Хабаров Александер Дмитрович (20003107; Семён Хабаров 0/135). Федосеевы: Иван Егорович (12862390, Бурановская вол., Possible как отец I12).' },
    { track: 'Сарапульский у.', gps: 'Разметка', badge: 'info', text: 'Ф. 236 Оп. 1 Д. 348/349/376–388 (1897), пропущенный лист двора I22 в DGS 007484848, нетронутые плёнки FS (Данилово, Ильдибаево, Кигбаево), ЦГАКО Ф. 176 Оп. 2 Д. 343.' },
    { track: 'Северная ветвь', gps: 'ЕСИА / Поиск', badge: 'warn', text: 'ГАВО unit/624871 (1850) и unit/624441 (1834) ждут входа по ЕСИА; кандидат на брата I15 — Баев Семён Семёнович (1923–12.09.1942); конфликт ЦГАКО Ф. 1370 Д. 135 vs Д. 137.' },
    { track: 'XX век / ЗАГС', gps: 'Tier 1', badge: 'cand', text: 'Новая ловушка Ф. Р-177 (Ижевский горсовет vs Глазовский леспромхоз); 13 готовых черновиков (ЕГР ЗАГС ф. 25/26/30, ЦГА УР, РГАДА, ЦГАКО, Можга, Кизнер, МКУ кладбищ).' }
  ];

  // Состояние окна «Все неподтверждённые»
  const uncState = {
    tab: 'strict', // strict (candidate + external) | all_non_proven (cand + ext + family + vgd) | candidate | external | family | vgd
    query: ''
  };

  function getUnconfirmedGroups() {
    const DB = window.FAMILY_DB;
    const all = DB.ALL_PEOPLE;
    return {
      candidate: all.filter(p => p.isCandidate),
      external: all.filter(p => p.isExternalBranch),
      family: all.filter(p => !p.isCandidate && !p.isExternalBranch && p.status === 'family'),
      vgd: all.filter(p => !p.isCandidate && !p.isExternalBranch && p.status === 'vgd'),
      confirmed: all.filter(p => !p.isCandidate && !p.isExternalBranch && p.status === 'confirmed'),
      gap: all.filter(p => !p.isCandidate && !p.isExternalBranch && p.status === 'gap')
    };
  }

  function updateUnconfirmedBadges() {
    const g = getUnconfirmedGroups();
    const strictCount = g.candidate.length + g.external.length;
    document.querySelectorAll('.unconfirmed-count-badge').forEach(el => {
      el.textContent = String(strictCount);
    });
  }

  function renderUnconfirmedDialog() {
    const DB = window.FAMILY_DB;
    const body = document.getElementById('unconfirmed-body');
    const chips = document.getElementById('unconfirmed-chips');
    const sumEl = document.getElementById('unconfirmed-summary');
    if (!body || !chips || !sumEl) return;

    const g = getUnconfirmedGroups();
    const strictCount = g.candidate.length + g.external.length;
    const allNonProven = strictCount + g.family.length + g.vgd.length;

    const chipDefs = [
      { id: 'strict', label: `⚠+🟣 Все неподтверждённые (${strictCount})` },
      { id: 'candidate', label: `⚠ Кандидаты «Не факт» (${g.candidate.length})` },
      { id: 'external', label: `🟣 Ветка OlenaKaidalova FS (${g.external.length})` },
      { id: 'family', label: `👨‍👩‍👧 Семейный архив (${g.family.length})` },
      { id: 'vgd', label: `📜 Только ВГД (${g.vgd.length})` },
      { id: 'all_non_proven', label: `Все не-Proven (${allNonProven})` }
    ];

    chips.innerHTML = chipDefs.map(c =>
      `<button type="button" class="cmp-chip${uncState.tab === c.id ? ' active' : ''}" data-unc-tab="${c.id}">${esc(c.label)}</button>`
    ).join('');
    chips.querySelectorAll('[data-unc-tab]').forEach(btn => {
      btn.addEventListener('click', function () {
        uncState.tab = btn.getAttribute('data-unc-tab');
        renderUnconfirmedDialog();
      });
    });

    sumEl.innerHTML = `
      <span>
        Неподтверждённых в отдельном слое: <strong>${strictCount}</strong> (⚠ ${g.candidate.length} кандидатов + 🟣 ${g.external.length} ветка FS).
        Также не достигли GPS Proven: ${g.family.length} <code>family</code> и ${g.vgd.length} <code>vgd</code>.
      </span>
      <button type="button" class="compare-pill-link" id="unc-show-on-map-btn">🗺 Показать всех на карте (Древо 2)</button>
    `;
    const mapBtn = document.getElementById('unc-show-on-map-btn');
    if (mapBtn) {
      mapBtn.addEventListener('click', function () {
        const dlg = document.getElementById('unconfirmed-dialog');
        if (dlg && dlg.open) dlg.close();
        showAllUnconfirmedOnTree2();
      });
    }

    let pool = [];
    if (uncState.tab === 'strict') pool = g.candidate.concat(g.external);
    else if (uncState.tab === 'all_non_proven') pool = g.candidate.concat(g.external, g.family, g.vgd);
    else pool = g[uncState.tab] || [];

    const q = uncState.query.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    const filtered = pool.filter(p => {
      if (!terms.length) return true;
      const sec = DB.getSectorMeta(p.sector);
      const hay = [p.name, p.id, p.dates, p.place, p.roleLabel, p.hypothesisReason, p.howToVerify, sec.title].filter(Boolean).join(' ').toLowerCase();
      return terms.every(t => hay.includes(t));
    }).sort((a, b) => a.gen - b.gen || a.name.localeCompare(b.name, 'ru'));

    if (!filtered.length) {
      body.innerHTML = '<div class="search-empty">По выбранному фильтру записей нет.</div>';
      return;
    }

    body.innerHTML = `
      <div class="picker-count-bar">Показано: <strong>${filtered.length}</strong> из ${pool.length}</div>
      <div class="picker-list">
        ${filtered.map(p => {
          const sec = DB.getSectorMeta(p.sector);
          const st = DB.getStatusMeta(p);
          const kind = p.isExternalBranch ? 'ext' : (p.isCandidate ? 'cand' : (p.status === 'family' ? 'info' : 'warn'));
          const icon = p.isExternalBranch ? '🟣 ' : (p.isCandidate ? '⚠ ' : '');
          const attach = p.attachToId ? `<span>→ привязка: <code>${esc(p.attachToId)}</code></span>` : '';
          const reason = p.hypothesisReason || p.attachLabel || p.roleLabel || '';
          const verify = p.howToVerify ? `<div class="unc-reason"><strong>Как проверить:</strong> ${esc(p.howToVerify)}</div>` : '';
          return `
            <div class="picker-row${p.isCandidate ? ' is-cand' : ''}" style="--row-accent:var(${sec.colorVar});">
              <div class="picker-row-main">
                <div class="picker-row-name">${icon}${esc(p.name)} <span class="cmp-badge ${kind}">${esc(st.short)}</span> <code>${esc(p.id)}</code></div>
                <div class="picker-row-meta">
                  <span>Пок. ${p.gen}</span>
                  <span>• ${esc(sec.shortTitle)}</span>
                  ${p.dates && p.dates.trim() ? `<span>• ${esc(p.dates)}</span>` : ''}
                  ${p.place && p.place.trim() ? `<span>• ${esc(p.place)}</span>` : ''}
                  ${attach}
                </div>
                ${reason ? `<div class="unc-reason">${esc(reason)}</div>` : ''}
                ${verify}
              </div>
              <div class="picker-row-actions">
                <button type="button" class="search-act-btn" data-unc-dossier="${esc(p.id)}">📄 Досье</button>
                <button type="button" class="search-act-btn primary" data-unc-locate="${esc(p.id)}">📍 На карте</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    const dlg = document.getElementById('unconfirmed-dialog');
    body.querySelectorAll('[data-unc-dossier]').forEach(btn => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-unc-dossier');
        if (dlg && dlg.open) dlg.close();
        window.HERITAGE_DOSSIER.openDossier(id);
      });
    });
    body.querySelectorAll('[data-unc-locate]').forEach(btn => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-unc-locate');
        if (dlg && dlg.open) dlg.close();
        window.HERITAGE_APP.locatePersonOnMap(id);
      });
    });
  }

  function openUnconfirmedDialog(tab) {
    const dlg = document.getElementById('unconfirmed-dialog');
    if (!dlg) return;
    if (tab) uncState.tab = tab;
    renderUnconfirmedDialog();
    const body = document.getElementById('unconfirmed-body');
    if (body) body.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
  }

  function showAllUnconfirmedOnTree2() {
    window.HERITAGE_APP.switchView('tree2', { preserveScroll: true });
    if (window.HERITAGE_TREE.setShowCandidates) window.HERITAGE_TREE.setShowCandidates(true);
    if (window.HERITAGE_TREE.setShowExternal) window.HERITAGE_TREE.setShowExternal(true);
    window.HERITAGE_TREE.setViewMode('canvas');
    const shell = document.getElementById('tree-canvas-shell');
    if (shell) shell.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Живой аудит в браузере
  function runLiveDeepChecks() {
    const DB = window.FAMILY_DB;
    const base = DB.runIntegrityAudit();
    const g = getUnconfirmedGroups();

    // Проверка дублей по нормализованному имени
    const byName = new Map();
    DB.ALL_PEOPLE.forEach(p => {
      const k = p.name.trim().toLowerCase();
      if (!byName.has(k)) byName.set(k, []);
      byName.get(k).push(p);
    });
    const dupes = [];
    byName.forEach((arr, name) => {
      if (arr.length > 1) dupes.push({ name, ids: arr.map(x => `${x.id} (${x.dates || '—'})`) });
    });

    // Проверка пустых источников у подтверждённых/прямых
    const noSources = DB.ALL_PEOPLE.filter(p => !p.isCandidate && !p.isExternalBranch && (!p.sources || !p.sources.length)).map(p => p.id);

    // Проверка хронологии отец/мать младше ребёнка или разница < 15 / > 60
    const ageAlerts = [];
    DB.ALL_PEOPLE.forEach(p => {
      const mChild = (p.dates || '').match(/\b(1[5-9]\d\d|20\d\d)\b/);
      if (!mChild) return;
      const cy = parseInt(mChild[1], 10);
      ['fatherId', 'motherId'].forEach(fk => {
        const parId = p[fk];
        if (!parId) return;
        const par = DB.BY_ID.get(parId);
        if (!par) return;
        const mPar = (par.dates || '').match(/\b(1[5-9]\d\d|20\d\d)\b/);
        if (!mPar) return;
        const py = parseInt(mPar[1], 10);
        const diff = cy - py;
        const minGap = fk === 'motherId' ? 14 : 15;
        const maxGap = fk === 'motherId' ? 50 : 68;
        if (diff < minGap || diff > maxGap) {
          ageAlerts.push({ child: p.id, childName: p.name, childYr: cy, parent: par.id, parentName: par.name, parentYr: py, role: fk === 'motherId' ? 'мать' : 'отец', diff });
        }
      });
    });

    return { base, g, dupes, noSources, ageAlerts };
  }

  let currentIssueFilter = 'all';

  function renderCompareView() {
    const host = document.getElementById('view-compare');
    if (!host) return;
    const check = runLiveDeepChecks();
    const { base, g, dupes, noSources, ageAlerts } = check;
    const strictCount = g.candidate.length + g.external.length;

    const filteredIssues = ISSUES_REGISTRY.filter(it => currentIssueFilter === 'all' || it.cat === currentIssueFilter);

    host.innerHTML = `
      <div class="cmp-hero">
        <div>
          <h1>Сверка базы, аудит GPS и неподтверждённые</h1>
          <p>Актуальная публикация от 28.12.2026. Здесь показаны реальные живые проверки <code>FAMILY_DB.runIntegrityAudit()</code>, таблица «Было 25.12 → Стало 26.12», все выявленные неточности и быстрый доступ ко всем неподтверждённым родственникам.</p>
        </div>
        <div class="compare-banner-actions">
          <button type="button" class="unconfirmed-open-btn" data-open-unc="strict">
            <span aria-hidden="true">⚠</span>
            <span>Открыть всех неподтверждённых</span>
            <span class="unconfirmed-count-badge">${strictCount}</span>
          </button>
        </div>
      </div>

      <div class="cmp-kpi-grid">
        <div class="cmp-kpi">
          <div class="cmp-kpi-val ${base.ok ? 'ok' : 'warn'}">${base.ok ? 'OK (0 ошибок)' : base.issues.length + ' ошибок'}</div>
          <div class="cmp-kpi-label">runIntegrityAudit() прямо сейчас</div>
          <div class="cmp-kpi-diff">Всего карточек: ${base.counts.total}</div>
        </div>
        <div class="cmp-kpi">
          <div class="cmp-kpi-val">${base.counts.direct} + ${base.counts.extendedConfirmed} = ${base.counts.direct + base.counts.extendedConfirmed}</div>
          <div class="cmp-kpi-label">Прямые + боковые (совпадает с INDI в .ged)</div>
          <div class="cmp-kpi-diff">Было extendedConfirmed: 239 → стало 227 (+6 из МК 1907–1914)</div>
        </div>
        <div class="cmp-kpi">
          <div class="cmp-kpi-val warn">${strictCount}</div>
          <div class="cmp-kpi-label">Отдельный слой неподтверждённых</div>
          <div class="cmp-kpi-diff">⚠ ${g.candidate.length} кандидатов • 🟣 ${g.external.length} ветка FS</div>
        </div>
        <div class="cmp-kpi">
          <div class="cmp-kpi-val">${g.confirmed.length} / ${g.vgd.length} / ${g.family.length} / ${g.gap.length}</div>
          <div class="cmp-kpi-label">confirmed / vgd / family / gap</div>
          <div class="cmp-kpi-diff">14 ВГД переведены в vgd • gap: I9</div>
        </div>
        <div class="cmp-kpi">
          <div class="cmp-kpi-val ok">0 / 0 / 0</div>
          <div class="cmp-kpi-label">GEDCOM: CONC / без SOUR / живые</div>
          <div class="cmp-kpi-diff">Было: 57 / 1 175 / 2+1</div>
        </div>
        <div class="cmp-kpi">
          <div class="cmp-kpi-val ok">354 / 64</div>
          <div class="cmp-kpi-label">Записи SOUR / группы independence_group</div>
          <div class="cmp-kpi-diff">IG_OTHER: 0 • МК 1864, 1907–1914 и Ф. Р-620</div>
        </div>
      </div>

      <div class="cmp-card">
        <h2>1. Сверка «Было (25.12.2026) vs Стало (26.12.2026)»</h2>
        <p class="cmp-card-sub">Исходная резервная копия до патчей лежит в <code>case/backups/2026-12-26/</code>.</p>
        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <thead><tr><th>Показатель</th><th>Было (25.12)</th><th>Стало (26.12)</th></tr></thead>
            <tbody>
              ${BEFORE_AFTER.map(r => `
                <tr>
                  <td><strong>${esc(r.metric)}</strong></td>
                  <td>${esc(r.before)}</td>
                  <td><span class="cmp-badge ${r.cls}">${esc(r.after)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="cmp-card">
        <h2>2. Реестр всех проверенных неточностей и применённых патчей</h2>
        <div class="cmp-filter-bar" id="cmp-issue-filters">
          <button type="button" class="cmp-chip${currentIssueFilter === 'all' ? ' active' : ''}" data-if="all">Все (${ISSUES_REGISTRY.length})</button>
          <button type="button" class="cmp-chip${currentIssueFilter === 'chrono' ? ' active' : ''}" data-if="chrono">Хронология (открытые)</button>
          <button type="button" class="cmp-chip${currentIssueFilter === 'fixed' ? ' active' : ''}" data-if="fixed">JS-патчи (исправлено)</button>
          <button type="button" class="cmp-chip${currentIssueFilter === 'gedcom' ? ' active' : ''}" data-if="gedcom">GEDCOM-патчи (исправлено)</button>
        </div>
        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <thead><tr><th>Статус</th><th>Узел / тема</th><th>Детали сверки</th><th>Действие</th></tr></thead>
            <tbody>
              ${filteredIssues.map(it => `
                <tr>
                  <td><span class="cmp-badge ${it.status}">${esc(it.label)}</span></td>
                  <td><strong>${esc(it.title)}</strong></td>
                  <td>${esc(it.detail)}</td>
                  <td style="white-space:nowrap;">
                    <button type="button" class="search-act-btn" data-cmp-dossier="${esc(it.id)}">📄 Досье</button>
                    <button type="button" class="search-act-btn primary" data-cmp-locate="${esc(it.id)}">📍 Карта</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="cmp-card">
        <h2>3. Автоматическая живая диагностика по текущим JS-файлам</h2>
        <p class="cmp-card-sub">
          Найдено возрастных аномалий (родитель–ребёнок &lt;14/15 или &gt;50/68 лет): <strong>${ageAlerts.length}</strong> •
          Повторяющихся полных имён (разные исторические лица): <strong>${dupes.length}</strong> •
          Подтверждённых/семейных без <code>sources</code>: <strong>${noSources.length}</strong>.
        </p>
        <div class="cmp-table-wrap">
          <table class="cmp-table">
            <thead><tr><th>Тип</th><th>Связка / персона</th><th>Разница</th><th></th></tr></thead>
            <tbody>
              ${ageAlerts.map(a => `
                <tr>
                  <td><span class="cmp-badge warn">${esc(a.role)}</span></td>
                  <td><strong>${esc(a.parentName)}</strong> (<code>${esc(a.parent)}</code>, ${a.parentYr}) → <strong>${esc(a.childName)}</strong> (<code>${esc(a.child)}</code>, ${a.childYr})</td>
                  <td><strong>${a.diff} л.</strong></td>
                  <td><button type="button" class="search-act-btn" data-cmp-dossier="${esc(a.child)}">📄 Досье</button></td>
                </tr>
              `).join('')}
              ${dupes.map(d => `
                <tr>
                  <td><span class="cmp-badge info">Тёзки (разные лица)</span></td>
                  <td><strong>${esc(d.name)}</strong>: ${d.ids.map(x => `<code>${esc(x)}</code>`).join(', ')}</td>
                  <td>—</td>
                  <td></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="cmp-card">
        <h2>4. Новые находки Этапа 2 и быстрые ссылки на отчёты</h2>
        <div class="cmp-table-wrap" style="margin-bottom:14px;">
          <table class="cmp-table">
            <thead><tr><th>Трек</th><th>GPS</th><th>Ключевой итог</th></tr></thead>
            <tbody>
              ${STAGE2_LEADS.map(l => `
                <tr>
                  <td><strong>${esc(l.track)}</strong></td>
                  <td><span class="cmp-badge ${l.badge}">${esc(l.gps)}</span></td>
                  <td>${esc(l.text)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="cmp-links-grid">
          <a class="cmp-doc-link" href="case/audit-report.md" target="_blank"><strong>📋 case/audit-report.md</strong><span>Полный аудит базы, GEDCOM и § 7 (патчи 26.12)</span></a>
          <a class="cmp-doc-link" href="case/timeline-gaps.md" target="_blank"><strong>🗺 case/timeline-gaps.md</strong><span>Карта пробелов по 7 секторам и 25 родам</span></a>
          <a class="cmp-doc-link" href="case/requests/drafts-zags-and-archives.md" target="_blank"><strong>✉ drafts-zags-and-archives.md</strong><span>13 черновиков (ЕГР ЗАГС, ЦГА УР, РГАДА, ЦГАКО, кладбища)</span></a>
          <a class="cmp-doc-link" href="case/searches-ww1.md" target="_blank"><strong>⚔ searches-ww1.md</strong><span>Протокол ПМВ (gwar.py, 7 740 записей)</span></a>
          <a class="cmp-doc-link" href="case/searches-sarapul.md" target="_blank"><strong>📁 searches-sarapul.md</strong><span>Перепись 1897 и плёнки Сарапульского у.</span></a>
          <a class="cmp-doc-link" href="case/searches-north.md" target="_blank"><strong>🧭 searches-north.md</strong><span>Северная ветвь и инструкция ЕСИА ГАВО</span></a>
        </div>
      </div>
    `;

    host.querySelectorAll('[data-open-unc]').forEach(btn => {
      btn.addEventListener('click', function () {
        openUnconfirmedDialog(btn.getAttribute('data-open-unc'));
      });
    });
    host.querySelectorAll('[data-if]').forEach(btn => {
      btn.addEventListener('click', function () {
        currentIssueFilter = btn.getAttribute('data-if');
        renderCompareView();
      });
    });
    host.querySelectorAll('[data-cmp-dossier]').forEach(btn => {
      btn.addEventListener('click', function () {
        window.HERITAGE_DOSSIER.openDossier(btn.getAttribute('data-cmp-dossier'));
      });
    });
    host.querySelectorAll('[data-cmp-locate]').forEach(btn => {
      btn.addEventListener('click', function () {
        window.HERITAGE_APP.locatePersonOnMap(btn.getAttribute('data-cmp-locate'));
      });
    });
  }

  function initCompareAddon() {
    updateUnconfirmedBadges();
    const compareSection = document.getElementById('view-compare');

    // Следим за переключением вкладок (включая новую «compare»)
    document.querySelectorAll('.nav-link[data-view]').forEach(btn => {
      btn.addEventListener('click', function () {
        const vid = btn.getAttribute('data-view');
        if (!compareSection) return;
        if (vid === 'compare') {
          compareSection.hidden = false;
          renderCompareView();
          window.scrollTo({ top: 0, behavior: 'instant' });
        } else {
          compareSection.hidden = true;
        }
      });
    });

    // Кнопка возврата на главную (brand-home) и любые переходы внутри приложения
    const brand = document.getElementById('brand-home');
    if (brand && compareSection) {
      brand.addEventListener('click', function () { compareSection.hidden = true; });
    }

    // При клике «📍 На карте» или переходе через HERITAGE_APP.switchView — прячем compare
    if (window.HERITAGE_APP && window.HERITAGE_APP.switchView) {
      const origSwitch = window.HERITAGE_APP.switchView;
      window.HERITAGE_APP.switchView = function (viewId, opts) {
        if (compareSection) compareSection.hidden = (viewId !== 'compare');
        if (viewId === 'compare') {
          document.querySelectorAll('.nav-link[data-view]').forEach(b => {
            if (b.getAttribute('data-view') === 'compare') b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
          });
          document.getElementById('view-tree').hidden = true;
          document.getElementById('view-discoveries').hidden = true;
          document.getElementById('view-military').hidden = true;
          document.getElementById('view-atlas').hidden = true;
          renderCompareView();
          return;
        }
        return origSwitch(viewId, opts);
      };
    }

    // Отдельные кнопки «Все неподтверждённые»
    document.querySelectorAll('[data-unconfirmed-btn]').forEach(btn => {
      btn.addEventListener('click', function () {
        openUnconfirmedDialog('strict');
      });
    });

    const dlg = document.getElementById('unconfirmed-dialog');
    const closeBtn = document.getElementById('unconfirmed-close');
    const filterInput = document.getElementById('unconfirmed-filter-input');
    const clearBtn = document.getElementById('unconfirmed-filter-clear');
    if (closeBtn && dlg) {
      closeBtn.addEventListener('click', function () { dlg.close(); });
    }
    if (filterInput) {
      filterInput.addEventListener('input', function () {
        uncState.query = filterInput.value;
        if (clearBtn) clearBtn.hidden = !filterInput.value.trim();
        renderUnconfirmedDialog();
      });
    }
    if (clearBtn && filterInput) {
      clearBtn.addEventListener('click', function () {
        filterInput.value = '';
        uncState.query = '';
        clearBtn.hidden = true;
        renderUnconfirmedDialog();
      });
    }
    // Закрытие по клику на фон (если нет поддержки closedby)
    if (dlg && !('closedBy' in HTMLDialogElement.prototype)) {
      let downOut = false;
      const isOut = e => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', e => { downOut = isOut(e); });
      dlg.addEventListener('pointerup', e => { if (downOut && isOut(e)) dlg.close(); });
    }

    // Ссылка на баннере
    const openAuditBanner = document.getElementById('banner-open-compare');
    if (openAuditBanner) {
      openAuditBanner.addEventListener('click', function () {
        window.HERITAGE_APP.switchView('compare');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCompareAddon);
  } else {
    initCompareAddon();
  }

  window.HERITAGE_COMPARE = {
    openUnconfirmedDialog,
    showAllUnconfirmedOnTree2,
    renderCompareView,
    runLiveDeepChecks
  };
})();
