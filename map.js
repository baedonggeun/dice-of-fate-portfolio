/* Dice of Fate 구현 지도 — 그리기와 움직임. 지도 내용은 map-data.js(window.MAP)만 고친다.
   배치: 타이틀 → 갈래(튜토리얼·새 런·이어하기) → 런 상자(단계들, 위로 뻗는 가지, 다음 노드 고리) → 엔딩 → 타이틀,
   그 아래 공통 기반 상자(기둥마다 아래로 뻗는 가지). */
(() => {
  'use strict';
  const D = window.MAP;
  const C = {
    stageGap: 64,      // 단계 기둥 사이
    stemOut: 44,       // 단계에서 첫 기능까지
    featGap: 16,       // 기능끼리
    itemGapX: 44,      // 기능에서 요소까지
    itemGapY: 8,       // 요소끼리
    stemInset: 22,     // 가지 줄기가 단계 왼쪽 끝에서 들어온 거리
    elbow: 16,
    kidR: 11,
    entryGap: 56,      // 타이틀과 갈래 사이
    entryGapY: 12,     // 갈래끼리
    boxGapL: 44,       // 갈래와 런 상자 사이
    boxPadX: 30,       // 상자 안쪽 가로 여백
    boxPadTop: 58,     // 상자 위쪽 여백 (이름표 자리)
    laneGap: 26,       // 단계 아래에서 첫 고리까지
    laneStep: 40,      // 되돌아가는 길에서 다음 고리까지
    stepPad: 14,       // 단계 사이 화살표 글의 양옆 여백
    retOff: 14,        // 되돌아가는 길이 단계 가운데에서 비켜난 거리
    boxPadBottom: 34,  // 고리 아래 여백 (고리 이름 자리)
    menuGap: 40,       // 런 상자 아래에서 엔딩까지
    baseGap: 48,       // 엔딩 아래에서 공통 기반 상자까지
    basePadBottom: 30, // 공통 기반 상자 아래 여백
  };
  const $ = (s) => document.querySelector(s);
  const bar = $('#bar'), view = $('#view'), lg = $('#lg'), nodesEl = $('#nodes'), pop = $('#pop');
  const world = $('#world'), pic = $('#pic'), gal = $('#gal'), galIn = $('#gal-in');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (D.video) { const v = $('#btn-video'); v.href = D.video; v.hidden = false; } // 플레이 영상 버튼
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const f1 = (v) => v.toFixed(1);

  // ---------- 노드 표 ----------
  const N = {};
  function add(raw, parent, depth, stage, base) {
    const n = Object.assign({}, raw, { parent, depth, stage, base, kids: [], x: 0, y: 0, cx: 0, cy: 0, op: 0, top: 0, w: 0, h: 0 });
    delete n.children;
    n.kind = depth === 0 ? 'stage' : depth === 1 ? 'feature' : 'item';
    if (N[n.id]) console.warn('id가 겹친다:', n.id);
    N[n.id] = n;
    if (parent) parent.kids.push(n);
    (raw.children || []).forEach((c) => add(c, n, depth + 1, stage, base));
    return n;
  }
  function extra(raw, kind, stage) {
    const n = Object.assign({}, raw, { kind, depth: 0, stage, base: kind === 'basegroup', parent: null, kids: [], x: 0, y: 0, cx: 0, cy: 0, op: 0, top: 0, w: 0, h: 0 });
    delete n.stages;
    if (N[n.id]) console.warn('id가 겹친다:', n.id);
    N[n.id] = n;
    return n;
  }
  const stages = D.stages.map((s) => add(s, null, 0, s.id, false));
  const home = stages[0];
  const entries = (D.entry || []).map((e) => extra(e, 'entry', home.id));
  const group = extra(D.ingame, 'group', 'run');
  const menu = extra(D.menu, 'menu', 'ending');
  const baseGroup = D.base ? extra(D.base, 'basegroup', 'base') : null;
  const baseStages = D.base ? D.base.stages.map((s) => add(s, null, 0, s.id, true)) : [];
  const inStages = (D.ingame.stages || []).map((id) => N[id]).filter(Boolean);
  const first = inStages[0];
  const linkOf = (o) => (o && N[o.from] && N[o.to] ? { from: N[o.from], to: N[o.to], label: o.label || '' } : null);
  const back = linkOf(D.back);
  const returns = (D.returns || []).map(linkOf).filter(Boolean);
  const steps = D.ingame.steps || {};
  const menuSteps = D.menu.steps || [];
  // 화살표에 적는 글의 너비 (.stept와 같은 글꼴로 잰다)
  const meas = document.createElement('canvas').getContext('2d');
  const textW = (s) => { meas.font = '600 12px ' + getComputedStyle(document.body).fontFamily; return meas.measureText(s).width; };
  const menuTo = N[D.menu.to] || home;
  const tone = (n) => (n.base ? 'base' : n.stage); // 색 이름: st-<tone>
  const column = (s) => [s].concat(s.kids, ...s.kids.map((f) => f.kids));
  const ingameNodes = () => inStages.flatMap(column);
  const baseNodes = () => baseStages.flatMap(column);
  const all = column(home).concat(entries, [group], ...inStages.map(column), [menu], baseGroup ? [baseGroup] : [], ...baseStages.map(column));
  const stars = all.filter((n) => n.star);
  const shots = all.filter((n) => n.shot);

  // ---------- 노드 만들기 ----------
  for (const n of all) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'node ' + n.kind + ' st-' + tone(n);
    el.dataset.id = n.id;
    let h = '<span class="r1"><span class="lbl">' + esc(n.label) + '</span>';
    if (n.star) h += '<span class="badge star">★</span>';
    h += '</span>';
    const tags = [].concat(n.tags || []).map((t) => '<span class="tag">' + esc(t) + '</span>');
    const sub = n.kind === 'group' || n.kind === 'basegroup' ? '' : n.sub; // 상자 이름표는 한 줄로 둔다 (sub는 팝업에만)
    if (sub || tags.length) h += '<span class="r2">' + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + tags.join('') + '</span>';
    if (n.kind === 'feature' && n.kids.length) h += '<span class="kids" aria-hidden="true"><i>' + n.kids.length + '</i><i>−</i></span>';
    el.innerHTML = h;
    el.setAttribute('aria-label', [n.label, n.sub, n.star ? '핵심 구현' : ''].filter(Boolean).join(', '));
    nodesEl.appendChild(el);
    n.el = el;
  }

  // ---------- 배치 ----------
  let expanded = null; // 펼친 기능 노드 id. 한 번에 하나만 펼친다.
  let selected = null;
  let laneY = 0, retY = 0;
  const box = { x: 0, y: 0, w: 0, h: 0, ax: 0, ay: 0, aw: 0, ah: 0 };  // 런 상자. a로 시작하는 값은 움직이는 중의 값
  const bbox = { x: 0, y: 0, w: 0, h: 0, ax: 0, ay: 0, aw: 0, ah: 0 }; // 공통 기반 상자

  // 단계 하나와 그 가지를 왼쪽 끝이 left, 가운데 높이가 y0에 오도록 놓고, 오른쪽 끝을 돌려준다
  function placeColumn(s, left, y0) {
    const rel = [[s, 0, 0, 1]];
    const stemX = -s.w / 2 + C.stemInset;
    const minX = -s.w / 2;
    let maxX = s.w / 2;
    let up = -(s.h / 2 + C.stemOut);
    let down = s.h / 2 + C.stemOut;
    for (const f of s.kids) {
      f.side = f.place || (s.base ? 'down' : 'up');
      const open = expanded === f.id && f.kids.length > 0;
      const ih = f.kids.reduce((a, k) => a + k.h, 0) + Math.max(0, f.kids.length - 1) * C.itemGapY;
      const iw = f.kids.reduce((a, k) => Math.max(a, k.w), 0);
      const bh = open ? Math.max(f.h, ih) : f.h;
      const bw = open ? f.w + C.itemGapX + iw : f.w + (f.kids.length ? C.kidR : 0);
      const fx = stemX + C.elbow + f.w / 2;
      let fy;
      if (f.side === 'up') { fy = up - bh / 2; up -= bh + C.featGap; }
      else { fy = down + bh / 2; down += bh + C.featGap; }
      rel.push([f, fx, fy, 1]);
      maxX = Math.max(maxX, stemX + C.elbow + bw);
      let iy = fy - ih / 2;
      const ix = fx + f.w / 2 + C.itemGapX;
      for (const k of f.kids) {
        if (open) { rel.push([k, ix + k.w / 2, iy + k.h / 2, 1]); iy += k.h + C.itemGapY; }
        else rel.push([k, fx, fy, 0]);
      }
    }
    const off = left - minX;
    for (const [n, x, y, o] of rel) { n.x = x + off; n.y = y + (y0 || 0); n.top = o; }
    return off + maxX;
  }

  function layout() {
    const homeRight = placeColumn(home, 0);
    const hR = home.x + home.w / 2;
    // 갈래: 타이틀 오른쪽에 위아래로 나란히
    const ew = entries.reduce((a, e) => Math.max(a, e.w), 0);
    const eh = entries.reduce((a, e) => a + e.h, 0) + Math.max(0, entries.length - 1) * C.entryGapY;
    const ecx = Math.max(hR + C.entryGap, homeRight + C.featGap) + ew / 2; // 타이틀의 가지 오른쪽 끝보다도 띄운다
    let ey = -eh / 2;
    for (const e of entries) { e.x = ecx; e.y = ey + e.h / 2; e.top = 1; ey += e.h + C.entryGapY; }
    // 런 상자 안의 단계들
    const boxLeft = Math.max(entries.length ? ecx + ew / 2 + C.boxGapL : hR + C.boxGapL, homeRight + C.stageGap / 2);
    let cursor = boxLeft + C.boxPadX;
    let inRight = cursor;
    for (const s of inStages) {
      inRight = placeColumn(s, cursor);
      // 다음 단계는 가지보다 오른쪽에 두되, 단계 사이 화살표의 글이 들어갈 만큼은 띄운다
      const need = (steps[s.id] || []).reduce((a, t) => Math.max(a, textW(t)), 0);
      cursor = Math.max(inRight + C.stageGap, need ? s.x + s.w / 2 + need + C.stepPad * 2 : 0);
    }
    // 단계 바로 아래에 되돌아가는 길, 그 아래에 다음 노드 고리
    retY = Math.max(...inStages.map((s) => s.y + s.h / 2)) + C.laneGap;
    laneY = returns.length ? retY + C.laneStep : retY;
    let topY = Infinity;
    for (const n of ingameNodes()) if (n.top > 0.5) topY = Math.min(topY, n.y - n.h / 2);
    box.x = boxLeft;
    box.y = topY - C.boxPadTop;
    box.w = inRight + C.boxPadX - boxLeft;
    box.h = laneY + C.boxPadBottom - box.y;
    group.x = box.x + 18 + group.w / 2;
    group.y = box.y + 14 + group.h / 2;
    group.top = 1;
    // 엔딩: 상자 아래, 갈래 밑
    menu.x = entries.length ? ecx : (hR + boxLeft) / 2;
    menu.y = box.y + box.h + C.menuGap + menu.h / 2;
    menu.top = 1;
    if (baseGroup) layoutBase();
  }

  // 공통 기반: 엔딩 아래에 상자를 두고 기둥을 왼쪽부터 늘어놓는다. 기둥의 가지는 아래로 뻗는다
  function layoutBase() {
    const top = menu.y + menu.h / 2 + C.baseGap;
    const sh = baseStages.reduce((a, s) => Math.max(a, s.h), 0);
    const sy = top + C.boxPadTop + sh / 2;
    let cursor = C.boxPadX, right = cursor;
    for (const s of baseStages) { right = placeColumn(s, cursor, sy); cursor = right + C.stageGap; }
    let bottom = sy + sh / 2;
    for (const n of baseNodes()) if (n.top > 0.5) bottom = Math.max(bottom, n.y + n.h / 2);
    bbox.x = 0;
    bbox.y = top;
    bbox.w = Math.max(right + C.boxPadX, box.x + box.w);
    bbox.h = bottom + C.basePadBottom - top;
    baseGroup.x = bbox.x + 18 + baseGroup.w / 2;
    baseGroup.y = bbox.y + 14 + baseGroup.h / 2;
    baseGroup.top = 1;
  }

  function place(n) {
    n.el.style.transform = 'translate(' + f1(n.cx - n.w / 2) + 'px,' + f1(n.cy - n.h / 2) + 'px)';
    n.el.style.opacity = n.op.toFixed(3);
    n.el.style.visibility = n.op < 0.02 ? 'hidden' : '';
  }

  const arrow = (cls, d, mk) => '<path class="' + cls + '" d="' + d + '"' + (mk ? ' marker-end="url(#' + mk + ')"' : '') + '/>';
  const rect = (cls, b) => '<rect class="' + cls + '" x="' + f1(b.ax) + '" y="' + f1(b.ay) + '" width="' + f1(Math.max(0, b.aw)) + '" height="' + f1(Math.max(0, b.ah)) + '" rx="26"/>';
  function drawLinks() {
    let h = rect('run-box', box);
    if (baseGroup) h += rect('base-box', bbox);
    // 타이틀 → 갈래 → 런 첫 단계
    const hR = home.cx + home.w / 2, fL = first.cx - first.w / 2;
    if (entries.length) {
      for (const e of entries) {
        const eL = e.cx - e.w / 2, eR = e.cx + e.w / 2;
        const m1 = (hR + eL) / 2, m2 = (eR + fL) / 2;
        h += arrow('sp', 'M' + f1(hR) + ' ' + f1(home.cy) + 'C' + f1(m1) + ' ' + f1(home.cy) + ' ' + f1(m1) + ' ' + f1(e.cy) + ' ' + f1(eL - 3) + ' ' + f1(e.cy), 'ah');
        h += arrow('sp', 'M' + f1(eR) + ' ' + f1(e.cy) + 'C' + f1(m2) + ' ' + f1(e.cy) + ' ' + f1(m2) + ' ' + f1(first.cy) + ' ' + f1(fL - 4) + ' ' + f1(first.cy), 'ah');
      }
    } else {
      h += arrow('sp', 'M' + f1(hR) + ' ' + f1(home.cy) + 'L' + f1(fL - 4) + ' ' + f1(first.cy), 'ah');
    }
    // 런 단계 사이. 넘어가는 방법을 화살표 위(첫째 글)와 아래(둘째 글)에 적는다
    for (let i = 0; i < inStages.length - 1; i++) {
      const a = inStages[i], b = inStages[i + 1];
      const x1 = a.cx + a.w / 2, x2 = b.cx - b.w / 2;
      h += arrow('sp', 'M' + f1(x1) + ' ' + f1(a.cy) + 'L' + f1(x2 - 4) + ' ' + f1(b.cy), 'ah');
      (steps[a.id] || []).slice(0, 2).forEach((t, j) => {
        h += '<text class="stept" x="' + f1((x1 + x2) / 2) + '" y="' + f1(a.cy + (j ? 18 : -8)) + '">' + esc(t) + '</text>';
      });
    }
    // 단계마다 뻗는 가지 (흐름 단계는 위로, 공통 기반 기둥은 아래로)
    for (const s of stages.concat(baseStages)) {
      const sx = s.cx - s.w / 2 + C.stemInset;
      for (const f of s.kids) {
        const isUp = f.side === 'up';
        const y0 = isUp ? s.cy - s.h / 2 : s.cy + s.h / 2;
        const fl = f.cx - f.w / 2;
        const r = Math.max(0, Math.min(10, Math.abs(f.cy - y0) / 2, fl - sx));
        const yr = isUp ? f.cy + r : f.cy - r;
        h += arrow('ln st-' + tone(s), 'M' + f1(sx) + ' ' + f1(y0) + 'L' + f1(sx) + ' ' + f1(yr) + 'Q' + f1(sx) + ' ' + f1(f.cy) + ' ' + f1(sx + r) + ' ' + f1(f.cy) + 'L' + f1(fl) + ' ' + f1(f.cy));
        for (const k of f.kids) {
          if (k.op < 0.02) continue;
          const x1 = f.cx + f.w / 2 + C.kidR, x2 = k.cx - k.w / 2, mx = (x1 + x2) / 2;
          h += '<path class="ln st-' + tone(s) + '" style="opacity:' + k.op.toFixed(3) + '" d="M' + f1(x1) + ' ' + f1(f.cy) + 'C' + f1(mx) + ' ' + f1(f.cy) + ' ' + f1(mx) + ' ' + f1(k.cy) + ' ' + f1(x2) + ' ' + f1(k.cy) + '"/>';
        }
      }
    }
    // 단계 아래로 돌아 들어가는 고리: (xa, ya)에서 내려가 ly를 따라 옆으로 간 뒤 (xb, yb)로 올라간다
    const uLoop = (cls, xa, ya, xb, yb, ly, r) => {
      const d = xb < xa ? -1 : 1;
      return arrow(cls, 'M' + f1(xa) + ' ' + f1(ya) + 'L' + f1(xa) + ' ' + f1(ly - r) + 'Q' + f1(xa) + ' ' + f1(ly) + ' ' + f1(xa + d * r) + ' ' + f1(ly) + 'L' + f1(xb - d * r) + ' ' + f1(ly) + 'Q' + f1(xb) + ' ' + f1(ly) + ' ' + f1(xb) + ' ' + f1(ly - r) + 'L' + f1(xb) + ' ' + f1(yb + 4), 'ahl');
    };
    // 되돌아가는 길 (점선, 단계 바로 아래)
    for (const t of returns) {
      const a = t.from, b = t.to, xa = a.cx - C.retOff, xb = b.cx + C.retOff;
      h += uLoop('loopln ret', xa, a.cy + a.h / 2, xb, b.cy + b.h / 2, retY, 10);
      if (t.label) h += '<text class="loopt" x="' + f1((xa + xb) / 2) + '" y="' + f1(retY + 15) + '">' + esc(t.label) + '</text>';
    }
    // 다음 노드: 보상 → 콘텐츠
    if (back) {
      const a = back.from, b = back.to;
      h += uLoop('loopln', a.cx, a.cy + a.h / 2, b.cx, b.cy + b.h / 2, laneY, 12);
      if (back.label) h += '<text class="loopt" x="' + f1((a.cx + b.cx) / 2) + '" y="' + f1(laneY + 18) + '">' + esc(back.label) + '</text>';
    }
    // 런 → 엔딩 → 타이틀 (들어가는 화살표와 나가는 화살표에 menu.steps의 글)
    const r = 12, bx = box.ax + 28, bb = box.ay + box.ah;
    const mL = menu.cx - menu.w / 2, mR = menu.cx + menu.w / 2;
    h += arrow('outln', 'M' + f1(bx) + ' ' + f1(bb) + 'L' + f1(bx) + ' ' + f1(menu.cy - r) + 'Q' + f1(bx) + ' ' + f1(menu.cy) + ' ' + f1(bx - r) + ' ' + f1(menu.cy) + 'L' + f1(mR + 4) + ' ' + f1(menu.cy), 'ahm');
    h += arrow('outln', 'M' + f1(mL) + ' ' + f1(menu.cy) + 'L' + f1(menuTo.cx + r) + ' ' + f1(menu.cy) + 'Q' + f1(menuTo.cx) + ' ' + f1(menu.cy) + ' ' + f1(menuTo.cx) + ' ' + f1(menu.cy - r) + 'L' + f1(menuTo.cx) + ' ' + f1(menuTo.cy + menuTo.h / 2 + 4), 'ahm');
    if (menuSteps[0]) h += '<text class="outt" x="' + f1(bx + 8) + '" y="' + f1((bb + menu.cy) / 2 + 4) + '">' + esc(menuSteps[0]) + '</text>';
    if (menuSteps[1]) h += '<text class="outt mid" x="' + f1((mL + menuTo.cx) / 2) + '" y="' + f1(menu.cy - 7) + '">' + esc(menuSteps[1]) + '</text>';
    lg.innerHTML = h;
  }

  // ---------- 움직임 ----------
  let nodeAnim = null, camAnim = null, raf = 0, guard = 0;
  // 탭이 뒤에 있어서 화면 갱신이 멈추면 움직임을 건너뛰고 바로 끝 상태로 간다
  function kick() {
    if (!raf) raf = requestAnimationFrame(tick);
    clearTimeout(guard);
    guard = setTimeout(() => {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
      tick(performance.now() + 1e6);
    }, 300);
  }
  const lerpBox = (b, f, e) => { b.ax = f[0] + (b.x - f[0]) * e; b.ay = f[1] + (b.y - f[1]) * e; b.aw = f[2] + (b.w - f[2]) * e; b.ah = f[3] + (b.h - f[3]) * e; };
  const snapBox = (b) => { b.ax = b.x; b.ay = b.y; b.aw = b.w; b.ah = b.h; };
  function tick(now) {
    raf = 0;
    let more = false;
    if (nodeAnim) {
      const k = Math.min(1, (now - nodeAnim.t0) / nodeAnim.dur), e = ease(k);
      all.forEach((n, i) => {
        const f = nodeAnim.from[i];
        n.cx = f[0] + (n.x - f[0]) * e;
        n.cy = f[1] + (n.y - f[1]) * e;
        n.op = f[2] + (n.top - f[2]) * e;
        place(n);
      });
      lerpBox(box, nodeAnim.fromBox, e);
      lerpBox(bbox, nodeAnim.fromBBox, e);
      drawLinks();
      if (k < 1) more = true; else nodeAnim = null;
    }
    if (camAnim) {
      const a = camAnim, k = Math.min(1, (now - a.t0) / a.dur), e = ease(k);
      const s = a.from.s * Math.pow(a.to.s / a.from.s, e);
      const wx = a.from.wx + (a.to.wx - a.from.wx) * e, wy = a.from.wy + (a.to.wy - a.from.wy) * e;
      cam.s = s; cam.x = a.vx - wx * s; cam.y = a.vy - wy * s;
      applyCam();
      if (k < 1) more = true; else camAnim = null;
    }
    if (more) kick();
    else clearTimeout(guard);
  }

  function relayout(animate) {
    const from = all.map((n) => [n.cx, n.cy, n.op]);
    const fromBox = [box.ax, box.ay, box.aw, box.ah];
    const fromBBox = [bbox.ax, bbox.ay, bbox.aw, bbox.ah];
    layout();
    for (const n of all) {
      const on = n.top > 0.5;
      n.el.classList.toggle('off', !on);
      n.el.tabIndex = on ? 0 : -1;
      n.el.classList.toggle('open', expanded === n.id);
    }
    if (!animate || reduceMotion || document.hidden) {
      nodeAnim = null;
      for (const n of all) { n.cx = n.x; n.cy = n.y; n.op = n.top; place(n); }
      snapBox(box);
      snapBox(bbox);
      drawLinks();
      return;
    }
    nodeAnim = { t0: performance.now(), dur: 360, from, fromBox, fromBBox };
    kick();
  }

  // ---------- 카메라 ----------
  const cam = { x: 0, y: 0, s: 1 };
  let autoFit = true;
  function applyCam() {
    world.style.transform = 'translate(' + f1(cam.x) + 'px,' + f1(cam.y) + 'px) scale(' + cam.s.toFixed(4) + ')';
    view.style.backgroundSize = f1(24 * cam.s) + 'px ' + f1(24 * cam.s) + 'px';
    view.style.backgroundPosition = f1(cam.x) + 'px ' + f1(cam.y) + 'px';
    view.classList.toggle('lod-mid', cam.s < 0.72);
    view.classList.toggle('lod-far', cam.s < 0.5);
  }
  const narrow = () => innerWidth <= 720;
  function avail() {
    const top = bar.offsetHeight;
    const r = { x: 0, y: top, w: innerWidth, h: innerHeight - top };
    if (!pop.hidden) {
      if (narrow()) r.h -= pop.offsetHeight;
      else r.w -= pop.offsetWidth + 32;
    }
    if (!pic.hidden) r.w -= pic.offsetWidth + 12;
    r.w = Math.max(160, r.w);
    r.h = Math.max(120, r.h);
    return r;
  }
  function boxOf(list) {
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const n of list) {
      if (!n || n.top < 0.5) continue;
      x1 = Math.min(x1, n.x - n.w / 2);
      y1 = Math.min(y1, n.y - n.h / 2);
      x2 = Math.max(x2, n.x + n.w / 2 + (n.kind === 'feature' && n.kids.length ? C.kidR : 0));
      y2 = Math.max(y2, n.y + n.h / 2);
    }
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  }
  const boxRect = () => ({ x: box.x, y: box.y, w: box.w, h: box.h });
  const bboxRect = () => ({ x: bbox.x, y: bbox.y, w: bbox.w, h: bbox.h });
  function union(a, b) {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
  }
  const wholeBox = () => { const u = union(boxOf(all), boxRect()); return baseGroup ? union(u, bboxRect()) : u; };
  function fit(b, maxS, pad) {
    const a = avail();
    const p = pad == null ? 40 : pad;
    const s = clamp(Math.min((a.w - p * 2) / Math.max(b.w, 1), (a.h - p * 2) / Math.max(b.h, 1)), 0.2, maxS);
    return { s, x: a.x + a.w / 2 - (b.x + b.w / 2) * s, y: a.y + a.h / 2 - (b.y + b.h / 2) * s };
  }
  function camTo(t, instant) {
    if (instant || reduceMotion || document.hidden) {
      camAnim = null;
      cam.x = t.x; cam.y = t.y; cam.s = t.s;
      applyCam();
      return;
    }
    const a = avail(), vx = a.x + a.w / 2, vy = a.y + a.h / 2;
    camAnim = {
      t0: performance.now(), dur: 480, vx, vy,
      from: { s: cam.s, wx: (vx - cam.x) / cam.s, wy: (vy - cam.y) / cam.s },
      to: { s: t.s, wx: (vx - t.x) / t.s, wy: (vy - t.y) / t.s },
    };
    kick();
  }
  // 이미 다 보이고 글자가 읽히면 움직이지 않는다
  function showBox(b, instant) {
    const a = avail(), m = 16;
    const sx1 = b.x * cam.s + cam.x, sy1 = b.y * cam.s + cam.y;
    const sx2 = (b.x + b.w) * cam.s + cam.x, sy2 = (b.y + b.h) * cam.s + cam.y;
    const inside = sx1 >= a.x + m && sy1 >= a.y + m && sx2 <= a.x + a.w - m && sy2 <= a.y + a.h - m;
    if (inside && cam.s >= 0.7 && !camAnim) return;
    camTo(fit(b, 1.0), instant);
  }
  function focusOn(n, instant) {
    autoFit = false;
    if (n.kind === 'stage') return camTo(fit(boxOf(column(n)), 1.05), instant);
    if (n.kind === 'feature') return showBox(boxOf([N[n.stage], n].concat(n.kids)), instant);
    if (n.kind === 'item') return showBox(boxOf([N[n.stage], n.parent].concat(n.parent.kids)), instant);
    if (n.kind === 'group') return camTo(fit(boxRect(), 1.0), instant);
    if (n.kind === 'basegroup') return camTo(fit(bboxRect(), 1.0), instant);
    return showBox(boxOf([home, first, menu].concat(entries)), instant); // 갈래, 엔딩
  }
  function zoomAt(px, py, k, animate) {
    const s = clamp(cam.s * k, 0.2, 2.5);
    const wx = (px - cam.x) / cam.s, wy = (py - cam.y) / cam.s;
    const t = { s, x: px - wx * s, y: py - wy * s };
    autoFit = false;
    if (animate) camTo(t);
    else { camAnim = null; cam.s = t.s; cam.x = t.x; cam.y = t.y; applyCam(); }
  }
  function zoomCenter(k) { const a = avail(); zoomAt(a.x + a.w / 2, a.y + a.h / 2, k, true); }
  function overview(instant) {
    closePop();
    autoFit = true;
    camTo(fit(wholeBox(), 1.0, 48), instant);
  }

  // ---------- 고르기와 팝업 ----------
  function select(n) {
    if (selected && N[selected]) N[selected].el.classList.remove('sel');
    selected = n ? n.id : null;
    if (n) n.el.classList.add('sel');
    try { history.replaceState(null, '', location.href.split('#')[0] + (n ? '#' + encodeURIComponent(n.id) : '')); } catch (e) { /* 주소를 못 바꾸는 환경이면 무시 */ }
  }
  function activate(n) {
    if (!n) return;
    if (n.kind === 'feature' && n.kids.length) {
      if (expanded === n.id && selected === n.id) { expanded = null; relayout(true); return; }
      expanded = n.id;
    } else if (n.kind === 'item') {
      expanded = n.parent.id;
    }
    select(n);
    relayout(true);
    openNode(n);
    focusOn(n);
  }
  function go(id, instant) {
    const n = N[id];
    if (!n) return;
    if (n.kind === 'item') expanded = n.parent.id;
    else if (n.kind === 'feature' && n.kids.length) expanded = n.id;
    select(n);
    relayout(!instant);
    openNode(n);
    focusOn(n, instant);
  }

  const sec = (title, body, cls) => '<section class="sec' + (cls ? ' ' + cls : '') + '"><h3>' + esc(title) + '</h3>' + body + '</section>';
  const ul = (list) => '<ul>' + list.map((s) => '<li>' + fmt(s) + '</li>').join('') + '</ul>';
  function tableHtml(t) {
    // 칸 안의 \n은 줄바꿈. 숫자만 있는 칸은 오른쪽 정렬
    const cell = (c) => fmt(c).replace(/\n/g, '<br>');
    const isNum = (c) => /^[\d,.%]+$/.test(String(c));
    let h = '<div class="tw"><table><thead><tr>' + t.cols.map((c) => '<th>' + cell(c) + '</th>').join('') + '</tr></thead><tbody>';
    for (const r of t.rows) h += '<tr>' + r.map((c) => '<td' + (isNum(c) ? ' class="num"' : '') + '>' + cell(c) + '</td>').join('') + '</tr>';
    return h + '</tbody></table></div>';
  }
  const chips = (ids) => '<div class="chips">' + ids.map((id) => '<button type="button" class="chip st-' + tone(N[id]) + '" data-go="' + esc(id) + '">' + esc(N[id].label) + '</button>').join('') + '</div>';
  // 저장소 주소(D.repo)가 있으면 코드 경로를 링크로 만든다
  const codeHtml = (p) => (D.repo
    ? '<a href="' + esc(D.repo + (D.codeRoot || '') + p) + '" target="_blank" rel="noopener"><code>' + esc(p) + '</code></a>'
    : '<code>' + esc(p) + '</code>');
  // 하는 일 → 구현 포인트 → 표 → 가지 → 이어지는 곳 → 코드 순서로 보여 준다
  function bodyHtml(n) {
    let h = '';
    if (n.desc) h += '<p class="desc">' + fmt(n.desc) + '</p>';
    if (n.how && n.how.length) h += sec('구현 포인트', ul(n.how), 'how');
    (n.tables || []).forEach((t) => { h += sec(t.title || '표', tableHtml(t)); });
    if (n.kids.length) h += sec(n.kind === 'stage' ? '이 단계의 기능' : '요소', chips(n.kids.map((k) => k.id)));
    const links = (n.links || []).filter((id) => N[id]);
    if (links.length) h += sec('이어지는 곳', chips(links));
    const code = [].concat(n.code || []);
    if (code.length) h += sec('코드' + (D.codeRoot ? ' · ' + D.codeRoot + ' 아래' : ''), '<ul class="codes">' + code.map((c) => '<li>' + codeHtml(c) + '</li>').join('') + '</ul>');
    return h;
  }
  function openPop(head, html, cls, label) {
    parkPic();
    pop.innerHTML = '<div class="ph ' + (cls || '') + '">' + head + '<button type="button" class="x" data-close aria-label="닫기">×</button></div><div class="pb">' + html + '</div>';
    pop.hidden = false;
    pop.scrollTop = 0;
    pop.setAttribute('aria-label', label || '설명');
    document.body.classList.add('pop-open');
  }
  function crumbsOf(n) {
    if (n.kind === 'group' || n.kind === 'menu') return '<span>한 판의 흐름</span>';
    if (n.kind === 'basegroup') return '<span>모든 단계가 함께 쓰는 구조</span>';
    const path = [];
    for (let p = n.parent; p; p = p.parent) path.unshift(p);
    if (n.base) path.unshift(baseGroup);
    else if (inStages.includes(N[n.stage])) path.unshift(group);
    if (n.kind === 'entry') path.unshift(home);
    if (!path.length) return '<span>한 판의 흐름</span>';
    return path.map((p) => '<button type="button" data-go="' + esc(p.id) + '">' + esc(p.label) + '</button>').join('<span aria-hidden="true">›</span>');
  }
  function openNode(n) {
    let head = '<div class="crumbs">' + crumbsOf(n) + '</div><h2>' + esc(n.label) + '</h2>';
    const meta = [];
    if (n.sub) meta.push('<span class="sub">' + esc(n.sub) + '</span>');
    if (n.star) meta.push('<span class="badge star">★ 핵심 구현</span>');
    [].concat(n.tags || []).forEach((t) => meta.push('<span class="tag">' + esc(t) + '</span>'));
    if (meta.length) head += '<div class="meta">' + meta.join('') + '</div>';
    openPop(head, bodyHtml(n), 'st-' + tone(n), n.label + ' 설명');
    showPic(n);
  }
  function closePop() {
    parkPic();
    pop.hidden = true;
    pop.innerHTML = '';
    document.body.classList.remove('pop-open');
    select(null);
  }

  // ---------- 화면 캡처 ----------
  // 노드의 shot이 가리키는 이미지를 넓은 화면에서는 패널에, 좁은 화면에서는 팝업 맨 위에 보인다.
  // 파일이 아직 없는 칸은 숨긴다. 주소에 ?todo를 붙이면 숨기지 않고 "캡처 예정" 자리와 넣을 파일 이름을 보인다.
  const PIC_KEY = 'dof-map-pic';
  let picOn = true;
  try { picOn = localStorage.getItem(PIC_KEY) !== 'off'; } catch (e) { /* 저장소를 못 쓰면 늘 펼친다 */ }
  let picNode = null, picSide = null;
  const sideMode = () => innerWidth > 900;
  const galOpen = () => !gal.hidden;
  const showTodo = /[?&]todo(=|&|$)/.test(location.search);
  const shotState = {}; // 노드 id → 'ok' | 'missing'. 확인 못 하면 비워 두고 이미지 오류로 판단한다
  const hasShot = (n) => !!(n && n.shot) && (showTodo || shotState[n.id] !== 'missing');
  // 서버에 올린 페이지면 캡처 파일이 있는지 HEAD 요청으로 미리 확인한다 (file://은 건너뛴다)
  function probeShots() {
    if (showTodo || location.protocol === 'file:' || !window.fetch) return Promise.resolve();
    return Promise.all(shots.map((n) => fetch(n.shot.src, { method: 'HEAD', cache: 'no-store' })
      .then((r) => { shotState[n.id] = r.ok ? 'ok' : 'missing'; })
      .catch(() => { /* 확인 못 하면 이미지 오류로 판단한다 */ })));
  }
  function syncGalButton() {
    const any = showTodo || location.protocol === 'file:' || shots.some((n) => shotState[n.id] === 'ok');
    $('#btn-gal').hidden = !any;
  }
  function shotHtml(n, lazy) {
    const s = n.shot;
    return '<figure class="shot"><div class="frame"><img src="' + esc(s.src) + '" alt="' + esc(s.text) + '"' + (lazy ? ' loading="lazy"' : '') + '>'
      + '<div class="todo"><b>캡처 예정</b><span>' + esc(s.text) + '</span><code>' + esc(s.src) + '</code></div></div>'
      + (s.caption ? '<figcaption>' + fmt(s.caption) + '</figcaption>' : '') + '</figure>';
  }
  // 이미지를 못 불러오면 ?todo일 때는 "캡처 예정" 자리를, 아니면 onMiss로 그 칸을 치운다
  function watchImgs(root, onMiss) {
    root.querySelectorAll('.shot img').forEach((img) => {
      const miss = () => {
        const f = img.closest('.shot');
        if (showTodo) f.classList.add('missing');
        else onMiss(f);
      };
      if (img.complete && img.naturalWidth === 0) miss();
      else img.addEventListener('error', miss, { once: true });
    });
  }
  function parkPic() {
    pop.querySelectorAll('.pic-in, .pb > p.wire').forEach((el) => el.remove());
    pop.classList.remove('has-pic');
    pic.hidden = true;
    pic.innerHTML = '';
    document.body.classList.remove('pic-on');
    picNode = null;
    picSide = null;
  }
  function showPic(n) {
    parkPic();
    if (!hasShot(n) || galOpen()) return;
    picNode = n;
    const body = pop.querySelector('.pb');
    if (!picOn) {
      if (body) body.insertAdjacentHTML('afterbegin', '<p class="wire"><button type="button" class="wire-btn" data-pic="on">화면 펼치기 · ' + esc(n.shot.text) + '</button></p>');
      return;
    }
    const head = '<div class="pic-h"><b>' + esc(n.shot.text) + '</b><div class="pic-acts"><button type="button" data-pic="off">화면 접기</button><button type="button" data-gal="' + esc(n.id) + '">화면 모아 보기</button></div></div>';
    picSide = sideMode();
    if (picSide) {
      pic.innerHTML = head + '<div class="pic-b">' + shotHtml(n) + '</div>';
      pic.hidden = false;
      pic.scrollTop = 0;
      document.body.classList.add('pic-on');
      watchImgs(pic, () => parkPic()); // 보인 뒤에 감시해야, 바로 실패해도 다시 켜지지 않는다
    } else {
      if (!body) return;
      const el = document.createElement('div');
      el.className = 'pic-in';
      el.innerHTML = head + shotHtml(n);
      body.insertBefore(el, body.firstChild);
      pop.classList.add('has-pic');
      watchImgs(el, () => { el.remove(); pop.classList.remove('has-pic'); });
    }
  }
  function onPicClick(e) {
    const t = e.target.closest('[data-pic], [data-gal]');
    if (!t) return;
    if (t.hasAttribute('data-gal')) { openGallery(t.getAttribute('data-gal')); return; }
    picOn = t.getAttribute('data-pic') === 'on';
    try { localStorage.setItem(PIC_KEY, picOn ? 'on' : 'off'); } catch (err) { /* 저장소를 못 쓰면 이번만 바꾼다 */ }
    const n = picNode || (selected && N[selected]);
    if (n) { showPic(n); focusOn(n); }
  }
  function openGallery(at) {
    closePop();
    const list = shots.filter(hasShot);
    galIn.innerHTML = list.length
      ? list.map((n) => '<section id="g-' + esc(n.id) + '"><h2>' + esc(n.shot.text) + '<button type="button" class="to-node" data-node="' + esc(n.id) + '">지도에서 보기</button></h2>' + shotHtml(n, true) + '</section>').join('')
      : '<p class="desc">아직 올린 화면이 없다.</p>';
    $('#gal-toc').innerHTML = list.map((n) => '<button type="button" data-to="g-' + esc(n.id) + '">' + esc(n.label) + '</button>').join('');
    watchImgs(galIn, (f) => {
      const s = f.closest('section');
      const b = document.querySelector('#gal-toc [data-to="' + s.id + '"]');
      if (b) b.remove();
      s.remove();
    });
    gal.hidden = false;
    document.body.classList.add('gal-open');
    $('#gal-b').scrollTop = 0;
    const t = at && document.getElementById('g-' + at);
    if (t) requestAnimationFrame(() => t.scrollIntoView({ block: 'start' }));
    $('#gal-x').focus();
  }
  function closeGallery() {
    gal.hidden = true;
    galIn.innerHTML = '';
    document.body.classList.remove('gal-open');
  }

  // ---------- 안내와 핵심 구현 ----------
  function legendHtml() {
    const rows = stages.map((s) => '<span class="sw st-' + tone(s) + '"></span><span>' + esc(s.label) + ' 단계와 그 가지</span>');
    rows.push('<span class="sw run"></span><span>' + esc(group.label) + ': ' + inStages.map((s) => esc(s.label)).join(' → ') + '을 맵 노드마다 반복</span>');
    rows.push('<span class="sw st-ending"></span><span>' + esc(menu.label) + ': 런을 마치고 타이틀로 돌아가는 곳</span>');
    if (baseGroup) rows.push('<span class="sw basebox"></span><span>' + esc(baseGroup.label) + ': 모든 단계가 함께 쓰는 구조. 가지는 아래로 뻗는다</span>');
    rows.push('<span class="lsw step"></span><span>단계 사이 화살표: 적힌 글이 넘어가는 방법</span>');
    if (back) rows.push('<span class="lsw"></span><span>' + esc(back.label) + ': ' + esc(back.from.label) + '에서 ' + esc(back.to.label) + '로 돌아가는 고리</span>');
    rows.push('<span class="lsw out"></span><span>런 → ' + esc(menu.label) + ' → ' + esc(menuTo.label) + '</span>');
    rows.push('<span class="badge star">★</span><span>핵심 구현. 위의 "핵심 구현" 버튼으로 모아 본다</span>');
    rows.push('<span class="kids st-content"><i>3</i></span><span>누르면 펼쳐지는 요소 수</span>');
    return '<div class="legend">' + rows.join('') + '</div>';
  }
  function openAbout() {
    const A = D.about;
    select(null);
    let h = A.image
      ? '<div class="hero"><img src="' + esc(A.image) + '" alt=""><p class="desc">' + fmt(A.desc) + '</p></div>'
      : '<p class="desc">' + fmt(A.desc) + '</p>';
    if (D.video) h += '<p class="links"><a href="' + esc(D.video) + '" target="_blank" rel="noopener">▶ 플레이 영상 보기 (YouTube)</a></p>';
    if (A.stats && A.stats.length) h += '<div class="stats">' + A.stats.map(([v, l]) => '<div><b>' + esc(v) + '</b><span>' + esc(l) + '</span></div>').join('') + '</div>';
    h += sec('보는 법', ul([
      '노드를 누르면 그 기능이 하는 일과 구현 포인트, 코드 위치가 뜬다. 가지가 있는 노드는 누르면 펼쳐지고, 한 번 더 누르면 접힌다.',
      '화면이 있는 노드를 누르면 설명 옆(좁은 화면에서는 설명 위)에 실제 게임 화면이 함께 열린다. 화면 모아 보기로 한 번에 본다.',
      '휠로 확대하고 빈 곳을 끌어서 옮긴다. 전체 보기 버튼이나 0 키로 전체로 돌아가고, Esc로 설명을 닫는다.',
      '주소 끝에 #노드이름을 붙이면 그 노드가 바로 열린다. 예: #flow-core',
    ]));
    h += sec('표시', legendHtml());
    if (A.facts && A.facts.length) h += sec('바탕', ul(A.facts));
    (A.tables || []).forEach((t) => { h += sec(t.title || '표', tableHtml(t)); });
    openPop('<h2>' + esc(A.title) + '</h2>', h, '', A.title);
  }
  function openStars() {
    select(null);
    let h = D.about.starIntro ? '<p class="desc">' + fmt(D.about.starIntro) + '</p>' : '';
    h += '<ul class="jumps">' + stars.map((n) => '<li><button type="button" data-go="' + esc(n.id) + '"><b>★ ' + esc(n.label) + '</b><span>' + esc(n.pitch || n.sub || '') + '</span></button></li>').join('') + '</ul>';
    openPop('<h2>핵심 구현 ' + stars.length + '</h2><div class="meta"><span class="sub">누르면 그 노드로 간다</span></div>', h, '', '핵심 구현 목록');
  }

  // ---------- 입력 ----------
  const ptrs = new Map();
  let drag = null, moved = false, pinch = null;
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
      moved = false;
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, s: cam.s, cx: cam.x, cy: cam.y };
      drag = null;
      moved = true;
    }
  });
  view.addEventListener('pointermove', (e) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const s = clamp(pinch.s * d / pinch.d, 0.2, 2.5);
      const wx = (pinch.mx - pinch.cx) / pinch.s, wy = (pinch.my - pinch.cy) / pinch.s;
      camAnim = null; autoFit = false;
      cam.s = s; cam.x = mx - wx * s; cam.y = my - wy * s;
      applyCam();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) > 5) {
      moved = true;
      try { view.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      view.classList.add('grabbing');
    }
    if (moved) {
      camAnim = null; autoFit = false;
      cam.x = drag.cx + dx; cam.y = drag.cy + dy;
      applyCam();
    }
  });
  function endPointer(e) {
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (drag && e.pointerId === drag.id) { drag = null; view.classList.remove('grabbing'); }
  }
  view.addEventListener('pointerup', endPointer);
  view.addEventListener('pointercancel', endPointer);
  view.addEventListener('click', (e) => {
    if (e.detail !== 0 && moved) { moved = false; return; }
    const el = e.target.closest('.node');
    if (el) activate(N[el.dataset.id]);
    else if (!pop.hidden) closePop();
  });
  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rate = e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015;
    zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * rate));
  }, { passive: false });

  pop.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { go(g.dataset.go); return; }
    if (e.target.closest('[data-close]')) closePop();
  });
  $('#btn-fit').addEventListener('click', () => overview());
  $('#btn-about').addEventListener('click', openAbout);
  $('#btn-stars').addEventListener('click', openStars);
  $('#zin').addEventListener('click', () => zoomCenter(1.3));
  $('#zout').addEventListener('click', () => zoomCenter(1 / 1.3));
  pic.addEventListener('click', onPicClick);
  pop.addEventListener('click', onPicClick);
  $('#btn-gal').addEventListener('click', () => openGallery());
  $('#gal-x').addEventListener('click', closeGallery);
  $('#gal-toc').addEventListener('click', (e) => {
    const b = e.target.closest('[data-to]');
    if (b) document.getElementById(b.dataset.to).scrollIntoView({ block: 'start' });
  });
  galIn.addEventListener('click', (e) => {
    const b = e.target.closest('[data-node]');
    if (b) { const id = b.dataset.node; closeGallery(); go(id); }
  });
  addEventListener('resize', () => { if (picNode && picSide !== sideMode()) showPic(picNode); });
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (galOpen()) { if (e.key === 'Escape') closeGallery(); return; }
    if (e.key === 'Escape') { if (!pop.hidden) closePop(); else overview(); }
    else if (e.key === '0') overview();
    else if (e.key === '+' || e.key === '=') zoomCenter(1.3);
    else if (e.key === '-' || e.key === '_') zoomCenter(1 / 1.3);
  });
  addEventListener('resize', () => { if (autoFit && pop.hidden) camTo(fit(wholeBox(), 1.0, 48), true); });

  // ---------- 시작 ----------
  function init() {
    for (const n of all) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
    $('#scount').textContent = stars.length;
    syncGalButton();
    probeShots().then(() => {
      syncGalButton();
      if (picNode && !hasShot(picNode)) showPic(picNode); // 확인 전에 열린 패널도 다시 판단한다
    });
    relayout(false);
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = ''; }
    if (N[id]) go(id, true);
    else {
      overview(true);
      // 처음 여는 사람에게는 안내를 함께 띄우고, 남은 자리에 지도 전체를 맞춘다. #all처럼 노드가 아닌 주소면 지도만 보인다
      if (D.about.openOnLoad && !id) { openAbout(); camTo(fit(wholeBox(), 1.0, 48), true); }
    }
    document.body.classList.add('ready');
  }
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(init);
})();
