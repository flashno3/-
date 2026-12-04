/* KBO 감독 모드: 중계 화면(경기장) — 원근 투영 · 실제 규격 · 사람 모양 선수 · 물리 궤적 연출
 * 표시 전용이다. 타석 결과(안타 종류·아웃·득점·주자 위치)는 엔진 기록 그대로 받아 그리기만 하고, 결과에는 영향이 없다.
 *  - 규격(야구규칙 2.01): 베이스 간 90피트(27.43m), 투수판~홈 60.5피트(18.44m), 마운드 지름 18피트, 내야 흙 경계 = 투수판 앞 중심 반지름 95피트.
 *    외야 펜스 좌우 98m·중앙 122m·높이 3m는 ⚠ 표준 권장 규격 근사(좌우 325피트·중앙 400피트 이상 권장) — 구장별 실제 거리는 공식 자료 확인 전이라 반영하지 않음.
 *  - 시간: 투구 140km/h(0.43초), 주자 7.3m/s(홈→1루 약 3.8초), 송구 32m/s, 땅볼·뜬공은 감속·중력 궤적. 전체를 같은 배율로 빨리 돌려 상대 타이밍(송구 vs 주자)을 유지한다.
 *    단, 장타·홈런의 주루는 공이 멈춘 뒤 1초 안에 끝나도록 빠르게 돌린다(화면 대기 시간). 타구 종류(땅볼·뜬공·라인드라이브)와 방향은 엔진에 없어 ⚠ 연출용으로 정한다.
 */
