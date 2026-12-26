/* ==========================================================================
   РЕНДЕРЕР ИНТЕРАКТИВНОГО ДРЕВА (V3 — 60 FPS GPU SCRIM + O(k) SPOTLIGHT):
   - Планарная семейная раскладка (супруги всегда рядом 36px с 💍)
   - Единая GPU-вуаль + отдельный overlay SVG (4–12 линий) вместо перерисовки
     285 карточек и 450 SVG-линий — мгновенная работа даже на 14% масштабе!
   - Делегирование событий, hover-intent (без дёрганий при быстром проходе
     курсора), rAF-камера и кэшированная линейка поколений без reflow.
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

  const viewport = document.getElementById('tree-viewport');
  const stage = document.getElementById('tree-stage');
  const bandsLayer = document.getElementById('tree-bands-layer');
  const edgesSvg = document.getElementById('tree-edges-svg');
  const spotEdgesSvg = document.getElementById('tree-edges-spotlight-svg');
  const spotScrim = stage ? stage.querySelector('.spotlight-scrim') : null;
  const nodesLayer = document.getElementById('tree-nodes-layer');
  const pinnedRuler = document.getElementById('pinned-ruler');
  const spotlightBar = document.getElementById('spotlight-bar');
  const zoomReadout = document.getElementById('zoom-readout');
  const sectorChipsBar = document.getElementById('sector-chips-bar');
  const canvasShell = document.getElementById('tree-canvas-shell');
  const shelfView = document.getElementById('tree-shelf-view');

  const SPOT_CLASSES = ['spot-self', 'spot-parent', 'spot-spouse', 'spot-sibling', 'spot-child', 'spot-lineage', 'spot-cand', 'spot-ext'];

  const state = {
    activeTree: 'tree1',
    viewMode: 'canvas',
    showCandidates: false,
    showExternal: false,
    shelfSectorFilter: 'all',
    tx: 40,
    ty: 20,
    scale: 0.85,
    minScale: 0.14,
    maxScale: 1.85,
    stageW: 2000,
    stageH: 2000,
    viewportW: 1200,
    viewportH: 600,
    bands: [],
    rulerPills: [],
    rects: new Map(),
    cardEls: new Map(),
    cardTagEls: new Map(),
    edgesByMember: new Map(),
    decorsByMember: new Map(),
    activeSpotCards: new Set(),
    activeSpotDecors: new Set(),
    activeSpotlightId: null,
    activeSpotlightLocked: false,
    sectorBounds: {},
    renderedTreeKey: null,
    lockedSpotlightId: null,
    hoverSpotlightId: null,
    pendingHoverId: null,
    hoverTimer: null,
    leaveTimer: null,
    lastHoverX: 0,
    lastHoverY: 0,
    isDragging: false,
    interactionQuietUntil: 0,
    cameraRaf: null,
    animRaf: null,
    isZoomedOut: false,
    lastEdgeScale: 1,
    lastTagScale: 1,
    sbEls: null,
    onOpenDossier: null
  };

  function ensureSpotlightBarDom() {
    if (!spotlightBar) return null;
    let hint = document.getElementById('sb-hint');
    let main = document.getElementById('sb-main');
    if (!hint || !main) {
      spotlightBar.innerHTML =
        '<div class="spotlight-hint" id="sb-hint">💡 Задержите курсор на карточку (или нажмите <strong>🔍</strong>), чтобы подсветить семью. Клик по карточке открывает Досье, двойной клик по фону приближает.</div>' +
        '<div class="sb-main" id="sb-main" hidden><div class="sb-title"><strong id="sb-name"></strong><span class="sb-sub" id="sb-sub"></span></div><div class="sb-chips" id="sb-chips"></div></div>' +
        '<div class="sb-actions" id="sb-actions" hidden><button type="button" class="sb-btn" id="sb-zoom-focus" hidden>🎯 Приблизить</button><button type="button" class="sb-btn primary" id="sb-open-dossier">📄 Досье</button><button type="button" class="sb-btn" id="sb-clear-spot">✕ Сбросить</button></div>';
      hint = document.getElementById('sb-hint');
      main = document.getElementById('sb-main');
    }
    const els = {
      hint,
      main,
      name: document.getElementById('sb-name'),
      sub: document.getElementById('sb-sub'),
      chips: document.getElementById('sb-chips'),
      actions: document.getElementById('sb-actions'),
      zoomBtn: document.getElementById('sb-zoom-focus'),
      openBtn: document.getElementById('sb-open-dossier'),
      clearBtn: document.getElementById('sb-clear-spot')
    };
    if (els.zoomBtn && !els.zoomBtn._bound) {
      els.zoomBtn._bound = true;
      els.zoomBtn.addEventListener('click', function () {
        const targetId = state.lockedSpotlightId || state.activeSpotlightId;
        if (targetId) focusNode(targetId, { scale: 0.92, highlight: true, animate: true });
      });
    }
    if (els.openBtn && !els.openBtn._bound) {
      els.openBtn._bound = true;
      els.openBtn.addEventListener('click', function () {
        const targetId = state.lockedSpotlightId || state.activeSpotlightId;
        if (targetId && state.onOpenDossier) state.onOpenDossier(targetId);
      });
    }
    if (els.clearBtn && !els.clearBtn._bound) {
      els.clearBtn._bound = true;
      els.clearBtn.addEventListener('click', function () {
        clearSpotlight(true);
      });
    }
    state.sbEls = els;
    return els;
  }

  function initTreeRenderer(opts) {
    state.onOpenDossier = opts && opts.onOpenDossier ? opts.onOpenDossier : null;
    ensureSpotlightBarDom();
    measureViewport();
    if (typeof ResizeObserver !== 'undefined' && viewport) {
      const ro = new ResizeObserver(function () {
        measureViewport();
        updatePinnedRuler();
      });
      ro.observe(viewport);
    } else {
      window.addEventListener('resize', function () {
        measureViewport();
        updatePinnedRuler();
      });
    }
    bindNodeDelegation();
    bindCameraInteractions();
    bindToolbarControls();
  }

  function measureViewport() {
    if (!viewport) return;
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (w > 0) state.viewportW = w;
    if (h > 0) state.viewportH = h;
  }

  function getNodesForTree(treeId) {
    const DB = global.FAMILY_DB;
    return treeId === 'tree1' ? DB.DIRECT : DB.ALL_PEOPLE;
  }

  function isNodeVisible(node) {
    if (!node || !state.cardEls.has(node.id)) return false;
    if (state.activeTree === 'tree2' && !state.showCandidates && node.isCandidate) return false;
    if (state.activeTree === 'tree2' && !state.showExternal && node.isExternalBranch) return false;
    return true;
  }

  function renderTree(treeId, opts) {
    const DB = global.FAMILY_DB;
    const L = global.HERITAGE_TREE_LAYOUT;
    state.activeTree = treeId;
    clearSpotlight(true);

    const titleEl = document.getElementById('tree-view-title');
    const subEl = document.getElementById('tree-view-subtitle');
    const candBtn = document.getElementById('candidate-toggle');
    const extBtn = document.getElementById('external-toggle');

    if (treeId === 'tree1') {
      titleEl.textContent = 'Древо 1: Прямые предки';
      subEl.textContent = `Супруги рядом (💍), родители строго под детьми • ${DB.DIRECT.length} прямых узлов (Пок. 0–15)`;
      if (candBtn) candBtn.hidden = true;
      if (extBtn) extBtn.hidden = true;
    } else {
      const extCount = DB.EXTENDED.filter(p => !p.isCandidate && !p.isExternalBranch).length;
      const candCount = DB.EXTENDED.filter(p => p.isCandidate).length;
      const extFsCount = DB.EXTENDED.filter(p => p.isExternalBranch).length;
      titleEl.textContent = 'Древо 2: Вся семья';
      subEl.textContent = `Наведите на карточку для подсветки семьи • +${extCount} родных (+${candCount} «Не факт», +${extFsCount} ветка FS по кнопкам)`;
      if (candBtn) candBtn.hidden = false;
      if (extBtn) extBtn.hidden = false;
    }

    renderSectorChips();

    if (state.renderedTreeKey !== treeId) {
      buildCanvasDOM(treeId, DB, L);
      state.renderedTreeKey = treeId;
    }

    syncCandidatesVisibility();
    syncExternalVisibility();
    measureViewport();

    if (state.viewMode === 'shelf') {
      renderShelfView();
    }

    if (!opts || !opts.preserveCamera) {
      if (window.innerWidth < 760) {
        focusNode('I1', { scale: 0.72, highlight: false, animate: false });
      } else {
        focusNode('I1', { scale: 0.78, highlight: false, animate: false });
      }
    }
  }

  function buildCanvasDOM(treeId, DB, L) {
    const nodes = getNodesForTree(treeId);
    const sectors = DB.ENCYC.SECTORS;

    // Pass 1: Планарная рекурсивная раскладка
    const horiz = L.computeHorizontalLayout(nodes, sectors);
    state.sectorBounds = horiz.sectorBounds;
    state.stageW = horiz.totalWidth;

    nodesLayer.innerHTML = '';
    const cardEls = new Map();
    const cardTagEls = new Map();
    const frag = document.createDocumentFragment();

    for (const p of nodes) {
      const el = createPersonCardEl(p, DB);
      const x = horiz.nodePosX.get(p.id) || 0;
      el.style.left = x + 'px';
      el.style.top = '0px';
      frag.appendChild(el);
      cardEls.set(p.id, el);
      cardTagEls.set(p.id, el.firstElementChild);
    }
    nodesLayer.appendChild(frag);
    state.cardEls = cardEls;
    state.cardTagEls = cardTagEls;

    stage.style.width = state.stageW + 'px';
    const measuredHeights = new Map();
    for (const [id, el] of cardEls) {
      measuredHeights.set(id, Math.ceil(el.offsetHeight) || 96);
    }

    // Pass 2: Вертикальные полосы поколений по измеренным высотам
    const vert = L.computeVerticalLayout(nodes, measuredHeights, horiz.maxGen);
    state.bands = vert.bands;
    state.stageH = vert.totalHeight;
    stage.style.height = state.stageH + 'px';

    const rects = new Map();
    for (const p of nodes) {
      const el = cardEls.get(p.id);
      const x = horiz.nodePosX.get(p.id) || 0;
      const y = vert.nodePosY.get(p.id) || 0;
      const w = L.CONFIG.CARD_W;
      const h = measuredHeights.get(p.id) || 96;
      el.style.top = y + 'px';
      rects.set(p.id, {
        x, y, w, h,
        right: x + w,
        bottom: y + h,
        cx: x + w / 2,
        cy: y + h / 2
      });
    }
    state.rects = rects;

    bandsLayer.innerHTML = vert.bands.map(function (b) {
      const h = b.corridorBottom - b.top;
      return `<div class="gen-band${b.gen % 2 === 1 ? ' alt' : ''}" style="top:${b.top}px;height:${h}px;"></div>`;
    }).join('');

    if (pinnedRuler) {
      pinnedRuler.innerHTML = vert.bands.map(function (b) {
        const lbl = DB.getGenBandLabel(b.gen);
        return `
          <div class="pinned-ruler-pill" data-ruler-gen="${b.gen}">
            <span class="pr-short">${esc(lbl.short)}</span>
            <span class="pr-sub">${esc(lbl.sub)}</span>
          </div>
        `;
      }).join('');
      const pillEls = pinnedRuler.querySelectorAll('.pinned-ruler-pill');
      state.rulerPills = [];
      for (let i = 0; i < pillEls.length; i++) {
        state.rulerPills.push({
          el: pillEls[i],
          bandY: vert.bands[i].contentTop + 6,
          visible: null
        });
      }
    }

    // Pass 3: Статический базовый SVG + O(1) индексы для мгновенного overlay Spotlight SVG
    const decor = L.buildEdgesAndDecorations(nodes, rects, vert.bands);

    const vb = `0 0 ${state.stageW} ${state.stageH}`;
    edgesSvg.setAttribute('width', String(state.stageW));
    edgesSvg.setAttribute('height', String(state.stageH));
    edgesSvg.setAttribute('viewBox', vb);

    if (spotEdgesSvg) {
      spotEdgesSvg.setAttribute('width', '0');
      spotEdgesSvg.setAttribute('height', '0');
      spotEdgesSvg.setAttribute('viewBox', '0 0 0 0');
      spotEdgesSvg.style.left = '0px';
      spotEdgesSvg.style.top = '0px';
      spotEdgesSvg.innerHTML = '';
    }

    const computePathBBox = function (d) {
      const nums = d.match(/-?\d+(?:\.\d+)?/g);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      if (nums) {
        for (let k = 0; k + 1 < nums.length; k += 2) {
          const x = parseFloat(nums[k]);
          const y = parseFloat(nums[k + 1]);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      return { minX, minY, maxX, maxY };
    };

    const edgesByMember = new Map();
    const basePathsHtml = [];
    for (let i = 0; i < decor.paths.length; i++) {
      const pt = decor.paths[i];
      basePathsHtml.push(`<path class="${pt.cls}" d="${pt.d}"/>`);

      const isCand = pt.cls.indexOf('edge-candidate') !== -1;
      const isMarriage = pt.kind === 'marriage';
      const isBio = pt.cls.indexOf('edge-bio') !== -1;
      const isLineage = pt.cls.indexOf('edge-lineage') !== -1;
      const isExt = pt.cls.indexOf('edge-external') !== -1;
      let spotCls = 'spot-edge-line';
      if (isMarriage) spotCls += ' is-marriage';
      if (isBio) spotCls += ' is-bio';
      if (isLineage) spotCls += ' is-lineage';
      if (isCand) spotCls += ' is-cand';
      if (isExt) spotCls += ' is-external';

      const bb = computePathBBox(pt.d);
      const edgeInfo = {
        idx: i,
        d: pt.d,
        kind: pt.kind || '',
        isCandidate: isCand,
        isExternal: isExt,
        spotCls: spotCls,
        minX: bb.minX,
        minY: bb.minY,
        maxX: bb.maxX,
        maxY: bb.maxY,
        members: new Set(pt.members || [])
      };
      for (const mid of edgeInfo.members) {
        let arr = edgesByMember.get(mid);
        if (!arr) {
          arr = [];
          edgesByMember.set(mid, arr);
        }
        arr.push(edgeInfo);
      }
    }
    edgesSvg.innerHTML = basePathsHtml.join('');
    state.edgesByMember = edgesByMember;

    const decorsByMember = new Map();
    const decFrag = document.createDocumentFragment();
    const indexDecor = function (el, members, isCand) {
      el._members = new Set(members || []);
      el._isCandidate = Boolean(isCand);
      for (const mid of el._members) {
        let arr = decorsByMember.get(mid);
        if (!arr) {
          arr = [];
          decorsByMember.set(mid, arr);
        }
        arr.push(el);
      }
    };

    for (const r of decor.rings) {
      const span = document.createElement('span');
      span.className = 'marriage-ring' + (r.isCandidate ? ' is-candidate-ring' : '') + (r.isExternalBranch ? ' is-external-ring' : '');
      span.style.left = r.x + 'px';
      span.style.top = r.y + 'px';
      span.title = r.title;
      span.setAttribute('aria-hidden', 'true');
      span.textContent = '💍';
      indexDecor(span, r.members, r.isCandidate);
      decFrag.appendChild(span);
    }
    for (const lb of decor.labels) {
      const div = document.createElement('div');
      div.className = lb.cls || 'edge-pill-label';
      div.style.left = lb.x + 'px';
      div.style.top = lb.y + 'px';
      div.textContent = lb.text;
      indexDecor(div, lb.members, false);
      decFrag.appendChild(div);
    }
    nodesLayer.appendChild(decFrag);
    state.decorsByMember = decorsByMember;
    state.activeSpotCards.clear();
    state.activeSpotDecors.clear();
  }

  function createPersonCardEl(p, DB) {
    const sector = DB.getSectorMeta(p.sector);
    const status = DB.getStatusMeta(p);

    const card = document.createElement('div');
    card.className = 'person-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    if (p.id === 'I1') card.classList.add('is-root');
    if (p.sharedGold) card.classList.add('is-gold');
    if (p.status === 'gap') card.classList.add('is-gap');
    if (p.isCandidate) card.classList.add('is-candidate');
    if (p.isExternalBranch) card.classList.add('is-external');
    if (!p.isDirect && !p.isCandidate && !p.isExternalBranch) card.classList.add('is-collateral');

    card.dataset.personId = p.id;
    card.style.setProperty('--card-accent', `var(${sector.colorVar})`);

    const datesHtml = p.dates && p.dates.trim()
      ? `<div class="card-dates">${esc(p.dates)}</div>`
      : '';
    const placeHtml = p.place && p.place.trim()
      ? `<div class="card-place">${esc(p.place)}</div>`
      : '';
    const badgeText = p.military || p.badge || '';
    const badgeHtml = badgeText
      ? `<div class="card-badge${p.military ? ' mil' : ''}">${esc(badgeText)}</div>`
      : '';

    card.innerHTML = `<span class="spot-role-tag" aria-hidden="true"></span><div class="card-top-meta"><span class="card-gen-tag">Пок. ${p.gen} • ${esc(sector.shortTitle)}</span><div class="card-top-right"><span class="card-status-dot ${status.cls}" title="${esc(status.label)}">${status.icon}</span><button type="button" class="card-spot-btn" title="Закрепить подсветку семьи на карте" aria-label="Подсветить связи ${esc(p.name)}">🔍</button></div></div><div class="card-name">${esc(p.name)}</div>${datesHtml}${placeHtml}${badgeHtml}`;

    return card;
  }

  // ========================================================================
  // ДЕЛЕГИРОВАНИЕ СОБЫТИЙ КАРТОЧЕК (4 обработчика вместо 1400+!) + HOVER-INTENT
  // ========================================================================
  function cancelHoverTimers() {
    if (state.hoverTimer) {
      clearTimeout(state.hoverTimer);
      state.hoverTimer = null;
    }
    if (state.leaveTimer) {
      clearTimeout(state.leaveTimer);
      state.leaveTimer = null;
    }
    state.pendingHoverId = null;
  }

  function bindNodeDelegation() {
    nodesLayer.addEventListener('click', function (e) {
      const spotBtn = e.target.closest('.card-spot-btn');
      if (spotBtn) {
        e.stopPropagation();
        const card = spotBtn.closest('.person-card');
        if (!card) return;
        const id = card.dataset.personId;
        cancelHoverTimers();
        if (state.lockedSpotlightId === id) {
          clearSpotlight(true);
        } else {
          state.lockedSpotlightId = id;
          applySpotlight(id, true);
        }
        return;
      }
      const card = e.target.closest('.person-card');
      if (card && state.onOpenDossier) {
        state.onOpenDossier(card.dataset.personId);
      }
    });

    nodesLayer.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.person-card');
      if (!card || e.target.closest('.card-spot-btn')) return;
      e.preventDefault();
      if (state.onOpenDossier) state.onOpenDossier(card.dataset.personId);
    });

    const scheduleHoverForCard = function (id, clientX, clientY, forceDelay) {
      if (state.leaveTimer) {
        clearTimeout(state.leaveTimer);
        state.leaveTimer = null;
      }
      if (id === state.activeSpotlightId && !state.activeSpotlightLocked) {
        if (state.hoverTimer) {
          clearTimeout(state.hoverTimer);
          state.hoverTimer = null;
        }
        state.pendingHoverId = null;
        return;
      }
      state.lastHoverX = clientX;
      state.lastHoverY = clientY;
      if (state.hoverTimer) clearTimeout(state.hoverTimer);
      state.pendingHoverId = id;
      const waitQuiet = Math.max(0, state.interactionQuietUntil - performance.now());
      const baseDelay = typeof forceDelay === 'number' ? forceDelay : (state.scale < 0.55 ? 48 : 28);
      const delay = Math.max(baseDelay, Math.ceil(waitQuiet) + 12);
      state.hoverTimer = setTimeout(function () {
        state.hoverTimer = null;
        const targetId = state.pendingHoverId;
        state.pendingHoverId = null;
        if (!targetId || state.lockedSpotlightId || state.isDragging) return;
        if (performance.now() < state.interactionQuietUntil) {
          scheduleHoverForCard(targetId, state.lastHoverX, state.lastHoverY, 24);
          return;
        }
        state.hoverSpotlightId = targetId;
        applySpotlight(targetId, false);
      }, delay);
    };

    nodesLayer.addEventListener('pointerover', function (e) {
      if (e.pointerType === 'touch') return;
      if (state.lockedSpotlightId || state.isDragging) return;
      const card = e.target.closest('.person-card');
      if (!card) return;
      const id = card.dataset.personId;
      if (!id || id === state.pendingHoverId) return;
      scheduleHoverForCard(id, e.clientX, e.clientY);
    });

    nodesLayer.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      state.lastHoverX = e.clientX;
      state.lastHoverY = e.clientY;
      // Не сбрасываем таймер при движении внутри одной карточки — иначе на мелком масштабе выделение не срабатывало!
      if (state.lockedSpotlightId || state.isDragging || state.pendingHoverId) return;
      const card = e.target.closest('.person-card');
      if (!card) return;
      const id = card.dataset.personId;
      if (!id || (id === state.activeSpotlightId && !state.activeSpotlightLocked)) return;
      scheduleHoverForCard(id, e.clientX, e.clientY);
    });

    nodesLayer.addEventListener('pointerout', function (e) {
      if (e.pointerType === 'touch') return;
      const card = e.target.closest('.person-card');
      if (!card) return;
      const nextCard = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.person-card') : null;
      if (nextCard === card) return;
      if (state.hoverTimer && (!nextCard || nextCard.dataset.personId !== state.pendingHoverId)) {
        clearTimeout(state.hoverTimer);
        state.hoverTimer = null;
        state.pendingHoverId = null;
      }
      if (state.lockedSpotlightId) return;
      if (!nextCard && state.activeSpotlightId) {
        if (state.leaveTimer) clearTimeout(state.leaveTimer);
        state.leaveTimer = setTimeout(function () {
          state.leaveTimer = null;
          if (!state.lockedSpotlightId && !state.pendingHoverId) {
            clearSpotlight(false);
          }
        }, 160);
      }
    });

    // Escape сбрасывает закреплённую подсветку (если не открыто Досье)
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !state.lockedSpotlightId) return;
      const dlg = document.getElementById('dossier-dialog');
      if (dlg && dlg.open) return;
      clearSpotlight(true);
    });
  }

  // ========================================================================
  // O(k) ПОДСВЕТКА СЕМЬИ (SPOTLIGHT) — КАСАЕТСЯ ТОЛЬКО 4–12 ЭЛЕМЕНТОВ!
  // ========================================================================
  function resetActiveSpotElements() {
    for (const id of state.activeSpotCards) {
      const el = state.cardEls.get(id);
      if (el) el.classList.remove(...SPOT_CLASSES);
      const tag = state.cardTagEls.get(id);
      if (tag && tag.textContent) tag.textContent = '';
    }
    state.activeSpotCards.clear();

    for (const decEl of state.activeSpotDecors) {
      decEl.classList.remove('is-spot-decor');
    }
    state.activeSpotDecors.clear();
  }

  function applySpotlight(personId, isLocked) {
    const DB = global.FAMILY_DB;
    const p = DB.BY_ID.get(personId);
    if (!p || !isNodeVisible(p)) return;

    const lockedFlag = Boolean(isLocked);
    if (state.activeSpotlightId === personId && state.activeSpotlightLocked === lockedFlag) {
      return;
    }

    resetActiveSpotElements();

    const rels = DB.getRelations(personId);
    const parentIds = new Set();
    const spouseIds = new Set();
    const siblingIds = new Set();
    const childIds = new Set();
    const attachedIds = new Set();

    const markCard = function (id, cls, label) {
      const el = state.cardEls.get(id);
      if (!el) return;
      el.classList.add(cls);
      const tag = state.cardTagEls.get(id);
      if (tag) tag.textContent = label;
      state.activeSpotCards.add(id);
    };

    markCard(personId, 'spot-self', '★ Выбран');

    for (const rp of rels.parents) {
      if (!isNodeVisible(rp)) continue;
      parentIds.add(rp.id);
      markCard(rp.id, 'spot-parent', rp.sex === 'F' ? 'Мать' : 'Отец');
    }
    for (const rp of rels.spouses) {
      if (!isNodeVisible(rp)) continue;
      spouseIds.add(rp.id);
      markCard(rp.id, 'spot-spouse', rp.sex === 'F' ? '💍 Жена' : '💍 Муж');
    }
    for (const rp of rels.siblings) {
      if (!isNodeVisible(rp)) continue;
      siblingIds.add(rp.id);
      markCard(rp.id, 'spot-sibling', rp.sex === 'F' ? 'Сестра' : 'Брат');
    }
    for (const rp of rels.children) {
      if (!isNodeVisible(rp)) continue;
      childIds.add(rp.id);
      markCard(rp.id, 'spot-child', rp.sex === 'F' ? 'Дочь' : 'Сын');
    }
    for (const item of (rels.lineage || [])) {
      if (!isNodeVisible(item.person) || state.activeSpotCards.has(item.person.id)) continue;
      markCard(item.person.id, 'spot-lineage', item.tag || 'Родоначальник');
    }
    for (const item of rels.attached) {
      if (!isNodeVisible(item.person) || state.activeSpotCards.has(item.person.id)) continue;
      attachedIds.add(item.person.id);
      if (item.person.isExternalBranch) {
        markCard(item.person.id, 'spot-ext', '🟣 Ветка FS');
      } else {
        markCard(item.person.id, 'spot-cand', '⚠ Связь');
      }
    }

    // Собираем ТОЛЬКО 4–12 линий семьи по O(1)-индексу (не трогая 450 базовых путей!)
    const showCand = state.activeTree !== 'tree2' || state.showCandidates;
    const showExt = state.activeTree !== 'tree2' || state.showExternal;
    const hitEdges = new Set();

    const directEdges = state.edgesByMember.get(personId) || [];
    for (let i = 0; i < directEdges.length; i++) {
      const e = directEdges[i];
      if (e.isCandidate && !showCand) continue;
      if (e.isExternal && !showExt) continue;
      hitEdges.add(e);
    }

    // Добавляем веточки родных братьев/сестёр и брак родителей (O(k) по родителям!)
    for (const pid of parentIds) {
      const pEdges = state.edgesByMember.get(pid) || [];
      for (let i = 0; i < pEdges.length; i++) {
        const e = pEdges[i];
        if (hitEdges.has(e) || (e.isCandidate && !showCand) || (e.isExternal && !showExt)) continue;
        if (e.kind === 'child') {
          for (const sid of siblingIds) {
            if (e.members.has(sid)) {
              hitEdges.add(e);
              break;
            }
          }
        } else if (e.kind === 'marriage' && parentIds.size >= 2) {
          let allParents = true;
          for (const mid of e.members) {
            if (!parentIds.has(mid)) { allParents = false; break; }
          }
          if (allParents) hitEdges.add(e);
        }
      }
    }

    if (spotEdgesSvg) {
      if (hitEdges.size > 0) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const parts = [];
        for (const e of hitEdges) {
          if (e.minX < minX) minX = e.minX;
          if (e.minY < minY) minY = e.minY;
          if (e.maxX > maxX) maxX = e.maxX;
          if (e.maxY > maxY) maxY = e.maxY;
          parts.push(`<path class="${e.spotCls}" d="${e.d}"/>`);
        }
        const pad = 28;
        const vx = Math.floor(minX - pad);
        const vy = Math.floor(minY - pad);
        const vw = Math.max(1, Math.ceil(maxX - minX + pad * 2));
        const vh = Math.max(1, Math.ceil(maxY - minY + pad * 2));
        spotEdgesSvg.style.left = vx + 'px';
        spotEdgesSvg.style.top = vy + 'px';
        spotEdgesSvg.setAttribute('width', String(vw));
        spotEdgesSvg.setAttribute('height', String(vh));
        spotEdgesSvg.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
        spotEdgesSvg.innerHTML = parts.join('');
      } else {
        spotEdgesSvg.setAttribute('width', '0');
        spotEdgesSvg.setAttribute('height', '0');
        spotEdgesSvg.innerHTML = '';
      }
    }

    // Поднимаем поверх вуали только 💍 и плашки детей этой семьи (O(k)!)
    const decorsToCheck = new Set(state.decorsByMember.get(personId) || []);
    for (const pid of parentIds) {
      const list = state.decorsByMember.get(pid);
      if (list) {
        for (let i = 0; i < list.length; i++) decorsToCheck.add(list[i]);
      }
    }
    for (const decEl of decorsToCheck) {
      if (decEl._isCandidate && !showCand) continue;
      const m = decEl._members;
      let hit = m.has(personId);
      if (!hit && parentIds.size >= 2) {
        hit = true;
        for (const mid of m) {
          if (!parentIds.has(mid)) { hit = false; break; }
        }
      }
      if (hit) {
        decEl.classList.add('is-spot-decor');
        state.activeSpotDecors.add(decEl);
      }
    }

    if (typeof syncViewportScrim === 'function') syncViewportScrim();
    stage.classList.add('has-spotlight');
    state.activeSpotlightId = personId;
    state.activeSpotlightLocked = lockedFlag;

    renderSpotlightBar(p, rels, lockedFlag);
  }

  function renderSpotlightBar(p, rels, isLocked) {
    const els = state.sbEls || ensureSpotlightBarDom();
    if (!els) return;
    const DB = global.FAMILY_DB;
    const kin = DB.getKinshipTitle(p);

    const activeGroupCount = [rels.parents, rels.spouses, rels.siblings, rels.children]
      .filter(arr => arr.some(isNodeVisible)).length;
    const compact = activeGroupCount >= 3 || isLocked;

    const fmtOne = (x, brief) => {
      const w = x.name.trim().split(/\s+/);
      if (!brief || w.length < 2) return w.slice(0, 2).join(' ');
      return `${w[0]} ${w[1].charAt(0)}.`;
    };

    const fmtNames = (arr) => {
      const visible = arr.filter(isNodeVisible);
      if (!visible.length) return null;
      const full = visible.map(x => x.name).join(', ');
      if (visible.length === 1) {
        return { short: visible[0].name.trim().split(/\s+/).slice(0, 2).join(' '), full };
      }
      if (compact && visible.length > 2) {
        return { short: `${fmtOne(visible[0], true)}, ${fmtOne(visible[1], true)} +${visible.length - 2}`, full };
      }
      const names = visible.map(x => fmtOne(x, compact));
      return {
        short: names.length <= 2 ? names.join(', ') : `${names.slice(0, 2).join(', ')} +${names.length - 2}`,
        full
      };
    };

    const parts = [];
    const par = fmtNames(rels.parents);
    const sp = fmtNames(rels.spouses);
    const sib = fmtNames(rels.siblings);
    const kid = fmtNames(rels.children);
    const lin = fmtNames((rels.lineage || []).map(x => x.person));

    if (par) parts.push(`<span class="sb-chip sb-parent" title="${esc(par.full)}"><strong>Родители:</strong> ${esc(par.short)}</span>`);
    if (sp) parts.push(`<span class="sb-chip sb-spouse" title="${esc(sp.full)}"><strong>💍 Супруг(а):</strong> ${esc(sp.short)}</span>`);
    if (sib) parts.push(`<span class="sb-chip sb-sibling" title="${esc(sib.full)}"><strong>Братья/сёстры:</strong> ${esc(sib.short)}</span>`);
    if (kid) parts.push(`<span class="sb-chip sb-child" title="${esc(kid.full)}"><strong>Дети:</strong> ${esc(kid.short)}</span>`);
    if (lin) parts.push(`<span class="sb-chip sb-sibling" title="${esc(lin.full)}"><strong>Архивный мост:</strong> ${esc(lin.short)}</span>`);

    spotlightBar.classList.add('is-active');
    els.hint.hidden = true;
    els.main.hidden = false;
    els.name.textContent = p.name;
    els.sub.textContent = `Пок. ${p.gen} • ${kin}`;
    els.chips.innerHTML = parts.join('') || '<span class="sb-sub">Крайний известный узел ветви</span>';

    if (isLocked) {
      els.actions.hidden = false;
      els.zoomBtn.hidden = !(state.scale < 0.72);
    } else {
      els.actions.hidden = true;
    }
  }

  function clearSpotlight(clearLock) {
    cancelHoverTimers();
    if (clearLock) state.lockedSpotlightId = null;
    state.hoverSpotlightId = null;

    if (!state.activeSpotlightId && !stage.classList.contains('has-spotlight')) {
      return;
    }

    state.activeSpotlightId = null;
    state.activeSpotlightLocked = false;
    stage.classList.remove('has-spotlight');
    resetActiveSpotElements();
    if (spotEdgesSvg) {
      spotEdgesSvg.setAttribute('width', '0');
      spotEdgesSvg.setAttribute('height', '0');
      spotEdgesSvg.innerHTML = '';
    }

    if (spotlightBar) {
      spotlightBar.classList.remove('is-active');
      const els = state.sbEls || ensureSpotlightBarDom();
      if (els) {
        els.main.hidden = true;
        els.actions.hidden = true;
        els.hint.hidden = false;
      }
    }
  }

  function syncCandidatesVisibility() {
    const candBtn = document.getElementById('candidate-toggle');
    const candState = document.getElementById('candidate-toggle-state');
    const hide = (state.activeTree === 'tree2') && !state.showCandidates;
    stage.classList.toggle('hide-candidates', hide);
    if (candBtn) candBtn.setAttribute('aria-pressed', String(state.showCandidates));
    if (candState) candState.textContent = state.showCandidates ? 'вкл' : 'выкл';
  }

  function setShowCandidates(flag) {
    state.showCandidates = Boolean(flag);
    syncCandidatesVisibility();
    const curId = state.lockedSpotlightId || state.activeSpotlightId;
    if (curId) {
      const wasLocked = Boolean(state.lockedSpotlightId);
      const curNode = global.FAMILY_DB.BY_ID.get(curId);
      if (curNode && isNodeVisible(curNode)) {
        state.activeSpotlightId = null; // форсируем обновление видимых связей/кандидатов
        applySpotlight(curNode.id, wasLocked);
      } else {
        clearSpotlight(true);
      }
    }
    if (state.viewMode === 'shelf') renderShelfView();
  }

  function syncExternalVisibility() {
    const extBtn = document.getElementById('external-toggle');
    const extState = document.getElementById('external-toggle-state');
    const hide = (state.activeTree === 'tree2') && !state.showExternal;
    stage.classList.toggle('hide-external', hide);
    if (extBtn) extBtn.setAttribute('aria-pressed', String(state.showExternal));
    if (extState) extState.textContent = state.showExternal ? 'вкл' : 'выкл';
  }

  function setShowExternal(flag) {
    state.showExternal = Boolean(flag);
    syncExternalVisibility();
    const curId = state.lockedSpotlightId || state.activeSpotlightId;
    if (curId) {
      const wasLocked = Boolean(state.lockedSpotlightId);
      const curNode = global.FAMILY_DB.BY_ID.get(curId);
      if (curNode && isNodeVisible(curNode)) {
        state.activeSpotlightId = null;
        applySpotlight(curNode.id, wasLocked);
      } else {
        clearSpotlight(true);
      }
    }
    if (state.viewMode === 'shelf') renderShelfView();
  }

  function setViewMode(mode) {
    state.viewMode = mode === 'shelf' ? 'shelf' : 'canvas';
    const canvasBtn = document.getElementById('mode-canvas-btn');
    const shelfBtn = document.getElementById('mode-shelf-btn');

    if (canvasBtn) canvasBtn.setAttribute('aria-selected', String(state.viewMode === 'canvas'));
    if (shelfBtn) shelfBtn.setAttribute('aria-selected', String(state.viewMode === 'shelf'));

    canvasShell.hidden = state.viewMode !== 'canvas';
    shelfView.hidden = state.viewMode !== 'shelf';

    if (state.viewMode === 'shelf') {
      renderShelfView();
    } else {
      measureViewport();
      applyTransform(false);
    }
  }

  function renderSectorChips() {
    const DB = global.FAMILY_DB;
    const sectors = DB.ENCYC.SECTORS;
    const leadChips = `
      <button type="button" class="sector-chip chip-special" data-quick-jump="root" title="Перелететь к Артёму и Евгению (Поколение 0)">
        <span>🎯 Артём и Евгений (Пок. 0)</span>
      </button>
      <button type="button" class="sector-chip chip-special" data-quick-jump="mom-family" title="Показать семью мамы (Оксана Викторовна, родители и сёстры)">
        <span>👨‍👩‍👧 Семья мамы</span>
      </button>
    `;
    const branchChips = sectors.map(function (s) {
      return `
        <button type="button" class="sector-chip" data-sector-fly="${esc(s.id)}" style="--chip-color:var(${s.colorVar});">
          <span class="sector-dot" aria-hidden="true"></span>
          <span>${esc(s.shortTitle)}</span>
        </button>
      `;
    }).join('');
    const tailChips = `
      <button type="button" class="sector-chip chip-gold" data-quick-jump="shared-gold" title="Общие предки двух ветвей Неклюдовых в Поколении 11 (двойное 6-юродное родство)">
        <span>✨ Общие предки ×2 (Пок. 11)</span>
      </button>
      <button type="button" class="sector-chip chip-special" data-quick-jump="fit-all" title="Вместить всю карту древа на экран">
        <span>🗺 Вся карта</span>
      </button>
    `;

    sectorChipsBar.innerHTML = leadChips + branchChips + tailChips;

    sectorChipsBar.querySelectorAll('[data-sector-fly]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const sid = btn.getAttribute('data-sector-fly');
        if (state.viewMode === 'shelf') {
          state.shelfSectorFilter = (state.shelfSectorFilter === sid) ? 'all' : sid;
          renderShelfView();
          return;
        }
        const sec = DB.getSectorMeta(sid);
        if (sec && sec.focusId && state.rects.has(sec.focusId)) {
          focusNode(sec.focusId, { scale: window.innerWidth < 760 ? 0.72 : 0.9, highlight: true, animate: true });
        }
      });
    });

    sectorChipsBar.querySelectorAll('[data-quick-jump]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-quick-jump');
        if (state.viewMode === 'shelf') {
          if (act === 'root' || act === 'fit-all') {
            state.shelfSectorFilter = 'all';
            renderShelfView();
            return;
          }
          setViewMode('canvas');
        }
        if (act === 'root') {
          focusNode('I1', { scale: window.innerWidth < 760 ? 0.72 : 0.9, highlight: true, animate: true });
        } else if (act === 'mom-family') {
          focusNode('I3', { scale: window.innerWidth < 760 ? 0.72 : 0.88, highlight: true, animate: true });
        } else if (act === 'shared-gold') {
          focusNode('I51', { scale: window.innerWidth < 760 ? 0.68 : 0.82, highlight: true, animate: true });
        } else if (act === 'fit-all') {
          clearSpotlight(true);
          fitAll(true);
        }
      });
    });
  }

  // ========================================================================
  // РЕЖИМ «ПО ПОЛОЧКАМ» (ПОКОЛЕНИЯ 0–15 ДЛЯ ЧТЕНИЯ ОДНИМ ПАЛЬЦЕМ)
  // ========================================================================
  function renderShelfView() {
    const DB = global.FAMILY_DB;
    const sectors = DB.ENCYC.SECTORS;
    let nodes = getNodesForTree(state.activeTree);
    if (state.activeTree === 'tree2' && !state.showCandidates) {
      nodes = nodes.filter(p => !p.isCandidate);
    }
    if (state.activeTree === 'tree2' && !state.showExternal) {
      nodes = nodes.filter(p => !p.isExternalBranch);
    }

    const filterBtns = [
      `<button type="button" class="sector-chip${state.shelfSectorFilter === 'all' ? ' active' : ''}" data-shelf-filter="all">Все 7 ветвей (${nodes.length})</button>`
    ].concat(sectors.map(function (s) {
      const cnt = nodes.filter(n => n.sector === s.id).length;
      const act = state.shelfSectorFilter === s.id ? ' active' : '';
      return `
        <button type="button" class="sector-chip${act}" data-shelf-filter="${esc(s.id)}" style="--chip-color:var(${s.colorVar});">
          <span class="sector-dot" aria-hidden="true"></span>
          <span>${esc(s.shortTitle)} (${cnt})</span>
        </button>
      `;
    })).join('');

    const filtered = state.shelfSectorFilter === 'all'
      ? nodes
      : nodes.filter(n => n.sector === state.shelfSectorFilter);

    const groupsHtml = [];
    for (let g = 0; g <= 15; g++) {
      const list = filtered.filter(n => n.gen === g);
      if (!list.length) continue;
      const lbl = DB.getGenBandLabel(g);
      const cardsHtml = list.map(function (p) {
        const sec = DB.getSectorMeta(p.sector);
        const st = DB.getStatusMeta(p);
        const kin = DB.getKinshipTitle(p);
        const cls = ['shelf-card'];
        if (p.sharedGold) cls.push('is-gold');
        if (p.isCandidate) cls.push('is-candidate');
        if (p.isExternalBranch) cls.push('is-external');
        return `
          <article class="${cls.join(' ')}" style="--card-accent:var(${sec.colorVar});">
            <div class="card-top-meta">
              <span class="card-gen-tag">${esc(sec.shortTitle)}</span>
              <span class="card-status-dot ${st.cls}">${st.icon} ${esc(st.short)}</span>
            </div>
            <div class="card-name">${esc(p.name)}</div>
            <div style="font-size:0.75rem;color:var(--ink-muted);">${esc(kin)}</div>
            ${p.dates && p.dates.trim() ? `<div class="card-dates">${esc(p.dates)}</div>` : ''}
            ${p.place && p.place.trim() ? `<div class="card-place">${esc(p.place)}</div>` : ''}
            ${p.military ? `<div class="card-badge mil">${esc(p.military)}</div>` : (p.badge ? `<div class="card-badge">${esc(p.badge)}</div>` : '')}
            <div class="shelf-card-actions">
              <button type="button" class="shelf-mini-btn" data-shelf-dossier="${esc(p.id)}">📄 Досье</button>
              <button type="button" class="shelf-mini-btn" data-shelf-locate="${esc(p.id)}">📍 На карте</button>
            </div>
          </article>
        `;
      }).join('');

      groupsHtml.push(`
        <section class="shelf-gen-group">
          <div class="shelf-gen-header">
            <h2 class="shelf-gen-title">${esc(lbl.short)} — ${esc(lbl.sub)}</h2>
            <span class="shelf-gen-count">${list.length} чел.</span>
          </div>
          <div class="shelf-cards-grid">${cardsHtml}</div>
        </section>
      `);
    }

    shelfView.innerHTML = `
      <div class="shelf-filter-bar" role="region" aria-label="Фильтр поколений по родовой ветви">${filterBtns}</div>
      ${groupsHtml.join('') || '<p style="text-align:center;color:var(--ink-muted);padding:2rem;">В этой ветви нет карточек.</p>'}
    `;

    shelfView.querySelectorAll('[data-shelf-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.shelfSectorFilter = btn.getAttribute('data-shelf-filter');
        renderShelfView();
      });
    });

    shelfView.querySelectorAll('[data-shelf-dossier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (state.onOpenDossier) state.onOpenDossier(btn.getAttribute('data-shelf-dossier'));
      });
    });

    shelfView.querySelectorAll('[data-shelf-locate]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-shelf-locate');
        setViewMode('canvas');
        focusNode(id, { scale: window.innerWidth < 760 ? 0.75 : 0.94, highlight: true, animate: true });
      });
    });
  }

  // ========================================================================
  // КАМЕРА rAF (ЧИСТЫЙ 2D TRANSFORM БЕЗ ВЗРЫВА GPU-ТЕКСТУР), LOD И ЛИНЕЙКА
  // ========================================================================
  function updatePinnedRuler() {
    if (!state.rulerPills.length) return;
    const vh = state.viewportH || 600;
    const ty = state.ty;
    const sc = state.scale;
    for (let i = 0; i < state.rulerPills.length; i++) {
      const item = state.rulerPills[i];
      const screenY = ty + item.bandY * sc;
      const vis = screenY >= 4 && screenY <= vh - 44;
      if (vis) {
        item.el.style.transform = `translateY(${screenY.toFixed(1)}px)`;
      }
      if (item.visible !== vis) {
        item.visible = vis;
        item.el.style.visibility = vis ? 'visible' : 'hidden';
      }
    }
  }

  function updateZoomLod() {
    const isZoomedOut = state.scale < 0.48;
    if (state.isZoomedOut !== isZoomedOut) {
      state.isZoomedOut = isZoomedOut;
      stage.classList.toggle('is-zoomed-out', isZoomedOut);
    }
    const edgeScale = state.scale < 0.6 ? Math.min(3.4, 0.78 / Math.max(state.scale, 0.14)) : 1;
    const tagScale = state.scale < 0.65 ? Math.min(2.15, 0.72 / Math.max(state.scale, 0.18)) : 1;
    if (Math.abs(edgeScale - state.lastEdgeScale) > 0.08) {
      state.lastEdgeScale = edgeScale;
      stage.style.setProperty('--spot-edge-scale', edgeScale.toFixed(2));
    }
    if (Math.abs(tagScale - state.lastTagScale) > 0.06) {
      state.lastTagScale = tagScale;
      stage.style.setProperty('--spot-tag-scale', tagScale.toFixed(2));
    }
    if (state.lockedSpotlightId && state.sbEls && state.sbEls.zoomBtn) {
      state.sbEls.zoomBtn.hidden = !(state.scale < 0.72);
    }
  }

  function cancelCameraAnim() {
    if (state.animRaf) {
      cancelAnimationFrame(state.animRaf);
      state.animRaf = null;
    }
  }

  function commitTransformNow() {
    if (state.cameraRaf) {
      cancelAnimationFrame(state.cameraRaf);
      state.cameraRaf = null;
    }
    // Чистый 2D transform (без translate3d и без CSS transition: transform!) —
    // Chromium растеризует ровно видимый вьюпорт (~10 МБ) вместо 1.5 ГБ текстур 13188x4283!
    stage.style.transform = `translate(${state.tx.toFixed(1)}px, ${state.ty.toFixed(1)}px) scale(${state.scale.toFixed(4)})`;
    if (zoomReadout) {
      zoomReadout.textContent = `${Math.round(state.scale * 100)}%`;
    }
    updateZoomLod();
    updatePinnedRuler();
    if (state.activeSpotlightId && typeof syncViewportScrim === 'function') {
      syncViewportScrim();
    }
  }

  function syncViewportScrim() {
    if (!spotScrim) return;
    const vw = state.viewportW || (viewport ? viewport.clientWidth : window.innerWidth) || 1200;
    const vh = state.viewportH || (viewport ? viewport.clientHeight : window.innerHeight) || 700;
    const s = Math.max(state.scale || 1, 0.08);
    const pad = 40;
    const left = (-state.tx / s) - pad;
    const top = (-state.ty / s) - pad;
    const width = (vw / s) + pad * 2;
    const height = (vh / s) + pad * 2;
    spotScrim.style.left = Math.floor(left) + 'px';
    spotScrim.style.top = Math.floor(top) + 'px';
    spotScrim.style.width = Math.ceil(width) + 'px';
    spotScrim.style.height = Math.ceil(height) + 'px';
  }

  function animateCameraTo(targetTx, targetTy, targetScale, durationMs) {
    cancelCameraAnim();
    const startTx = state.tx;
    const startTy = state.ty;
    const startScale = state.scale;
    const dur = durationMs || 240;
    const t0 = performance.now();
    state.interactionQuietUntil = t0 + dur + 120;

    const step = function (now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3);
      state.tx = startTx + (targetTx - startTx) * ease;
      state.ty = startTy + (targetTy - startTy) * ease;
      state.scale = startScale + (targetScale - startScale) * ease;
      commitTransformNow();
      if (p < 1) {
        state.animRaf = requestAnimationFrame(step);
      } else {
        state.animRaf = null;
      }
    };
    state.animRaf = requestAnimationFrame(step);
  }

  function applyTransform(animate) {
    cancelCameraAnim();
    commitTransformNow();
  }

  function scheduleCameraFrame() {
    if (state.cameraRaf) return;
    state.cameraRaf = requestAnimationFrame(function () {
      state.cameraRaf = null;
      commitTransformNow();
    });
  }

  function flyToPoint(stageX, stageY, targetScale, animate) {
    measureViewport();
    const vw = state.viewportW || window.innerWidth;
    const vh = state.viewportH || 560;
    const s = Math.max(state.minScale, Math.min(state.maxScale, targetScale));
    const nextTx = vw / 2 - stageX * s;
    const nextTy = stageY < 200 ? 16 : (vh / 2 - stageY * s);
    if (animate) {
      animateCameraTo(nextTx, nextTy, s, 240);
    } else {
      cancelCameraAnim();
      state.scale = s;
      state.tx = nextTx;
      state.ty = nextTy;
      commitTransformNow();
    }
  }

  function focusNode(personId, opts) {
    const r = state.rects.get(personId);
    if (!r) return;
    const targetScale = (opts && opts.scale) || Math.max(state.scale, 0.88);
    const animate = opts ? opts.animate !== false : true;
    flyToPoint(r.cx, r.cy, targetScale, animate);

    if (opts && opts.highlight) {
      cancelHoverTimers();
      state.lockedSpotlightId = personId;
      state.activeSpotlightId = null;
      applySpotlight(personId, true);
      if (state.sbEls && state.sbEls.zoomBtn) {
        state.sbEls.zoomBtn.hidden = !(targetScale < 0.72);
      }
      const card = state.cardEls.get(personId);
      if (card) {
        card.classList.remove('is-highlighted');
        void card.offsetWidth;
        card.classList.add('is-highlighted');
        setTimeout(() => card.classList.remove('is-highlighted'), 2600);
      }
    }
  }

  function fitAll(animate) {
    measureViewport();
    const vw = state.viewportW || window.innerWidth;
    const vh = state.viewportH || 560;
    const pad = 28;
    const sx = (vw - pad * 2) / state.stageW;
    const sy = (vh - pad * 2 - 20) / state.stageH;
    const s = Math.max(state.minScale, Math.min(0.95, Math.min(sx, sy)));
    const nextTx = (vw - state.stageW * s) / 2;
    const nextTy = Math.max(16, (vh - state.stageH * s) / 2);
    if (animate !== false) {
      animateCameraTo(nextTx, nextTy, s, 240);
    } else {
      cancelCameraAnim();
      state.scale = s;
      state.tx = nextTx;
      state.ty = nextTy;
      commitTransformNow();
    }
  }

  function zoomAt(clientX, clientY, factor, useRaf) {
    cancelCameraAnim();
    const rect = viewport.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const oldScale = state.scale;
    const newScale = Math.max(state.minScale, Math.min(state.maxScale, oldScale * factor));
    if (Math.abs(newScale - oldScale) < 0.0001) return;
    const ratio = newScale / oldScale;
    state.tx = px - (px - state.tx) * ratio;
    state.ty = py - (py - state.ty) * ratio;
    state.scale = newScale;
    if (useRaf) {
      scheduleCameraFrame();
    } else {
      commitTransformNow();
    }
  }

  function bindCameraInteractions() {
    const pointers = new Map();
    let dragStart = null;
    let pinchStart = null;
    let movedEnough = false;
    let lastPointerX = 0;
    let lastPointerY = 0;

    viewport.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      cancelCameraAnim();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      movedEnough = false;

      if (pointers.size === 1) {
        dragStart = { x: e.clientX, y: e.clientY, tx: state.tx, ty: state.ty, pointerId: e.pointerId };
        pinchStart = null;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        pinchStart = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
          midX: (pts[0].x + pts[1].x) / 2,
          midY: (pts[0].y + pts[1].y) / 2,
          scale: state.scale,
          tx: state.tx,
          ty: state.ty
        };
        dragStart = null;
      }
    });

    viewport.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      if (pointers.size === 1 && dragStart) {
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        if (!movedEnough && Math.hypot(dx, dy) > 5) {
          movedEnough = true;
          state.isDragging = true;
          viewport.classList.add('is-dragging');
          try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
          cancelHoverTimers();
          if (!state.lockedSpotlightId && state.activeSpotlightId) {
            clearSpotlight(false);
          }
        }
        if (movedEnough) {
          state.interactionQuietUntil = performance.now() + 240;
          state.tx = dragStart.tx + dx;
          state.ty = dragStart.ty + dy;
          scheduleCameraFrame();
        }
      } else if (pointers.size === 2 && pinchStart) {
        state.interactionQuietUntil = performance.now() + 240;
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const rect = viewport.getBoundingClientRect();
        const px = pinchStart.midX - rect.left;
        const py = pinchStart.midY - rect.top;
        const newScale = Math.max(state.minScale, Math.min(state.maxScale, pinchStart.scale * (dist / pinchStart.dist)));
        const ratio = newScale / pinchStart.scale;
        state.scale = newScale;
        state.tx = (midX - rect.left) - (px - pinchStart.tx) * ratio;
        state.ty = (midY - rect.top) - (py - pinchStart.ty) * ratio;
        scheduleCameraFrame();
        movedEnough = true;
      }
    });

    const endPointer = function (e) {
      if (pointers.has(e.pointerId)) {
        try {
          if (viewport.hasPointerCapture && viewport.hasPointerCapture(e.pointerId)) {
            viewport.releasePointerCapture(e.pointerId);
          }
        } catch (err) {}
      }
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStart = null;
      if (pointers.size === 0) {
        if (state.isDragging) {
          state.interactionQuietUntil = performance.now() + 240;
        }
        dragStart = null;
        state.isDragging = false;
        viewport.classList.remove('is-dragging');
      }
    };
    viewport.addEventListener('pointerup', endPointer);
    viewport.addEventListener('pointercancel', endPointer);
    viewport.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse' && !state.isDragging) {
        endPointer(e);
        if (!state.lockedSpotlightId && state.activeSpotlightId) {
          clearSpotlight(false);
        }
      }
    });

    // Клик по пустому полю холста сбрасывает подсветку
    viewport.addEventListener('click', function (e) {
      if (movedEnough) {
        e.stopPropagation();
        e.preventDefault();
        movedEnough = false;
        return;
      }
      if (!e.target.closest('.person-card') && (state.lockedSpotlightId || state.activeSpotlightId)) {
        clearSpotlight(true);
      }
    }, true);

    // Двойной клик по пустому фону плавно приближает карту к точке клика
    viewport.addEventListener('dblclick', function (e) {
      if (e.target.closest('.person-card')) return;
      const rect = viewport.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const oldScale = state.scale;
      const newScale = Math.min(state.maxScale, oldScale * 1.5);
      const ratio = newScale / oldScale;
      animateCameraTo(px - (px - state.tx) * ratio, py - (py - state.ty) * ratio, newScale, 200);
    });

    viewport.addEventListener('wheel', function (e) {
      e.preventDefault();
      state.interactionQuietUntil = performance.now() + 240;
      cancelHoverTimers();
      if (!state.lockedSpotlightId && state.activeSpotlightId) {
        clearSpotlight(false);
      }

      const rawDy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY;
      const clampedDy = Math.max(-140, Math.min(140, rawDy));
      const factor = Math.exp(-clampedDy * 0.00145);
      zoomAt(e.clientX, e.clientY, factor, true);

      // Если колесо крутят одновременно с зажатым перетаскиванием — перепривязываем якорь без скачка координат!
      if (dragStart) {
        dragStart.x = lastPointerX;
        dragStart.y = lastPointerY;
        dragStart.tx = state.tx;
        dragStart.ty = state.ty;
      }
    }, { passive: false });
  }

  function bindToolbarControls() {
    const zoomInBtn = document.getElementById('zoom-in-btn');
    const zoomOutBtn = document.getElementById('zoom-out-btn');
    const focusRootBtn = document.getElementById('focus-root-btn');
    const fitAllBtn = document.getElementById('fit-all-btn');
    const fsBtn = document.getElementById('fullscreen-btn');
    const candBtn = document.getElementById('candidate-toggle');
    const extBtn = document.getElementById('external-toggle');
    const canvasBtn = document.getElementById('mode-canvas-btn');
    const shelfBtn = document.getElementById('mode-shelf-btn');

    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () {
        const r = viewport.getBoundingClientRect();
        zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25, false);
      });
    }
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () {
        const r = viewport.getBoundingClientRect();
        zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8, false);
      });
    }
    if (focusRootBtn) {
      focusRootBtn.addEventListener('click', function () {
        focusNode('I1', { scale: window.innerWidth < 760 ? 0.72 : 0.92, highlight: true, animate: true });
      });
    }
    if (fitAllBtn) {
      fitAllBtn.addEventListener('click', function () {
        clearSpotlight(true);
        fitAll(true);
      });
    }
    if (fsBtn) {
      fsBtn.addEventListener('click', function () {
        if (!document.fullscreenElement) {
          if (canvasShell.requestFullscreen) canvasShell.requestFullscreen().catch(function () {});
        } else {
          if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
        }
      });
    }
    if (candBtn) {
      candBtn.addEventListener('click', function () {
        setShowCandidates(!state.showCandidates);
      });
    }
    if (extBtn) {
      extBtn.addEventListener('click', function () {
        setShowExternal(!state.showExternal);
      });
    }
    if (canvasBtn) canvasBtn.addEventListener('click', function () { setViewMode('canvas'); });
    if (shelfBtn) shelfBtn.addEventListener('click', function () { setViewMode('shelf'); });
  }

  global.HERITAGE_TREE = {
    initTreeRenderer,
    renderTree,
    setViewMode,
    setShowCandidates,
    setShowExternal,
    focusNode,
    fitAll,
    applySpotlight,
    clearSpotlight,
    getState: function () { return state; }
  };
})(window);
