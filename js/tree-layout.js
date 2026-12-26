/* ==========================================================================
   ПЛАНАРНЫЙ ДВИЖОК РАСКЛАДКИ РОДОСЛОВНОГО ДРЕВА (V2 — CONTOUR PEDIGREE)
   Ключевые принципы:
   1. КАЖДАЯ супружеская пара стоит ВПЛОТНУЮ друг к другу (36px с 💍 посередине) —
      никаких розовых линий через пол-экрана!
   2. Братья и сёстры мужа всегда снаружи СЛЕВА, братья/сёстры жены — снаружи СПРАВА
      (никогда не вклиниваются между супругами!).
   3. Дети (и боковые потомки) стоят строго НАД своими родителями.
   4. Плотное контурное упаковывание по всем 16 поколениям — 0 наложений, 0 пустынь.
   5. На Древе 2 слоты всех кандидатов «⚠ Не факт» (включая многопоколенные ветви)
      резервируются сразу — при переключении тумблера остальное древо не сдвигается!
   ========================================================================== */
(function (global) {
  'use strict';

  const CONFIG = {
    CARD_W: 218,
    COUPLE_GAP: 36,     // Короткий мостик с 💍 прямо между супругами
    SIBLING_GAP: 20,    // Зазор между братьями/сёстрами в одной семье
    SUBTREE_GAP: 44,    // Чёткий зазор между соседними ветвями
    RULER_PAD: 32,      // Отступ слева внутри viewport (линейка теперь в отдельной левой колонке!)
    TOP_PAD: 24,        // Отступ сверху внутри viewport (панель связей теперь над холстом!)
    BAND_PAD_TOP: 22,
    BAND_PAD_BOT: 20,
    CORRIDOR_H: 76      // Коридор для аккуратных ортогональных Т-шин
  };

  const MAX_GEN = 15;

  function emptyContour() {
    return {
      min: new Array(MAX_GEN + 1).fill(Infinity),
      max: new Array(MAX_GEN + 1).fill(-Infinity)
    };
  }

  function createTreeBlock() {
    return {
      posX: new Map(), // id -> local X
      contour: emptyContour(),
      corridors: []    // [{ minGen, maxGen, minX, maxX }] — зарезервированные вертикальные каналы мостов
    };
  }

  function addCorridorToBlock(block, minGen, maxGen, minX, maxX) {
    block.corridors.push({ minGen, maxGen, minX, maxX });
    for (let g = minGen; g <= maxGen; g++) {
      if (minX < block.contour.min[g]) block.contour.min[g] = minX;
      if (maxX > block.contour.max[g]) block.contour.max[g] = maxX;
    }
  }

  function addNodeToBlock(block, id, gen, x) {
    block.posX.set(id, x);
    if (x < block.contour.min[gen]) block.contour.min[gen] = x;
    if (x + CONFIG.CARD_W > block.contour.max[gen]) block.contour.max[gen] = x + CONFIG.CARD_W;
  }

  function shiftBlock(block, dx) {
    if (!dx) return block;
    for (const [id, x] of block.posX) {
      block.posX.set(id, x + dx);
    }
    for (let g = 0; g <= MAX_GEN; g++) {
      if (block.contour.min[g] !== Infinity) block.contour.min[g] += dx;
      if (block.contour.max[g] !== -Infinity) block.contour.max[g] += dx;
    }
    for (const c of block.corridors) {
      c.minX += dx;
      c.maxX += dx;
    }
    return block;
  }

  function mergeInto(target, source, dx) {
    for (const [id, x] of source.posX) {
      const nx = x + dx;
      target.posX.set(id, nx);
    }
    for (let g = 0; g <= MAX_GEN; g++) {
      if (source.contour.min[g] !== Infinity) {
        const smin = source.contour.min[g] + dx;
        const smax = source.contour.max[g] + dx;
        if (smin < target.contour.min[g]) target.contour.min[g] = smin;
        if (smax > target.contour.max[g]) target.contour.max[g] = smax;
      }
    }
    for (const c of source.corridors) {
      target.corridors.push({
        minGen: c.minGen,
        maxGen: c.maxGen,
        minX: c.minX + dx,
        maxX: c.maxX + dx
      });
    }
    return target;
  }

  // Минимальный сдвиг rightBlock вправо, чтобы ни в одном из 16 поколений не пересечься с leftBlock
  function requiredShiftRight(leftContour, rightContour, gap) {
    let shift = -Infinity;
    for (let g = 0; g <= MAX_GEN; g++) {
      if (leftContour.max[g] !== -Infinity && rightContour.min[g] !== Infinity) {
        const need = leftContour.max[g] + gap - rightContour.min[g];
        if (need > shift) shift = need;
      }
    }
    if (shift === -Infinity) {
      // Нет общих поколений — стыкуем по общему краю
      const lMax = Math.max(...leftContour.max.filter(v => v !== -Infinity), 0);
      const rMin = Math.min(...rightContour.min.filter(v => v !== Infinity), 0);
      return lMax + gap - rMin;
    }
    return shift;
  }

  // Объединяет массив блоков слева направо максимально компактно и без наложений
  function packHorizontal(blocks, gap) {
    const out = createTreeBlock();
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (!b || b.posX.size === 0) continue;
      if (out.posX.size === 0) {
        mergeInto(out, b, 0);
      } else {
        const dx = requiredShiftRight(out.contour, b.contour, gap);
        mergeInto(out, b, dx);
      }
    }
    return out;
  }

  function computeHorizontalLayout(nodes, sectors) {
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const placed = new Set();
    let rootGen0Width = CONFIG.CARD_W;

    function recomputeContour(block) {
      block.contour = emptyContour();
      for (const [id, x] of block.posX) {
        const n = nodeMap.get(id);
        if (!n) continue;
        if (x < block.contour.min[n.gen]) block.contour.min[n.gen] = x;
        if (x + CONFIG.CARD_W > block.contour.max[n.gen]) block.contour.max[n.gen] = x + CONFIG.CARD_W;
      }
      for (const c of block.corridors) {
        for (let g = c.minGen; g <= c.maxGen; g++) {
          if (c.minX < block.contour.min[g]) block.contour.min[g] = c.minX;
          if (c.maxX > block.contour.max[g]) block.contour.max[g] = c.maxX;
        }
      }
    }

    // Индексы детей и привязанных кандидатов (только внутри текущего набора nodes)
    const childrenOf = new Map();
    const attachedTo = new Map();
    for (const n of nodes) {
      childrenOf.set(n.id, []);
      attachedTo.set(n.id, []);
    }
    for (const n of nodes) {
      if (n.fatherId && nodeMap.has(n.fatherId)) childrenOf.get(n.fatherId).push(n.id);
      if (n.motherId && nodeMap.has(n.motherId)) childrenOf.get(n.motherId).push(n.id);
      if (n.attachToId && nodeMap.has(n.attachToId)) attachedTo.get(n.attachToId).push(n.id);
    }

    // Получить супруга внутри текущего набора nodes (в том же поколении)
    function getSpouse(p) {
      if (!p || !p.spouseIds) return null;
      for (const sid of p.spouseIds) {
        const sp = nodeMap.get(sid);
        if (sp && sp.gen === p.gen) return sp;
      }
      return null;
    }

    // Получить всех братьев/сестёр человека (кроме уже размещённых)
    function getUnplacedSiblings(p) {
      if (!p || (!p.fatherId && !p.motherId)) return [];
      const set = new Set();
      if (p.fatherId && childrenOf.has(p.fatherId)) {
        for (const cid of childrenOf.get(p.fatherId)) set.add(cid);
      }
      if (p.motherId && childrenOf.has(p.motherId)) {
        for (const cid of childrenOf.get(p.motherId)) set.add(cid);
      }
      set.delete(p.id);
      return Array.from(set)
        .map(id => nodeMap.get(id))
        .filter(s => s && s.gen === p.gen && !placed.has(s.id) && !s.isDirect)
        .sort((a, b) => {
          const r = n => (n.isCandidate ? 1 : 0);
          if (r(a) !== r(b)) return r(a) - r(b);
          return a.id.localeCompare(b.id);
        });
    }

    // Рекурсивная сборка БОКОВОГО родственника + его супруга + его потомков ВВЕРХ (к младшим поколениям) + привязанных кандидатов
    function buildCollateralSubtree(personId, sideHint) {
      const p = nodeMap.get(personId);
      if (!p || placed.has(p.id)) return createTreeBlock();
      placed.add(p.id);

      const sp = getSpouse(p);
      const hasSp = Boolean(sp && !placed.has(sp.id));
      if (hasSp) placed.add(sp.id);

      // 1. Дети этой боковой пары (лежат в поколении p.gen - 1, т.е. ВЫШЕ на карте!)
      const kidIds = new Set(childrenOf.get(p.id) || []);
      if (hasSp) {
        for (const cid of (childrenOf.get(sp.id) || [])) kidIds.add(cid);
      }
      const kidNodes = Array.from(kidIds)
        .map(id => nodeMap.get(id))
        .filter(k => k && k.gen < p.gen && !placed.has(k.id))
        .sort((a, b) => (a.isCandidate ? 1 : 0) - (b.isCandidate ? 1 : 0));

      const kidsBlock = packHorizontal(
        kidNodes.map(k => buildCollateralSubtree(k.id, sideHint)),
        CONFIG.SIBLING_GAP
      );

      // 2. Размещаем самого человека (и супруга вплотную на 36px)
      const pairBlock = createTreeBlock();
      let leftP = p;
      let rightP = hasSp ? sp : null;
      if (rightP && leftP.sex === 'F' && rightP.sex === 'M') {
        leftP = sp;
        rightP = p;
      }
      addNodeToBlock(pairBlock, leftP.id, leftP.gen, 0);
      if (rightP) {
        addNodeToBlock(pairBlock, rightP.id, rightP.gen, CONFIG.CARD_W + CONFIG.COUPLE_GAP);
      }

      // Центрируем пару под её детьми (если они есть)
      let combined = pairBlock;
      if (kidsBlock.posX.size > 0) {
        const kCenters = kidNodes
          .filter(k => kidsBlock.posX.has(k.id))
          .map(k => kidsBlock.posX.get(k.id) + CONFIG.CARD_W / 2);
        const kidsMid = kCenters.length ? (Math.min(...kCenters) + Math.max(...kCenters)) / 2 : 0;
        const pairMid = rightP ? (CONFIG.CARD_W + CONFIG.COUPLE_GAP / 2) : (CONFIG.CARD_W / 2);
        shiftBlock(kidsBlock, pairMid - kidsMid);
        combined = createTreeBlock();
        mergeInto(combined, pairBlock, 0);
        mergeInto(combined, kidsBlock, 0);
      }

      // 3. Привязанные к этому родственнику кандидаты (attachToId) — ставим с внешней стороны
      const attBlock = buildAttachedCandidates(p.id, hasSp ? sp.id : null, sideHint);
      if (attBlock.posX.size > 0) {
        combined = sideHint === 'left'
          ? packHorizontal([attBlock, combined], CONFIG.SIBLING_GAP)
          : packHorizontal([combined, attBlock], CONFIG.SIBLING_GAP);
      }

      // 4. Если у самого кандидата есть родители (напр. 10-поколенная ветвь C_KHAB_SIM -> ... -> C_KHAB_KLEM)
      const candAnc = buildCandidateParents(p);
      if (candAnc.posX.size > 0) {
        const myCx = combined.posX.get(p.id) + CONFIG.CARD_W / 2;
        const directParentXs = [];
        for (const [aid, ax] of candAnc.posX) {
          const an = nodeMap.get(aid);
          if (an && an.gen === p.gen + 1) directParentXs.push(ax);
        }
        const refXs = directParentXs.length ? directParentXs : Array.from(candAnc.posX.values());
        const ancMid = (Math.min(...refXs) + Math.max(...refXs) + CONFIG.CARD_W) / 2;
        shiftBlock(candAnc, myCx - ancMid);
        const merged = createTreeBlock();
        mergeInto(merged, combined, 0);
        mergeInto(merged, candAnc, 0);
        combined = merged;
      }

      return combined;
    }

    function buildCandidateParents(p) {
      if (!p.isCandidate && !p.isExternalBranch) return createTreeBlock();
      const f = p.fatherId && nodeMap.has(p.fatherId) && !placed.has(p.fatherId) ? nodeMap.get(p.fatherId) : null;
      const m = p.motherId && nodeMap.has(p.motherId) && !placed.has(p.motherId) ? nodeMap.get(p.motherId) : null;
      if (!f && !m) return createTreeBlock();

      const block = createTreeBlock();
      if (f && m) {
        placed.add(f.id);
        placed.add(m.id);
        addNodeToBlock(block, f.id, f.gen, 0);
        addNodeToBlock(block, m.id, m.gen, CONFIG.CARD_W + CONFIG.COUPLE_GAP);

        // Рекурсивно строим глубоких кандидатов-предков для отца и/или матери пары
        const fAnc = buildCandidateParents(f);
        const mAnc = buildCandidateParents(m);
        let ancBlock = createTreeBlock();
        if (fAnc.posX.size > 0 && mAnc.posX.size > 0) {
          ancBlock = packHorizontal([fAnc, mAnc], CONFIG.SUBTREE_GAP);
          const mid = (ancBlock.contour.min[f.gen + 1] + ancBlock.contour.max[f.gen + 1]) / 2;
          shiftBlock(ancBlock, (CONFIG.CARD_W + CONFIG.COUPLE_GAP / 2) - mid);
        } else if (fAnc.posX.size > 0 || mAnc.posX.size > 0) {
          const isFather = fAnc.posX.size > 0;
          ancBlock = isFather ? fAnc : mAnc;
          const parNode = isFather ? f : m;
          const nextGen = parNode.gen + 1;
          const topXs = [];
          for (const [aid, ax] of ancBlock.posX) {
            const an = nodeMap.get(aid);
            if (an && an.gen === nextGen) topXs.push(ax);
          }
          if (topXs.length >= 2) {
            // Пара предков выравнивается строго по центру под парой [f, m] (компактная колонка без расползания)
            const ancMid = (Math.min(...topXs) + Math.max(...topXs) + CONFIG.CARD_W) / 2;
            shiftBlock(ancBlock, (CONFIG.CARD_W + CONFIG.COUPLE_GAP / 2) - ancMid);
          } else if (topXs.length === 1) {
            // Одиночный предок (напр. C_KHAB_IGNAT под C_KHAB_YAKOV) встаёт прямо под своим ребёнком
            const parCx = isFather ? (CONFIG.CARD_W / 2) : (CONFIG.CARD_W + CONFIG.COUPLE_GAP + CONFIG.CARD_W / 2);
            shiftBlock(ancBlock, parCx - (topXs[0] + CONFIG.CARD_W / 2));
          }
        }
        if (ancBlock.posX.size > 0) {
          mergeInto(block, ancBlock, 0);
        }

        // Привязанные к отцу/матери кандидаты (напр. C_KHAB_VAS, C_KHAB_SEM_V) упаковываются справа без наложений по всем поколениям
        const extra = buildAttachedCandidates(f.id, m.id, 'right');
        if (extra.posX.size > 0) {
          return packHorizontal([block, extra], CONFIG.SIBLING_GAP);
        }
        return block;
      }
      const solo = f || m;
      placed.add(solo.id);
      addNodeToBlock(block, solo.id, solo.gen, 0);
      const deeper = buildCandidateParents(solo);
      if (deeper.posX.size > 0) {
        const nextGen = solo.gen + 1;
        const topXs = [];
        for (const [aid, ax] of deeper.posX) {
          const an = nodeMap.get(aid);
          if (an && an.gen === nextGen) topXs.push(ax);
        }
        if (topXs.length) {
          const ancMid = (Math.min(...topXs) + Math.max(...topXs) + CONFIG.CARD_W) / 2;
          shiftBlock(deeper, (CONFIG.CARD_W / 2) - ancMid);
        }
        mergeInto(block, deeper, 0);
      }
      return block;
    }

    function buildAttachedCandidates(id1, id2, sideHint) {
      const attIds = [
        ...(attachedTo.get(id1) || []),
        ...(id2 ? (attachedTo.get(id2) || []) : [])
      ].filter(id => !placed.has(id));
      if (!attIds.length) return createTreeBlock();

      const blocks = [];
      for (const cid of attIds) {
        if (placed.has(cid)) continue;
        const c = nodeMap.get(cid);
        if (!c) continue;
        blocks.push(buildCollateralSubtree(cid, sideHint));
      }
      return packHorizontal(blocks, CONFIG.SIBLING_GAP);
    }

    // Определяем, в каком порядке ставить (Отец, Мать) для конкретного ребёнка:
    // В обычном случае Отец слева, Мать справа.
    // Единственная умная инверсия: для I34 (Александр Трифонов Неклюдов) ставим
    // Мать I37 (Ведерниковы) СЛЕВА, а Отца I36 (Неклюдовы-Яков + Смородины) СПРАВА —
    // тогда I46/I42 оказываются ВПЛОТНУЮ к I89/I90 (ветвь Екатерины) →
    // золотое схождение Пок. 11 (I51+I52 и I44) проходит БЕЗ ЕДИНОГО ПЕРЕСЕЧЕНИЯ!
    // Для левой родительской ветви (I2 Александр) отворачиваем бездетного деда Владимира
    // и Маргариту так, чтобы сёстры Маргариты (Римма → Нелли) ушли СНАРУЖИ СЛЕВА,
    // освобождая идеально чистый стык между [Владимир 💍 Маргарита] и [Виктор 💍 Клавдия]!
    function getOrderedParents(child) {
      const f = child.fatherId && nodeMap.has(child.fatherId) ? nodeMap.get(child.fatherId) : null;
      const m = child.motherId && nodeMap.has(child.motherId) ? nodeMap.get(child.motherId) : null;
      if ((child.id === 'I34' || child.id === 'I2') && f && m) {
        return { leftP: m, rightP: f, swapped: true };
      }
      return { leftP: f, rightP: m, swapped: false };
    }

    // Главная рекурсия построения ПРЯМОЙ ВОСХОДЯЩЕЙ ВЕТВИ (от ребёнка ВНИЗ к предкам + внешние братья/сёстры)
    function buildDirectAncestry(personId, sideHint) {
      const p = nodeMap.get(personId);
      if (!p || placed.has(p.id)) return createTreeBlock();
      placed.add(p.id);

      // 1. Строим блок самого человека (на уровне p.gen); для корня I1 ставим рядом родных братьев/сестёр!
      let selfBlock = createTreeBlock();
      addNodeToBlock(selfBlock, p.id, p.gen, 0);
      let selfCenterX = CONFIG.CARD_W / 2;

      if (p.id === 'I1') {
        const rootSibs = getUnplacedSiblings(p);
        if (rootSibs.length) {
          const sibBlocks = rootSibs.map(s => buildCollateralSubtree(s.id, 'right'));
          selfBlock = packHorizontal([selfBlock, ...sibBlocks], CONFIG.SIBLING_GAP);
          selfCenterX = (selfBlock.contour.min[0] + selfBlock.contour.max[0]) / 2;
          rootGen0Width = selfBlock.contour.max[0] - selfBlock.contour.min[0];
        }
      }

      // 2. Родители этого человека (Пок. p.gen + 1)
      const { leftP, rightP } = getOrderedParents(p);
      const hasLeft = Boolean(leftP && !placed.has(leftP.id));
      const hasRight = Boolean(rightP && !placed.has(rightP.id));

      let parentsComposite = createTreeBlock();

      if (hasLeft && hasRight) {
        // Оба родителя не размещены: СТАВИМ ИХ ВПЛОТНУЮ ДРУГ К ДРУГУ (36px с 💍)!
        // Причём братья/сёстры левого родителя уходят СЛЕВА, а правого — СПРАВА!
        const leftTree = buildAncestryForParent(leftP.id, 'left');
        const rightTree = buildAncestryForParent(rightP.id, 'right');

        // Хотим, чтобы leftP и rightP были ровно на расстоянии CARD_W + COUPLE_GAP!
        const lx = leftTree.posX.get(leftP.id);
        const rx = rightTree.posX.get(rightP.id);
        const idealDx = (lx + CONFIG.CARD_W + CONFIG.COUPLE_GAP) - rx;
        const safeDx = requiredShiftRight(leftTree.contour, rightTree.contour, CONFIG.SUBTREE_GAP);
        // Сначала проверяем, мешают ли нижние поколения поставить пару вплотную.
        // Если нижним поколениям нужно чуть больше ширины — раздвигаем ТОЛЬКО нижние ветви?
        // Нет, проще и чище: сдвигаем саму пару [leftP, rightP] в центр над их поддеревьями,
        // оставляя между leftP и rightP СТРОГО COUPLE_GAP (36px)!!
        const finalRightShift = Math.max(idealDx, safeDx);

        if (finalRightShift > idealDx + 2) {
          // Убираем leftP и rightP из их временных позиций, упаковываем их глубокие предки + боковых,
          // а самих leftP и rightP ставим ВПЛОТНУЮ прямо в стыке между двумя ветвями!
          parentsComposite = buildTightCoupleWithSubtrees(leftP, rightP, leftTree, rightTree);
        } else {
          parentsComposite = createTreeBlock();
          mergeInto(parentsComposite, leftTree, 0);
          mergeInto(parentsComposite, rightTree, idealDx);
        }

        // Центрируем p (и его родных братьев/сестёр для I1) ровно над серединой между leftP и rightP!
        const plx = parentsComposite.posX.get(leftP.id);
        const prx = parentsComposite.posX.get(rightP.id);
        const coupleMidX = (plx + prx + CONFIG.CARD_W) / 2;
        shiftBlock(parentsComposite, selfCenterX - coupleMidX);
      } else if (hasLeft || hasRight) {
        const singleP = hasLeft ? leftP : rightP;
        parentsComposite = buildAncestryForParent(singleP.id, sideHint);
        const spx = parentsComposite.posX.get(singleP.id);
        shiftBlock(parentsComposite, -spx);
      }

      // Проверяем: не накладываются ли в Пок. p.gen (или выше) боковые дети-племянники из parentsComposite на p?
      // (Это происходит, например, когда у отца p есть братья/сёстры в Пок. p.gen!)
      // Нет: братьев/сестёр p мы размещаем вокруг самого p ЗДЕСЬ (в buildAncestryForParent для родителя p),
      // а в parentsComposite попадают только узлы Пок. >= p.gen + 1 и их боковые (которые сидят в Пок. <= p.gen + 1,
      // но боковые в Пок. p.gen могут существовать — это двоюродные братья/сёстры p!).
      // Поэтому если parentsComposite занимает Пок. p.gen в районе x=0..CARD_W, сдвигаем конфликтующих!
      const merged = createTreeBlock();
      mergeInto(merged, selfBlock, 0);

      // Дополнительные (боковые, непрямые) супруги прямого предка (напр. 2-й брак I91 -> E_DUD_ANNA_IZHB)
      const extraSpouses = (p.spouseIds || [])
        .map(sid => nodeMap.get(sid))
        .filter(sp => sp && !sp.isDirect && sp.gen === p.gen && !placed.has(sp.id));
      if (extraSpouses.length) {
        for (const sp of extraSpouses) {
          placed.add(sp.id);
          const spBlock = createTreeBlock();
          addNodeToBlock(spBlock, sp.id, sp.gen, 0);
          const packedSp = sideHint === 'left'
            ? packHorizontal([spBlock, merged], CONFIG.COUPLE_GAP)
            : packHorizontal([merged, spBlock], CONFIG.COUPLE_GAP);
          shiftBlock(packedSp, -packedSp.posX.get(p.id));
          merged.posX = packedSp.posX;
          merged.contour = packedSp.contour;
          merged.corridors = packedSp.corridors;
        }
      }

      // Привязанные к p кандидаты (напр. C_KHAB_SIM рядом с I10, C_BAEV_SIM_ST рядом с I20)
      const selfAtt = buildAttachedCandidates(p.id, null, sideHint);
      if (selfAtt.posX.size > 0) {
        const packedSelf = sideHint === 'left'
          ? packHorizontal([selfAtt, merged], CONFIG.SIBLING_GAP)
          : packHorizontal([merged, selfAtt], CONFIG.SIBLING_GAP);
        // Возвращаем p обратно в x = 0 для предсказуемого центрирования
        shiftBlock(packedSelf, -packedSelf.posX.get(p.id));
        merged.posX = packedSelf.posX;
        merged.contour = packedSelf.contour;
        merged.corridors = packedSelf.corridors;
      }

      // Безопасное слияние merged (верх) и parentsComposite (низ)
      if (parentsComposite.posX.size > 0) {
        let collision = false;
        for (let g = 0; g <= MAX_GEN; g++) {
          if (merged.contour.min[g] !== Infinity && parentsComposite.contour.min[g] !== Infinity) {
            if (merged.contour.min[g] < parentsComposite.contour.max[g] + CONFIG.SIBLING_GAP &&
                merged.contour.max[g] + CONFIG.SIBLING_GAP > parentsComposite.contour.min[g]) {
              collision = true;
              break;
            }
          }
        }
        if (collision) {
          // Раздвигаем в сторону sideHint, чтобы ни одна карточка не наложилась!
          const shift = sideHint === 'left'
            ? -(requiredShiftRight(parentsComposite.contour, merged.contour, CONFIG.SIBLING_GAP))
            : requiredShiftRight(merged.contour, parentsComposite.contour, CONFIG.SIBLING_GAP);
          mergeInto(merged, parentsComposite, shift);
        } else {
          mergeInto(merged, parentsComposite, 0);
        }
      }

      // Архивный мост к дальнему прямому родоначальнику (напр. I26 Егор Баев Пок. 5 -> I33 Фёдор Баев Пок. 14)
      if (p.lineageAncestorId && nodeMap.has(p.lineageAncestorId) && !placed.has(p.lineageAncestorId)) {
        const anc = nodeMap.get(p.lineageAncestorId);
        placed.add(anc.id);

        const ancKids = (childrenOf.get(anc.id) || [])
          .map(cid => nodeMap.get(cid))
          .filter(k => k && !placed.has(k.id));

        if (!ancKids.length) {
          // Древо 1: родоначальник стоит строго вертикально под потомком (x = 0)
          addNodeToBlock(merged, anc.id, anc.gen, 0);
          addCorridorToBlock(merged, p.gen + 1, anc.gen - 1, -24, CONFIG.CARD_W + 24);
        } else {
          // Древо 2: собираем все ветви сыновей родоначальника (Пок. 10..13) и ставим их СПРАВА от чистого вертикального канала моста (x = 123),
          // а самого родоначальника (Пок. 14) центрируем ровно под его сыновьями — 0 пересечений линий!
          const kidSubtrees = ancKids.map(k => buildCollateralSubtree(k.id, 'right'));
          const brosBlock = packHorizontal(kidSubtrees, CONFIG.SIBLING_GAP);
          const kCenters = ancKids
            .filter(k => brosBlock.posX.has(k.id))
            .map(k => brosBlock.posX.get(k.id) + CONFIG.CARD_W / 2);
          const ancX = kCenters.length
            ? (Math.min(...kCenters) + Math.max(...kCenters)) / 2 - CONFIG.CARD_W / 2
            : 0;
          addNodeToBlock(brosBlock, anc.id, anc.gen, ancX);

          let brosMinX = Infinity;
          for (let g = 0; g <= MAX_GEN; g++) {
            if (brosBlock.contour.min[g] < brosMinX) brosMinX = brosBlock.contour.min[g];
          }
          const channelRightEdge = 168; // канал моста идёт по x = 123 (зазор 45px слева от всех карточек XVII в.)
          let shiftDx = channelRightEdge - (brosMinX === Infinity ? 0 : brosMinX);
          for (let g = 0; g <= MAX_GEN; g++) {
            if (merged.contour.max[g] !== -Infinity && brosBlock.contour.min[g] !== Infinity) {
              const need = merged.contour.max[g] + CONFIG.SIBLING_GAP - brosBlock.contour.min[g];
              if (need > shiftDx) shiftDx = need;
            }
          }
          mergeInto(merged, brosBlock, shiftDx);

          // Резервируем вертикальный коридор для линии и бейджа архивного моста (сохраняется через splitBlock!)
          addCorridorToBlock(merged, p.gen + 1, Math.min(anc.gen - 1, 9), -24, CONFIG.CARD_W + 44);
          if (anc.gen - 1 >= 10) {
            addCorridorToBlock(merged, 10, anc.gen - 1, 48, 156);
          }
        }
      }

      return merged;
    }

    // Ставит супругов [leftP 💍 rightP] СТРОГО вплотную (36px) на уровне g,
    // центрируя их над ИХ непосредственными родителями в Пок. g+1 (а не над далёким Пок. 15!)
    function buildTightCoupleWithSubtrees(leftP, rightP, leftTree, rightTree) {
      const g = leftP.gen;

      const splitBlock = (tree, selfId) => {
        const sibs = createTreeBlock();
        const deep = createTreeBlock();
        for (const [id, x] of tree.posX) {
          if (id === selfId) continue;
          const n = nodeMap.get(id);
          if (n.gen <= g) addNodeToBlock(sibs, id, n.gen, x);
          else addNodeToBlock(deep, id, n.gen, x);
        }
        for (const c of tree.corridors) {
          if (c.minGen <= g) {
            addCorridorToBlock(sibs, c.minGen, Math.min(g, c.maxGen), c.minX, c.maxX);
          }
          if (c.maxGen > g) {
            addCorridorToBlock(deep, Math.max(g + 1, c.minGen), c.maxGen, c.minX, c.maxX);
          }
        }
        return { sibs, deep };
      };

      const L = splitBlock(leftTree, leftP.id);
      const R = splitBlock(rightTree, rightP.id);

      // Упаковываем глубокие поддеревья (g+1..15) слева и справа без наложений
      const deepPacked = createTreeBlock();
      let rDeepShift = 0;
      if (L.deep.posX.size > 0 && R.deep.posX.size > 0) {
        mergeInto(deepPacked, L.deep, 0);
        rDeepShift = requiredShiftRight(L.deep.contour, R.deep.contour, CONFIG.SUBTREE_GAP);
        mergeInto(deepPacked, R.deep, rDeepShift);
      } else if (L.deep.posX.size > 0) {
        mergeInto(deepPacked, L.deep, 0);
      } else if (R.deep.posX.size > 0) {
        mergeInto(deepPacked, R.deep, 0);
      }

      // Находим центры НЕПОСРЕДСТВЕННЫХ родителей leftP и rightP в Пок. g+1!
      const getDirectParentsMidX = (person, block, shift) => {
        const xs = [];
        if (person.fatherId && block.posX.has(person.fatherId)) xs.push(block.posX.get(person.fatherId) + shift + CONFIG.CARD_W / 2);
        if (person.motherId && block.posX.has(person.motherId)) xs.push(block.posX.get(person.motherId) + shift + CONFIG.CARD_W / 2);
        if (xs.length) return (Math.min(...xs) + Math.max(...xs)) / 2;
        if (block.posX.size > 0) {
          const g1xs = [];
          for (const [id, x] of block.posX) {
            if (nodeMap.get(id).gen === g + 1) g1xs.push(x + shift + CONFIG.CARD_W / 2);
          }
          if (g1xs.length) return (Math.min(...g1xs) + Math.max(...g1xs)) / 2;
        }
        return null;
      };

      const lParCx = getDirectParentsMidX(leftP, L.deep, 0);
      const rParCx = getDirectParentsMidX(rightP, R.deep, rDeepShift);

      let seamX = 0;
      if (lParCx !== null && rParCx !== null) {
        seamX = (lParCx + rParCx) / 2;
      } else if (lParCx !== null) {
        seamX = lParCx + (CONFIG.CARD_W + CONFIG.COUPLE_GAP) / 2;
      } else if (rParCx !== null) {
        seamX = rParCx - (CONFIG.CARD_W + CONFIG.COUPLE_GAP) / 2;
      }

      const coupleBlock = createTreeBlock();
      const leftX = seamX - CONFIG.COUPLE_GAP / 2 - CONFIG.CARD_W;
      const rightX = seamX + CONFIG.COUPLE_GAP / 2;
      addNodeToBlock(coupleBlock, leftP.id, g, leftX);
      addNodeToBlock(coupleBlock, rightP.id, g, rightX);

      // Для родителей корня (I2 + I3) временно резервируем в Пок. 0 ширину [I1 + братья/сёстры],
      // чтобы двоюродные справа (Витязевы) не залезали на родного брата
      const reserveRootGen0 = g === 1 && rootGen0Width > CONFIG.CARD_W && (leftP.id === 'I2' || rightP.id === 'I2');
      if (reserveRootGen0) {
        const extraPad = CONFIG.SUBTREE_GAP - CONFIG.SIBLING_GAP;
        coupleBlock.contour.min[0] = seamX - rootGen0Width / 2 - extraPad;
        coupleBlock.contour.max[0] = seamX + rootGen0Width / 2 + extraPad;
      }

      // Внешние братья/сёстры левого родителя — слева от leftP, правого — справа от rightP
      const topRow = packHorizontal([L.sibs, coupleBlock, R.sibs], CONFIG.SIBLING_GAP);
      if (reserveRootGen0) recomputeContour(topRow);

      // Возвращаем центр пары [leftP 💍 rightP] ровно на seamX над их родителями!
      const curMid = (topRow.posX.get(leftP.id) + topRow.posX.get(rightP.id) + CONFIG.CARD_W) / 2;
      shiftBlock(topRow, seamX - curMid);

      const out = createTreeBlock();
      mergeInto(out, topRow, 0);
      mergeInto(out, deepPacked, 0);
      return out;
    }

    // Строит родителя + его собственных внешних братьев/сестёр на стороне sideHint!
    function buildAncestryForParent(parentId, sideHint) {
      const p = nodeMap.get(parentId);
      if (!p || placed.has(p.id)) return createTreeBlock();

      // Сначала строим прямое дерево самого родителя
      const mainBlock = buildDirectAncestry(parentId, sideHint);

      // Теперь собираем его братьев/сестёр (в Пок. p.gen) и их боковых потомков
      const sibs = getUnplacedSiblings(p);
      if (!sibs.length) return mainBlock;

      const sibBlocks = sibs.map(s => buildCollateralSubtree(s.id, sideHint));
      const sibsRow = packHorizontal(sibBlocks, CONFIG.SIBLING_GAP);
      if (sibsRow.posX.size === 0) return mainBlock;

      // КЛЮЧЕВОЕ ПРАВИЛО:
      // Братья/сёстры левого супруга (sideHint === 'left') ВСЕГДА ставятся СЛЕВА от него,
      // братья/сёстры правого супруга (sideHint === 'right') — ВСЕГДА СПРАВА от него!
      // Так НИ ОДИН брат/сестра никогда не встанет между мужем и женой!
      if (sideHint === 'left') {
        return packHorizontal([sibsRow, mainBlock], CONFIG.SIBLING_GAP);
      } else {
        return packHorizontal([mainBlock, sibsRow], CONFIG.SIBLING_GAP);
      }
    }

    // ЗАПУСК ОТ КОРНЯ I1 (Артём Александрович Богданов, Поколение 0)
    const rootBlock = buildDirectAncestry('I1', 'right');

    // Убедимся, что ни один узел из nodes не остался неразмещённым (страховка на 100%)
    const leftovers = nodes.filter(n => !placed.has(n.id));
    let finalBlock = rootBlock;
    if (leftovers.length) {
      const extraBlocks = leftovers.map(n => buildCollateralSubtree(n.id, 'right'));
      finalBlock = packHorizontal([rootBlock, ...extraBlocks], CONFIG.SUBTREE_GAP);
    }

    // Сдвигаем всё дерево так, чтобы самый левый край начинался с CONFIG.RULER_PAD
    let globalMinX = Infinity;
    let globalMaxX = -Infinity;
    for (let g = 0; g <= MAX_GEN; g++) {
      if (finalBlock.contour.min[g] < globalMinX) globalMinX = finalBlock.contour.min[g];
      if (finalBlock.contour.max[g] > globalMaxX) globalMaxX = finalBlock.contour.max[g];
    }
    const offsetX = CONFIG.RULER_PAD - (globalMinX === Infinity ? 0 : globalMinX);
    shiftBlock(finalBlock, offsetX);

    const totalWidth = Math.max(1200, (globalMaxX - globalMinX) + CONFIG.RULER_PAD + 80);

    // Вычисляем центры масс 7 секторов для чипов быстрого перелёта
    const sectorBounds = {};
    for (const s of sectors) {
      const sNodes = nodes.filter(n => n.sector === s.id && finalBlock.posX.has(n.id));
      if (sNodes.length) {
        const xs = sNodes.map(n => finalBlock.posX.get(n.id) + CONFIG.CARD_W / 2);
        sectorBounds[s.id] = {
          id: s.id,
          centerX: xs.reduce((a, b) => a + b, 0) / xs.length
        };
      }
    }

    return {
      nodePosX: finalBlock.posX,
      sectorBounds,
      totalWidth,
      maxGen: MAX_GEN
    };
  }

  /**
   * Pass 2: Вертикальная раскладка по реально измеренным высотам HTML-карточек.
   */
  function computeVerticalLayout(nodes, measuredHeights, maxGen) {
    const genHeights = new Array(maxGen + 1).fill(0);
    const genHasNodes = new Array(maxGen + 1).fill(false);

    for (const n of nodes) {
      const h = measuredHeights.get(n.id) || 96;
      genHasNodes[n.gen] = true;
      if (h > genHeights[n.gen]) genHeights[n.gen] = h;
    }

    const bands = [];
    let curY = CONFIG.TOP_PAD;
    for (let g = 0; g <= maxGen; g++) {
      const contentH = genHasNodes[g] ? Math.max(96, genHeights[g]) : 48;
      const bandH = contentH + CONFIG.BAND_PAD_TOP + CONFIG.BAND_PAD_BOT;
      bands.push({
        gen: g,
        top: curY,
        contentTop: curY + CONFIG.BAND_PAD_TOP,
        contentH: contentH,
        bottom: curY + bandH,
        bandH: bandH,
        corridorTop: curY + bandH,
        corridorBottom: curY + bandH + (g < maxGen ? CONFIG.CORRIDOR_H : 36)
      });
      curY += bandH + (g < maxGen ? CONFIG.CORRIDOR_H : 36);
    }

    const nodePosY = new Map();
    for (const n of nodes) {
      nodePosY.set(n.id, bands[n.gen].contentTop);
    }

    return {
      bands,
      nodePosY,
      totalHeight: curY + 40
    };
  }

  /**
   * Pass 3: Генерация чистых ортогональных Т-шин с метаданными (members)
   * для мгновенной интерактивной подсветки семьи при наведении / клике!
   */
  function buildEdgesAndDecorations(nodes, rects, bands) {
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const paths = [];
    const rings = [];
    const labels = [];

    // 1. Супружеские связи (короткий розовый мостик 36px с 💍 ровно между парой!)
    const seenPairs = new Set();
    const pairMidpoints = new Map();

    for (const p of nodes) {
      for (const spId of (p.spouseIds || [])) {
        if (!nodeMap.has(spId)) continue;
        const key = [p.id, spId].sort().join('|');
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);

        const a = nodeMap.get(p.id);
        const b = nodeMap.get(spId);
        if (a.gen !== b.gen) continue;
        const ra = rects.get(a.id);
        const rb = rects.get(b.id);
        if (!ra || !rb) continue;

        const left = ra.x <= rb.x ? ra : rb;
        const right = ra.x <= rb.x ? rb : ra;
        const isCand = Boolean(a.isCandidate || b.isCandidate);
        const isExt = Boolean(a.isExternalBranch || b.isExternalBranch);
        const isGold = Boolean(a.sharedGold && b.sharedGold);
        const isBioPair = Boolean(a.bioFatherNode || b.bioFatherNode);
        const isDirectPair = Boolean(a.isDirect && b.isDirect);
        const members = [a.id, b.id];

        const midX = (left.right + right.x) / 2;
        const y = Math.min(left.cy, right.cy);

        paths.push({
          d: `M ${left.right} ${y} L ${right.x} ${y}`,
          cls: `edge-marriage${isGold ? ' edge-gold' : ''}${isExt ? ' edge-external' : (isCand ? ' edge-candidate' : '')}${isBioPair ? ' edge-bio' : ''}${!isDirectPair && !isCand && !isExt ? ' edge-collateral' : ''}`,
          kind: 'marriage',
          members
        });

        if (!isBioPair) {
          rings.push({
            x: midX,
            y: y,
            isCandidate: isCand,
            isExternalBranch: isExt,
            members,
            title: a.marriage || b.marriage || 'Брак'
          });
        }
        pairMidpoints.set(key, { x: midX, y: y, topY: Math.min(left.y, right.y) });
      }
    }

    // 2. Семейные Т-шины: от родителей к детям (разделяем прямую линию и боковые ветви для чистоты!)
    const familyGroups = new Map();
    for (const child of nodes) {
      const f = child.fatherId && nodeMap.has(child.fatherId) ? nodeMap.get(child.fatherId) : null;
      const m = child.motherId && nodeMap.has(child.motherId) ? nodeMap.get(child.motherId) : null;

      // Биологическая связь I12 -> I6
      if (child.bioFatherLink && f && m) {
        const rf = rects.get(f.id);
        const rm = rects.get(m.id);
        const rc = rects.get(child.id);
        if (rf && rm && rc) {
          const corridor = bands[child.gen];
          const midY = corridor.corridorTop + 26;
          paths.push({
            d: roundedOrthPath(rm.cx, rm.y, rc.cx, rc.bottom, midY),
            cls: 'edge-path edge-direct',
            kind: 'parent',
            members: [m.id, child.id]
          });
          const bioY = corridor.corridorTop + 48;
          paths.push({
            d: roundedOrthPath(rf.cx, rf.y, rc.cx - 24, rc.bottom, bioY),
            cls: 'edge-path edge-bio',
            kind: 'parent',
            members: [f.id, child.id]
          });
          labels.push({
            x: (rf.cx + rc.cx - 24) / 2,
            y: bioY,
            text: 'биол. отец (сем. данные)',
            cls: 'edge-pill-label',
            members: [f.id, child.id]
          });
        }
        continue;
      }

      if (!f && !m) continue;
      const key = `${f ? f.id : '_'}|${m ? m.id : '_'}`;
      if (!familyGroups.has(key)) {
        familyGroups.set(key, { f, m, children: [] });
      }
      familyGroups.get(key).children.push(child);
    }

    const corridorSlot = new Map();

    for (const [, fam] of familyGroups) {
      const { f, m, children } = fam;
      const childGen = Math.min(...children.map(c => c.gen));
      const parentIds = [f && f.id, m && m.id].filter(Boolean);
      const isParentGold = Boolean((f && f.sharedGold) || (m && m.sharedGold));
      const isParentCand = Boolean((f && f.isCandidate) || (m && m.isCandidate));
      const isParentExt = Boolean((f && f.isExternalBranch) || (m && m.isExternalBranch));

      let parentX, parentTopY, stemStartY;
      const pairKey = (f && m) ? [f.id, m.id].sort().join('|') : '';
      if (f && m && pairMidpoints.has(pairKey)) {
        const pm = pairMidpoints.get(pairKey);
        parentX = pm.x;
        stemStartY = pm.y;
        parentTopY = pm.topY;
      } else {
        const p = f || m;
        const rp = rects.get(p.id);
        if (!rp) continue;
        parentX = rp.cx;
        stemStartY = rp.y;
        parentTopY = rp.y;
      }

      const corridor = bands[childGen];
      const slot = corridorSlot.get(childGen) || 0;
      corridorSlot.set(childGen, slot + 1);
      const busY = corridor.corridorTop + 18 + (slot % 4) * 12;

      const confirmedKids = children.filter(c => !c.isCandidate && !c.isExternalBranch);
      const candKids = children.filter(c => c.isCandidate);
      const extKids = children.filter(c => c.isExternalBranch);

      // Доказанные дети (каждая ветка помечена точными участниками для идеального hover-spotlight!)
      if (confirmedKids.length) {
        const allFamMembers = [...parentIds, ...confirmedKids.map(c => c.id)];
        const hasDirectKid = confirmedKids.some(c => c.isDirect);
        const stemCls = `edge-path${isParentGold ? ' edge-gold' : (isParentExt ? ' edge-external' : (isParentCand ? ' edge-candidate' : (hasDirectKid ? ' edge-direct' : ' edge-collateral')))}`;

        // Ствол от кольца 💍 / родителя вверх до шины
        paths.push({
          d: `M ${parentX} ${stemStartY} L ${parentX} ${busY}`,
          cls: stemCls,
          kind: 'stem',
          members: allFamMembers
        });

        // Индивидуальные чистые Г-отводы от parentX вдоль busY к каждому ребёнку
        // (так при наведении на одного ребёнка загорается ИМЕННО его путь к родителям, а при наведении на родителя — все его дети!)
        for (const kid of confirmedKids) {
          const kr = rects.get(kid.id);
          if (!kr) continue;
          const kCls = `edge-path${isParentGold ? ' edge-gold' : (isParentExt ? ' edge-external' : (isParentCand ? ' edge-candidate' : (kid.isDirect ? ' edge-direct' : ' edge-collateral')))}`;
          paths.push({
            d: roundedOrthPath(parentX, busY, kr.cx, kr.bottom, busY),
            cls: kCls,
            kind: 'child',
            members: [...parentIds, kid.id]
          });
        }

        // Аккуратная метка количества детей на семейной развилке (если детей >= 2)
        if (confirmedKids.length >= 2) {
          labels.push({
            x: parentX,
            y: busY,
            text: `${confirmedKids.length} ${pluralKids(confirmedKids.length)}`,
            cls: 'edge-count-pill',
            members: allFamMembers
          });
        }
      }

      // Дети-кандидаты — отдельная пунктирная веточка
      if (candKids.length) {
        const cBusY = busY + 7;
        for (const kid of candKids) {
          const kr = rects.get(kid.id);
          if (!kr) continue;
          paths.push({
            d: roundedOrthPath(parentX, stemStartY, kr.cx, kr.bottom, cBusY),
            cls: 'edge-path edge-candidate',
            kind: 'candidate',
            members: [...parentIds, kid.id]
          });
        }
      }

      // Дети из внешней ветки OlenaKaidalova (FS) — отдельная фиолетовая веточка
      if (extKids.length) {
        const eBusY = busY + 10;
        for (const kid of extKids) {
          const kr = rects.get(kid.id);
          if (!kr) continue;
          paths.push({
            d: roundedOrthPath(parentX, stemStartY, kr.cx, kr.bottom, eBusY),
            cls: 'edge-path edge-external',
            kind: 'external',
            members: [...parentIds, kid.id]
          });
        }
      }
    }

    // 3. Пунктирные связи привязки кандидатов и внешней ветки FS (attachToId)
    for (const p of nodes) {
      if (!p.attachToId || !nodeMap.has(p.attachToId)) continue;
      const target = nodeMap.get(p.attachToId);
      const rp = rects.get(p.id);
      const rt = rects.get(target.id);
      if (!rp || !rt) continue;

      const isExtAttach = Boolean(p.isExternalBranch || target.isExternalBranch);
      const attachCls = isExtAttach ? 'edge-path edge-external' : 'edge-path edge-candidate';
      const attachKind = isExtAttach ? 'external' : 'candidate';
      const members = [p.id, target.id];
      if (p.gen === target.gen) {
        const left = rp.x <= rt.x ? rp : rt;
        const right = rp.x <= rt.x ? rt : rp;
        const y = Math.min(left.cy, right.cy);
        paths.push({
          d: `M ${left.right} ${y} L ${right.x} ${y}`,
          cls: attachCls,
          kind: attachKind,
          members
        });
      } else {
        const topRect = rp.y < rt.y ? rp : rt;
        const botRect = rp.y < rt.y ? rt : rp;
        const midY = (topRect.bottom + botRect.y) / 2;
        paths.push({
          d: roundedOrthPath(botRect.cx, botRect.y, topRect.cx, topRect.bottom, midY),
          cls: attachCls,
          kind: attachKind,
          members
        });
      }
    }

    // 4. Архивные мосты поколений (lineageAncestorId: прямой потомок <-> доказанный родоначальник через неисследованные ревизии)
    for (const p of nodes) {
      if (!p.lineageAncestorId || !nodeMap.has(p.lineageAncestorId)) continue;
      const anc = nodeMap.get(p.lineageAncestorId);
      const rp = rects.get(p.id);
      const ra = rects.get(anc.id);
      if (!rp || !ra) continue;

      const members = [p.id, anc.id];
      const pillBand = bands[Math.min(anc.gen - 1, Math.floor((p.gen + anc.gen) / 2) - 1)] || bands[p.gen + 1];
      const pillY = pillBand ? (pillBand.top + pillBand.bandH / 2) : ((rp.bottom + ra.y) / 2);

      if (Math.abs(rp.cx - ra.cx) < 4) {
        paths.push({
          d: `M ${rp.cx} ${rp.bottom} L ${ra.cx} ${ra.y}`,
          cls: 'edge-path edge-lineage',
          kind: 'lineage',
          members
        });
        labels.push({
          x: rp.cx,
          y: pillY,
          text: p.lineageBridgeLabel || `Архивный мост Пок. ${p.gen + 1}–${anc.gen - 1}`,
          cls: 'edge-pill-label edge-lineage-pill',
          members
        });
      } else {
        const startX = rp.cx + 14;
        const entryX = ra.cx > startX ? (ra.cx - 34) : (ra.cx + 34);
        const bridgeY = bands[anc.gen - 1].corridorTop + 56;
        paths.push({
          d: roundedOrthPath(startX, rp.bottom, entryX, ra.y, bridgeY),
          cls: 'edge-path edge-lineage',
          kind: 'lineage',
          members
        });
        labels.push({
          x: startX,
          y: pillY,
          text: p.lineageBridgeLabel || `Архивный мост Пок. ${p.gen + 1}–${anc.gen - 1}`,
          cls: 'edge-pill-label edge-lineage-pill',
          members
        });
      }
    }

    return { paths, rings, labels };
  }

  function pluralKids(n) {
    if (n === 1) return 'ребёнок';
    if (n >= 2 && n <= 4) return 'детей';
    return 'детей';
  }

  function roundedOrthPath(x1, y1, x2, y2, midY) {
    if (Math.abs(x1 - x2) < 2) {
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }
    if (Math.abs(y1 - midY) < 1) {
      // Старт прямо с горизонтальной шины midY -> поворот вверх к y2
      const r = Math.min(9, Math.abs(x2 - x1) / 2, Math.abs(y2 - midY) / 2);
      const dirX = x2 > x1 ? 1 : -1;
      const dirY = y2 > midY ? 1 : -1;
      return `M ${x1} ${midY} L ${x2 - dirX * r} ${midY} Q ${x2} ${midY} ${x2} ${midY + dirY * r} L ${x2} ${y2}`;
    }
    const r = Math.min(9, Math.abs(x2 - x1) / 2, Math.abs(y1 - midY) / 2, Math.abs(midY - y2) / 2);
    const dirX = x2 > x1 ? 1 : -1;
    const dirY1 = midY > y1 ? 1 : -1;
    const dirY2 = y2 > midY ? 1 : -1;
    return [
      `M ${x1} ${y1}`,
      `L ${x1} ${midY - dirY1 * r}`,
      `Q ${x1} ${midY} ${x1 + dirX * r} ${midY}`,
      `L ${x2 - dirX * r} ${midY}`,
      `Q ${x2} ${midY} ${x2} ${midY + dirY2 * r}`,
      `L ${x2} ${y2}`
    ].join(' ');
  }

  global.HERITAGE_TREE_LAYOUT = {
    CONFIG,
    computeHorizontalLayout,
    computeVerticalLayout,
    buildEdgesAndDecorations
  };
})(window);
