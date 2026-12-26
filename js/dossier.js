/* ==========================================================================
   МОДАЛЬНОЕ ОКНО / BOTTOM-SHEET «ДОСЬЕ ЧЕЛОВЕКА»
   Нативный <dialog closedby="any"> + фолбэк light-dismiss (pointerdown/up).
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

  const dialog = document.getElementById('dossier-dialog');
  const headerMeta = document.getElementById('dossier-header-meta');
  const bodyEl = document.getElementById('dossier-body');
  const footerEl = document.getElementById('dossier-footer');
  const closeBtn = document.getElementById('dossier-close');

  let onLocateHandler = null;
  let currentPersonId = null;

  function initDossier(opts) {
    onLocateHandler = opts && opts.onLocate ? opts.onLocate : null;

    if (closeBtn) {
      closeBtn.addEventListener('click', function () {
        dialog.close();
      });
    }

    // Фолбэк light-dismiss для браузеров без HTMLDialogElement.prototype.closedBy
    if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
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

  function renderRelChips(list, label, isAttached) {
    if (!list || !list.length) return '';
    const chips = list.map(function (item) {
      const p = isAttached ? item.person : item;
      const suffix = isAttached && item.label ? ` — ${item.label}` : '';
      const candCls = p.isCandidate ? ' is-cand' : '';
      const prefix = p.isCandidate ? '⚠ ' : '';
      const dateBit = p.dates ? ` (${p.dates})` : '';
      return `<button type="button" class="rel-chip${candCls}" data-open-dossier="${esc(p.id)}">${prefix}${esc(p.name)}${esc(dateBit)}${esc(suffix)}</button>`;
    }).join('');
    return `
      <div class="dossier-rel-group">
        <div class="dossier-rel-label">${esc(label)}</div>
        <div class="rel-chips">${chips}</div>
      </div>
    `;
  }

  function openDossier(personId) {
    const DB = global.FAMILY_DB;
    if (!DB || !dialog) return;
    const p = DB.BY_ID.get(personId);
    if (!p) return;
    currentPersonId = personId;

    const status = DB.getStatusMeta(p);
    const sector = DB.getSectorMeta(p.sector);
    const kinship = DB.getKinshipTitle(p);
    const rels = DB.getRelations(p.id);

    headerMeta.innerHTML = `
      <span class="pill" style="background: color-mix(in srgb, ${sector.hex} 14%, var(--bg)); color: var(${sector.colorVar}); border-color: color-mix(in srgb, ${sector.hex} 35%, transparent);">
        ● ${esc(sector.shortTitle)}
      </span>
      <span class="pill" style="background: var(--bg-subtle); color: var(--ink-secondary); border-color: var(--border);">
        Поколение ${p.gen}
      </span>
      <span class="pill ${status.cls}">${status.icon} ${esc(status.label)}</span>
    `;

    // Карточки фактов (показываем только заполненные поля — никаких пустых прочерков!)
    const facts = [];
    if (p.dates && p.dates.trim()) {
      facts.push({
        label: 'Годы жизни / дата',
        val: p.dates,
        sub: p.datesDetail || ''
      });
    }
    if (p.place && p.place.trim()) {
      facts.push({ label: 'Родовое место', val: p.place });
    }
    if (p.marriage && p.marriage.trim()) {
      facts.push({ label: 'Венчание / брак', val: p.marriage });
    }
    if (p.military && p.military.trim()) {
      facts.push({ label: 'Воинская служба', val: p.military });
    }

    const factsHtml = facts.length
      ? `<div class="dossier-facts">${facts.map(f => `
          <div class="dossier-fact">
            <div class="dossier-fact-label">${esc(f.label)}</div>
            <div class="dossier-fact-val">${esc(f.val)}</div>
            ${f.sub ? `<div class="dossier-fact-sub">${esc(f.sub)}</div>` : ''}
          </div>
        `).join('')}</div>`
      : '';

    const goldHtml = p.sharedGold
      ? `<div class="dossier-gold-box"><strong>✦ Общий предок двух ветвей Неклюдовых (Поколение ${p.gen}):</strong> через этого предка сходятся линии Петра Александровича и Екатерины Гаврииловны Неклюдовых (двойное шестиюродное родство, 12-я каноническая степень).</div>`
      : '';

    const warnHtml = p.isCandidate
      ? `<div class="dossier-warning">
          <div class="dossier-warning-title">⚠ Почему это гипотеза («Не факт») и как перевести в основное древо</div>
          ${p.hypothesisReason ? `<p><strong>Почему на проверке:</strong> ${esc(p.hypothesisReason)}</p>` : ''}
          ${p.howToVerify ? `<p><strong>Решающий документ:</strong> ${esc(p.howToVerify)}</p>` : ''}
        </div>`
      : '';

    const sourcesHtml = (p.sources && p.sources.length)
      ? `<h2 class="dossier-section-title">Архивные первоисточники</h2>
         <ul class="dossier-sources">
           ${p.sources.map(s => {
             if (s.url) {
               return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a></li>`;
             }
             return `<li>${esc(s.label)}</li>`;
           }).join('')}
         </ul>`
      : '';

    const relsHtml = [
      renderRelChips(rels.parents, 'Родители', false),
      renderRelChips(rels.spouses, 'Супруг / супруга', false),
      renderRelChips(rels.siblings, 'Братья и сёстры', false),
      renderRelChips(rels.children, 'Дети', false),
      renderRelChips(rels.lineage, 'Прямая связь через архивный мост поколений', true),
      renderRelChips(rels.attached, 'Связанные архивные гипотезы', true)
    ].join('');

    bodyEl.innerHTML = `
      <h1 class="dossier-title" id="dossier-title">${esc(p.name)}</h1>
      <div class="dossier-kinship">${esc(kinship)}</div>
      ${goldHtml}
      ${warnHtml}
      ${factsHtml}
      ${p.bio ? `<h2 class="dossier-section-title">Биографическая справка</h2><p class="dossier-bio">${esc(p.bio)}</p>` : ''}
      ${sourcesHtml}
      ${relsHtml ? `<h2 class="dossier-section-title">Родственные связи</h2>${relsHtml}` : ''}
    `;

    bodyEl.querySelectorAll('[data-open-dossier]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDossier(btn.getAttribute('data-open-dossier'));
      });
    });

    footerEl.innerHTML = `
      <button type="button" class="btn btn-primary" id="dossier-locate-btn">📍 Показать на карте</button>
      <button type="button" class="btn" id="dossier-close-footer">Закрыть</button>
    `;

    const locateBtn = document.getElementById('dossier-locate-btn');
    const closeFooter = document.getElementById('dossier-close-footer');
    if (locateBtn) {
      locateBtn.addEventListener('click', function () {
        const idToFocus = currentPersonId;
        dialog.close();
        if (onLocateHandler) onLocateHandler(idToFocus);
      });
    }
    if (closeFooter) {
      closeFooter.addEventListener('click', function () {
        dialog.close();
      });
    }

    bodyEl.scrollTop = 0;
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  global.HERITAGE_DOSSIER = {
    initDossier,
    openDossier
  };
})(window);