(function (root, factory) {
  const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.KBOField = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const BASE = 27.432, S = BASE / Math.SQRT2, MOUND = 18.44, LINE = 98, CENT = 122, WALL = 3, G = 9.8, EX = 5.6;
  /* 카메라: 홈 뒤 30m·높이 60m에서 2루 너머(50m)를 내려다봄 */
  const CP = [0, -30, 60], TG = [0, 50, 0], FL = 150, CX = 120, CY = 95;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const FW = nrm(sub(TG, CP)), RT = nrm(cross(FW, [0, 0, 1])), UP = cross(RT, FW);
  const P = (x, y, z) => { const d = sub([x, y, z || 0], CP), zc = dot(d, FW); return [CX + FL * dot(d, RT) / zc, CY - FL * dot(d, UP) / zc, zc]; };
  const f1 = v => (Math.round(v * 10) / 10).toString();
  const xy = p => f1(p[0]) + ' ' + f1(p[1]);
  const path = (pts, close) => 'M' + pts.map(xy).join(' L') + (close ? ' Z' : '');
  const polar = (d, th) => [d * Math.sin(th), d * Math.cos(th)];
  const fenceD = th => LINE + (CENT - LINE) * Math.cos(2 * Math.max(-Math.PI / 4, Math.min(Math.PI / 4, th)));
  const Q = Math.PI / 4, range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const BP = [[0, 0], [S, S], [0, 2 * S], [-S, S]];   // 홈·1·2·3루(월드 m)
  const hpx = (x, y) => P(x, y, 0)[1] - P(x, y, 1.85)[1];   // 그 자리 사람 키(1.85m)의 화면 높이
  const figK = (x, y) => hpx(x, y) * EX / 20;   // 기호(키 20단위) 배율
  /* 수비 기본 위치(⚠ 일반적인 정상 수비 위치 근사) */
  const HOMEPOS = { P: [0, 17.6], C: [0, -1.6], '1B': [18, 25], '2B': [9.5, 39], SS: [-10, 39], '3B': [-17.5, 25], LF: polar(88, -0.52), CF: polar(96, 0), RF: polar(88, 0.52) };
  const fpos = (k, bs) => k === '1B' && bs && bs[0] && !bs[1] ? [S + 0.8, S + 0.4] : HOMEPOS[k];   // 1루 주자만 있으면 1루수는 베이스에 붙어 견제 대비

  /* ---------------- 정적 경기장 ---------------- */
  function defs() {
    return `<defs><linearGradient id="kfSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="skyA"/><stop offset="1" class="skyB"/></linearGradient>
      <pattern id="kfMow" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="14" class="mowA"/><rect x="7" width="7" height="14" class="mowB"/></pattern>
      <g id="kf-p"><ellipse cx="0" cy="0" rx="5" ry="1.5" class="ksh" fill="rgba(0,0,0,.28)"/><path class="kleg" stroke="#f4f2ec" stroke-width="2.4" stroke-linecap="round" fill="none" d="M-1.9 0 L-1.3 -8.6 M1.9 0 L1.3 -8.6"/><path class="kbody" fill="currentColor" stroke="#fff" stroke-width=".7" d="M-3.3 -8.2 Q-3.9 -14.6 -2.3 -15.4 L2.3 -15.4 Q3.9 -14.6 3.3 -8.2 Z"/><path class="karm" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M-3 -14.2 L-4.6 -9.6 M3 -14.2 L4.6 -9.6"/><circle class="khead" fill="#e7bf96" cx="0" cy="-17.8" r="2.5"/><path class="kcap" fill="currentColor" d="M-2.7 -18.3 Q0 -21.8 2.7 -18.3 Z"/></g>
      <g id="kf-b"><ellipse cx="0" cy="0" rx="5" ry="1.5" class="ksh" fill="rgba(0,0,0,.28)"/><path class="kleg" stroke="#f4f2ec" stroke-width="2.4" stroke-linecap="round" fill="none" d="M-2.6 0 L-1.4 -8.4 M2.6 0 L1.4 -8.4"/><path class="kbody" fill="currentColor" stroke="#fff" stroke-width=".7" d="M-3.2 -8 Q-3.8 -14.4 -2.2 -15.2 L2.2 -15.2 Q3.8 -14.4 3.2 -8 Z"/><path class="karm" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M-2.8 -14 L0.8 -12.4 M2.8 -14 L1.4 -12.4"/><circle class="khead" fill="#e7bf96" cx="0" cy="-17.6" r="2.6"/><path class="khelm" fill="currentColor" stroke="#fff" stroke-width=".4" d="M-2.8 -17.6 Q-2.8 -21 0 -21 Q2.8 -21 3 -17.8 L4.2 -17.4 Z"/></g>
      <g id="kf-c"><ellipse cx="0" cy="0" rx="5.4" ry="1.6" class="ksh" fill="rgba(0,0,0,.28)"/><path class="kleg" stroke="#f4f2ec" stroke-width="2.4" stroke-linecap="round" fill="none" d="M-3 0 L-3.6 -4 L-1.2 -6 M3 0 L3.6 -4 L1.2 -6"/><path class="kbody" fill="currentColor" stroke="#fff" stroke-width=".7" d="M-3.4 -5 Q-3.8 -10.6 -2.2 -11.2 L2.2 -11.2 Q3.8 -10.6 3.4 -5 Z"/><circle class="khead" fill="#e7bf96" cx="0" cy="-13.4" r="2.5"/><path class="kmask" fill="#333" d="M-2.2 -14.8 h4.4 v3 h-4.4 z"/><circle class="kmitt" fill="#8a5a2b" cx="2.6" cy="-8.6" r="2.1"/></g>
      <g id="kf-u"><ellipse cx="0" cy="0" rx="5" ry="1.5" class="ksh" fill="rgba(0,0,0,.28)"/><path class="kleg" stroke="#f4f2ec" stroke-width="2.4" stroke-linecap="round" fill="none" d="M-2.4 0 L-2 -6.4 M2.4 0 L2 -6.4"/><path class="kump" fill="#23272e" stroke="#9aa0a8" stroke-width=".5" d="M-3.4 -6 Q-3.8 -12.4 -2.2 -13 L2.2 -13 Q3.8 -12.4 3.4 -6 Z"/><circle class="khead" fill="#e7bf96" cx="0" cy="-15.2" r="2.4"/><path class="kucap" fill="#111" d="M-2.6 -15.8 Q0 -18.8 2.6 -15.8 Z"/></g></defs>`;
  }
  function scene(day) {
    const fen = range(-Q, Q, 36).map(th => polar(fenceD(th), th)), fen3 = fen.map(([x, y]) => P(x, y, 0)), top = fen.map(([x, y]) => P(x, y, WALL));
    const trk = range(-Q, Q, 30).map(th => polar(fenceD(th) - 4.6, th)).map(([x, y]) => P(x, y));
    const st0 = range(-Q - 0.16, Q + 0.16, 40).map(th => { const d = fenceD(th) + 2, z = WALL + 0.5; return P(d * Math.sin(th), d * Math.cos(th), z); }), st1 = range(Q + 0.16, -Q - 0.16, 40).map(th => { const d = fenceD(th) + 34; return P(d * Math.sin(th), d * Math.cos(th), 26); });
    const crowd = []; for (let row = 0; row < 5; row++) for (let k = 0; k <= 30; k++) { const th = -Q - 0.1 + (2 * Q + 0.2) * k / 30 + (row % 2) * 0.012, d = fenceD(th) + 6 + row * 6, p = P(d * Math.sin(th), d * Math.cos(th), WALL + 3 + row * 4.4); crowd.push(`<circle class="fan f${(k * 7 + row * 3) % 4}" cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(Math.max(1, 210 / p[2]))}" style="animation-delay:${((k + row) * 0.03).toFixed(2)}s"/>`); }
    const H = P(0, 0), lp = P(...polar(LINE, -Q)), rp = P(...polar(LINE, Q));
    /* 내야 흙 경계: 투수판 앞 중심 반지름 95피트 원이 파울선과 만나는 곳까지(규칙 2.01 도해) */
    const ar = 95 * 0.3048, acy = MOUND - 0.3; let amax = Q; for (let a = Q; a < Math.PI; a += 0.002) { if (ar * Math.sin(a) > acy + ar * Math.cos(a)) { amax = a; break; } }
    const arc = range(-amax, amax, 40).map(a => [ar * Math.sin(a), acy + ar * Math.cos(a)]);
    const dirt = [[0, -4]].concat(arc).map(([x, y]) => P(x, y));
    const ig = [[0, 2.7], [S - 2.7, S], [0, 2 * S - 2.7], [-S + 2.7, S]].map(([x, y]) => P(x, y));   /* 내야 잔디(베이스 길 안쪽) */
    const circ = (x, y, r, n) => range(0, 2 * Math.PI, n || 20).map(a => P(x + r * Math.cos(a), y + r * Math.sin(a)));
    const mound = circ(0, MOUND, 2.74), homeC = circ(0, 0, 3.96, 24), cut = [1, 2, 3].map(i => path(circ(BP[i][0], BP[i][1], 2.7, 16), true)).join(' ');
    const box = sgn => path([[sgn * 0.45, -0.9], [sgn * 1.67, -0.9], [sgn * 1.67, 0.93], [sgn * 0.45, 0.93]].map(([x, y]) => P(x, y)), true);
    const plate = path([[-0.216, 0.43], [0.216, 0.43], [0.216, 0.216], [0, 0], [-0.216, 0.216]].map(([x, y]) => P(x, y)), true);
    const bag = i => { const [x, y] = BP[i], s = 0.19; return path([[x, y - s * 1.4], [x + s * 1.4, y], [x, y + s * 1.4], [x - s * 1.4, y]].map(([a, b]) => P(a, b)), true); };
    const rubber = path([[-0.3, MOUND - 0.08], [0.3, MOUND - 0.08], [0.3, MOUND + 0.08], [-0.3, MOUND + 0.08]].map(([x, y]) => P(x, y)), true);
    return `${defs()}<rect class="sky ${day ? 'day' : 'night'}" x="0" y="-14" width="240" height="206"/>${day ? '' : `<g class="towers">${[[-70, 115], [70, 115], [-115, 40], [115, 40]].map(([x, y]) => { const a = P(x, y, 0), b = P(x, y, 42); return `<line class="pole" x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}"/><rect class="tower" x="${f1(b[0] - 4)}" y="${f1(b[1] - 3)}" width="8" height="4" rx="1"/>`; }).join('')}</g>`}
      <path class="standsbg" d="${path(st0.concat(st1), true)}"/><g class="stands">${crowd.join('')}</g>
      <path class="ofgrass" d="${path([H].concat(fen3), true)}"/><path class="mow" d="${path([H].concat(fen3), true)}"/>
      <path class="track" d="${path([H, ...trk], true)}"/><path class="ofgrass2" d="${path([H, ...range(-Q, Q, 30).map(th => P(...polar(fenceD(th) - 4.8, th)))], true)}"/><path class="mow" d="${path([H, ...range(-Q, Q, 30).map(th => P(...polar(fenceD(th) - 4.8, th)))], true)}"/>
      <path class="wall" d="${path(fen3.concat(top.slice().reverse()), true)}"/><path class="walltop" d="${path(top)}"/>
      <path class="infield" d="${path(dirt, true)}"/><path class="infield" d="${path(homeC, true)}"/><path class="igrass" d="${path(ig, true)}"/><path class="infield" d="${cut}"/><path class="infield mnd" d="${path(mound, true)}"/>
      <path class="chalk" d="M${xy(H)} L${xy(lp)} M${xy(H)} L${xy(rp)} ${box(-1)} ${box(1)}"/>
      <line class="fpole" x1="${f1(lp[0])}" y1="${f1(lp[1])}" x2="${f1(P(...polar(LINE, -Q), 16)[0])}" y2="${f1(P(...polar(LINE, -Q), 16)[1])}"/><line class="fpole" x1="${f1(rp[0])}" y1="${f1(rp[1])}" x2="${f1(P(...polar(LINE, Q), 16)[0])}" y2="${f1(P(...polar(LINE, Q), 16)[1])}"/>
      <path class="rubber" d="${rubber}"/><path class="plate" d="${plate}"/>`;
  }
  const bagHtml = (i, on) => { const [x, y] = BP[i], s = 0.6; return `<path class="base ${on ? 'on' : ''}" d="${path([[x, y - s], [x + s, y], [x, y + s], [x - s, y]].map(([a, b]) => P(a, b)), true)}"/>`; };
  const fig = (kind, x, y, col, cls, flip) => { const p = P(x, y), k = figK(x, y); return `<g class="kf ${cls || ''}" transform="translate(${xy(p)}) scale(${(flip ? -k : k).toFixed(3)} ${k.toFixed(3)})" style="color:${col}"><use href="#kf-${kind}"/></g>`; };

  /* ---------------- 연출 시간표 ---------------- */
  function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u];
  /* 공 궤적 조각들: 각 조각 = { t0, t1, at(t) → [x,y,z] } */
  function flyTo(from, to, H, t0) {   // 감속(항력 근사) + 중력: 정점 높이 H
    const z0 = from[2], z1 = to[2] || 0, vz = Math.sqrt(2 * G * Math.max(0.5, H - z0)), T = (vz + Math.sqrt(Math.max(0, vz * vz - 2 * G * (z1 - z0)))) / G, k = 0.35, den = 1 - Math.exp(-k * T);
    return { t0, t1: t0 + T, at: t => { const s = t - t0, u = (1 - Math.exp(-k * s)) / den; return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, Math.max(0, z0 + vz * s - G * s * s / 2)]; } };
  }
  function rollTo(from, to, v0, t0, hops) {   // 땅볼: 마찰 감속 + 튐(점점 낮게). v0 없으면 목표에 닿는 속도
    const D = dist(from, to), k = 0.9; if (!v0) v0 = k * D / 0.8; const smax = v0 / k, T = D >= smax * 0.98 ? 6 : -Math.log(1 - D / smax) / k, dir = [(to[0] - from[0]) / D, (to[1] - from[1]) / D];
    return { t0, t1: t0 + T, at: t => { const s = Math.min(T, t - t0), d = smax * (1 - Math.exp(-k * s)), ph = hops ? Math.abs(Math.sin(Math.PI * s / 0.34)) * Math.max(0, 1.1 - s * 0.9) : 0; return [from[0] + dir[0] * d, from[1] + dir[1] * d, Math.max(0, (s < 0.12 ? (from[2] || 0) * (1 - s / 0.12) : 0) + ph)]; } };
  }
  function throwTo(from, to, t0, v) { const D = dist(from, to), T = Math.max(0.25, D / (v || 32)); return { t0, t1: t0 + T, at: t => { const u = Math.min(1, (t - t0) / T); return [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, 1.8 + (1.4 - 1.8) * u + Math.sin(Math.PI * u) * Math.min(4, D / 22)]; } }; }
  function runPath(pts, t0, v) { const seg = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); seg.push([L, d, pts[i - 1], pts[i]]); L += d; } const T = L / v; return { t0, t1: t0 + T, L, at: t => { const s = Math.max(0, Math.min(L, (t - t0) * v)); const g = seg.find(x => s <= x[0] + x[1] + 1e-9) || seg[seg.length - 1]; return lerp(g[2], g[3], g[1] ? (s - g[0]) / g[1] : 1); } }; }

  /* 한 타석 연출. a: { e, runs, dout, seed, movers:[[id, from(0~3), to(-1 아웃·1~3·4 득점)]], bt: 타자 id, bDest: 타자 도착(-1 아웃·1~4), bs0, bats('L'/'R'), fc, bc, fast, fld: {pos: name} }
   * 반환: { svg, end(초, 화면), tBall(공이 멈춘 시각, 화면), moved:Set(움직인 수비 위치) } */
  function play(a) {
    const R = rnd(a.seed || 1), ts = a.fast ? 0.3 : 0.5, e = a.e, lefty = a.bats === 'L';
    const tRel = 0.55, tC = tRel + 0.43, contact = [lefty ? 0.25 : -0.25, 0.5, 1.0];
    const ball = [], fld = {}, run = [], events = [];   // fld[pos] = [{t, p}] 이동 키프레임, run = 주자 경로
    for (const k of Object.keys(HOMEPOS)) fld[k] = [[0, fpos(k, a.bs0).slice()]];
    const move = (k, t, p) => { const tr = fld[k], last = tr[tr.length - 1]; if (t > last[0] + 1e-3) tr.push([t, p.slice(0, 2)]); else tr[tr.length - 1] = [last[0], p.slice(0, 2)]; };
    const chase = (k, t0, p, sp) => { const tr = fld[k], cur = tr[tr.length - 1][1], T = dist(cur, p) / (sp || 7.5); move(k, Math.max(t0, tr[tr.length - 1][0]), cur); move(k, Math.max(t0, tr[tr.length - 1][0]) + T, p); return Math.max(t0, tr[tr.length - 1][0]); };
    const reach = (k, p, tArr, sp) => { const cur = fld[k][fld[k].length - 1][1], T = dist(cur, p) / (sp || 7.5); move(k, Math.max(tC + 0.15, tArr - T), cur); move(k, Math.max(tC + 0.15 + T, tArr), p); return Math.max(tC + 0.15 + T, tArr); };
    /* 투구 */
    const rel = [lefty ? 0.6 : -0.6, MOUND - 1.2, 1.9], swing = !['BB', 'IBB', 'HBP'].includes(e) && !(e === 'K' && (a.seed % 3) === 0);
    const miss = e === 'BB' || e === 'IBB' ? [lefty ? -0.75 : 0.75, 0, 1.4] : e === 'HBP' ? [lefty ? 0.5 : -0.5, 0.2, 1.1] : [0, -0.9, 0.7];
    ball.push({ t0: tRel, t1: tC, at: t => lerp(rel, miss, (t - tRel) / (tC - tRel)) });
    const bunt = /번트/.test(e), batSide = lefty ? 1 : -1;
    let tBall = tC, outAt1 = null, catchT = null, slowGB = false;
    const pickIF = (w) => { let x = R(), acc = 0; for (const [k, p] of w) { acc += p; if (x <= acc) return k; } return w[0][0]; };
    const groundTo = (k, extra) => { const fp = fld[k][0][1], sc = slowGB ? 0.72 : 1, I = [fp[0] * 0.95 * sc + (R() - 0.5) * 4, fp[1] * sc - 1.5 - R() * 2.5], seg = rollTo(contact, [I[0], I[1], 0], bunt ? 12 : slowGB ? 19 + R() * 4 : 42 + R() * 6, tC, true); seg.by = k; ball.push(seg); reach(k, I, seg.t1, 6.5); return { I, t: seg.t1 }; };
    const throwSeq = (fromK, fromP, tStart, toK, toP) => { if (toK) reach(toK, toP, tStart + 0.4, 7); const th = throwTo(fromP, toP, tStart + 0.3, fromK === 'LF' || fromK === 'CF' || fromK === 'RF' ? 36 : 32); th.by = fromK; th.to = toK; ball.push(th); return th.t1; };
    const B1 = [S - 0.3, S + 0.3], B2 = [0.3, 2 * S - 0.4], B3 = [-S + 0.3, S + 0.3], HP = [0, -0.4];
    const OF = ['LF', 'CF', 'RF'];
    const ofFor = th => th < -0.26 ? 'LF' : th > 0.26 ? 'RF' : 'CF';
    if (e === 'K') { tBall = tC + 0.3; }
    else if (['BB', 'IBB', 'HBP'].includes(e)) { tBall = tC + 0.2; }
    else if (e === 'HR') {
      const th = (R() - 0.5) * 1.3, d = fenceD(th) + 8 + R() * 16, land = [...polar(d, th), 10 + R() * 6], fly = flyTo(contact, land, 32 + R() * 10, tC); ball.push(fly); tBall = fly.t1;
      const k = ofFor(th), w = polar(fenceD(th) - 1.5, th); chase(k, tC + 0.3, w, 7.5); events.push(['hr', fly.t1]);
    } else if (e === 'OUT' || e === 'ROE' || bunt) {
      const sf = a.movers.some(m => m[1] === 3 && m[2] === 4), gdp = (a.dout || 0) >= 2;
      /* 병살 상황(1루 주자·2아웃 미만)인데 엔진이 병살을 주지 않은 아웃: 주자가 1루에 그대로면 땅볼일 수 없다(내야 땅볼이면 최소 선행주자 포스아웃 시도) → 뜬공·직선타로 그린다. 주자가 2루로 갔으면 느린 땅볼(진루타)로 그릴 수 있다 */
      const dpSit = e === 'OUT' && !gdp && a.bs0 && a.bs0[0] && (a.o0 === undefined || a.o0 < 2), r1 = a.movers.find(m => m[1] === 1), r1Held = dpSit && (!r1 || r1[2] === 1);
      const kind = bunt ? 'bunt' : e === 'ROE' ? 'gb' : gdp ? 'gb' : sf ? 'fly' : r1Held ? (() => { const x = R(); return x < 0.63 ? 'fly' : x < 0.85 ? 'pop' : 'ld'; })() : (() => { const x = R(); return x < 0.46 ? 'gb' : x < 0.8 ? 'fly' : x < 0.92 ? 'pop' : 'ld'; })();
      slowGB = dpSit && !r1Held;   /* 느린 땅볼: 2루 승부가 안 돼 1루만 잡는다 */
      if (kind === 'gb' || kind === 'bunt') {
        const k = kind === 'bunt' ? pickIF([['P', 0.4], ['3B', 0.35], ['1B', 0.25]]) : gdp ? pickIF([['SS', 0.45], ['2B', 0.4], ['3B', 0.15]]) : slowGB ? pickIF([['3B', 0.3], ['P', 0.2], ['1B', 0.25], ['2B', 0.25]]) : pickIF([['SS', 0.3], ['2B', 0.26], ['3B', 0.2], ['1B', 0.14], ['P', 0.1]]);
        const kk = kind === 'bunt' && k === 'P' ? 'P' : k, fp = kind === 'bunt' ? (k === '3B' ? [-5, 8] : k === '1B' ? [5, 8] : [0, 9]) : null;
        let I, t; if (fp) { const seg = rollTo(contact, [fp[0], fp[1], 0], 12, tC, false); ball.push(seg); reach(kk, fp, seg.t1 + 0.2, 6.5); I = fp; t = seg.t1 + 0.2; } else ({ I, t } = groundTo(kk));
        if (e === 'ROE') { const away = [I[0] * 1.3, I[1] * 1.3, 0], seg = rollTo([I[0], I[1], 0.3], away, null, t, false); ball.push(seg); chase(kk, t + 0.2, away, 6.5); tBall = seg.t1 + 0.3; events.push(['err', t]); }
        else if (gdp) { const piv = kk === '2B' ? 'SS' : '2B', t2 = throwSeq(kk, I, t, piv, B2); const t3 = throwSeq(piv, B2, t2 + 0.15, '1B', B1); tBall = t3; outAt1 = t3; events.push(['out2', t2], ['out1', t3]); }
        else if (a.bDest === 1 || a.bDest === 2) { const t2 = throwSeq(kk, I, t, kk === '1B' ? null : '1B', B1); tBall = t2; }   /* 선택: 다른 주자 아웃·타자 세이프 */
        else { if (kk === '1B') { reach('1B', B1, t + 0.9, 6); tBall = t + 0.9; outAt1 = tBall; } else { const t2 = throwSeq(kk, I, t, '1B', B1); tBall = t2; outAt1 = t2; } events.push(['out1', outAt1]); }
      } else {
        const ofk = kind === 'fly' ? (sf ? ['LF', 'CF', 'RF'][Math.floor(R() * 3)] : ['LF', 'CF', 'RF'][Math.floor(R() * 3)]) : pickIF([['SS', 0.3], ['2B', 0.25], ['3B', 0.2], ['1B', 0.15], ['C', 0.1]]);
        const fp = fld[ofk][0][1], spot = kind === 'fly' ? [fp[0] + (R() - 0.5) * 18, fp[1] + (R() - 0.6) * 16, 1.6] : ofk === 'C' ? [(R() - 0.5) * 10, -4 - R() * 4, 1.6] : [fp[0] + (R() - 0.5) * 8, fp[1] - R() * 6, 1.6];
        const H = kind === 'fly' ? 24 + R() * 10 : kind === 'pop' ? 30 + R() * 8 : 2.4 + R(), fly = flyTo(contact, spot, H, tC); fly.by = ofk; ball.push(fly); reach(ofk, spot, fly.t1 - 0.1, 7.5); catchT = fly.t1; tBall = fly.t1; events.push(['catch', catchT]);
        if (sf) { const tt = throwSeq(ofk, spot, catchT + 0.1, 'C', HP); tBall = tt; }
      }
    } else {   /* 안타 */
      const gap = e === '1B' ? null : (R() < 0.5 ? -1 : 1);
      let land, th;
      if (e === '1B') {
        const kind = R(); th = [-0.62, -0.3, 0.02, 0.3, 0.6][Math.floor(R() * 5)] + (R() - 0.5) * 0.12;
        if (kind < 0.5) { land = [...polar(46 + R() * 10, th), 0]; const seg = rollTo(contact, land, null, tC, true); ball.push(seg); tBall = seg.t1; }
        else { land = [...polar(55 + R() * 14, th), 0]; const fly = flyTo(contact, land, kind < 0.8 ? 4 + R() * 3 : 11 + R() * 4, tC); ball.push(fly); const roll = rollTo(land, [...polar(dist([0, 0], land) + 9, th), 0], null, fly.t1, false); ball.push(roll); tBall = roll.t1; }
      } else {
        th = e === '3B' ? gap * (0.62 + R() * 0.12) : gap * (0.28 + R() * 0.32); const d = fenceD(th);
        land = [...polar(d - 10 - R() * 12, th), 0]; const fly = flyTo(contact, land, 9 + R() * 8, tC); ball.push(fly);
        const wall = [...polar(d - 0.8, th), 0], roll = rollTo(land, wall, null, fly.t1, true); ball.push(roll);
        const back = [...polar(d - (e === '3B' ? 14 : 7), th), 0], rb = rollTo([wall[0], wall[1], 0.4], back, null, roll.t1, false); ball.push(rb); tBall = rb.t1;
      }
      const k = ofFor(th), last = ball[ball.length - 1].at(tBall), got = reach(k, last, tBall + 0.2, 7.8);
      const relay = e === '1B' ? B2 : e === '2B' ? B2 : B3, tt = throwSeq(k, last, got, e === '3B' ? '3B' : '2B', relay); tBall = tt;
    }
    /* 주자: 엔진 기록대로 출발 베이스 → 도착 베이스. 타자는 타격 0.25초 뒤 출발. 장타는 공이 멈춘 뒤 1초 안에 끝나도록 빨리 */
    const movers = a.movers.slice(); if (a.bt && !['K'].includes(e)) movers.push([a.bt, 0, a.bDest, true]);
    for (const [id, s0, d, isB] of movers) {
      const tagUp = catchT && d === 4 && s0 === 3, start = isB ? tC + 0.25 : tagUp ? catchT + 0.05 : e === 'K' ? tRel : ['BB', 'IBB', 'HBP'].includes(e) ? tC + 0.2 : tC + 0.05;
      if (d < 0 || d === s0) {   /* 아웃(병살·포스) 또는 제자리 */
        if (d === s0) { run.push({ id, s0, d, isB, seg: { t0: 0, t1: 0, at: () => [BP[s0][0], BP[s0][1], 0] } }); continue; }
        const tgt = isB ? B1 : BP[Math.min(3, s0 + 1)], endT = isB ? (outAt1 || catchT || tBall) : (events.find(x => x[0] === 'out2') || [0, tBall])[1];
        const pts = [BP[s0], tgt], r0 = runPath(pts, start, 7.3), tStop = Math.min(r0.t1, endT); run.push({ id, s0, d, isB, seg: { t0: start, t1: tStop, at: r0.at }, out: true, outT: Math.max(tStop, endT) }); continue;
      }
      const pts = []; for (let k = s0; k <= d; k++) pts.push(BP[k % 4]);
      const L = (d - s0) * BASE, vMin = ['BB', 'IBB', 'HBP'].includes(e) ? 6.5 : 7.3, v = Math.max(vMin, L / Math.max(0.6, (tBall + 1.0) - start)), seg = runPath(pts, start, ['BB', 'IBB', 'HBP'].includes(e) ? vMin : v);
      run.push({ id, s0, d, isB, seg, scoreT: d === 4 ? seg.t1 : null });
    }
    const tEnd = Math.max(tBall + 0.4, ...run.map(r => (r.out ? r.outT + 0.4 : r.seg.t1 + 0.1)), ...Object.values(fld).map(tr => tr[tr.length - 1][0]));
    return { ts, tRel, tC, tBall, tEnd, ball, fld, run, events, swing, lefty, catchT, e };
  }
  /* SVG 애니메이션(SMIL): 모든 키프레임을 같은 전체 길이(dur)로 맞춰 시작 지연 없이 겹친다 */
  function animSvg(pl, a) {
    const ts = Math.min(pl.ts, (a.fast ? 2.0 : 3.6) / pl.tEnd), TOT = pl.tEnd,   /* 긴 장면(장타·볼넷 주루)은 같은 배율로 더 빨리 — 화면 최대 3.6초(빠른 진행 2초) */ D = (TOT * ts).toFixed(2), kt = ts2 => ts2.map(t => Math.max(0, Math.min(1, t / TOT)).toFixed(4));
    const keys = (times, vals, attr, extra) => { const t = times.slice(), v = vals.slice(); if (t[0] > 0) { t.unshift(0); v.unshift(v[0]); } if (t[t.length - 1] < TOT) { t.push(TOT); v.push(v[v.length - 1]); } for (let i = 1; i < t.length; i++) if (t[i] <= t[i - 1]) t[i] = t[i - 1] + 1e-4; return `<animate attributeName="${attr}" dur="${D}s" fill="freeze" values="${v.join(';')}" keyTimes="${kt(t).join(';')}"${extra || ''}/>`; };
    const keysT = (times, vals, type, extra) => { const t = times.slice(), v = vals.slice(); if (t[0] > 0) { t.unshift(0); v.unshift(v[0]); } if (t[t.length - 1] < TOT) { t.push(TOT); v.push(v[v.length - 1]); } for (let i = 1; i < t.length; i++) if (t[i] <= t[i - 1]) t[i] = t[i - 1] + 1e-4; return `<animateTransform attributeName="transform" type="${type}" dur="${D}s" fill="freeze" values="${v.join(';')}" keyTimes="${kt(t).join(';')}"${extra || ''}/>`; };
    const sample = (seg, n) => range(seg.t0, seg.t1, n).map(t => [t, seg.at(t)]);
    /* 공: 조각 이어 붙이기 */
    const bs = []; for (const s of pl.ball) bs.push(...sample(s, Math.max(4, Math.ceil((s.t1 - s.t0) * 14))));
    bs.sort((x, y) => x[0] - y[0]);
    const bp = bs.map(([t, w]) => [t, P(w[0], w[1], w[2]), P(w[0], w[1], 0)]);
    const t0 = bs[0][0], tz = bs[bs.length - 1][0], vis = `<animate attributeName="opacity" dur="${D}s" fill="freeze" calcMode="discrete" values="0;1;0" keyTimes="0;${kt([t0])[0]};${kt([Math.min(TOT, tz + 0.5)])[0]}"/>`;
    const T = bp.map(x => x[0]);
    let out = `<g class="kanim">`;
    out += `<ellipse class="kbsh" rx="1.6" ry="0.7" opacity="0">${keys(T, bp.map(x => f1(x[2][0])), 'cx')}${keys(T, bp.map(x => f1(x[2][1])), 'cy')}${vis}</ellipse>`;
    out += `<circle class="kball" r="1.4" opacity="0">${keys(T, bp.map(x => f1(x[1][0])), 'cx')}${keys(T, bp.map(x => f1(x[1][1])), 'cy')}${keys(T, bp.map((x, i) => f1(Math.max(0.9, Math.min(3.6, 170 / x[1][2] * (1 + bs[i][1][2] / 45))))), 'r')}${vis}</circle>`;
    /* 수비수 */
    let figs = '';
    for (const [k, tr] of Object.entries(pl.fld)) {
      if (a.noFld && a.noFld.has(k)) continue; const kind = k === 'C' ? 'c' : 'p', col = a.fc;
      const tms = [], vals = []; for (let i = 0; i < tr.length; i++) { if (i) { const [ta, pa] = tr[i - 1], [tb, pb] = tr[i]; for (const u of [0.33, 0.66]) { const w = lerp(pa, pb, u); tms.push(ta + (tb - ta) * u); vals.push(w); } } tms.push(tr[i][0]); vals.push(tr[i][1]); }
      const ord = tms.map((t, i) => [t, vals[i]]).sort((x, y) => x[0] - y[0]), p0 = P(ord[0][1][0], ord[0][1][1]), k0 = figK(ord[0][1][0], ord[0][1][1]);
      if (tr.length === 1) { figs += fig(kind, tr[0][1][0], tr[0][1][1], col, 'fld'); continue; }
      figs += `<g class="kf fld mv" style="color:${col}" transform="translate(${xy(p0)})">${keysT(ord.map(x => x[0]), ord.map(x => xy(P(x[1][0], x[1][1]))), 'translate')}<g transform="scale(${k0.toFixed(3)})">${keysT(ord.map(x => x[0]), ord.map(x => figK(x[1][0], x[1][1]).toFixed(3)), 'scale')}<use href="#kf-${kind}"/></g></g>`;
    }
    /* 주자(타자 포함) */
    for (const r of pl.run) {
      const sm = sample(r.seg, Math.max(6, Math.ceil((r.seg.t1 - r.seg.t0) * 10))), p0 = P(sm[0][1][0], sm[0][1][1]);
      const fade = r.out ? `<animate attributeName="opacity" dur="${D}s" fill="freeze" values="1;1;0" keyTimes="0;${kt([r.outT])[0]};${kt([Math.min(TOT, r.outT + 0.35)])[0]}"/>` : r.d === 4 ? `<animate attributeName="opacity" dur="${D}s" fill="freeze" values="1;1;0" keyTimes="0;${kt([r.seg.t1 + 0.2])[0]};${kt([Math.min(TOT, r.seg.t1 + 0.6)])[0]}"/>` : '';
      figs += `<g class="kf run${r.d === 4 ? ' scored' : ''}${r.out ? ' rout2' : ''}" style="color:${a.bc}" transform="translate(${xy(p0)})">${keysT(sm.map(x => x[0]), sm.map(x => xy(P(x[1][0], x[1][1]))), 'translate')}<g transform="scale(${figK(sm[0][1][0], sm[0][1][1]).toFixed(3)})">${keysT(sm.map(x => x[0]), sm.map(x => figK(x[1][0], x[1][1]).toFixed(3)), 'scale')}<use href="#kf-${r.isB ? 'b' : 'p'}"/></g>${fade}</g>`;
    }
    /* 타자(삼진·주자 없이 끝나는 경우 타석에 남음) + 스윙 */
    if (!pl.run.some(r => r.isB)) figs += batterFig(a, pl.swing ? ((pl.tC - 0.08) * ts) : null);
    else if (pl.swing) figs += `<g class="kswing" style="animation-delay:${((pl.tC - 0.08) * ts).toFixed(2)}s">${batLine(a)}</g>`;
    /* 투수 와인드업: 팔 들어 올림 */
    out += figs + `</g>`;
    return { svg: out, end: TOT * ts, tBall: pl.tBall * ts, tC: pl.tC * ts, catchT: pl.catchT ? pl.catchT * ts : null, dur: TOT * ts };
  }
  const batPos = lefty => [lefty ? 1.05 : -1.05, 0.1];
  const batLine = a => { const [x, y] = batPos(a.lefty), p = P(x, y, 1.3), q = P(x + (a.lefty ? 0.5 : -0.5), y - 0.3, 2.3); return `<line class="kbat" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}"/>`; };
  function batterFig(a, swingDelay) {
    const [x, y] = batPos(a.lefty); return `${fig('b', x, y, a.bc, 'bat', a.lefty)}<g class="${swingDelay !== null && swingDelay !== undefined ? 'kswing' : ''}"${swingDelay !== null && swingDelay !== undefined ? ` style="animation-delay:${swingDelay.toFixed(2)}s"` : ''}>${batLine(a)}</g>`;
  }
  /* 정적 장면(연출 없을 때): 수비 9명 · 타자 · 주자 · 심판 */
  function stillFigs(o) {
    let s = ''; for (const k of Object.keys(HOMEPOS)) { if (o.noFld && o.noFld.has(k)) continue; const [x, y] = fpos(k, o.bs); s += fig(k === 'C' ? 'c' : 'p', x, y, o.fc, 'fld'); }
    s += fig('u', 0, -3.2, '#2b2f36', 'ump');
    if (!o.noBat) s += batterFig({ lefty: o.lefty, bc: o.bc }, null);
    o.bs.forEach((r, i) => { if (r) { const [x, y] = BP[i + 1], off = i === 0 ? [-1.6, 0.6] : i === 1 ? [-1.4, -1.2] : [1.6, 0.6]; s += `<g class="${o.late ? 'late' : ''}">${fig('p', x + off[0], y + off[1], o.bc, 'runner')}</g>`; } });
    return s;
  }
  const pt = (x, y, z) => P(x, y, z);
  return { P: pt, BP, BASE, S, MOUND, LINE, CENT, fenceD, scene, bagHtml, fig, stillFigs, play, animSvg, HOMEPOS, fpos, figK };
});
