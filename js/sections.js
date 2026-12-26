/* ==========================================================================
   РЕНДЕРИНГ ЭНЦИКЛОПЕДИЧЕСКИХ РАЗДЕЛОВ:
   - Этап 4: «📜 Открытия и 24 рода»
   - Этап 5: «★ Воинская слава и страница памяти (1658–1945)»
   - Этап 6: «🗺 Атлас 10 родовых мест и гипотезы на проверке» (+ 22 Елизаветы)
   ========================================================================== */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let callbacks = {
    onOpenDossier: null,
    onLocatePerson: null,
    onOpenPicker: null,
    onSwitchChapter: null,
    onToggleAllChapters: null
  };

  function initSections(opts) {
    callbacks = opts || {};
    renderTreeBelowOverview();
    renderDiscoveriesSection();
    renderMilitarySection();
    renderAtlasSection();
  }

  function wirePersonButtons(rootEl) {
    rootEl.querySelectorAll('[data-open-dossier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (callbacks.onOpenDossier) callbacks.onOpenDossier(btn.getAttribute('data-open-dossier'));
      });
    });
    rootEl.querySelectorAll('[data-locate-person]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (callbacks.onLocatePerson) callbacks.onLocatePerson(btn.getAttribute('data-locate-person'));
      });
    });
  }

  // ========================================================================
  // ЭТАП 4: РАЗДЕЛ «📜 ОТКРЫТИЯ И 24 РОДА»
  // ========================================================================
  function renderDiscoveriesSection() {
    const container = document.getElementById('view-discoveries');
    if (!container) return;
    const DB = global.FAMILY_DB;
    const E = DB.ENCYC;
    const audit = DB.runIntegrityAudit();

    const worldsHtml = E.SOCIAL_WORLDS.map(w => `
      <article class="world-card" style="--world-accent:${esc(w.accent)};">
        <div class="world-period">${esc(w.period)}</div>
        <h3>${esc(w.title)}</h3>
        <span class="world-badge">${esc(w.badge)}</span>
        <p>${esc(w.text)}</p>
      </article>
    `).join('');

    const discoveriesHtml = E.FIVE_DISCOVERIES.map(d => {
      let visual = '';
      if (d.isDualScheme && d.dualScheme) {
        const ds = d.dualScheme;
        visual = `
          <div class="dual-scheme" aria-label="Схема двойного шестиюродного родства Неклюдовых">
            <div class="dual-roots">
              <div class="dual-root-box">✦ ${esc(ds.topA)}</div>
              <div class="dual-root-box">✦ ${esc(ds.topB)}</div>
            </div>
            <div class="dual-cols">
              <div class="dual-col">
                ${ds.leftPath.map(s => `<div class="dual-node">↓ ${esc(s)}</div>`).join('')}
              </div>
              <div class="dual-col">
                ${ds.rightPath.map(s => `<div class="dual-node">↓ ${esc(s)}</div>`).join('')}
              </div>
            </div>
            <div class="dual-bottom">💍 ${esc(ds.bottom)}</div>
          </div>
        `;
      } else if (d.isBridgeScheme && d.bridgeSteps) {
        visual = `
          <div class="mini-steps">
            ${d.bridgeSteps.map(st => `
              <div class="mini-step">
                <div class="mini-step-label">${esc(st.year)}</div>
                <div class="mini-step-text"><strong>${esc(st.label)}</strong><br>${esc(st.detail)}</div>
              </div>
            `).join('')}
          </div>
        `;
      } else if (d.diagram) {
        visual = `
          <div class="mini-steps">
            ${d.diagram.map(st => `
              <div class="mini-step">
                <div class="mini-step-label">${esc(st.label)}</div>
                <div class="mini-step-text">${esc(st.text)}</div>
              </div>
            `).join('')}
          </div>
        `;
      }

      return `
        <article class="discovery-card">
          <div class="discovery-head">
            <span class="discovery-num">${esc(d.num)}</span>
            <div>
              <h3>${esc(d.title)}</h3>
              <div class="discovery-sub">${esc(d.subtitle)}</div>
            </div>
          </div>
          <p class="discovery-text">${esc(d.text)}</p>
          ${visual}
        </article>
      `;
    }).join('');

    const collateralHtml = E.COLLATERAL_FAMILIES.map(c => `
      <div class="collateral-chip-card${c.isHypothesis ? ' is-hyp' : ''}">
        <div style="font-weight:700;margin-bottom:0.2rem;">${c.isHypothesis ? '⚠ ' : ''}${esc(c.name)}</div>
        <div style="color:var(--ink-secondary);margin-bottom:0.45rem;">${esc(c.note)}</div>
        <div style="display:flex;gap:0.35rem;">
          <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(c.anchorId)}">📄 Досье</button>
          <button type="button" class="shelf-mini-btn" data-locate-person="${esc(c.anchorId)}">📍 На карте</button>
        </div>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="section-hero">
        <div class="section-kicker">Сводный архивно-генеалогический итог • XVI–XXI века</div>
        <h1>Открытия исследования и 25 переплетённых родов</h1>
        <p class="section-lead">Все основные линии выверены по первичным документам РГАДА, ГАВО, ЦГА УР, ЦГАКО, ЦАМО и рукописным сканам FamilySearch по правилу нулевого смешения: ни один посторонний однофамилец и ни одна непроверенная гипотеза не допущены в прямое древо.</p>
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-num">16</div>
            <div class="kpi-label">Поколений (Пок. 0–15)</div>
            <div class="kpi-sub">От поколения 0 до Макара Теплякова (~1595–1605)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-num">~460 лет</div>
            <div class="kpi-label">Документальной истории</div>
            <div class="kpi-sub">С эпохи Ивана Грозного (Фёдор Баев, ~1560–1575)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-num">25 родов</div>
            <div class="kpi-label">Основных предковых фамилий</div>
            <div class="kpi-sub">Вкл. подтверждённых Маргасовых и 3-й вход Шадриных + 9 боковых семей</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-num">${audit.counts.direct} / ${audit.counts.total}</div>
            <div class="kpi-label">Прямых узлов / вся карта</div>
            <div class="kpi-sub">${audit.counts.extendedConfirmed} боковых родных + ${audit.counts.candidates} «Не факт»${audit.counts.externalBranch ? ' + ' + audit.counts.externalBranch + ' ветка FS' : ''}</div>
          </div>
        </div>
      </div>

      <h2 class="block-heading">Четыре историко-сословных мира семьи</h2>
      <div class="worlds-grid">${worldsHtml}</div>

      <h2 class="block-heading">Пять главных открытий исследования</h2>
      <div class="discoveries-list">${discoveriesHtml}</div>

      <h2 class="block-heading">
        <span>Витрина 24 основных родов</span>
        <span class="block-heading-sub">Нажмите «📍 На карте», чтобы мгновенно перелететь к родоначальнику</span>
      </h2>
      <div class="families-toolbar">
        <label class="sr-only" for="family-filter-input">Фильтр по названию рода, селу или сословию</label>
        <input type="search" id="family-filter-input" class="inline-filter-input" placeholder="Фильтр по фамилии, селу или веку…">
        <span id="family-filter-count" style="font-size:0.82rem;color:var(--ink-muted);">Показано 24 из 24</span>
      </div>
      <div class="families-grid" id="families-24-grid"></div>

      <h2 class="block-heading">Боковые роды XX–XXI веков и 25-й род на проверке</h2>
      <div class="collateral-grid">${collateralHtml}</div>
    `;

    const gridEl = document.getElementById('families-24-grid');
    const filterInput = document.getElementById('family-filter-input');
    const countEl = document.getElementById('family-filter-count');

    function renderFamiliesGrid(query) {
      const q = (query || '').trim().toLowerCase();
      const list = E.FAMILIES_24.filter(f => {
        if (!q) return true;
        return `${f.name} ${f.place} ${f.century} ${f.estate} ${f.note}`.toLowerCase().includes(q);
      });
      countEl.textContent = `Показано ${list.length} из ${E.FAMILIES_24.length}`;
      gridEl.innerHTML = list.map(f => {
        const sec = DB.getSectorMeta(f.sector);
        return `
          <article class="family-card" style="--fam-color:var(${sec.colorVar});">
            <div class="family-card-top">
              <h3>${esc(f.name)}</h3>
              <span class="family-num">#${f.num}</span>
            </div>
            <div class="family-meta"><strong>${esc(f.century)}</strong> • ${esc(f.place)}</div>
            <div class="family-meta">Сословие: ${esc(f.estate)}</div>
            <p class="family-note">${esc(f.note)}</p>
            <div class="family-actions">
              <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(f.anchorId)}">📄 Досье</button>
              <button type="button" class="shelf-mini-btn" data-locate-person="${esc(f.anchorId)}">📍 На карте</button>
            </div>
          </article>
        `;
      }).join('') || '<p style="color:var(--ink-muted);">Ничего не найдено по этому фильтру.</p>';
      wirePersonButtons(gridEl);
    }

    renderFamiliesGrid('');
    if (filterInput) {
      filterInput.addEventListener('input', function () {
        renderFamiliesGrid(filterInput.value);
      });
    }
    wirePersonButtons(container);
  }

  // ========================================================================
  // ЭТАП 5: РАЗДЕЛ «★ ВОИНСКАЯ СЛАВА И СТРАНИЦА ПАМЯТИ (1658–1945)»
  // ========================================================================
  function renderMilitarySection() {
    const container = document.getElementById('view-military');
    if (!container) return;
    const M = global.FAMILY_DB.ENCYC.MILITARY_GLORY;
    const pavel = M.pavelBayev;
    const vasily = M.vasilyBayev;

    const timelineHtml = M.timeline.map(t => `
      <article class="timeline-card">
        <div class="timeline-year">${esc(t.year)}</div>
        <div class="timeline-era">${esc(t.era)}</div>
        <div class="timeline-person">${esc(t.person)}</div>
        <div class="timeline-detail">${esc(t.detail)}</div>
        <div style="margin-top:auto;padding-top:0.45rem;display:flex;gap:0.35rem;">
          <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(t.anchorId)}">📄 Досье</button>
          <button type="button" class="shelf-mini-btn" data-locate-person="${esc(t.anchorId)}">📍 На карте</button>
        </div>
      </article>
    `).join('');

    const pavelBlankHtml = pavel.blankRows.map(r => `
      <div class="blank-k">${esc(r.k)}</div>
      <div class="blank-v">${esc(r.v)}</div>
    `).join('');

    const pavelRouteHtml = pavel.routeSteps.map(s => `
      <div class="route-step">
        <div class="route-step-date">${esc(s.date)}</div>
        <div class="route-step-title">${esc(s.stage)}</div>
        <p>${esc(s.text)}</p>
      </div>
    `).join('');

    const vasilyAwardsHtml = vasily.awards.map(a => `
      <article class="award-card">
        <div class="award-title">Награда № ${a.num} — ${esc(a.title)}</div>
        <div class="award-meta"><strong>${esc(a.order)}</strong><br>${esc(a.rank)} • Подвиг: ${esc(a.featDate)}</div>
        <blockquote class="award-quote">${esc(a.quote)}</blockquote>
        <p class="award-note">${esc(a.note)}</p>
      </article>
    `).join('');

    const otherWW2Html = M.otherWW2.map(w => `
      <article class="info-card">
        <h3>${esc(w.name)}</h3>
        <div class="family-meta" style="margin-bottom:0.4rem;"><strong>${esc(w.years)}</strong> • ${esc(w.status)}</div>
        <p>${esc(w.text)}</p>
        <div style="display:flex;gap:0.38rem;flex-wrap:wrap;margin-top:0.5rem;">
          <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(w.anchorId)}">📄 Досье</button>
          <button type="button" class="shelf-mini-btn" data-locate-person="${esc(w.anchorId)}">📍 На карте</button>
          ${w.url ? `<a class="scan-link-btn" href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">Документ ↗</a>` : ''}
        </div>
      </article>
    `).join('');

    const ww1Html = M.ww1Groups.map(g => `
      <article class="info-card">
        <h3>${esc(g.place)}</h3>
        <ul>
          ${g.soldiers.map(s => `<li>${esc(s)}</li>`).join('')}
        </ul>
      </article>
    `).join('');

    const reprHtml = M.repressionVictims.map(v => `
      <article class="remembrance-card">
        <h3 style="font-size:1.3rem;margin-bottom:0.2rem;">${esc(v.name)}</h3>
        <div class="family-meta" style="margin-bottom:0.45rem;"><strong>${esc(v.years)}</strong> • ${esc(v.relation)} • ${esc(v.place)}</div>
        <p style="font-size:0.89rem;color:var(--ink-secondary);">${esc(v.story)}</p>
        <div style="font-size:0.79rem;color:var(--ink-muted);margin-bottom:0.55rem;">Источник: ${esc(v.source)}</div>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
          <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(v.anchorId)}">📄 Досье</button>
          <button type="button" class="shelf-mini-btn" data-locate-person="${esc(v.anchorId)}">📍 На карте</button>
          ${v.url ? `<a class="scan-link-btn" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Первоисточник ↗</a>` : ''}
        </div>
      </article>
    `).join('');

    container.innerHTML = `
      <div class="section-hero">
        <div class="section-kicker">Ратная вертикаль рода • 1658–1945</div>
        <h1>Зал воинской славы и страница памяти</h1>
        <p class="section-lead">Почти 300 лет документально подтверждённой военной службы предков — от солдатских наборов Русско-польской войны 1658 года и солдата Отечественной войны 1812 года до подлинных наградных листов ЦАМО и боевого пути Великой Отечественной войны, а также страница памяти реабилитированных жертв репрессий 1930-х годов.</p>
      </div>

      <h2 class="block-heading">Хронологическая шкала ратной службы (1658–1945)</h2>
      <div class="timeline-grid">${timelineHtml}</div>

      <h2 class="block-heading">Документальные досье Великой Отечественной войны (подлинники ЦАМО)</h2>

      <!-- ДОСЬЕ 1: ПАВЕЛ ЯКОВЛЕВИЧ БАЕВ -->
      <article class="hero-dossier">
        <div class="hero-dossier-head">
          <div>
            <div class="section-kicker">Подлинник ЦАМО № 1 • Прямой прадед</div>
            <h2>${esc(pavel.name)}</h2>
            <div class="hero-dossier-sub"><strong>${esc(pavel.years)}</strong> • ${esc(pavel.relation)}<br>${esc(pavel.unit)}</div>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" class="btn" data-open-dossier="${esc(pavel.id)}">📄 Досье</button>
            <button type="button" class="btn btn-primary" data-locate-person="${esc(pavel.id)}">📍 На карте</button>
          </div>
        </div>

        <div class="archival-blank">
          <div class="archival-blank-head">Подлинный бланк: ${esc(pavel.blankHeader)}</div>
          <div class="blank-table">${pavelBlankHtml}</div>
          <p style="font-size:0.82rem;color:var(--ink-secondary);margin:0.75rem 0 0;padding-top:0.65rem;border-top:1px dashed var(--border-strong);">
            ${esc(pavel.pyNote)}
            <a href="${esc(pavel.pyLink)}" target="_blank" rel="noopener noreferrer">Открыть карточку однополчанина п/я 1446 ↗</a>
          </p>
        </div>

        <h3 style="font-size:1.3rem;margin-bottom:0.4rem;">Реконструкция боевого пути 386-го сп 178-й сд (ЖБД ЗапФ и приказы гр. АПП-386 сп)</h3>
        <div class="route-steps">${pavelRouteHtml}</div>
      </article>

      <!-- ДОСЬЕ 2: ВАСИЛИЙ СЕМЁНОВИЧ БАЕВ -->
      <article class="hero-dossier">
        <div class="hero-dossier-head">
          <div>
            <div class="section-kicker">Подлинники ЦАМО № 2–4 • Кавалер трёх боевых наград</div>
            <h2>${esc(vasily.name)}</h2>
            <div class="hero-dossier-sub"><strong>${esc(vasily.years)}</strong> • ${esc(vasily.relation)}<br>${esc(vasily.unit)}</div>
          </div>
          <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
            <button type="button" class="btn" data-open-dossier="${esc(vasily.id)}">📄 Досье</button>
            <button type="button" class="btn btn-primary" data-locate-person="${esc(vasily.id)}">📍 На карте</button>
          </div>
        </div>
        <p style="font-size:0.85rem;color:var(--ink-muted);margin-bottom:0.9rem;">${esc(vasily.cardRef)}</p>
        ${vasilyAwardsHtml}
      </article>

      <h2 class="block-heading">Другие фронтовики ВОВ (родичи родовых сёл и кандидаты на проверке)</h2>
      <div class="cards-2col">${otherWW2Html}</div>

      <h2 class="block-heading">Воины Первой мировой войны (1914–1918, база gwar.mil.ru)</h2>
      <div class="archival-blank" style="border-left-color:var(--gold);margin-bottom:0.9rem;">
        <p style="margin:0;font-size:0.88rem;color:var(--ink-secondary);">${esc(M.ww1Note)}</p>
      </div>
      <div class="cards-2col">${ww1Html}</div>

      <h2 class="block-heading">Страница памяти: реабилитированные жертвы политических репрессий 1930-х гг.</h2>
      <div class="cards-2col">${reprHtml}</div>
    `;

    wirePersonButtons(container);
  }

  // ========================================================================
  // ЭТАП 6: РАЗДЕЛ «🗺 АТЛАС 10 РОДОВЫХ МЕСТ И ГИПОТЕЗЫ НА ПРОВЕРКЕ»
  // ========================================================================
  function renderAtlasSection() {
    const container = document.getElementById('view-atlas');
    if (!container) return;
    const E = global.FAMILY_DB.ENCYC;

    const censusTabsHtml = E.LOBANOVO_CENSUSES.map((c, idx) => `
      <button type="button" role="tab" class="census-tab" id="tab-${esc(c.id)}" aria-selected="${idx === 0 ? 'true' : 'false'}" data-census-tab="${esc(c.id)}">
        ${esc(c.label)}
      </button>
    `).join('');

    const censusPanelsHtml = E.LOBANOVO_CENSUSES.map((c, idx) => `
      <div role="tabpanel" id="panel-${esc(c.id)}" aria-labelledby="tab-${esc(c.id)}" ${idx === 0 ? '' : 'hidden'}>
        <div class="census-panel-inner">
          <div class="census-source">${esc(c.source)}</div>
          <p style="font-size:0.88rem;margin:0;color:var(--ink-secondary);">${esc(c.summary)}</p>
          <div class="census-entries">
            ${c.entries.map(en => `
              <div class="census-entry${en.highlight ? ' is-hl' : ''}">
                <div class="census-entry-title">${esc(en.title)}</div>
                <div>${esc(en.text)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `).join('');

    const hypHtml = E.ACTIVE_HYPOTHESES.map(h => `
      <article class="hyp-card">
        <div class="family-meta" style="color:var(--warn);font-weight:700;">⚠ На проверке • ${esc(h.branch)}</div>
        <h3>${esc(h.title)}</h3>
        <p><strong>Что уже найдено:</strong> ${esc(h.evidence)}</p>
        <p><strong>Что переведёт в основное древо:</strong> ${esc(h.unlock)}</p>
        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.35rem;">
          <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(h.anchorId)}">📄 Досье кандидата</button>
          <button type="button" class="shelf-mini-btn" data-locate-person="${esc(h.anchorId)}">📍 Показать на Древе 2</button>
        </div>
      </article>
    `).join('');

    const archiveGuideHtml = E.ARCHIVAL_GUIDE.map((g, idx) => `
      <details${idx === 0 ? ' open' : ''}>
        <summary>${esc(g.title)}</summary>
        <div class="accordion-body">
          <ul>
            ${g.items.map(it => `<li>${esc(it)}</li>`).join('')}
          </ul>
          ${g.url ? `<p style="margin:0.65rem 0 0;"><a class="scan-link-btn" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(g.urlLabel || 'Открыть архив')} ↗</a></p>` : ''}
        </div>
      </details>
    `).join('');

    const blacklistHtml = E.BLACKLIST.map(bl => `
      <details>
        <summary>${esc(bl.group)} (${bl.items.length})</summary>
        <div class="accordion-body">
          ${bl.items.map(it => `
            <div class="blacklist-item">
              <div class="blacklist-name">${esc(it.name)}</div>
              <div>${esc(it.reason)}</div>
            </div>
          `).join('')}
        </div>
      </details>
    `).join('');

    container.innerHTML = `
      <div class="section-hero">
        <div class="section-kicker">География рода • Архивные ключи • Чистота родословной</div>
        <h1>Атлас 10 родовых мест и гипотезы на проверке</h1>
        <p class="section-lead">От черносошного Русского Севера до деревень Сарапульского уезда, горнозаводского Бемыжа и городов XX века — плюс подлинные переписи дворов д. Лобаново за 200 лет, полный реестр всех 22 Елизавет с. Бемыж (1906–1909), карта архивных шифров и защита от отсеянных тёзок.</p>
      </div>

      <h2 class="block-heading">Атлас 10 исторических мест рода</h2>
      <div class="families-toolbar" id="atlas-region-filters">
        <button type="button" class="sector-chip active" data-region-filter="all">Все 10 мест</button>
        <button type="button" class="sector-chip" data-region-filter="north">Русский Север</button>
        <button type="button" class="sector-chip" data-region-filter="prikamye">Прикамье / Удмуртия</button>
        <button type="button" class="sector-chip" data-region-filter="mining">Горнозаводской край</button>
        <button type="button" class="sector-chip" data-region-filter="modern">XX–XXI века</button>
      </div>
      <div class="places-grid" id="atlas-places-grid"></div>

      <!-- УНИКАЛЬНЫЙ ЭКСПОНАТ: ПЕРЕПИСИ ДВОРОВ Д. ЛОБАНОВО -->
      <section class="census-box" aria-labelledby="lobanovo-census-title">
        <div class="section-kicker">Уникальный архивный экспонат • 200 лет одного рода</div>
        <h2 id="lobanovo-census-title" style="font-size:1.5rem;margin-bottom:0.75rem;">Подлинные переписи всех дворов д. Лобаново (1626 → 1825)</h2>
        <div class="census-tablist" role="tablist" aria-label="Эпохи переписей деревни Лобаново">
          ${censusTabsHtml}
        </div>
        ${censusPanelsHtml}
      </section>

      <!-- ГИПОТЕЗЫ НА ПРОВЕРКЕ -->
      <h2 class="block-heading">Активные архивные гипотезы («⚠ Не факт» — в основное древо не включены)</h2>
      <div class="cards-2col">${hypHtml}</div>

      <!-- ПОЛНЫЙ РЕЕСТР 22 ЕЛИЗАВЕТ С. БЕМЫЖ -->
      <h2 class="block-heading">
        <span>Полный реестр всех 22 новорождённых Елизавет с. Бемыж (1906–1909 гг.)</span>
        <span class="block-heading-sub">Плёнка FS DGS 007478201 • Ключ для мгновенного открытия ветки прабабушки после справки ЗАГС 1939 г.</span>
      </h2>
      <div class="table-controls">
        <label class="sr-only" for="elizaveta-search">Поиск по фамилии, имени отца или матери среди 22 Елизавет</label>
        <input type="search" id="elizaveta-search" class="inline-filter-input" placeholder="Фильтр по фамилии, отцу, матери или году (1906–1909)…">
        <span id="elizaveta-count" style="font-size:0.82rem;color:var(--ink-muted);">Показано 22 из 22</span>
      </div>
      <div class="table-wrapper" tabindex="0" role="region" aria-labelledby="elizaveta-table-caption">
        <table class="elizaveta-table">
          <caption id="elizaveta-table-caption">Метрические книги Свято-Троицкой церкви с. Бемыж (ЦГА УР ф. 72; FamilySearch DGS 007478201)</caption>
          <thead>
            <tr>
              <th scope="col">№</th>
              <th scope="col">Дата (ст. ст.)</th>
              <th scope="col">Отец</th>
              <th scope="col">Мать</th>
              <th scope="col">Скан FamilySearch</th>
            </tr>
          </thead>
          <tbody id="elizaveta-tbody"></tbody>
        </table>
      </div>
      <p style="font-size:0.8rem;color:var(--ink-muted);margin-top:0.55rem;">
        Примечание: если по справке ЗАГС г. Можги год рождения Елизаветы окажется 1910-м, рождения 1910 года проверяются по сканам следующей оцифрованной плёнки <strong>DGS 007478200</strong>.
      </p>

      <!-- АРХИВНЫЙ ПУТЕВОДИТЕЛЬ -->
      <h2 class="block-heading">Архивный путеводитель (шифры РГАДА, ГАВО, ЦГА УР, ЦГАКО, ГАПК, FamilySearch)</h2>
      <div class="heritage-accordion" aria-label="Архивные шифры и следующие шаги">
        ${archiveGuideHtml}
      </div>

      <!-- ЧЁРНЫЙ СПИСОК ОТСЕЯННЫХ ОДНОФАМИЛЬЦЕВ -->
      <h2 class="block-heading">Чёрный список документально отсеянных однофамильцев</h2>
      <p style="font-size:0.87rem;color:var(--ink-muted);margin-bottom:0.5rem;">Все перечисленные ниже люди и топонимы проверены по первичным сканам и <strong>гарантированно НЕ имеют отношения к вашей семье</strong> (раздел защищает исследователей от ложных следов).</p>
      <div class="heritage-accordion" aria-label="Отсеянные тёзки и однофамильцы">
        ${blacklistHtml}
      </div>
    `;

    // Рендеринг фильтра мест Атласа
    const placesGrid = document.getElementById('atlas-places-grid');
    const regionBtns = container.querySelectorAll('[data-region-filter]');
    function renderPlaces(region) {
      const list = region === 'all' ? E.ATLAS_PLACES : E.ATLAS_PLACES.filter(p => p.region === region);
      placesGrid.innerHTML = list.map(pl => `
        <article class="place-card">
          <div class="place-top">
            <span class="pill" style="background:var(--bg-subtle);color:var(--ink-secondary);border-color:var(--border);">${esc(pl.regionLabel)}</span>
            <span class="family-num">Место #${pl.num}</span>
          </div>
          <h3>${esc(pl.name)}</h3>
          <div class="place-parish">${esc(pl.parish)}</div>
          ${pl.adminChain ? `<div class="admin-chain">${pl.adminChain.map(a => `<span class="admin-step">${esc(a)}</span>`).join('')}</div>` : ''}
          <p style="font-size:0.86rem;color:var(--ink-secondary);margin:0;">${esc(pl.description)}</p>
          <div class="surname-tags">${pl.surnames.map(s => `<span class="surname-tag">${esc(s)}</span>`).join('')}</div>
          <div style="margin-top:auto;padding-top:0.5rem;display:flex;gap:0.4rem;flex-wrap:wrap;">
            <button type="button" class="shelf-mini-btn" data-locate-person="${esc(pl.anchorId)}">📍 К предку на карте</button>
            ${pl.links.map(lk => `<a class="scan-link-btn" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer">${esc(lk.label)} ↗</a>`).join('')}
          </div>
        </article>
      `).join('');
      wirePersonButtons(placesGrid);
    }

    renderPlaces('all');
    regionBtns.forEach(btn => {
      btn.addEventListener('click', function () {
        regionBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderPlaces(btn.getAttribute('data-region-filter'));
      });
    });

    // Переключение вкладок переписей д. Лобаново (ARIA tablist)
    const censusTabs = container.querySelectorAll('[data-census-tab]');
    censusTabs.forEach(tab => {
      tab.addEventListener('click', function () {
        const id = tab.getAttribute('data-census-tab');
        censusTabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
        E.LOBANOVO_CENSUSES.forEach(c => {
          const panel = document.getElementById(`panel-${c.id}`);
          if (panel) panel.hidden = c.id !== id;
        });
      });
    });

    // Живая фильтрация таблицы 22 Елизавет
    const elizTbody = document.getElementById('elizaveta-tbody');
    const elizSearch = document.getElementById('elizaveta-search');
    const elizCount = document.getElementById('elizaveta-count');

    function renderElizavetas(query) {
      const q = (query || '').trim().toLowerCase();
      const rows = E.ELIZAVETAS_22.filter(r => {
        if (!q) return true;
        return `${r.num} ${r.date} ${r.father} ${r.mother} ${r.note}`.toLowerCase().includes(q);
      });
      elizCount.textContent = `Показано ${rows.length} из ${E.ELIZAVETAS_22.length}`;
      elizTbody.innerHTML = rows.map(r => `
        <tr>
          <th scope="row">#${r.num}</th>
          <td><strong>${esc(r.date)}</strong></td>
          <td><strong>${esc(r.father)}</strong>${r.note ? `<div style="font-size:0.75rem;color:var(--warn);">${esc(r.note)}</div>` : ''}</td>
          <td>${esc(r.mother)}</td>
          <td><a class="scan-link-btn" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">Открыть скан FS ↗</a></td>
        </tr>
      `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--ink-muted);padding:1rem;">Нет совпадений по фильтру.</td></tr>';
    }

    renderElizavetas('');
    if (elizSearch) {
      elizSearch.addEventListener('input', function () {
        renderElizavetas(elizSearch.value);
      });
    }

    wirePersonButtons(container);
  }

  // ========================================================================
  // ДОПОЛНИТЕЛЬНЫЕ РАЗДЕЛЫ И КАТАЛОГ ВЕТВЕЙ НИЖЕ ДРЕВА (#tree-below-overview)
  // ========================================================================
  function renderTreeBelowOverview() {
    const container = document.getElementById('tree-below-overview');
    if (!container) return;
    const DB = global.FAMILY_DB;
    const E = DB.ENCYC;
    const audit = DB.runIntegrityAudit();

    const branchesHtml = (E.SECTORS || []).map(function (sec) {
      const people = DB.ALL_PEOPLE
        .filter(p => p.sector === sec.id)
        .slice()
        .sort((a, b) => a.gen - b.gen || (a.isDirect === b.isDirect ? 0 : a.isDirect ? -1 : 1));
      const directCnt = people.filter(p => p.isDirect).length;
      const extCnt = people.filter(p => !p.isDirect && !p.isCandidate).length;
      const candCnt = people.filter(p => p.isCandidate).length;
      const clans = (E.FAMILIES_24 || [])
        .filter(f => f.sector === sec.id)
        .map(f => f.name);

      const rosterRows = people.map(function (p) {
        const kin = DB.getKinshipTitle(p);
        const dateBit = p.dates && p.dates.trim() ? ` • ${esc(p.dates)}` : '';
        const placeBit = p.place && p.place.trim() ? ` • ${esc(p.place)}` : '';
        return `
          <div class="branch-roster-item">
            <div class="branch-roster-info">
              <div class="branch-roster-name">${p.isCandidate ? '⚠ ' : (p.sharedGold ? '✦ ' : '')}${esc(p.name)}</div>
              <div class="branch-roster-meta">Пок. ${p.gen} • ${esc(kin)}${dateBit}${placeBit}</div>
            </div>
            <div class="branch-roster-btns">
              <button type="button" class="shelf-mini-btn" data-open-dossier="${esc(p.id)}">📄 Досье</button>
              <button type="button" class="shelf-mini-btn" data-locate-person="${esc(p.id)}">📍 На карте</button>
            </div>
          </div>
        `;
      }).join('');

      return `
        <article class="branch-guide-card" style="--branch-accent:var(${sec.colorVar});">
          <div class="branch-guide-head">
            <div>
              <h3>${esc(sec.title)}</h3>
              <div class="branch-guide-sub">${esc(sec.subtitle)}</div>
            </div>
            <span class="pill" style="background:var(--bg-subtle);color:var(--ink-secondary);border-color:var(--border);">${people.length} чел.</span>
          </div>
          <div class="branch-guide-clans">
            <strong>Состав:</strong> ${directCnt} прямых${extCnt ? ` • +${extCnt} боковых` : ''}${candCnt ? ` • +${candCnt} «Не факт»` : ''}
            ${clans.length ? `<br><strong>Роды ветви:</strong> ${esc(clans.join(', '))}` : ''}
          </div>
          <div class="branch-guide-actions">
            <button type="button" class="shelf-mini-btn" data-locate-person="${esc(sec.focusId)}">📍 К ветви на карте</button>
            <button type="button" class="shelf-mini-btn" data-open-picker-cat="sector:${esc(sec.id)}">👥 Открыть в меню выбора</button>
          </div>
          <details class="branch-roster-details">
            <summary>Выбрать родственника этой ветви (${people.length})</summary>
            <div class="branch-roster-list">${rosterRows}</div>
          </details>
        </article>
      `;
    }).join('');

    const findingsHtml = (E.AUDIT_FINDINGS || []).map(function (f) {
      return `
        <article class="audit-finding-card">
          <div><span class="pill status-confirmed">${esc(f.badge)}</span></div>
          <h3>${esc(f.title)}</h3>
          <p>${esc(f.text)}</p>
        </article>
      `;
    }).join('');

    container.innerHTML = `
      <div class="below-banner">
        <div class="below-banner-text">
          <div class="section-kicker">Навигатор по всей родословной ниже карты</div>
          <h2 class="below-banner-title">7 родовых ветвей, выбор любого из ${audit.counts.total} родственников и главы летописи</h2>
          <p class="below-banner-lead">В базе ${audit.counts.direct} доказанных прямых предков (Пок. 0–15), ${audit.counts.extendedConfirmed} кровных боковых родственников и свойственников и ${audit.counts.candidates} архивных кандидатов на проверке. Вы можете выбрать любого человека ниже, открыть всплывающее меню «👥 Выбрать родственника» или развернуть все главы книги прямо под древом.</p>
        </div>
        <div class="below-banner-actions">
          <button type="button" class="btn btn-primary" data-open-picker-cat="all">👥 Меню выбора родственников (${audit.counts.total})</button>
          <button type="button" class="btn" id="toggle-all-chapters-btn" aria-pressed="false">📖 Развернуть все разделы ниже древа</button>
        </div>
      </div>

      <h2 class="block-heading">
        <span>🌿 Путеводитель по 7 родовым ветвям и поимённый список родственников</span>
        <span class="block-heading-sub">Раскройте любую ветвь, чтобы выбрать родственника и подлететь к нему на карте</span>
      </h2>
      <div class="branch-guide-grid">${branchesHtml}</div>

      ${findingsHtml ? `
        <h2 class="block-heading">
          <span>🔎 Новые открытия масштабного архивного аудита</span>
          <span class="block-heading-sub">Перекрёстная сверка полных росписей ВГД, переписей XVII в. и сканов FamilySearch</span>
        </h2>
        <div class="audit-findings-grid">${findingsHtml}</div>
      ` : ''}

      <h2 class="block-heading">
        <span>📚 Главы семейной энциклопедии</span>
        <span class="block-heading-sub">Перейдите в нужную главу или разверните все три главы единой лентой ниже</span>
      </h2>
      <div class="chapters-preview-grid">
        <article class="chapter-preview-card">
          <div class="section-kicker">Глава 1 • Итоги исследования</div>
          <h3>📜 Открытия и 25 переплетённых родов</h3>
          <p>4 историко-сословных мира семьи, 6 главных открытий (схема двойного 6-юродного родства Неклюдовых, мост 1812 года через вдову солдата Ведерникова, колыбель 8 родов д. Сабанчино, живые портреты 1897 г. и первичные сканы 1822–1912 гг.) и интерактивная витрина всех 25 основных предковых фамилий.</p>
          <div class="chapter-actions">
            <button type="button" class="btn btn-primary" data-go-chapter="discoveries">📜 Открыть «Открытия и 25 родов»</button>
          </div>
        </article>
        <article class="chapter-preview-card">
          <div class="section-kicker">Глава 2 • Ратная служба 1658–1945</div>
          <h3>★ Воинская слава и страница памяти</h3>
          <p>10 вех военной истории рода от солдат царя Алексея Михайловича (1658) и рекрутов 1740, 1742, 1812, 1841, 1848 гг. до фронтового пути Павла Яковлевича Баева (386-й сп), трёх дословных наградных листов ЦАМО сержанта Василия Семёновича Баева и истории мемориала д. Лобаново.</p>
          <div class="chapter-actions">
            <button type="button" class="btn btn-primary" data-go-chapter="military">★ Открыть «Воинскую славу»</button>
          </div>
        </article>
        <article class="chapter-preview-card">
          <div class="section-kicker">Глава 3 • География и архивы</div>
          <h3>🗺 Атлас 10 мест, переписи 1626–1825 и гипотезы</h3>
          <p>10 родовых сёл и заводов, подлинные переписи всех дворов д. Лобаново за 200 лет (включая полную роспись 1658–1678 гг.), ${(E.ACTIVE_HYPOTHESES || []).length} активные гипотезы (включая 10-поколенную ветвь Хабаровых и эвакуацию Богдановых), таблица всех 22 Елизавет с. Бемыж и чёрный список отсеянных однофамильцев.</p>
          <div class="chapter-actions">
            <button type="button" class="btn btn-primary" data-go-chapter="atlas">🗺 Открыть «Атлас и гипотезы»</button>
          </div>
        </article>
      </div>
    `;

    wirePersonButtons(container);

    container.querySelectorAll('[data-open-picker-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (callbacks.onOpenPicker) {
          callbacks.onOpenPicker(btn.getAttribute('data-open-picker-cat'));
        }
      });
    });

    container.querySelectorAll('[data-go-chapter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (callbacks.onSwitchChapter) {
          callbacks.onSwitchChapter(btn.getAttribute('data-go-chapter'));
        }
      });
    });

    const toggleAllBtn = document.getElementById('toggle-all-chapters-btn');
    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', function () {
        if (callbacks.onToggleAllChapters) {
          callbacks.onToggleAllChapters();
        }
      });
    }
  }

  function syncContinuousModeUI(isExpanded) {
    const btn = document.getElementById('toggle-all-chapters-btn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(Boolean(isExpanded)));
    btn.textContent = isExpanded
      ? '📕 Свернуть дополнительные главы под древом'
      : '📖 Развернуть все разделы ниже древа';
  }

  global.HERITAGE_SECTIONS = {
    initSections,
    renderTreeBelowOverview,
    syncContinuousModeUI
  };
})(window);
