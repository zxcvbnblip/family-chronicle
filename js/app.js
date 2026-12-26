/* ==========================================================================
   ГЛАВНЫЙ КОНТРОЛЛЕР ПРИЛОЖЕНИЯ:
   - Навигация по 5 разделам
   - Безопасный переключатель темы (пергамент / тёмный орех, try/catch localStorage)
   - Живой универсальный поиск с кнопками «Досье» и «📍 На карте»
   - Автоперелёт камеры и мягкая подсветка карточки (с авто-включением «Не факт»
     при перелёте к архивному кандидату!)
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

  let currentView = 'tree1';
  let showAllChaptersBelowTree = false;

  function safeStorageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeStorageSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }
  function safeStorageRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  // ========================================================================
  // ТЕМА ОФОРМЛЕНИЯ (Two-state toggle по Modern Web Guidance)
  // ========================================================================
  function getSystemScheme() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(storedValue) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (storedValue === 'light' || storedValue === 'dark') {
      if (meta) meta.content = storedValue;
      document.documentElement.setAttribute('data-theme', storedValue);
    } else {
      if (meta) meta.content = 'light dark';
      document.documentElement.removeAttribute('data-theme');
    }
  }

  function initThemeToggle() {
    const btn = document.getElementById('theme-toggle');
    applyTheme(safeStorageGet('heritage-color-scheme'));

    if (btn) {
      btn.addEventListener('click', function () {
        const stored = safeStorageGet('heritage-color-scheme');
        const sys = getSystemScheme();
        const currentlyRendered = (stored === 'light' || stored === 'dark') ? stored : sys;
        const target = currentlyRendered === 'dark' ? 'light' : 'dark';
        if (target === sys) {
          safeStorageRemove('heritage-color-scheme');
          applyTheme(null);
        } else {
          safeStorageSet('heritage-color-scheme', target);
          applyTheme(target);
        }
      });
    }

    window.addEventListener('storage', function (e) {
      if (e.key === 'heritage-color-scheme') {
        applyTheme(e.newValue);
      }
    });
  }

  // ========================================================================
  // НАВИГАЦИЯ ПО 5 РАЗДЕЛАМ
  // ========================================================================
  function switchView(viewId, opts) {
    currentView = viewId;

    const navButtons = document.querySelectorAll('.nav-link[data-view]');
    navButtons.forEach(function (btn) {
      const isActive = btn.getAttribute('data-view') === viewId;
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
        if (btn.scrollIntoView) {
          btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const isTree = viewId === 'tree1' || viewId === 'tree2';
    document.getElementById('view-tree').hidden = !isTree;
    document.getElementById('view-discoveries').hidden = !(viewId === 'discoveries' || (isTree && showAllChaptersBelowTree));
    document.getElementById('view-military').hidden = !(viewId === 'military' || (isTree && showAllChaptersBelowTree));
    document.getElementById('view-atlas').hidden = !(viewId === 'atlas' || (isTree && showAllChaptersBelowTree));

    if (global.HERITAGE_SECTIONS && global.HERITAGE_SECTIONS.syncContinuousModeUI) {
      global.HERITAGE_SECTIONS.syncContinuousModeUI(showAllChaptersBelowTree);
    }

    if (isTree) {
      global.HERITAGE_TREE.renderTree(viewId, opts);
    } else if (!opts || !opts.preserveScroll) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function toggleAllChaptersBelowTree() {
    showAllChaptersBelowTree = !showAllChaptersBelowTree;
    const isTree = currentView === 'tree1' || currentView === 'tree2';
    if (isTree) {
      document.getElementById('view-discoveries').hidden = !showAllChaptersBelowTree;
      document.getElementById('view-military').hidden = !showAllChaptersBelowTree;
      document.getElementById('view-atlas').hidden = !showAllChaptersBelowTree;
    }
    if (global.HERITAGE_SECTIONS && global.HERITAGE_SECTIONS.syncContinuousModeUI) {
      global.HERITAGE_SECTIONS.syncContinuousModeUI(showAllChaptersBelowTree);
    }
    if (showAllChaptersBelowTree && isTree) {
      const disc = document.getElementById('view-discoveries');
      if (disc) disc.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ========================================================================
  // ПЕРЕЛЁТ К ЛЮБОМУ ЧЕЛОВЕКУ НА НУЖНОЕ ДРЕВО
  // ========================================================================
  function locatePersonOnMap(personId) {
    const DB = global.FAMILY_DB;
    const p = DB.BY_ID.get(personId);
    if (!p) return;

    const targetTree = p.isDirect ? (currentView === 'tree2' ? 'tree2' : 'tree1') : 'tree2';
    switchView(targetTree, { preserveCamera: true, preserveScroll: true });

    // Если человек — кандидат «Не факт» или из ветки OlenaKaidalova (FS), автоматически включаем нужный тумблер на Древе 2!
    if (p.isCandidate) {
      global.HERITAGE_TREE.setShowCandidates(true);
    }
    if (p.isExternalBranch) {
      global.HERITAGE_TREE.setShowExternal(true);
    }

    global.HERITAGE_TREE.setViewMode('canvas');

    // Если пользователь нажал «📍 На карте» из нижних разделов страницы — плавно поднимаем экран к карте
    const shell = document.getElementById('tree-canvas-shell');
    if (shell) {
      const r = shell.getBoundingClientRect();
      if (r.top < -90 || r.top > window.innerHeight * 0.45) {
        shell.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }

    // Даём один кадр на отрисовку DOM и плавно подлетаем с подсветкой
    requestAnimationFrame(function () {
      global.HERITAGE_TREE.focusNode(personId, {
        scale: window.innerWidth < 760 ? 0.72 : 0.94,
        highlight: true,
        animate: true
      });
    });
  }

  // ========================================================================
  // ЖИВОЙ УНИВЕРСАЛЬНЫЙ ПОИСК (ФИО, ДЕВИЧЬЯ ФАМИЛИЯ, СЕЛО, ГОД, ПОЛК, РЕМЕСЛО)
  // ========================================================================
  function initLiveSearch() {
    const DB = global.FAMILY_DB;
    const input = document.getElementById('global-search');
    const clearBtn = document.getElementById('search-clear');
    const dropdown = document.getElementById('search-results');
    const wrap = document.getElementById('search-wrap');
    if (!input || !dropdown) return;

    // Предварительно собираем поисковый индекс по всем 285 персонам
    const index = DB.ALL_PEOPLE.map(function (p) {
      const sec = DB.getSectorMeta(p.sector);
      const kin = DB.getKinshipTitle(p);
      const hay = [
        p.name, p.dates, p.datesDetail, p.place, p.marriage,
        p.military, p.badge, p.bio, kin, sec.title, sec.subtitle
      ].filter(Boolean).join(' ').toLowerCase();
      return { person: p, hay: hay, sec: sec, kin: kin };
    });

    function closeDropdown() {
      dropdown.hidden = true;
      input.setAttribute('aria-expanded', 'false');
    }

    function wireDropdownActions() {
      dropdown.querySelectorAll('[data-s-dossier]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.getAttribute('data-s-dossier');
          closeDropdown();
          global.HERITAGE_DOSSIER.openDossier(id);
        });
      });
      dropdown.querySelectorAll('[data-s-locate]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.getAttribute('data-s-locate');
          closeDropdown();
          locatePersonOnMap(id);
        });
      });
      const openCatalogBtn = dropdown.querySelector('[data-s-open-picker]');
      if (openCatalogBtn) {
        openCatalogBtn.addEventListener('click', function () {
          closeDropdown();
          openRelativesPicker('all');
        });
      }
    }

    function renderPersonRow(p, kin) {
      const st = DB.getStatusMeta(p);
      const datePart = p.dates && p.dates.trim() ? `<span>${esc(p.dates)}</span>` : '';
      const placePart = p.place && p.place.trim() ? `<span>${esc(p.place)}</span>` : '';
      return `
        <div class="search-item">
          <div class="search-item-info">
            <div class="search-item-name">${p.isCandidate ? '⚠ ' : (p.sharedGold ? '✦ ' : '')}${esc(p.name)}</div>
            <div class="search-item-meta">
              <span class="pill ${st.cls}">${st.icon} ${esc(st.short)}</span>
              <span>Пок. ${p.gen} • ${esc(kin)}</span>
              ${datePart}
              ${placePart}
            </div>
          </div>
          <div class="search-item-actions">
            <button type="button" class="search-act-btn" data-s-dossier="${esc(p.id)}">📄 Досье</button>
            <button type="button" class="search-act-btn primary" data-s-locate="${esc(p.id)}">📍 На карте</button>
          </div>
        </div>
      `;
    }

    function renderQuickMenu() {
      const quickGroups = [
        { title: 'Ядро семьи (Поколения 0–2)', ids: ['I1', 'E_BOGD_EVG', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7'] },
        { title: '★ Воины рода и герои ВОВ', ids: ['I14', 'E_BAEV_VAS_S', 'I54', 'E_NEK_GAV_YAK', 'E_BAEV_KUZ_YU'] },
        { title: '✦ Общие предки ×2 и древнейшие корни (XVI–XVII вв.)', ids: ['I51', 'I44', 'I33', 'I144'] }
      ];
      const groupsHtml = quickGroups.map(function (g) {
        const rows = g.ids.map(function (id) {
          const p = DB.BY_ID.get(id);
          return p ? renderPersonRow(p, DB.getKinshipTitle(p)) : '';
        }).join('');
        return `<div class="search-group-heading">${esc(g.title)}</div>${rows}`;
      }).join('');

      dropdown.innerHTML = `
        <button type="button" class="search-quick-open-btn" data-s-open-picker="1">
          <span>👥 Открыть полное меню выбора всех ${DB.ALL_PEOPLE.length} родственников (по ветвям и поколениям)</span>
          <span aria-hidden="true">→</span>
        </button>
        ${groupsHtml}
      `;
      wireDropdownActions();
      dropdown.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    function runSearch(rawQuery) {
      const q = rawQuery.trim().toLowerCase();
      clearBtn.hidden = !q;
      if (!q) {
        renderQuickMenu();
        return;
      }

      const terms = q.split(/\s+/).filter(Boolean);
      const matches = [];
      for (const item of index) {
        if (terms.every(t => item.hay.includes(t))) {
          const nameHit = item.person.name.toLowerCase().includes(q) ? 0 : 1;
          const typeRank = item.person.isDirect ? 0 : (item.person.isCandidate ? 2 : 1);
          matches.push({ item, score: nameHit * 10 + typeRank });
        }
      }
      matches.sort((a, b) => a.score - b.score || a.item.person.gen - b.item.person.gen);

      const top = matches.slice(0, 20);
      if (!top.length) {
        dropdown.innerHTML = `
          <button type="button" class="search-quick-open-btn" data-s-open-picker="1">
            <span>👥 Открыть полный каталог всех ${DB.ALL_PEOPLE.length} родственников</span>
            <span aria-hidden="true">→</span>
          </button>
          <div class="search-empty">По запросу «${esc(rawQuery)}» ничего не найдено. Попробуйте фамилию, деревню (например, Лобаново, Данилово, Бемыж) или год (1864, 1941).</div>
        `;
        wireDropdownActions();
      } else {
        const rowsHtml = top.map(m => renderPersonRow(m.item.person, m.item.kin)).join('');
        dropdown.innerHTML = `
          <button type="button" class="search-quick-open-btn" data-s-open-picker="1">
            <span>👥 Открыть полный каталог всех ${DB.ALL_PEOPLE.length} родственников</span>
            <span aria-hidden="true">→</span>
          </button>
          <div class="search-count">Найдено совпадений: ${matches.length}${matches.length > top.length ? ` (показаны первые ${top.length})` : ''}</div>
          ${rowsHtml}
        `;
        wireDropdownActions();
      }

      dropdown.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }

    input.addEventListener('input', function () {
      runSearch(input.value);
    });
    input.addEventListener('focus', function () {
      runSearch(input.value);
    });
    input.addEventListener('click', function () {
      if (dropdown.hidden) runSearch(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDropdown();
    });
    clearBtn.addEventListener('click', function () {
      input.value = '';
      clearBtn.hidden = true;
      renderQuickMenu();
      input.focus();
    });
    document.addEventListener('click', function (e) {
      if (wrap && !wrap.contains(e.target)) {
        closeDropdown();
      }
    });
  }

  // ========================================================================
  // МОДАЛЬНОЕ МЕНЮ «КАТАЛОГ И ВЫБОР РОДСТВЕННИКОВ» (<dialog closedby="any">)
  // ========================================================================
  let pickerState = {
    category: 'all',
    query: '',
    indexed: null
  };

  function ensurePickerIndex() {
    if (pickerState.indexed) return pickerState.indexed;
    const DB = global.FAMILY_DB;
    pickerState.indexed = DB.ALL_PEOPLE.map(function (p) {
      const sec = DB.getSectorMeta(p.sector);
      const kin = DB.getKinshipTitle(p);
      const hay = [
        p.name, p.dates, p.datesDetail, p.place, p.marriage,
        p.military, p.badge, p.bio, kin, sec.title, sec.shortTitle, sec.subtitle
      ].filter(Boolean).join(' ').toLowerCase();
      return { p, sec, kin, hay };
    });
    return pickerState.indexed;
  }

  function renderPickerContent() {
    const DB = global.FAMILY_DB;
    const catBar = document.getElementById('picker-cat-bar');
    const bodyEl = document.getElementById('picker-body');
    const clearBtn = document.getElementById('picker-filter-clear');
    if (!catBar || !bodyEl) return;

    const all = ensurePickerIndex();
    const cats = [
      { id: 'all', label: `Все (${all.length})` },
      { id: 'direct', label: `🌳 Прямые предки (${DB.DIRECT.length})` },
      { id: 'extended', label: `🌿 Боковая родня (${DB.EXTENDED.filter(p => !p.isCandidate && !p.isExternalBranch).length})` }
    ].concat((DB.ENCYC.SECTORS || []).map(function (s) {
      const c = all.filter(it => it.p.sector === s.id).length;
      return { id: `sector:${s.id}`, label: `${s.shortTitle} (${c})`, colorVar: s.colorVar };
    })).concat([
      { id: 'military', label: `★ Воины (${all.filter(it => Boolean(it.p.military)).length})` },
      { id: 'shared', label: `✦ Общие предки ×2 (${all.filter(it => Boolean(it.p.sharedGold)).length})` },
      { id: 'candidates', label: `⚠ Кандидаты (${DB.EXTENDED.filter(p => p.isCandidate).length})` },
      { id: 'external', label: `🟣 Ветка FS (${DB.EXTENDED.filter(p => p.isExternalBranch).length})` }
    ]);

    catBar.innerHTML = cats.map(function (c) {
      const act = pickerState.category === c.id ? ' active' : '';
      const style = c.colorVar ? ` style="--chip-color:var(${c.colorVar});"` : '';
      const dot = c.colorVar ? '<span class="sector-dot" aria-hidden="true"></span>' : '';
      return `<button type="button" class="sector-chip${act}" data-picker-cat="${esc(c.id)}"${style}>${dot}<span>${esc(c.label)}</span></button>`;
    }).join('');

    catBar.querySelectorAll('[data-picker-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        pickerState.category = btn.getAttribute('data-picker-cat');
        renderPickerContent();
      });
    });

    const q = pickerState.query.trim().toLowerCase();
    if (clearBtn) clearBtn.hidden = !(q || pickerState.category !== 'all');
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];

    const filtered = all.filter(function (it) {
      const p = it.p;
      if (pickerState.category === 'direct' && !p.isDirect) return false;
      if (pickerState.category === 'extended' && (p.isDirect || p.isCandidate || p.isExternalBranch)) return false;
      if (pickerState.category === 'military' && !p.military) return false;
      if (pickerState.category === 'shared' && !p.sharedGold) return false;
      if (pickerState.category === 'candidates' && !p.isCandidate) return false;
      if (pickerState.category === 'external' && !p.isExternalBranch) return false;
      if (pickerState.category.startsWith('sector:')) {
        const sid = pickerState.category.slice(7);
        if (p.sector !== sid) return false;
      }
      if (terms.length && !terms.every(t => it.hay.includes(t))) return false;
      return true;
    });

    const groupsHtml = [];
    for (let g = 0; g <= 15; g++) {
      const list = filtered
        .filter(it => it.p.gen === g)
        .sort((a, b) => (a.p.isDirect === b.p.isDirect ? 0 : a.p.isDirect ? -1 : 1));
      if (!list.length) continue;
      const lbl = DB.getGenBandLabel(g);
      const rows = list.map(function (it) {
        const p = it.p;
        const st = DB.getStatusMeta(p);
        const dateBit = p.dates && p.dates.trim() ? `<span>${esc(p.dates)}</span>` : '';
        const placeBit = p.place && p.place.trim() ? `<span>${esc(p.place)}</span>` : '';
        const milBit = p.military ? `<span class="pill" style="background:var(--warn-bg);color:var(--warn);border-color:var(--warn-border);">★ ${esc(p.military)}</span>` : '';
        return `
          <div class="picker-row${p.isCandidate ? ' is-cand' : ''}" style="--row-accent:var(${it.sec.colorVar});">
            <div class="picker-row-main">
              <div class="picker-row-name">${p.isExternalBranch ? '🟣 ' : (p.isCandidate ? '⚠ ' : (p.sharedGold ? '✦ ' : ''))}${esc(p.name)}</div>
              <div class="picker-row-meta">
                <span class="pill ${st.cls}">${st.icon} ${esc(st.short)}</span>
                <span>${esc(it.sec.shortTitle)}</span>
                <span>• ${esc(it.kin)}</span>
                ${dateBit}
                ${placeBit}
                ${milBit}
              </div>
            </div>
            <div class="picker-row-actions">
              <button type="button" class="search-act-btn" data-p-dossier="${esc(p.id)}">📄 Досье</button>
              <button type="button" class="search-act-btn primary" data-p-locate="${esc(p.id)}">📍 На карте</button>
            </div>
          </div>
        `;
      }).join('');

      groupsHtml.push(`
        <section class="picker-gen-group">
          <div class="picker-gen-header">
            <h2 class="picker-gen-title">${esc(lbl.short)} — ${esc(lbl.sub)}</h2>
            <span class="picker-gen-cnt">${list.length} чел.</span>
          </div>
          <div class="picker-list">${rows}</div>
        </section>
      `);
    }

    bodyEl.innerHTML = `
      <div class="picker-count-bar">Показано родственников: <strong>${filtered.length}</strong> из ${all.length}</div>
      ${groupsHtml.join('') || '<div class="search-empty">По выбранному фильтру совпадений нет. Нажмите «Сбросить», чтобы показать весь список.</div>'}
    `;

    const dialog = document.getElementById('relatives-picker-dialog');
    bodyEl.querySelectorAll('[data-p-dossier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-p-dossier');
        if (dialog && dialog.open) dialog.close();
        global.HERITAGE_DOSSIER.openDossier(id);
      });
    });
    bodyEl.querySelectorAll('[data-p-locate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-p-locate');
        if (dialog && dialog.open) dialog.close();
        locatePersonOnMap(id);
      });
    });
  }

  function openRelativesPicker(initialCategory) {
    const dialog = document.getElementById('relatives-picker-dialog');
    const filterInput = document.getElementById('picker-filter-input');
    const bodyEl = document.getElementById('picker-body');
    if (!dialog) return;
    if (initialCategory) {
      pickerState.category = initialCategory;
    }
    renderPickerContent();
    if (bodyEl) bodyEl.scrollTop = 0;
    if (!dialog.open) {
      dialog.showModal();
    }
    if (filterInput && window.innerWidth >= 760) {
      filterInput.focus();
    }
  }

  function initRelativesPicker() {
    const dialog = document.getElementById('relatives-picker-dialog');
    const closeBtn = document.getElementById('picker-close');
    const filterInput = document.getElementById('picker-filter-input');
    const clearBtn = document.getElementById('picker-filter-clear');
    const toolbarBtn = document.getElementById('relatives-menu-btn');
    const headerBtn = document.getElementById('header-relatives-btn');
    if (!dialog) return;

    if (toolbarBtn) {
      toolbarBtn.addEventListener('click', function () { openRelativesPicker('all'); });
    }
    if (headerBtn) {
      headerBtn.addEventListener('click', function () { openRelativesPicker('all'); });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', function () { dialog.close(); });
    }
    if (filterInput) {
      filterInput.addEventListener('input', function () {
        pickerState.query = filterInput.value;
        renderPickerContent();
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        pickerState.query = '';
        pickerState.category = 'all';
        if (filterInput) filterInput.value = '';
        renderPickerContent();
      });
    }

    // Фолбэк light-dismiss по Modern Web Guidance для браузеров без HTMLDialogElement.prototype.closedBy
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = function (e) {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dialog.addEventListener('pointerdown', function (e) {
        pressedOutside = isOutside(e);
      });
      dialog.addEventListener('pointerup', function (e) {
        if (pressedOutside && isOutside(e)) dialog.close();
      });
    }

    dialog.addEventListener('close', function () {
      dialog.returnValue = '';
    });
  }

  // ========================================================================
  // ИНИЦИАЛИЗАЦИЯ ВСЕГО ПРИЛОЖЕНИЯ
  // ========================================================================
  function bootstrap() {
    initThemeToggle();

    global.HERITAGE_DOSSIER.initDossier({
      onLocate: locatePersonOnMap
    });

    global.HERITAGE_TREE.initTreeRenderer({
      onOpenDossier: function (id) {
        global.HERITAGE_DOSSIER.openDossier(id);
      }
    });

    global.HERITAGE_SECTIONS.initSections({
      onOpenDossier: function (id) {
        global.HERITAGE_DOSSIER.openDossier(id);
      },
      onLocatePerson: locatePersonOnMap,
      onOpenPicker: openRelativesPicker,
      onSwitchChapter: function (chapterId) {
        if (showAllChaptersBelowTree && (currentView === 'tree1' || currentView === 'tree2')) {
          const targetEl = document.getElementById('view-' + chapterId);
          if (targetEl && !targetEl.hidden) {
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
        }
        switchView(chapterId);
      },
      onToggleAllChapters: toggleAllChaptersBelowTree
    });

    initRelativesPicker();
    initLiveSearch();

    document.querySelectorAll('.nav-link[data-view]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-view'));
      });
    });

    const brand = document.getElementById('brand-home');
    if (brand) {
      const goHome = function () { switchView('tree1'); };
      brand.addEventListener('click', goHome);
      brand.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goHome();
        }
      });
    }

    // Начальный экран: Древо 1 (Прямые предки)
    switchView('tree1');

    // Режим «По полочкам» не навязываем — но на узком телефоне пользователь
    // всегда видит чёткую кнопку «📋 По полочкам» прямо над картой.
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }

  global.HERITAGE_APP = {
    switchView,
    locatePersonOnMap,
    openRelativesPicker
  };
})(window);
