/* KBO 감독 모드: TV 중계식 경기 화면(캔버스)
 * - 투구: 중견수 쪽 높은 카메라(망원)로 투수 등 뒤에서 타자·포수·심판을 본다. 투수는 와인드업(다리 들기 → 내딛기 → 팔 스윙 → 팔로스루), 타자는 다리 들기·스윙.
 * - 타구가 뜨면 홈 뒤 높은 카메라로 바꿔 공을 따라가고, 끝나면 기본 경기장 시점으로 돌아온다(정지 화면·누르기 영역과 같은 시점).
 * - 선수는 관절 인형(골반·무릎·발·어깨·팔꿈치·손·머리)을 3D로 놓고 원근 투영해 그린다. 달리기는 이동 거리에 맞춘 보폭, 송구·포구 자세, 글러브는 공을 향한다.
 * 표시 전용: 타석 결과·주자 이동·수비 이동 시간표는 KBOField.play(엔진 기록 기반) 그대로이며 경기 결과에 영향이 없다.
 * ⚠ 동작 자세·카메라 위치·화면 시간 배율·관중·광고판(문구 없음)은 연출용 근사다. */
(function (root, factory) {
  const m = factory(); if (typeof module === 'object' && module.exports) module.exports = m; else root.KBOCast = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const BACKH = 1.3, BASE = 27.432, S = BASE / Math.SQRT2, MOUND = 18.44, LINE = 98, CENT = 122, WALL = 3, Q = Math.PI / 4, NEAR = 0.4;
  const fenceD = th => LINE + (CENT - LINE) * Math.cos(2 * Math.max(-Q, Math.min(Q, th)));
  const polar = (d, th) => [d * Math.sin(th), d * Math.cos(th)];
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
  const BP = [[0, 0], [S, S], [0, 2 * S], [-S, S]];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const L3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u];
  const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shade(hex, k) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#555'; const n = parseInt(m[1], 16);
    const f = v => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  /* ---------------- 카메라 ---------------- */
  function cam(pos, tgt, fl, cx, cy) {
    const fw = nrm([tgt[0] - pos[0], tgt[1] - pos[1], (tgt[2] || 0) - pos[2]]), rt = nrm(cross(fw, [0, 0, 1])), up = cross(rt, fw);
    const c = p => { const x = p[0] - pos[0], y = p[1] - pos[1], z = (p[2] || 0) - pos[2]; return [x * rt[0] + y * rt[1] + z * rt[2], x * up[0] + y * up[1] + z * up[2], x * fw[0] + y * fw[1] + z * fw[2]]; };
    const s = q => [cx + fl * q[0] / q[2], cy - fl * q[1] / q[2], q[2]];
    return { pos, tgt, fl, cx, cy, c, s, P: p => s(c(p)) };
  }
  const VIEW = { field: { x: 0, y: -14, w: 240, h: 206, cx: 120, cy: 95 }, pitch: { x: 0, y: 0, w: 160, h: 150, cx: 80, cy: 72 }, pw: { x: -8, y: -3.5, w: 176, h: 151, cx: 80, cy: 72 } }, PRE_LEAD = .24, PRE_TAIL = .32;   /* pw: 경기장 캔버스 비율의 투구 시점 */
  const CAN = { pos: [0, -30, 60], tgt: [0, 50, 0], fl: 150 };   /* KBOField 정지 화면과 같은 시점 */
  const CFC = { pos: [-4, 125, 12], tgt: [0, 0, 0.6], fl: 3000 };   /* 중견수 쪽 망원 카메라(투수 왼쪽 어깨 너머로 홈을 봄) */
  function clipPoly(qs) {
    const out = []; for (let i = 0; i < qs.length; i++) { const a = qs[i], b = qs[(i + 1) % qs.length], ia = a[2] >= NEAR, ib = b[2] >= NEAR; if (ia) out.push(a); if (ia !== ib) { const u = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, NEAR]); } }
    return out;
  }
  function polyPath(ctx, cm, pts) { const q = clipPoly(pts.map(cm.c)); if (q.length < 3) return false; ctx.beginPath(); for (let i = 0; i < q.length; i++) { const s = cm.s(q[i]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); } ctx.closePath(); return true; }
  function fillPoly(ctx, cm, pts, col) { if (polyPath(ctx, cm, pts)) { ctx.fillStyle = col; ctx.fill(); } }
  const strip = (a, b, w) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w / 2, ny = dx / l * w / 2; return [[a[0] + nx, a[1] + ny, a[2] || 0], [b[0] + nx, b[1] + ny, b[2] || 0], [b[0] - nx, b[1] - ny, b[2] || 0], [a[0] - nx, a[1] - ny, a[2] || 0]]; };
  const circ = (x, y, r, n, z) => range(0, 2 * Math.PI, n || 24).slice(0, -1).map(a => [x + r * Math.cos(a), y + r * Math.sin(a), z || 0]);

  /* ---------------- 경기장 형상(월드 m: x 1루 쪽 +, y 중견수 쪽 +, z 위) ---------------- */
  let GEO = null;
  function geo() {
    if (GEO) return GEO; const R = rnd(11);
    const ringD = th => { const a = Math.abs(th); if (a <= Q) return fenceD(th); let d = Math.min(LINE, 15 / Math.sin(a - Q)); if (a > Math.PI / 2) d = Math.min(d, 19 / -Math.cos(a)); return d; };
    const ring = range(-Math.PI, Math.PI, 160).map(th => { const d = ringD(th); return [d * Math.sin(th), d * Math.cos(th), th]; });
    const stands = [], crowd = [], walls = [];
    const pal = ['#b8483d', '#e8e6e0', '#35589a', '#d9b24e', '#26262b', '#c9743d', '#7e93b0', '#b9b3a6', '#7d3340', '#3f6e47', '#d8d2c8', '#4a4a52'];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], ua = [Math.sin(a[2]), Math.cos(a[2])], ub = [Math.sin(b[2]), Math.cos(b[2])];
      const back = Math.abs(a[2]) > 2.45 && Math.abs(b[2]) > 2.45, wh = back ? BACKH : WALL;   /* 홈 뒤는 낮은 패드 담장(그 위는 그물·관중석) */
      const ai = [a[0] + ua[0] * 0.6, a[1] + ua[1] * 0.6, wh + 0.4], bi = [b[0] + ub[0] * 0.6, b[1] + ub[1] * 0.6, wh + 0.4], ao = [a[0] + ua[0] * 38, a[1] + ua[1] * 38, 27], bo = [b[0] + ub[0] * 38, b[1] + ub[1] * 38, 27];
      stands.push({ q: [ai, bi, bo, ao], c: L3(ai, bo, 0.5) });
      walls.push({ q: [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], wh], [a[0], a[1], wh]], c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, wh / 2], of: Math.abs(a[2]) <= Q + 0.01 && Math.abs(b[2]) <= Q + 0.01, back, a, b });
      for (let r = 0; r < 7; r++) for (let k = 0; k < 2; k++) { const u = (k + R()) / 2, v = (r + 0.3 + R() * 0.4) / 7, p = L3(L3(ai, bi, u), L3(ao, bo, u), v); crowd.push([p[0], p[1], p[2] + 0.4, pal[Math.floor(R() * pal.length)]]); }
    }
    /* 홈 뒤 관중(중견수 카메라에 크게 잡히는 곳): 한 사람씩 */
    const dense = []; for (let j = 0; j < 30; j++) for (let x = -15; x <= 15; x += 0.56) { const y = -19.7 - j * 0.92 - (R() < 0.5 ? 0 : 0.05), z = BACKH + 0.4 + (-y - 19.6) * 0.68; if (R() < 0.1) continue; dense.push([x + (R() - 0.5) * 0.12, y, z, pal[Math.floor(R() * pal.length)], R() < 0.35 ? '#2a2018' : R() < 0.5 ? '#4b3826' : '#151515']); }
    const fen = range(-Q, Q, 48).map(th => [...polar(fenceD(th), th), 0]);
    const fair = [[0, 0, 0]].concat(fen), trackIn = range(Q, -Q, 48).map(th => [...polar(fenceD(th) - 4.6, th), 0]);
    const ar = 95 * 0.3048, acy = MOUND - 0.3; let amax = Q; for (let a = Q; a < Math.PI; a += 0.002) { if (ar * Math.sin(a) > acy + ar * Math.cos(a)) { amax = a; break; } }
    const dirt = [[0, -4, 0]].concat(range(-amax, amax, 40).map(a => [ar * Math.sin(a), acy + ar * Math.cos(a), 0]));
    const ig = [[0, 2.7, 0], [S - 2.7, S, 0], [0, 2 * S - 2.7, 0], [-S + 2.7, S, 0]];
    GEO = { ring, stands, crowd, dense, walls, fen, fair, track: fen.concat(trackIn), dirt, ig, homeC: circ(0, 0, 3.96, 32), mound: circ(0, MOUND, 2.74, 28), cuts: [1, 2, 3].map(i => circ(BP[i][0], BP[i][1], 2.7, 20)) };
    return GEO;
  }
  const COL = day => day ? { sky0: '#6fb3e8', sky1: '#d6ecfa', stand: '#5b6472', stand2: '#4a525f', grass: '#3f8f49', grass2: '#4a9b54', fgrass: '#3a8544', track: '#b4835a', dirt: '#c08d60', dirt2: '#c99a6d', wall: '#1e5137', pad: '#f2c14e', line: '#ffffff' }
    : { sky0: '#070d1a', sky1: '#16243b', stand: '#2b323d', stand2: '#232932', grass: '#358a42', grass2: '#41994d', fgrass: '#2f7d3b', track: '#a87b52', dirt: '#b8865a', dirt2: '#c29266', wall: '#17432c', pad: '#f2c14e', line: '#ffffff' };

  /* 배경(경기장·관중) — 고정 카메라는 한 번 그려 재사용 */
  function drawBg(ctx, cm, o) {
    const G = geo(), C = COL(o.day), v = o.v;
    const gr = ctx.createLinearGradient(0, v.y, 0, v.y + v.h); gr.addColorStop(0, C.sky0); gr.addColorStop(1, C.sky1); ctx.fillStyle = gr; ctx.fillRect(v.x, v.y, v.w, v.h);
    if (!o.day) for (const [x, y] of [[-80, 112], [80, 112], [-118, 30], [118, 30], [-62, -52], [62, -52]]) {
      const a = cm.P([x, y, 0]), b = cm.P([x, y, 46]); if (a[2] < NEAR || b[2] < NEAR) continue; const k = cm.fl / b[2];
      ctx.strokeStyle = '#6b717b'; ctx.lineWidth = Math.max(0.4, 0.8 * k); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      const gw = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], Math.max(3, 14 * k)); gw.addColorStop(0, 'rgba(255,250,215,.95)'); gw.addColorStop(0.25, 'rgba(255,245,190,.45)'); gw.addColorStop(1, 'rgba(255,240,180,0)'); ctx.fillStyle = gw; ctx.fillRect(b[0] - 16 * k - 4, b[1] - 16 * k - 4, 32 * k + 8, 32 * k + 8);
      ctx.fillStyle = '#fffbe0'; ctx.fillRect(b[0] - 3 * k, b[1] - 1.5 * k, 6 * k, 3 * k);
    }
    /* 관중석 */
    const st = G.stands.map(s => ({ s, d: cm.c(s.c)[2] })).filter(x => x.d > -60).sort((a, b) => b.d - a.d);
    for (const { s } of st) fillPoly(ctx, cm, s.q, C.stand);
    ctx.globalAlpha = 0.35; for (let r = 1; r < 6; r++) { ctx.strokeStyle = C.stand2; for (const { s } of st) { const u = r / 6, a = L3(s.q[0], s.q[3], u), b = L3(s.q[1], s.q[2], u), qa = cm.c(a), qb = cm.c(b); if (qa[2] < NEAR || qb[2] < NEAR) continue; const pa = cm.s(qa), pb = cm.s(qb); ctx.lineWidth = Math.max(0.2, 0.25 * cm.fl / qa[2]); ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); } } ctx.globalAlpha = 1;
    if (o.dense) {
      const ps = G.dense.map(p => [cm.c(p), p]).filter(x => x[0][2] > NEAR).sort((a, b) => b[0][2] - a[0][2]);
      for (const [q, p] of ps) { const s = cm.s(q), k = cm.fl / q[2]; if (s[0] < v.x - 10 || s[0] > v.x + v.w + 10 || s[1] < v.y - 10 || s[1] > v.y + v.h + 10) continue; ctx.fillStyle = p[3]; ctx.beginPath(); ctx.ellipse(s[0], s[1] - 0.1 * k, 0.22 * k, 0.26 * k, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#d9b08c'; ctx.beginPath(); ctx.arc(s[0], s[1] - 0.48 * k, 0.11 * k, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = p[4]; ctx.beginPath(); ctx.arc(s[0], s[1] - 0.53 * k, 0.11 * k, Math.PI, 0); ctx.fill(); }
    } else {
      for (const p of G.crowd) { const q = cm.c(p); if (q[2] < NEAR) continue; const s = cm.s(q), r = Math.max(0.3, 0.3 * cm.fl / q[2]); if (s[0] < v.x - 3 || s[0] > v.x + v.w + 3 || s[1] < v.y - 3 || s[1] > v.y + v.h + 3) continue; ctx.fillStyle = p[3]; ctx.fillRect(s[0] - r, s[1] - r, r * 2, r * 2); }
    }
    /* 담장·광고판·노란 패드 */
    const ws = G.walls.map(w => ({ w, d: cm.c(w.c)[2] })).sort((a, b) => b.d - a.d);
    for (const { w } of ws) {
      fillPoly(ctx, cm, w.q, C.wall);
      if (w.back) { const i = Math.round((w.a[0] + 40) / 3); fillPoly(ctx, cm, [[w.a[0], w.a[1] + 0.03, 0.2], [w.b[0], w.b[1] + 0.03, 0.2], [w.b[0], w.b[1] + 0.03, BACKH - 0.15], [w.a[0], w.a[1] + 0.03, BACKH - 0.15]], ['#1d3f8f', '#c7372f', '#0f6d5f', '#f2f2f2', '#e0a019'][((i % 5) + 5) % 5]); }
      if (w.of) { const a = cm.P(w.q[3]), b = cm.P(w.q[2]); if (a[2] > NEAR && b[2] > NEAR) { ctx.strokeStyle = C.pad; ctx.lineWidth = Math.max(0.3, 0.25 * cm.fl / a[2]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
    }
    /* 땅 */
    fillPoly(ctx, cm, G.ring.map(p => [p[0], p[1], 0]), C.fgrass);
    fillPoly(ctx, cm, G.fair, C.grass);
    ctx.save(); if (polyPath(ctx, cm, G.fair)) { ctx.clip(); for (let k = 0; k < 19; k++) fillPoly(ctx, cm, [[-140, k * 7, 0], [140, k * 7, 0], [140, k * 7 + 3.5, 0], [-140, k * 7 + 3.5, 0]], C.grass2); ctx.globalAlpha = 0.25; for (let k = -10; k < 10; k++) fillPoly(ctx, cm, [[k * 14, -5, 0], [k * 14 + 7, -5, 0], [k * 14 + 7, 130, 0], [k * 14, 130, 0]], C.fgrass); ctx.globalAlpha = 1; } ctx.restore();
    fillPoly(ctx, cm, G.track, C.track);
    fillPoly(ctx, cm, G.dirt, C.dirt); fillPoly(ctx, cm, G.homeC, C.dirt); fillPoly(ctx, cm, G.ig, C.grass2);
    for (const c of G.cuts) fillPoly(ctx, cm, c, C.dirt);
    fillPoly(ctx, cm, G.mound, C.dirt2);
    /* 선: 파울선·타석·포수석 */
    const lp = [...polar(LINE, -Q), 0], rp = [...polar(LINE, Q), 0];
    for (const [a, b] of [[[0, 0, 0], lp], [[0, 0, 0], rp]]) fillPoly(ctx, cm, strip(a, b, 0.1), C.line);
    for (const sg of [-1, 1]) { const x0 = sg * 0.45, x1 = sg * 1.67; for (const [a, b] of [[[x0, -0.9], [x1, -0.9]], [[x1, -0.9], [x1, 0.93]], [[x1, 0.93], [x0, 0.93]], [[x0, 0.93], [x0, -0.9]]]) fillPoly(ctx, cm, strip(a, b, 0.07), 'rgba(255,255,255,.85)'); }
    for (const [a, b] of [[[-0.55, -0.95], [-0.55, -3.0]], [[0.55, -0.95], [0.55, -3.0]]]) fillPoly(ctx, cm, strip(a, b, 0.06), 'rgba(255,255,255,.75)');
    for (const pp of [lp, rp]) { const a = cm.P(pp), b = cm.P([pp[0], pp[1], 18]); if (a[2] > NEAR && b[2] > NEAR) { ctx.strokeStyle = C.pad; ctx.lineWidth = Math.max(0.5, 0.3 * cm.fl / a[2]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
    /* 베이스·홈·투수판 */
    for (let i = 1; i < 4; i++) { const [x, y] = BP[i], s = 0.27; fillPoly(ctx, cm, [[x, y - s, 0.08], [x + s, y, 0.08], [x, y + s, 0.08], [x - s, y, 0.08]], '#ffffff'); }
    fillPoly(ctx, cm, [[-0.216, 0.43, 0.01], [0.216, 0.43, 0.01], [0.216, 0.216, 0.01], [0, 0, 0.01], [-0.216, 0.216, 0.01]], '#ffffff');
    fillPoly(ctx, cm, [[-0.3, MOUND - 0.08, 0.02], [0.3, MOUND - 0.08, 0.02], [0.3, MOUND + 0.08, 0.02], [-0.3, MOUND + 0.08, 0.02]], '#ffffff');
  }
  const BGC = new Map();
  function bgCached(ctx, cm, o, key, W, H, k) {
    const id = `${key}|${W}x${H}|${o.day ? 1 : 0}|${o.dense ? 1 : 0}|${o.vn}`; let c = BGC.get(id);
    if (!c) {
      c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
      const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, -o.v.x * k, -o.v.y * k); drawBg(x, cm, o); BGC.set(id, c); if (BGC.size > 6) BGC.delete(BGC.keys().next().value);
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); const z = ZM.z, cx = W / 2, cy = H / 2; if (z === 1 && !ZM.dx && !ZM.dy) ctx.drawImage(c, 0, 0); else ctx.drawImage(c, (0 - cx) * z + cx + ZM.dx * W, (0 - cy) * z + cy + ZM.dy * H, W * z, H * z); ctx.restore();
  }

  /* ---------------- 관절 인형 ----------------
   * 지역 좌표: x 오른쪽, y 바라보는 쪽, z 위(m). 오른손잡이 기준이며 왼손잡이는 x를 뒤집는다. 글러브는 늘 lH(뒤집으면 실제 오른손). */
  const ov = (b, o) => Object.assign({}, b, o);
  const STAND = { pel: [0, 0, .95], nck: [0, .02, 1.47], hed: [0, .04, 1.63], lS: [-.2, 0, 1.43], rS: [.2, 0, 1.43], lE: [-.25, .02, 1.16], rE: [.25, .02, 1.16], lH: [-.25, .1, .93], rH: [.25, .1, .93], lP: [-.1, 0, .93], rP: [.1, 0, .93], lK: [-.12, .05, .5], rK: [.12, .05, .5], lF: [-.14, 0, .05], rF: [.14, 0, .05] };
  const READY = { pel: [0, -.05, .78], nck: [0, .28, 1.28], hed: [0, .36, 1.42], lS: [-.21, .26, 1.24], rS: [.21, .26, 1.24], lE: [-.27, .42, .95], rE: [.27, .42, .95], lH: [-.2, .55, .66], rH: [.2, .55, .66], lP: [-.12, -.05, .78], rP: [.12, -.05, .78], lK: [-.24, .22, .45], rK: [.24, .22, .45], lF: [-.34, 0, .05], rF: [.34, 0, .05] };
  const EASY = ov(STAND, { pel: [0, 0, .9], lK: [-.16, .1, .48], rK: [.16, .1, .48], lF: [-.22, 0, .05], rF: [.22, 0, .05], nck: [0, .12, 1.42], hed: [0, .16, 1.58], lS: [-.2, .1, 1.38], rS: [.2, .1, 1.38], lE: [-.26, .2, 1.12], rE: [.26, .2, 1.12], lH: [-.2, .32, .92], rH: [.2, .32, .92], lP: [-.1, 0, .9], rP: [.1, 0, .9] });
  const PSET = ov(STAND, { lH: [-.04, .24, 1.2], rH: [.05, .22, 1.2], lE: [-.22, .12, 1.15], rE: [.22, .12, 1.15], lF: [-.18, .05, .05], rF: [.12, -.1, .05] });
  const PLIFT = ov(PSET, { pel: [0, -.03, .97], lP: [-.1, .0, .99], lK: [-.06, .34, 1.12], lF: [-.08, .2, .62], rK: [.12, .04, .5], nck: [.02, -.08, 1.48], hed: [.02, -.07, 1.64], lS: [-.2, -.04, 1.44], rS: [.2, -.04, 1.44], lE: [-.24, .1, 1.18], rE: [.24, .1, 1.18], lH: [-.03, .2, 1.3], rH: [.06, .18, 1.3] });
  const PSTRIDE = ov(STAND, { pel: [0, .35, .82], lP: [-.1, .35, .82], rP: [.1, .3, .82], lK: [-.14, .85, .52], lF: [-.16, 1.1, .05], rK: [.18, 0, .45], rF: [.14, -.25, .05], nck: [0, .32, 1.32], hed: [0, .36, 1.48], lS: [-.2, .4, 1.3], rS: [.2, .2, 1.32], lE: [-.38, .62, 1.3], lH: [-.3, .82, 1.3], rE: [.45, 0, 1.45], rH: [.45, -.22, 1.68] });
  const PREL = ov(PSTRIDE, { pel: [0, .62, .82], lP: [-.1, .62, .82], rP: [.1, .55, .84], nck: [0, .82, 1.3], hed: [0, .9, 1.44], lS: [-.18, .8, 1.28], rS: [.22, .62, 1.34], lE: [-.3, .85, 1.05], lH: [-.2, .7, .95], rE: [.32, .98, 1.48], rH: [.18, 1.22, 1.62], rK: [.16, .2, .42], rF: [.14, -.15, .12] });
  const PFOL = ov(PREL, { pel: [0, .75, .78], nck: [-.05, 1.05, 1.12], hed: [-.06, 1.15, 1.24], lS: [-.22, .95, 1.08], rS: [.15, .98, 1.15], rE: [-.05, 1.25, .9], rH: [-.28, 1.0, .62], lE: [-.35, .7, .95], lH: [-.25, .55, .85], rK: [.2, .5, .6], rF: [.25, .3, .45] });
  const PEND = ov(READY, { pel: [0, .7, .8], lP: [-.12, .7, .8], rP: [.12, .7, .8], nck: [0, .95, 1.3], hed: [0, 1.02, 1.44], lS: [-.21, .92, 1.26], rS: [.21, .92, 1.26], lE: [-.27, 1.05, .98], rE: [.27, 1.05, .98], lH: [-.2, 1.15, .7], rH: [.2, 1.15, .7], lK: [-.24, .9, .45], rK: [.24, .85, .45], lF: [-.34, .7, .05], rF: [.34, .65, .05] });
  const TCOCK = ov(READY, { pel: [0, 0, .88], nck: [0, .1, 1.42], hed: [0, .14, 1.58], lS: [-.2, .15, 1.4], rS: [.2, -.05, 1.42], lE: [-.3, .4, 1.35], lH: [-.25, .6, 1.3], rE: [.38, -.15, 1.4], rH: [.4, -.35, 1.62], lK: [-.2, .45, .5], lF: [-.22, .7, .05], rK: [.18, -.1, .48], rF: [.2, -.3, .05], lP: [-.1, 0, .88], rP: [.1, 0, .88] });
  const TREL = ov(TCOCK, { pel: [0, .3, .85], nck: [0, .55, 1.32], hed: [0, .62, 1.46], lS: [-.2, .5, 1.3], rS: [.2, .4, 1.36], rE: [.3, .7, 1.45], rH: [.15, .95, 1.5], lE: [-.32, .4, 1.0], lH: [-.22, .3, .9] });
  const TFOL = ov(TREL, { rH: [-.2, .7, .8], rE: [0, .75, 1.05], nck: [0, .65, 1.2], hed: [0, .72, 1.33] });
  const CROUCH = { pel: [0, -.1, .52], nck: [0, .12, 1.0], hed: [0, .18, 1.15], lS: [-.22, .1, .96], rS: [.22, .1, .96], lE: [-.3, .35, .82], rE: [.3, .2, .72], lH: [-.12, .58, .82], rH: [.25, .15, .55], lP: [-.15, -.1, .52], rP: [.15, -.1, .52], lK: [-.32, .38, .52], rK: [.32, .38, .52], lF: [-.33, 0, .05], rF: [.33, 0, .05] };
  const UMP = ov(CROUCH, { pel: [0, -.05, .72], nck: [0, .25, 1.2], hed: [0, .3, 1.35], lS: [-.21, .22, 1.16], rS: [.21, .22, 1.16], lE: [-.3, .35, .95], rE: [.3, .35, .95], lH: [-.2, .42, .78], rH: [.2, .42, .78], lP: [-.13, -.05, .72], rP: [.13, -.05, .72], lK: [-.3, .25, .45], rK: [.3, .25, .45] });
  const BST = { pel: [0, -.02, .84], nck: [.03, .14, 1.36], hed: [-.02, .18, 1.52], lS: [-.18, .14, 1.32], rS: [.2, .08, 1.34], lE: [-.02, .34, 1.12], rE: [.34, .18, 1.16], lH: [.12, .22, 1.36], rH: [.16, .2, 1.4], lP: [-.11, -.02, .84], rP: [.11, -.02, .84], lK: [-.36, .14, .47], rK: [.3, .14, .47], lF: [-.42, 0, .05], rF: [.36, 0, .05] };
  const UMPCALL = ov(UMP, { pel: [0, -.02, .9], nck: [-.04, .1, 1.42], hed: [-.06, .14, 1.58], lS: [-.22, .06, 1.38], rS: [.18, .1, 1.4], lE: [-.3, .2, 1.12], lH: [-.18, .32, 1.0], rE: [.42, .05, 1.5], rH: [.36, .12, 1.78], lP: [-.12, -.02, .9], rP: [.12, -.02, .9], lK: [-.2, .1, .48], rK: [.2, .1, .48] });   /* 루킹 삼진 콜: 일어서며 오른 주먹을 들어 올린다 */
  const UMPPUNCH = ov(UMPCALL, { rE: [.5, -.12, 1.42], rH: [.62, -.28, 1.38], nck: [.02, .06, 1.42], hed: [.04, .08, 1.58] });
  const SLIDE = { pel: [0, .1, .28], nck: [0, -.32, .62], hed: [0, -.4, .74], lS: [-.2, -.25, .6], rS: [.2, -.25, .6], lE: [-.32, -.3, .86], rE: [.32, -.3, .86], lH: [-.3, -.18, 1.1], rH: [.3, -.18, 1.1], lP: [-.1, .12, .28], rP: [.1, .12, .28], lK: [-.12, .55, .24], rK: [.14, .42, .38], lF: [-.12, .98, .1], rF: [.14, .7, .12] };   /* 발부터 미끄러지는 슬라이딩 */
  function mix(a, b, u) { const o = {}; for (const k in a) { const p = a[k], q = b[k] || p; o[k] = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]; } return o; }
  /* 키 자세 보간: 스플라인(Catmull-Rom/Hermite)으로 속도가 이어지게. 같은 자세가 이어지는 구간(멈춤)은 접선 0으로 흔들림 없이 멈춘다 */
  function hermite(keys, t, val) {
    const n = keys.length; if (t <= keys[0][0]) return { i: 0, u: 0 }; if (t >= keys[n - 1][0]) return { i: n - 2, u: 1 };
    let i = 1; while (i < n - 1 && t > keys[i][0]) i++; i--; const t0 = keys[i][0], t1 = keys[i + 1][0], dt = (t1 - t0) || 1, u = (t - t0) / dt;
    const same = (a, b) => a >= 0 && b < n && keys[a][1] === keys[b][1];
    const tan = k => (k <= 0 || k >= n - 1 || same(k - 1, k) || same(k, k + 1)) ? null : [k - 1, k + 1, (keys[k + 1][0] - keys[k - 1][0]) || 1];
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return { i, u, f: (P0, P1, M0, M1) => h00 * P0 + h10 * M0 * dt + h01 * P1 + h11 * M1 * dt, ta: tan(i), tb: tan(i + 1) };
  }
  function keyed(keys, t) {
    const H = hermite(keys, t); if (!H.f) return keys[H.u ? keys.length - 1 : 0][1];
    const A = keys[H.i][1], B = keys[H.i + 1][1], o = {};
    for (const k in A) { const p = A[k], q = B[k] || p, r = [0, 0, 0]; for (let c = 0; c < 3; c++) { const m0 = H.ta ? ((keys[H.ta[1]][1][k] || q)[c] - (keys[H.ta[0]][1][k] || p)[c]) / H.ta[2] : 0, m1 = H.tb ? ((keys[H.tb[1]][1][k] || q)[c] - (keys[H.tb[0]][1][k] || p)[c]) / H.tb[2] : 0; r[c] = H.f(p[c], q[c], m0 * .8, m1 * .8); } o[k] = r; }
    return o;
  }
  function runPose(ph, sp) {
    const lean = .1 + .1 * clamp(sp / 7, 0, 1), b = .035 * Math.abs(Math.sin(ph)), amp = .25 + .3 * clamp(sp / 7, 0, 1), o = { pel: [0, 0, .93 + b], nck: [0, lean, 1.46 + b], hed: [0, lean + .05, 1.62 + b], lS: [-.2, lean - .02, 1.42 + b], rS: [.2, lean - .02, 1.42 + b], lP: [-.1, 0, .93 + b], rP: [.1, 0, .93 + b] };
    for (const [sd, p] of [['l', ph], ['r', ph + Math.PI]]) { const x = sd === 'l' ? -1 : 1, fy = amp * 1.6 * Math.sin(p), c = Math.cos(p), lift = c > 0 ? .3 * c * (sp > 2 ? 1 : .5) : .02; o[sd + 'F'] = [x * .12, fy, .05 + lift]; o[sd + 'K'] = [x * .12, fy * .5 + .16 * Math.max(0, c) + .06, .5 + lift * .55 + b * .5]; }
    for (const [sd, p] of [['l', ph + Math.PI], ['r', ph]]) { const x = sd === 'l' ? -1 : 1, ay = amp * 1.3 * Math.sin(p); o[sd + 'E'] = [x * .24, ay * .45 + lean * .5 - .06, 1.2 + b]; o[sd + 'H'] = [x * .2, ay + lean + .14, 1.08 + b + .14 * Math.max(0, Math.sin(p))]; }
    return o;
  }

  /* ---------------- 각도 기반 자세(FK + IK) ----------------
   * 골반 위치·골반 회전(py)·몸통 회전(ty)·앞 기울기(tf)·옆 기울기(tl)로 몸통을 세우고, 발·손 목표점에서 2관절 IK로 무릎·팔꿈치를 정한다.
   * 지역 좌표(x 오른쪽, y 정면, z 위), 오른손잡이 기준. 회전 0 = 정면(+y), +각도 = 왼쪽(반시계)으로 돈다.
   * 근거(⚠ 연출 근사): 스윙은 골반이 먼저 돌고(최대 714°/s) 어깨가 뒤따르며(937°/s) 몸통-골반 분리 최대 약 33°, 앞발 착지 직후 골반 최대 회전(Welch 1995).
   *   투구는 와인드업(무릎 최고점) → 스트라이드(앞발 착지, 보폭 키의 약 83%) → 코킹(어깨 외회전 최대 약 160~180°, 팔꿈치 약 90°) → 릴리스(어깨 외전 약 90°, 앞무릎 약 35° 굽힘, 몸통 앞·글러브 쪽 기울기) → 감속·팔로스루(Fleisig 리뷰).
   *   이 인형은 다리가 길이 고정이라 보폭은 키의 약 72%로 줄였다. */
  const D2R = Math.PI / 180, LEG = [.445, .45], ARM = [.285, .27];
  const a3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], s3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], k3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dt3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const n3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /* 2관절 IK: 뿌리 A → 목표 T, 길이 l1·l2, 굽는 방향 pole. 닿지 않으면 쭉 편다 */
  function ik2(A, T, l1, l2, pole) {
    const d = s3(T, A), D = Math.hypot(d[0], d[1], d[2]) || 1e-6, dir = k3(d, 1 / D), Dc = Math.max(Math.abs(l1 - l2) + .02, Math.min(D, (l1 + l2) * .995));
    const a = (l1 * l1 - l2 * l2 + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); let pp = s3(pole, k3(dir, dt3(pole, dir))); if (Math.hypot(pp[0], pp[1], pp[2]) < 1e-5) pp = [0, 0, 1]; pp = n3(pp);
    return [a3(A, a3(k3(dir, a), k3(pp, h))), a3(A, k3(dir, Dc))];
  }
  const yawV = a => { const r = a * D2R; return { f: [-Math.sin(r), Math.cos(r), 0], r: [Math.cos(r), Math.sin(r), 0] }; };
  /* s: { pel, a:[골반 회전, 몸통 회전, 앞 기울기], b:[옆 기울기(+ 왼쪽)], lF, rF, 손: lH·rH(절대) 또는 lT·rT(몸통 기준 [오른쪽, 앞, 위], 목 기준), eL·eR(팔꿈치 방향, 몸통 기준), g:[시선 방향] } */
  function body(s) {
    const P = yawV(s.a[0]), T = yawV(s.a[1]), tf = s.a[2] * D2R, tl = ((s.b && s.b[0]) || 0) * D2R;
    const u = n3(a3(a3([0, 0, Math.cos(tf) * Math.cos(tl)], k3(T.f, Math.sin(tf))), k3(T.r, -Math.sin(tl)))), f = n3(s3(T.f, k3(u, dt3(T.f, u)))), r = x3(f, u);
    const tw = q => [r[0] * q[0] + f[0] * q[1] + u[0] * q[2], r[1] * q[0] + f[1] * q[1] + u[1] * q[2], r[2] * q[0] + f[2] * q[1] + u[2] * q[2]];
    const pel = s.pel, nck = a3(pel, k3(u, .52)), g = s.g ? n3(s.g) : f, hed = a3(nck, a3(k3(u, .15), k3(g, .045)));
    const lS = a3(nck, a3(k3(r, -.2), k3(u, -.04))), rS = a3(nck, a3(k3(r, .2), k3(u, -.04)));
    const lP = a3(pel, a3(k3(P.r, -.1), [0, 0, -.02])), rP = a3(pel, a3(k3(P.r, .1), [0, 0, -.02]));
    const kpL = a3(P.f, k3(P.r, -.25)), kpR = a3(P.f, k3(P.r, .25));
    const pw = q => [P.r[0] * q[0] + P.f[0] * q[1], P.r[1] * q[0] + P.f[1] * q[1], q[2]];   /* 무릎 방향: 골반 기준 */
    const [lK, lF] = ik2(lP, s.lF, LEG[0], LEG[1], s.kL ? pw(s.kL) : kpL), [rK, rF] = ik2(rP, s.rF, LEG[0], LEG[1], s.kR ? pw(s.kR) : kpR);
    const lHt = s.lH || a3(nck, tw(s.lT)), rHt = s.rH || a3(nck, tw(s.rT));
    const [lE, lH] = ik2(lS, lHt, ARM[0], ARM[1], tw(s.eL || [-.6, -.25, -.8])), [rE, rH] = ik2(rS, rHt, ARM[0], ARM[1], tw(s.eR || [.6, -.25, -.8]));
    return { pel, nck, hed, lS, rS, lE, rE, lH, rH, lP, rP, lK, rK, lF, rF };
  }
  /* 사양 기본값 채우기: 보간 때 키가 빠져 튀지 않도록 모든 키를 갖춘다 */
  const NS = o => Object.assign({ b: [0], kL: [-.25, 1, 0], kR: [.25, 1, 0], eL: [-.6, -.25, -.8], eR: [.6, -.25, -.8], g: [0, 1, 0] }, o);
  /* 키 자세 목록(사양) 보간 → body. 같은 사양 객체가 이어지면 그 구간은 멈춤 */
  const fkAt = (keys, t) => body(keyed(keys, t));
  /* --- 투수(오른손 기준, +y = 홈) --- 세트: 몸을 3루 반대쪽(+x)으로 돌려 글러브 어깨가 홈을 향함 */
  const PK = {
    set: NS({ pel: [0, 0, .95], a: [-90, -90, 6], b: [0], lF: [-.02, .42, .05], rF: [0, -.08, .05], lT: [-.03, .25, -.24], rT: [.03, .23, -.27], eL: [-.8, -.2, -.6], eR: [.8, -.2, -.6], g: [0, 1, 0] }),
    lift: NS({ pel: [-.02, -.04, .97], a: [-96, -102, 8], b: [-4], lF: [.1, .08, .5], rF: [0, -.08, .05], kL: [-.15, .7, .7], lT: [-.03, .24, -.2], rT: [.03, .22, -.22], eL: [-.8, -.2, -.6], eR: [.8, -.2, -.6], g: [0, 1, 0] }),
    drift: NS({ pel: [0, .3, .9], a: [-90, -96, 5], b: [-8], lF: [-.02, .8, .22], rF: [0, -.07, .05], lT: [-.42, .16, -.05], rT: [.3, .02, -.42], eL: [-.4, -.2, -.8], eR: [.6, -.5, -.6], g: [0, 1, 0] }),
    fc: NS({ pel: [0, .62, .74], a: [-35, -85, 8], b: [-10], lF: [-.08, 1.25, .05], rF: [0, .04, .08], lT: [-.52, .15, .03], rT: [.42, -.06, .2], eL: [-.3, 0, -1], eR: [1, -.2, -.25], g: [0, 1, 0] }),
    mer: NS({ pel: [0, .74, .76], a: [-5, -25, 15], b: [0], lF: [-.08, 1.25, .05], rF: [.02, .16, .1], lT: [-.24, .24, -.14], rT: [.46, -.3, .08], eL: [-.6, -.2, -.8], eR: [1, 0, -.2], g: [0, 1, 0] }),
    rel: NS({ pel: [0, .86, .8], a: [5, 12, 34], b: [16], lF: [-.08, 1.25, .05], rF: [.05, .32, .14], lT: [-.22, .1, -.3], rT: [.3, .46, .18], eL: [-.6, -.2, -.8], eR: [1, -.3, -.5], g: [0, 1, 0] }),
    dec: NS({ pel: [0, .96, .76], a: [25, 40, 52], b: [8], lF: [-.08, 1.25, .05], rF: [.2, .75, .4], kR: [0, 1, .3], lT: [-.3, .05, -.38], rT: [-.3, .38, -.5], eL: [-.6, -.2, -.8], eR: [.5, .3, -.8], g: [0, 1, 0] }),
    end: NS({ pel: [0, 1.06, .8], a: [0, 0, 28], b: [0], lF: [-.28, 1.25, .05], rF: [.3, 1.12, .05], lT: [-.15, .36, -.56], rT: [.15, .34, -.58], eL: [-.6, -.2, -.8], eR: [.6, -.2, -.8], g: [0, 1, 0] })
  };
  function pitcherPose(t, tRel) {
    const K = PK; return fkAt([[tRel - 1.25, K.set], [tRel - 1.0, K.set], [tRel - .64, K.lift], [tRel - .5, K.lift], [tRel - .3, K.drift], [tRel - .14, K.fc], [tRel - .045, K.mer], [tRel, K.rel], [tRel + .16, K.dec], [tRel + .55, K.end]], t);
  }
  /* --- 수비 --- 준비 자세: 발 어깨보다 넓게, 무릎·엉덩이를 굽히고 글러브를 몸 앞 낮게 */
  const FREADY = NS({ pel: [0, -.04, .74], a: [0, 0, 32], b: [0], lF: [-.32, .02, .05], rF: [.32, .02, .05], lT: [-.13, .36, -.5], rT: [.13, .34, -.52], eL: [-.7, -.1, -.7], eR: [.7, -.1, -.7] });
  const FGB = NS({ pel: [0, -.12, .56], a: [0, 0, 55], b: [0], lF: [-.38, .06, .05], rF: [.36, -.12, .05], lH: [-.05, .5, .12], rH: [.06, .46, .3], eL: [-.8, 0, -.6], eR: [.8, 0, -.6] });   /* 땅볼 포구: 넓은 자세, 엉덩이를 낮추고 글러브는 몸 앞 땅 가까이, 맨손은 위에서 덮는다 */
  const FHI = NS({ pel: [0, 0, .93], a: [0, 0, 0], b: [0], lF: [-.15, .02, .05], rF: [.16, -.04, .05], lH: [-.1, .3, 1.95], rH: [.08, .28, 1.9], eL: [-1, 0, 0], eR: [1, 0, 0] });   /* 뜬공: 머리 위 글러브 쪽에서 두 손으로 */
  /* 송구(+y = 던질 곳): 받기 → 크로우 홉으로 옆으로 서며 팔을 뒤로 → 앞발 딛고 릴리스 → 팔이 몸을 가로질러 감속 */
  const TK = {
    cock: NS({ pel: [0, .05, .86], a: [-80, -95, 6], b: [-6], lF: [-.02, .5, .05], rF: [0, -.22, .05], lT: [-.48, .12, .02], rT: [.44, -.12, .16], eL: [-.3, 0, -1], eR: [1, -.2, -.25], g: [0, 1, 0] }),
    rel: NS({ pel: [0, .32, .84], a: [-5, 15, 26], b: [12], lF: [-.06, .62, .05], rF: [.06, -.06, .1], lT: [-.22, .12, -.3], rT: [.3, .46, .16], eL: [-.6, -.2, -.8], eR: [1, -.3, -.5], g: [0, 1, 0] }),
    fol: NS({ pel: [0, .46, .8], a: [18, 38, 42], b: [6], lF: [-.06, .62, .05], rF: [.16, .3, .3], kR: [0, 1, .3], lT: [-.3, .06, -.38], rT: [-.28, .36, -.48], eL: [-.6, -.2, -.8], eR: [.5, .3, -.8], g: [0, 1, 0] })
  };
  const throwPose = (t, t0) => fkAt([[t0 - .32, FREADY], [t0 - .1, TK.cock], [t0, TK.rel], [t0 + .22, TK.fol], [t0 + .5, FREADY]], t);
  /* 공을 잡으러 손 뻗기: 낮으면 땅볼 자세, 높으면 머리 위, 그 사이는 준비 자세에서 글러브만 공 쪽으로 */
  function reachPose(lh) {
    const base = lh[2] < .6 ? FGB : lh[2] > 1.6 ? FHI : FREADY, s = Object.assign({}, base);
    s.lH = lh; s.rH = a3(lh, [.1, -.04, lh[2] > 1.6 ? -.05 : .16]); delete s.lT; delete s.rT; return body(s);
  }
  const READY2 = body(FREADY), PSET2 = body(PK.set);
  /* --- 타자(오른손 기준: 투수 쪽 = -x, 홈플레이트 = +y) --- bd: 배트 방향(손잡이 → 끝). 아래 손 lH, 위 손은 배트 쪽으로 한 주먹 위 */
  const BK = (pel, a, b, lF, rF, lH, bd) => NS({ pel, a, b: [b], lF, rF, lH, bd, eL: [-.2, .3, -1], eR: [.6, -.3, -.7], g: [-1, .15, -.1] });
  const BF = [-.62, .02, .05];
  const BKEYS = [
    [0, BK([.03, -.02, .86], [0, -5, 22], 0, [-.42, 0, .05], [.36, 0, .05], [.2, .1, 1.3], [.35, -.35, .87])],                 /* 준비 */
    [.5, BK([.08, -.02, .88], [-12, -22, 22], -2, [-.4, .02, .16], [.36, 0, .05], [.26, .05, 1.32], [.3, -.45, .84])],         /* 앞다리 들기·꼬기 */
    [1, BK([-.06, -.02, .83], [-8, -28, 24], -5, BF, [.36, 0, .05], [.24, .04, 1.3], [.35, -.4, .85])],                        /* 앞발 착지: 몸통이 골반보다 더 닫힘 */
    [1.12, BK([-.08, -.01, .83], [22, -14, 25], -10, BF, [.36, 0, .05], [.14, .12, 1.18], [.7, -.25, .67])],                  /* 골반이 먼저 열림, 손은 내려오며 배트는 뒤에 남음 */
    [1.27, BK([-.1, 0, .84], [52, 18, 27], -18, BF, [.35, .02, .06], [-.02, .28, 1.06], [.9, -.2, -.1])],                      /* 배트가 평평해지며 손이 몸 앞으로 */
    [1.37, BK([-.11, 0, .85], [68, 48, 26], -20, BF, [.34, .03, .07], [-.07, .35, 1.02], [.62, .76, -.15])],
    [1.45, BK([-.12, 0, .86], [80, 72, 25], -20, BF, [.33, .05, .08], [-.1, .4, 1.0], [.05, 1, -.12])],                         /* 임팩트: 앞다리 버팀, 뒷발 뒤꿈치 듦, 앞팔 쭉 */
    [1.6, BK([-.13, .01, .87], [95, 100, 22], -10, BF, [.31, .08, .1], [-.36, .38, 1.1], [-.82, .55, -.05])],                  /* 익스텐션: 두 팔을 투수 쪽으로 */
    [1.72, BK([-.14, .02, .88], [98, 118, 20], -4, BF, [.3, .1, .11], [-.4, .22, 1.28], [-.75, -.25, .6])],
    [1.86, BK([-.15, .02, .89], [100, 130, 15], 2, BF, [.29, .11, .12], [-.3, .1, 1.42], [-.1, -.8, .55])],
    [2, BK([-.15, .02, .9], [100, 135, 12], 5, BF, [.28, .12, .12], [-.22, .1, 1.45], [.5, -.6, -.25])]                        /* 피니시: 배트가 등 뒤로 감긴다 */
  ];
  /* 타자: load(0~1) 앞발 들어 내딛기, s(0~1) 스윙 진행(0.45 = 임팩트) */
  function batPose(load, s, wt) {
    const tau = s > 0 ? 1 + s : load, q = keyed(BKEYS, tau), bd = n3(q.bd);
    if (!(s > 0) && load < .3) { const w = Math.sin((wt || 0) * 4.2) * .12; bd[0] += w; bd[1] -= w * .5; }   /* 대기 중 배트를 가볍게 흔든다 */
    const b = n3(bd), lh = q.lH; q.rH = a3(lh, k3(b, .09)); const o = body(q);
    /* 배트는 실제 아래 손(IK 결과) 기준: 노브는 손보다 조금 밑, 길이 0.86m */
    const h = o.lH; return { p: o, bat: [a3(h, k3(b, -.05)), a3(h, k3(b, .81))] };
  }

  /* 인형 그리기 항목 만들기. F: {pos, face, pose, mir, col, pants, top:'cap'|'helm'|'mask'|'ump', glove, bat, alpha, sc} */
  const SKIN = '#e2b48a';
  function figItems(F, cm, out, minH) {
    const f = nrm([F.face[0], F.face[1], 0]), r = [f[1], -f[0]], m = F.mir ? -1 : 1, base = cm.c([F.pos[0], F.pos[1], 0]); if (base[2] < NEAR + 0.5) return;
    let sc = 1; if (minH) { const hp = 1.85 * cm.fl / base[2]; if (hp < minH) sc = minH / hp; }
    const W = q => [F.pos[0] + (r[0] * q[0] * m + f[0] * q[1]) * sc, F.pos[1] + (r[1] * q[0] * m + f[1] * q[1]) * sc, q[2] * sc];
    const J = {}; for (const k in F.pose) { const q = cm.c(W(F.pose[k])); if (q[2] < NEAR) return; J[k] = cm.s(q); }
    if (GLS && glFig(F, cm, out, W, J, sc, base)) return;
    const px = d => sc * cm.fl / d, items = [], jersey = F.col, sleeve = shade(F.col, -0.18), pants = F.pants || '#efede6';
    /* 사람 모양: 관절 사이를 굵기가 변하는 캡슐(허벅지·종아리·팔뚝)로 채우고 가는 윤곽선을 둘러 실루엣을 만든다.
       유니폼(상의·바지·벨트·스타킹·스파이크)과 피부·모자/헬멧 챙·귀덮개·글러브를 구분해 그린다 */
    const OL = 'rgba(20,22,28,.55)', olw = d => Math.max(0.25, .016 * px(d));
    const capsule = (ctx, A, B, ra, rb) => { const an = Math.atan2(B[1] - A[1], B[0] - A[0]), H = Math.PI / 2; ctx.beginPath(); ctx.arc(A[0], A[1], ra, an + H, an + 3 * H); ctx.arc(B[0], B[1], rb, an - H, an + H); ctx.closePath(); };
    const limbP = (A, B, w0, w1, c, dd) => items.push({ d: dd !== undefined ? dd : (A[2] + B[2]) / 2, f: ctx => { capsule(ctx, A, B, Math.max(0.3, w0 / 2 * px(A[2])), Math.max(0.25, w1 / 2 * px(B[2]))); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = olw(A[2]); ctx.stroke(); } });
    const limb = (a, b, w0, w1, c) => limbP(J[a], J[b], w0, w1, c);
    const dot = (a, rr, c, d0) => items.push({ d: J[a][2] - (d0 || 0), f: ctx => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(J[a][0], J[a][1], Math.max(0.3, rr * px(J[a][2])), 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = olw(J[a][2]); ctx.stroke(); } });
    const ump = F.top === 'ump', sock = ump ? shade(pants, -0.1) : shade(jersey, -0.3), shoe = ump ? '#111' : '#17181b';
    /* 다리: 허벅지(굵음)→무릎→종아리, 아래쪽 45%는 스타킹. 스파이크는 골반이 향한 쪽으로 길쭉하게 */
    const hip = [F.pose.rP[0] - F.pose.lP[0], F.pose.rP[1] - F.pose.lP[1]], hl = Math.hypot(hip[0], hip[1]) || 1, fwd = [-hip[1] / hl, hip[0] / hl];
    for (const s0 of ['l', 'r']) {
      const P_ = J[s0 + 'P'], K_ = J[s0 + 'K'], F_ = J[s0 + 'F']; limbP(P_, K_, .2, .145, pants); limbP(K_, F_, .14, .095, pants, (K_[2] + F_[2]) / 2 + .001);
      limbP(L3(K_, F_, .52), F_, .118, .092, sock, (K_[2] + F_[2]) / 2);
      const fp = F.pose[s0 + 'F'], toe = cm.c(W([fp[0] + fwd[0] * .2, fp[1] + fwd[1] * .2, Math.max(0, fp[2] - .02)])), heel = cm.c(W([fp[0] - fwd[0] * .06, fp[1] - fwd[1] * .06, Math.max(0, fp[2] - .03)]));
      if (toe[2] > NEAR && heel[2] > NEAR) limbP(cm.s(heel), cm.s(toe), .1, .085, shoe, F_[2] - .01);
    }
    const shv = [F.pose.rS[0] - F.pose.lS[0], F.pose.rS[1] - F.pose.lS[1]], shl = Math.hypot(shv[0], shv[1]) || 1, fq = cm.c(W([F.pose.nck[0] - shv[1] / shl * .25, F.pose.nck[1] + shv[0] / shl * .25, F.pose.nck[2] - .2])), frontV = fq[2] < J.nck[2];   /* 가슴이 카메라 쪽이면 단추선 */
    /* 몸통: 어깨(넓음)→허리(좁음) 사다리꼴 + 옆에서 봐도 두께가 남도록 목→골반 캡슐. 벨트, 등/가슴 구분선 */
    items.push({ d: (J.pel[2] + J.nck[2]) / 2, f: ctx => {
      const sw = Math.max(0.3, .05 * px(J.nck[2])), ex = (A, B, u) => [A[0] + (A[0] - B[0]) * u, A[1] + (A[1] - B[1]) * u];
      const lS = ex(J.lS, J.rS, .06), rS = ex(J.rS, J.lS, .06), lW = L3(J.lP, J.rP, .1), rW = L3(J.rP, J.lP, .1), lC = L3(lS, lW, .45), rC = L3(rS, rW, .45);
      const tor = () => { ctx.beginPath(); ctx.moveTo(lS[0], lS[1]); ctx.lineTo(rS[0], rS[1]); ctx.lineTo(rC[0], rC[1]); ctx.lineTo(rW[0], rW[1]); ctx.lineTo(lW[0], lW[1]); ctx.lineTo(lC[0], lC[1]); ctx.closePath(); };
      const r0 = Math.max(0.6, .17 * px(J.pel[2])), r1 = Math.max(0.6, .2 * px(J.nck[2])), nk = L3(J.nck, J.pel, .1);
      ctx.lineJoin = 'round'; ctx.strokeStyle = OL; ctx.lineWidth = sw * 2 + olw(J.nck[2]) * 2; tor(); ctx.stroke(); capsule(ctx, J.pel, nk, r0, r1); ctx.lineWidth = olw(J.nck[2]) * 2; ctx.stroke();
      ctx.fillStyle = jersey; ctx.strokeStyle = jersey; ctx.lineWidth = sw * 2; tor(); ctx.fill(); ctx.stroke(); capsule(ctx, J.pel, nk, r0, r1); ctx.fill();
      /* 그늘: 몸통 아래쪽(허리)을 살짝 어둡게 */
      ctx.globalAlpha *= .22; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(lC[0], lC[1]); ctx.lineTo(rC[0], rC[1]); ctx.lineTo(rW[0], rW[1]); ctx.lineTo(lW[0], lW[1]); ctx.closePath(); ctx.fill(); ctx.globalAlpha /= .22;
      /* 벨트 */
      const bw = Math.max(r0 * 2, Math.hypot(J.lP[0] - J.rP[0], J.lP[1] - J.rP[1]) + r0 * .6), b0 = L3(J.pel, J.nck, .02), b1 = L3(J.pel, J.nck, .1);
      ctx.strokeStyle = ump ? '#0d0e10' : '#1c1d21'; ctx.lineCap = 'butt'; ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke(); ctx.lineCap = 'round';
      /* 등번호: 등이 보이고 몸통이 충분히 클 때만(선수 데이터의 실제 번호) */
      if (F.num && !frontV) { const c0 = L3(L3(lS, rS, .5), L3(lW, rW, .5), .42), hgt = Math.hypot(lS[0] - lW[0], lS[1] - lW[1]), wid = Math.hypot(lS[0] - rS[0], lS[1] - rS[1]); if (hgt > 7 && wid > hgt * .5) { ctx.font = `800 ${Math.max(4, hgt * .42).toFixed(1)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(1, hgt * .04); ctx.strokeStyle = shade(jersey, -0.45); ctx.strokeText(F.num, c0[0], c0[1]); ctx.fillStyle = '#f4f4f0'; ctx.fillText(F.num, c0[0], c0[1]); } }
      if (!ump && frontV) { ctx.strokeStyle = shade(jersey, .35); ctx.lineWidth = Math.max(0.2, .025 * px(J.nck[2])); ctx.beginPath(); ctx.moveTo(nk[0], nk[1]); const bb = L3(J.pel, J.nck, .12); ctx.lineTo(bb[0], bb[1]); ctx.stroke(); }
    } });
    /* 팔: 소매(상의 색) → 맨팔 → 손. 타자는 배팅장갑(흰색) */
    const hand = F.bat ? '#f1f1ee' : SKIN;
    for (const s0 of ['l', 'r']) { const S_ = J[s0 + 'S'], E_ = J[s0 + 'E'], H_ = J[s0 + 'H'], mid = L3(S_, E_, .55); limbP(S_, E_, .115, .085, SKIN); limbP(S_, mid, .13, .11, sleeve, (S_[2] + E_[2]) / 2 - .001); limbP(E_, H_, .085, .065, SKIN, (E_[2] + H_[2]) / 2); items.push({ d: H_[2] - .005, f: ctx => { ctx.fillStyle = hand; ctx.beginPath(); ctx.arc(H_[0], H_[1], Math.max(0.3, .045 * px(H_[2])), 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = olw(H_[2]); ctx.stroke(); } }); }
    /* 목·머리: 타원 얼굴 + 귀, 모자는 정수리 + 앞으로 내민 챙(진한 색), 헬멧은 귀덮개 */
    items.push({ d: J.hed[2] - .02, f: ctx => {
      const R0 = Math.max(0.4, .112 * px(J.hed[2])), x = J.hed[0], y = J.hed[1], nk = L3(J.nck, J.hed, .5);
      ctx.fillStyle = shade(SKIN, -0.12); ctx.beginPath(); ctx.ellipse(nk[0], nk[1], R0 * .55, R0 * .7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = SKIN; ctx.beginPath(); ctx.ellipse(x, y, R0 * .9, R0 * 1.08, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = OL; ctx.lineWidth = olw(J.hed[2]); ctx.stroke();
      const fw = cm.P(W([F.pose.hed[0], F.pose.hed[1] + .2, F.pose.hed[2] + .05])), dx = (fw[0] - x) / (Math.hypot(fw[0] - x, fw[1] - y) || 1);
      const tc = ump ? '#16181c' : F.top === 'mask' ? '#2a2d33' : F.top === 'helm' ? shade(jersey, -0.25) : jersey;
      if (F.top !== 'mask') { ctx.fillStyle = shade(SKIN, -0.18); ctx.beginPath(); ctx.ellipse(x - dx * R0 * .35, y + R0 * .1, R0 * .18, R0 * .26, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = tc; ctx.beginPath(); ctx.ellipse(x, y - R0 * .22, R0 * (F.top === 'helm' ? 1.08 : 1.0), R0 * (F.top === 'helm' ? 1.0 : .9), 0, Math.PI * 1.0, Math.PI * 2.0); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (F.top === 'helm') { ctx.beginPath(); ctx.ellipse(x - dx * R0 * .3, y + R0 * .05, R0 * .55, R0 * .5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(x - R0 * .3, y - R0 * .6, R0 * .3, R0 * .14, -0.4, 0, Math.PI * 2); ctx.fill(); }
      if (F.top === 'mask') { ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = Math.max(0.2, R0 * .22); ctx.beginPath(); ctx.arc(x, y + R0 * .1, R0 * .8, 0, Math.PI); ctx.stroke(); ctx.lineWidth = Math.max(0.15, R0 * .12); ctx.beginPath(); ctx.moveTo(x - R0 * .7, y + R0 * .35); ctx.lineTo(x + R0 * .7, y + R0 * .35); ctx.stroke(); }
      else { ctx.strokeStyle = shade(tc, -0.3); ctx.lineWidth = Math.max(0.3, R0 * .32); ctx.beginPath(); ctx.moveTo(x, y - R0 * .3); ctx.lineTo(x + (fw[0] - x) * .8, y - R0 * .3 + (fw[1] - y) * .4); ctx.stroke(); }
    } });
    if (F.glove) items.push({ d: J.lH[2] - .02, f: ctx => { const rr = Math.max(0.5, (F.top === 'mask' ? .16 : .11) * px(J.lH[2])); ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.ellipse(J.lH[0], J.lH[1], rr, rr * 1.15, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#3b230f'; ctx.lineWidth = Math.max(0.25, rr * .14); ctx.stroke(); ctx.fillStyle = '#5c3618'; ctx.beginPath(); ctx.arc(J.lH[0], J.lH[1], rr * .5, 0, Math.PI * 2); ctx.fill(); } });
    if (F.bat) { const a = cm.P(W(F.bat[0])), b = cm.P(W(F.bat[1])); if (a[2] > NEAR && b[2] > NEAR) items.push({ d: Math.min(a[2], b[2]) - .05, f: ctx => { const mm = L3(a, b, .45); ctx.strokeStyle = '#c99a5c'; ctx.lineWidth = Math.max(0.3, .035 * px(a[2])); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(mm[0], mm[1]); ctx.stroke(); ctx.lineWidth = Math.max(0.45, .065 * px(b[2])); ctx.beginPath(); ctx.moveTo(mm[0], mm[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }); }
    if (F.top === 'mask' && J.nck) items.push({ d: J.nck[2] - .05, f: ctx => { ctx.strokeStyle = '#2a2d33'; ctx.lineWidth = Math.max(0.5, .3 * px(J.pel[2])); ctx.beginPath(); const a = L3(J.nck, J.pel, .1), b = L3(J.nck, J.pel, .75); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } });
    items.sort((a, b) => b.d - a.d);
    const sh = circ(F.pos[0] + .25 * sc, F.pos[1] - .15 * sc, .42 * sc, 10, 0.01);
    out.push({ d: base[2], f: ctx => { ctx.globalAlpha = (F.alpha === undefined ? 1 : F.alpha); ctx.fillStyle = 'rgba(0,0,0,.28)'; if (polyPath(ctx, cm, sh)) ctx.fill(); ctx.lineCap = 'round'; for (const it of items) it.f(ctx); ctx.globalAlpha = 1; } });
  }
  /* 3D 몸(body3d.js, WebGL): 그림자·등번호만 2D로 그리고 몸은 한 장의 WebGL 층에 모아 그린다 */
  let GLS = null, NOGL = false;
  function glFig(F, cm, out, W, J, sc, base) {
    if (!GLS.cm) { if (!KBOBody.begin(GLS.W, GLS.H, cm, GLS.v, GLS.day)) { GLS = null; NOGL = true; return false; } GLS.cm = cm; }
    const al = F.alpha === undefined ? 1 : F.alpha, pg = W([F.pose.pel[0], F.pose.pel[1], 0]), sh = circ(pg[0] + .3 * sc, pg[1] - .2 * sc, .42 * sc, 12, 0.01);   /* 그림자는 골반 아래(몸을 따라감) */
    out.push({ d: base[2], gr: 1, f: ctx => { ctx.globalAlpha = al * .9; ctx.fillStyle = 'rgba(0,0,0,.3)'; if (polyPath(ctx, cm, sh)) ctx.fill(); ctx.globalAlpha = 1; } });
    GLS.dmax = Math.max(GLS.dmax, base[2]);
    KBOBody.fig({ W, pose: F.pose, hp: 1.85 * cm.fl / base[2] * sc * GLS.k, col: F.col, pants: F.pants, top: F.top, glove: F.glove, bat: F.bat ? [F.bat[0], F.bat[1]] : null, alpha: F.alpha });
    if (F.num && J.lS && J.rS && J.lP && J.rP) {
      const shv = [F.pose.rS[0] - F.pose.lS[0], F.pose.rS[1] - F.pose.lS[1]], shl = Math.hypot(shv[0], shv[1]) || 1, fq = cm.c(W([F.pose.nck[0] - shv[1] / shl * .25, F.pose.nck[1] + shv[0] / shl * .25, F.pose.nck[2] - .2]));
      if (fq[2] > J.nck[2]) out.push({ d: J.nck[2] - .3, f: ctx => { const lS = J.lS, rS = J.rS, lW = L3(J.lP, J.rP, .1), rW = L3(J.rP, J.lP, .1), c0 = L3(L3(lS, rS, .5), L3(lW, rW, .5), .4), hgt = Math.hypot(lS[0] - lW[0], lS[1] - lW[1]), wid = Math.hypot(lS[0] - rS[0], lS[1] - rS[1]); if (hgt > 7 && wid > hgt * .5) { ctx.globalAlpha = .92; ctx.font = `800 ${Math.max(4, hgt * .4).toFixed(1)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(1, hgt * .045); ctx.strokeStyle = shade(F.col, -0.5); ctx.strokeText(F.num, c0[0], c0[1]); ctx.fillStyle = '#f4f4f0'; ctx.fillText(F.num, c0[0], c0[1]); ctx.globalAlpha = 1; } } });
    }
    return true;
  }
  /* 흙먼지(슬라이딩·포구): 땅 위 점 p, 진행률 u(0~1) */
  function dustItem(cm, p, u, out, big) {
    if (u <= 0 || u >= 1) return; const q = cm.c([p[0], p[1], .15]); if (q[2] < NEAR) return; const s0 = cm.s(q), R0 = (big ? .9 : .45) * cm.fl / q[2] * (.4 + u);
    out.push({ d: q[2] - .3, f: ctx => { ctx.globalAlpha = .55 * (1 - u); ctx.fillStyle = '#c8a27a'; for (let i = 0; i < 5; i++) { const a = i * 1.26 + u; ctx.beginPath(); ctx.arc(s0[0] + Math.cos(a) * R0 * .6, s0[1] - Math.abs(Math.sin(a)) * R0 * .35, Math.max(.6, R0 * (.35 + .1 * (i % 2))), 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; } });
  }
  /* 미트 포구 순간: 작은 흰 충격 링 */
  function popItem(cm, p, u, out) { if (u <= 0 || u >= 1) return; const q = cm.c(p); if (q[2] < NEAR) return; const s0 = cm.s(q), R0 = .25 * cm.fl / q[2] * (.5 + u * 1.5); out.push({ d: q[2] - .5, f: ctx => { ctx.globalAlpha = .8 * (1 - u); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(.5, R0 * .15); ctx.beginPath(); ctx.arc(s0[0], s0[1], Math.max(1, R0), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; } }); }
  /* 홈런: 외야 관중석 카메라 플래시 */
  function flashItems(cm, t0, t, out, seed) {
    if (t < t0 || t > t0 + 2.6) return; const R = rnd(seed + Math.floor((t - t0) * 12));
    out.push({ d: 1e5 - 1, f: ctx => { for (let i = 0; i < 26; i++) { const a = (R() - .5) * 1.7, r = 112 + R() * 22, z = 5 + R() * 14, q = cm.c([Math.sin(a) * r, Math.cos(a) * r, z]); if (q[2] < NEAR) continue; const s0 = cm.s(q), rr = 1.2 + R() * 1.8; ctx.fillStyle = 'rgba(255,255,240,' + (.55 + R() * .45).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(s0[0], s0[1], rr, 0, Math.PI * 2); ctx.fill(); } } });
  }
  function ballItem(cm, p, prev, out, minR) {
    const q = cm.c(p); if (q[2] < NEAR) return; const s = cm.s(q), r = Math.max(minR, .037 * 1.5 * cm.fl / q[2]);
    out.push({ d: q[2] - .01, f: ctx => {
      if (p[2] > .12) { const g = cm.c([p[0], p[1], 0]); if (g[2] > NEAR) { const gs = cm.s(g), gr = Math.max(minR * .9, .09 * cm.fl / g[2]); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(gs[0], gs[1], gr * 1.3, gr * .6, 0, 0, Math.PI * 2); ctx.fill(); } }
      if (prev) { const pq = cm.c(prev); if (pq[2] > NEAR) { const ps = cm.s(pq); if (Math.hypot(ps[0] - s[0], ps[1] - s[1]) > r * 1.2) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = r * 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ps[0], ps[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); } } }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s[0], s[1], r, 0, Math.PI * 2); ctx.fill(); if (r > 1.4) { ctx.strokeStyle = 'rgba(200,40,40,.8)'; ctx.lineWidth = r * .18; ctx.beginPath(); ctx.arc(s[0] - r * .35, s[1], r * .6, -0.9, 0.9); ctx.stroke(); }
    } });
  }

  /* ---------------- 투구 궤적(공통) ---------------- */
  /* 공: 손에서 놓은 점 S → 끝점 E. 중력으로 가운데가 살짝 뜨고(현 궤적 대비), 변화구는 B 방향으로 막판에 꺾인다 */
  function pitchPath(S0, E, B) { return u => { const p = L3(S0, E, u), k = u - Math.pow(u, 2.6); return [p[0] - B[0] * k, p[1] - B[1] * k, p[2] - B[2] * k + .9 * u * (1 - u)]; }; }
  const PIT_POS = [0, MOUND - 0.84];
  const handW = (pos, face, mir, q) => { const f = nrm([face[0], face[1], 0]), r = [f[1], -f[0]], m = mir ? -1 : 1; return [pos[0] + r[0] * q[0] * m + f[0] * q[1], pos[1] + r[1] * q[0] * m + f[1] * q[1], q[2]]; };
  /* 몸 돌리기: 골반 중심(z축) 기준으로 관절을 a도 회전(지역 좌표). keys가 있으면 그 관절만 */
  function turn(P, a, keys) { if (!a) return P; const r = a * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), py = P.pel[1], o = Object.assign({}, P); for (const k of keys || Object.keys(P)) { const q = P[k]; if (!q) continue; const x = q[0], y = q[1] - py; o[k] = [x * c - y * sn, py + x * sn + y * c, q[2]]; } return o; }
  const UPPER = ['nck', 'hed', 'lS', 'rS', 'lE', 'rE', 'lH', 'rH'], LOWER = ['pel', 'lP', 'rP', 'lK', 'rK', 'lF', 'rF'];
  const sKey = (keys, t) => { const H = hermite(keys, t); if (!H.f) return keys[H.u ? keys.length - 1 : 0][1]; const m0 = H.ta ? (keys[H.ta[1]][1] - keys[H.ta[0]][1]) / H.ta[2] : 0, m1 = H.tb ? (keys[H.tb[1]][1] - keys[H.tb[0]][1]) / H.tb[2] : 0; return H.f(keys[H.i][1], keys[H.i + 1][1], m0 * .8, m1 * .8); };
  /* 투수: 옆으로 선 세트 → 다리 들기 → 내딛기(골반이 먼저 열림) → 정면에서 릴리스 → 팔로스루 */

  const BAT_X = lefty => lefty ? 1.05 : -1.05;

  /* ---------------- 장면: 경기장(한 타석) ---------------- */
  function fieldBuild(sp) {
    const pl = sp.pl, R = rnd((sp.seed || 1) * 7 + 3), tRel = pl.tRel, tC = pl.tC, tW = tRel - 1.25, e = sp.e || pl.e;
    const inPlay = pl.ball.length > 1 && Math.abs(pl.ball[1].t0 - tC) < 0.05;
    const walk = ['BB', 'IBB', 'HBP'].includes(e), tEndG = inPlay ? pl.tEnd + 0.2 : e === 'K' ? tC + 1.25 : Math.max(pl.tEnd, tC + 1.1);
    const tK = tC + 0.3, spd = sp.fast ? 1.7 : 1, rate = Math.max(1, (tEndG - tK) / (sp.fast ? 1.3 : 2.6));
    const s = t => t <= tK ? (t - tW) / spd : (tK - tW) / spd + (t - tK) / rate, g = x => { const x0 = (tK - tW) / spd; return x <= x0 ? tW + x * spd : tK + (x - x0) * rate; };
    const pFace = [0, -1], rel = handW(PIT_POS, pFace, sp.pL, PREL.rH);
    const E = inPlay ? pl.ball[1].at(tC) : pl.ball[0].at(tC), brk = R() < 0.5 ? [0, 0, -.12] : [(sp.pL ? -1 : 1) * (.15 + R() * .2), 0, -.3 - R() * .2];
    const pp = pitchPath(rel, E, brk), segs = pl.ball.slice(1).sort((a, b) => a.t0 - b.t0), last = segs.length ? segs[segs.length - 1] : null;
    const ballAt = t => {
      if (t < tRel) return null; if (t <= tC) return pp((t - tRel) / (tC - tRel));
      if (!inPlay) return t < tC + 0.55 ? E : null;
      let cur = null; for (const sg of segs) { if (t >= sg.t0 && t <= sg.t1) return sg.at(t); if (t > sg.t1) cur = sg; }
      if (!cur) return segs[0].at(segs[0].t0); const hold = cur.at(cur.t1); return (cur === last && t > cur.t1 + (e === 'HR' ? 9 : 0.6)) ? null : hold;
    };
    const throws = segs.filter(x => x.by && x.to !== undefined), handled = segs.filter(x => x.by);
    const trk = (tr, t) => { if (t <= tr[0][0]) return tr[0][1]; for (let i = 1; i < tr.length; i++) if (t <= tr[i][0]) { const [a, pa] = tr[i - 1], [b, pb] = tr[i]; const u = (t - a) / ((b - a) || 1); return [pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u]; } return tr[tr.length - 1][1]; };
    const trkDist = (tr, t) => { let D = 0; for (let i = 1; i < tr.length; i++) { const [a, pa] = tr[i - 1], [b, pb] = tr[i]; if (t <= a) break; const u = Math.min(1, (t - a) / ((b - a) || 1)); D += d2(pa, pb) * u; } return D; };
    const runL = pl.run.map(r => { let D = 0, pv = r.seg.at(r.seg.t0); for (let i = 1; i <= 16; i++) { const q = r.seg.at(r.seg.t0 + (r.seg.t1 - r.seg.t0) * i / 16); D += d2(pv, q); pv = q; } return D; });
    return { kind: 'field', sp, pl, tW, tRel, tC, tEndG, inPlay, walk, e, s, g, end: s(tEndG), ballAt, throws, handled, trk, trkDist, runL };
  }
  function camAt(B, t, v) {
    const { tC, inPlay, e, tEndG } = B, mk = c => cam(c.pos, c.tgt, c.fl, v.cx, v.cy);
    if (t < tC + 0.16) return { c: mk(CFC), key: 'cf', dense: true };
    if (!inPlay) return e === 'K' || t < tC + 0.6 ? { c: mk(CFC), key: 'cf', dense: true } : { c: mk(CAN), key: 'can' };
    let fx = 0, fy = 0, fz = 0, n = 0; for (let k = 0; k < 7; k++) { const p = B.ballAt(t - k * 0.08); if (p) { fx += p[0]; fy += p[1]; fz += p[2]; n++; } }
    if (!n) { const p = B.ballAt(B.tEndG) || [0, 30, 0]; fx = p[0]; fy = p[1]; fz = p[2]; n = 1; }
    /* 타구 추적: 홈 뒤 높은 중계석 카메라(정지 화면과 같은 자리)에서 공 쪽으로 돌리고 조금 당긴다 — 위에서 내려다보거나 잔디만 꽉 차는 화면을 피한다 */
    const F = [fx / n, Math.max(8, fy / n), 0], D = Math.hypot(F[0], F[1]), u = Math.min(1, D / 110), w0 = ss(Math.min(1, (t - tC - 0.16) / 0.5));
    const tg = [F[0] * 0.55 * w0, CAN.tgt[1] + (F[1] - CAN.tgt[1]) * 0.55 * w0, 0], pos = [CAN.pos[0] + F[0] * 0.12 * w0, CAN.pos[1], CAN.pos[2]], fl = CAN.fl * (1 + (0.45 - 0.2 * u) * w0);
    const b = ss((t - (tEndG - 1.0)) / 0.9), P2 = L3(pos, CAN.pos, b), T2 = L3(tg, CAN.tgt, b);
    return { c: cam(P2, T2, fl + (CAN.fl - fl) * b, v.cx, v.cy), key: b >= 1 ? 'can' : null };
  }
  function fieldActors(B, t, cm, out, minH) {
    const { sp, pl, tRel, tC, inPlay } = B, fc = sp.fc, bc = sp.bc, ball = B.ballAt(t), bpos = ball || [0, 0, 0];
    for (const k of Object.keys(pl.fld)) {
      const tr = pl.fld[k], pos = B.trk(tr, t), p2 = B.trk(tr, t - 0.05), vel = [(pos[0] - p2[0]) / 0.05, (pos[1] - p2[1]) / 0.05], speed = Math.hypot(vel[0], vel[1]);
      let pose, face = [bpos[0] - pos[0], bpos[1] - pos[1]], mir = false, glove = true, top = k === 'C' ? 'mask' : 'cap';
      const th = B.throws.find(x => x.by === k && t >= x.t0 - 0.32 && t <= x.t0 + 0.5);
      if (k === 'P' && t < tRel + 0.75 && speed < 0.5) { pose = pitcherPose(t, tRel); face = [0, -1]; mir = !!sp.pL; }
      else if (k === 'C' && (!inPlay || t < tC + 0.45) && speed < 0.5) {
        pose = CROUCH; face = [0, 1]; const tgt = ball && t > tRel && ball[1] < 4 ? ball : (t > tRel - .5 ? B.ballAt(tC) || [0, -0.9, 0.8] : null);
        if (tgt) { const lh = toLocal(tgt, pos, face, false); pose = ov(CROUCH, { lH: reachTo(CROUCH.lS, lh, .62), lE: L3(CROUCH.lS, reachTo(CROUCH.lS, lh, .62), .5) }); }
      } else if (th) {
        const to = th.at(th.t1); face = [to[0] - pos[0], to[1] - pos[1]];
        pose = throwPose(t, th.t0);
      } else if (speed > 0.6) { face = vel; pose = runPose(B.trkDist(tr, t) / 1.15 * Math.PI, speed); }
      else {
        pose = t < tRel - .35 ? EASY : READY2; if (t < tC + .1) face = [0 - pos[0], 0 - pos[1]];
        if (ball && t > tC && Math.hypot(ball[0] - pos[0], ball[1] - pos[1]) < 2.4 && ball[2] < 3) { pose = reachPose(toLocal(ball, pos, face, false)); }
      }
      figItems({ pos, face, pose, mir, col: fc, top, glove }, cm, out, minH);
    }
    const kLook = B.e === 'K' && !pl.swing, uPose = kLook ? keyed([[tC + .2, UMP], [tC + .5, UMPCALL], [tC + .68, UMPPUNCH], [tC + 1.3, UMPPUNCH], [tC + 1.6, UMPCALL]], t) : UMP;
    figItems({ pos: [0, -2.9], face: [0, 1], pose: uPose, col: '#24282f', pants: '#3b4049', top: 'ump' }, cm, out, minH);
    if (!inPlay) popItem(cm, B.ballAt(tC) || [0, -.9, .8], (t - tC) / .22, out);
    if (B.e === 'HR') flashItems(cm, tC + .5, t, out, (sp.seed || 1) * 3 + 11);
    /* 타자·주자 */
    const lefty = !!sp.lefty, bx = BAT_X(lefty), bFace = [lefty ? -1 : 1, 0], bEnt = pl.run.find(r => r.isB);
    const load = ss((t - (tC - .62)) / .34), swingS = pl.swing ? clamp((t - (tC - .16)) / .34, 0, 1) : 0;
    if (!bEnt || t < bEnt.seg.t0) { const bp = batPose(load, swingS, t); figItems({ pos: [bx, 0.05], face: bFace, pose: bp.p, mir: lefty, col: bc, top: 'helm', bat: bp.bat }, cm, out, minH); }
    else { const a = [bx + (lefty ? -.2 : .2), -.5, .04], b = [a[0] + (lefty ? -.5 : .5), a[1] - .6, .04]; out.push({ d: cm.c(a)[2], f: ctx => { const pa = cm.P(a), pb = cm.P(b); if (pa[2] < NEAR || pb[2] < NEAR) return; ctx.strokeStyle = '#c99a5c'; ctx.lineWidth = Math.max(0.4, .06 * cm.fl / pa[2]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); } }); }
    pl.run.forEach((r, i) => {
      if (r.isB && t < r.seg.t0) return; let alpha = 1;
      if (r.out && t > r.outT) alpha = clamp(1 - (t - r.outT) / .35, 0, 1); if (r.d === 4 && t > r.seg.t1 + .2) alpha = clamp(1 - (t - r.seg.t1 - .2) / .45, 0, 1); if (alpha <= 0) return;
      const tt = clamp(t, r.seg.t0, r.seg.t1), pos = r.seg.at(tt), moving = t > r.seg.t0 && t < r.seg.t1 && r.seg.t1 > r.seg.t0;
      const end = r.seg.at(r.seg.t1), close = r.seg.t1 - r.seg.t0 > .6 && B.throws.some(th => Math.abs(th.t1 - r.seg.t1) < .45 && d2(th.at(th.t1), end) < 3.5), sl = close ? clamp((t - (r.seg.t1 - .32)) / .18, 0, 1) : 0;   /* 접전: 송구와 비슷하게 도착하면 슬라이딩 */
      let pose, face; if (moving) { const q = r.seg.at(Math.max(r.seg.t0, tt - .05)); face = [pos[0] - q[0], pos[1] - q[1]]; if (Math.hypot(face[0], face[1]) < 1e-3) face = [1, 0]; const vv = Math.hypot(face[0], face[1]) / .05; pose = runPose((B.runL[i] * (tt - r.seg.t0) / ((r.seg.t1 - r.seg.t0) || 1)) / 1.15 * Math.PI, vv); if (sl > 0) pose = mix(pose, SLIDE, ss(sl)); }
      else if (close && t >= r.seg.t1 && t < r.seg.t1 + .5) { const q = r.seg.at(r.seg.t1 - .05); face = [end[0] - q[0], end[1] - q[1]]; pose = SLIDE; }
      if (close) dustItem(cm, end, (t - (r.seg.t1 - .2)) / .7, out, true);
      else { face = [0 - pos[0], MOUND - pos[1]]; pose = t < r.seg.t0 && t > tRel - .5 ? READY2 : EASY; }
      const still = !moving && !(close && t >= r.seg.t1 && t < r.seg.t1 + .5);
      figItems({ pos: [pos[0] + (still ? 0.6 : 0), pos[1] + (still ? -0.5 : 0)], face, pose, col: bc, top: 'helm', alpha }, cm, out, minH);
    });
    if (ball) ballItem(cm, ball, B.ballAt(t - 0.03), out, minH ? 1.1 : 0.6);
  }
  function toLocal(w, pos, face, mir) { const f = nrm([face[0], face[1], 0]), r = [f[1], -f[0]], dx = w[0] - pos[0], dy = w[1] - pos[1]; return [(dx * r[0] + dy * r[1]) * (mir ? -1 : 1), dx * f[0] + dy * f[1], w[2]]; }
  function reachTo(sh, q, L) { const d = [q[0] - sh[0], q[1] - sh[1], q[2] - sh[2]], l = Math.hypot(d[0], d[1], d[2]); return l <= L ? q : [sh[0] + d[0] / l * L, sh[1] + d[1] / l * L, sh[2] + d[2] / l * L]; }
  /* 정지 장면(다음 타석 대기): 기본 시점 */
  function idleActors(sp, cm, out, minH) {
    const KF = typeof KBOField !== 'undefined' ? KBOField : null, bs = sp.bs || [false, false, false];
    for (const k of ['P', 'C', '1B', '2B', 'SS', '3B', 'LF', 'CF', 'RF']) {
      const pos = k === 'P' ? PIT_POS : KF ? KF.fpos(k, bs.map(x => x ? {} : null)) : [0, 0];
      const pose = k === 'P' ? PSET2 : k === 'C' ? CROUCH : EASY, face = k === 'C' ? [0, 1] : [0 - pos[0], 0 - pos[1]];
      figItems({ pos, face, pose, mir: k === 'P' && !!sp.pL, col: sp.fc, top: k === 'C' ? 'mask' : 'cap', glove: true }, cm, out, minH);
    }
    figItems({ pos: [0, -2.9], face: [0, 1], pose: UMP, col: '#24282f', pants: '#3b4049', top: 'ump' }, cm, out, minH);
    const lefty = !!sp.lefty, bp = batPose(0, 0); if (!sp.noBat) figItems({ pos: [BAT_X(lefty), 0.05], face: [lefty ? -1 : 1, 0], pose: bp.p, mir: lefty, col: sp.bc, top: 'helm', bat: bp.bat }, cm, out, minH);
    bs.forEach((on, i) => { if (!on) return; const [x, y] = BP[i + 1], nx = BP[(i + 2) % 4], d = d2([x, y], nx), lead = i === 2 ? 2.2 : 3.2, pos = [x + (nx[0] - x) / d * lead, y + (nx[1] - y) / d * lead]; figItems({ pos, face: [0 - pos[0], MOUND - pos[1]], pose: READY2, col: sp.bc, top: 'helm' }, cm, out, minH); });
  }

  /* ---------------- 장면: 수 싸움 투구(중견수 카메라 고정) ---------------- */
  /* 코스(홈 플레이트 앞 통과점, m): 볼·유인구는 바깥쪽 낮게, 변화구는 존 낮은 쪽, 빠른 공은 존 안 */
  function locOf(kind, res, lefty, R) { const side = lefty ? -1 : 1; return res === 'hbp' ? [lefty ? .78 : -.78, .1, 1.05] : res === 'ball' || kind === 2 ? [side * (.32 + R() * .12), .25, .35 + R() * .15] : kind === 1 ? [(R() - .5) * .3, .25, .5 + R() * .3] : [(R() - .5) * .36, .25, .62 + R() * .38]; }
  function pitchLoc(sp) { const R = rnd((sp.seed || 1) * 13 + 5), kind = sp.kind === 'final' || sp.kind === undefined ? 0 : sp.kind; const e = locOf(kind, sp.res, !!sp.lefty, R); return { x: e[0], z: e[2] }; }
  function pitchBuild(sp) {
    const R = rnd((sp.seed || 1) * 13 + 5), lefty = !!sp.lefty, side = lefty ? -1 : 1, kind = sp.kind === 'final' || sp.kind === undefined ? 0 : sp.kind, res = sp.res;
    const tRel = 0, tW = -1.25, T = kind === 0 ? .43 : .5, tC = T, pFace = [0, -1], rel = handW(PIT_POS, pFace, sp.pL, PREL.rH);
    const E = locOf(kind, res, lefty, R);
    const bs = sp.pL ? -1 : 1, B = kind === 0 ? [0, 0, -.12] : kind === 1 ? [bs * .3, 0, -.42] : [bs * .18, 0, -.55], pp = pitchPath(rel, E, B);
    const M = [E[0] * .95, -1.0, E[2] - .05], contact = ['foul', 'hit', 'hr', 'weak', 'bunt'].includes(res), swing = (contact && res !== 'bunt') || res === 'whiff';
    const pull = (R() < .65 ? 1 : -1) * (lefty ? 1 : -1);
    const post = res === 'foul' ? { T: .7, to: [(R() < .5 ? -1 : 1) * (4 + R() * 6), -24, 10], H: 4 } : res === 'hit' ? { T: .9, to: [pull * 16, 60, 2], H: 3 } : res === 'hr' ? { T: 1.5, to: [pull * 24, 110, 30], H: 30 } : res === 'weak' ? { T: .9, to: [pull * 5, 22, 0], H: 0, roll: true } : res === 'bunt' ? { T: .8, to: [pull * 3, 7, 0], H: 0, roll: true } : res === 'hbp' ? { T: .45, to: [E[0] * 1.25, .6, 0], H: .3 } : null;
    const tEnd = tC + (contact ? Math.min(1.3, post.T + .3) : .8);
    const ballAt = t => {
      if (t < tRel) return null; if (t <= tC) return pp((t - tRel) / (tC - tRel));
      if (!post) return t < tC + .06 ? L3(E, M, (t - tC) / .06) : (t < tEnd ? M : M);
      const u = clamp((t - tC) / post.T, 0, 1), p = L3(E, post.to, post.roll ? 1 - Math.pow(1 - u, 2) : u); if (post.roll) p[2] = Math.abs(Math.sin(u * Math.PI * 3)) * .4 * (1 - u); else p[2] += post.H * 4 * u * (1 - u);
      return p;
    };
    return { kind: 'pitch', sp, tW, tRel, tC, swing, end: tEnd - tW, s: t => t - tW, g: x => x + tW, ballAt, M, E, res };
  }
  function pitchActors(B, t, cm, out) {
    const sp = B.sp, lefty = !!sp.lefty, ball = B.ballAt(t);
    figItems({ pos: PIT_POS, face: [0, -1], pose: pitcherPose(t, B.tRel), mir: !!sp.pL, col: sp.pcol || '#555', top: 'cap', glove: true, num: sp.pno }, cm, out, 0);
    const tgt = B.res === 'hbp' ? null : (ball && t > B.tRel && ball[1] < 4 && t < B.tC + .1 ? ball : B.M), pos = [0, -1.6], lh = tgt ? toLocal(tgt, pos, [0, 1], false) : null, h = lh ? reachTo(CROUCH.lS, lh, .62) : CROUCH.lH;
    figItems({ pos, face: [0, 1], pose: t > B.tRel - .6 ? ov(CROUCH, { lH: h, lE: L3(CROUCH.lS, h, .5) }) : CROUCH, col: sp.pcol || '#555', top: 'mask', glove: true }, cm, out, 0);
    const uPose = B.res === 'look' ? keyed([[B.tC + .2, UMP], [B.tC + .45, UMPCALL], [B.tC + .6, UMPPUNCH]], t) : UMP;
    figItems({ pos: [0, -2.9], face: [0, 1], pose: uPose, col: '#24282f', pants: '#3b4049', top: 'ump' }, cm, out, 0);
    if (['ball', 'look', 'whiff'].includes(B.res)) popItem(cm, B.M, (t - B.tC) / .22, out);
    const load = ss((t - (B.tC - .62)) / .34), sw = B.swing ? clamp((t - (B.tC - .16)) / .34, 0, 1) : 0, bp = batPose(load, sw, t);
    figItems({ pos: [BAT_X(lefty), 0.05], face: [lefty ? -1 : 1, 0], pose: bp.p, mir: lefty, col: sp.bcol || '#555', top: 'helm', bat: bp.bat }, cm, out, 0);
    if (ball) ballItem(cm, ball, t > B.tRel + .03 ? B.ballAt(t - .04) : null, out, 1.1);
  }

  /* ---------------- 그리기·재생 ---------------- */
  const scenes = new Map(); let seq = 0, raf = 0;
  const reduce = () => { try { return !!(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  function add(sc) { const key = 'k' + (++seq); scenes.set(key, sc); while (scenes.size > 10) scenes.delete(scenes.keys().next().value); return key; }
  /* 중계 카메라 느낌: 투구 동안 천천히 당겨 잡고(줌), 손으로 든 듯 아주 작게 흔들린다. 2D 변환이라 배경 캐시를 그대로 쓴다 */
  let ZM = { z: 1, dx: 0, dy: 0 };
  const camFeel = (t, t0, punch) => { const u = ss(clamp((t - t0) / 1.3, 0, 1)), z = 1.03 + .07 * u + (punch || 0), d = (z - 1) * .35; return { z, dx: Math.sin(t * .9) * .006 * d / .04, dy: Math.sin(t * 1.3 + 1) * .004 * d / .04 }; };
  function setZ(ctx, k, v, W, H) { const z = ZM.z, cx = W / 2, cy = H / 2; ctx.setTransform(k * z, 0, 0, k * z, (-v.x * k - cx) * z + cx + ZM.dx * W, (-v.y * k - cy) * z + cy + ZM.dy * H); }
  function draw(sc, cv, el) {
    /* 타석 전체 재생: 앞선 공들은 투구 시점 화면(경기장 캔버스 비율)으로 빠르게 보여 주고, 그다음 결과 장면 */
    const pi = sc.pre && sc.pre.length && el < sc.P ? sc.pre.findIndex(q => el < q.at + q.dur) : -1, pq = pi >= 0 ? sc.pre[pi] : null; if (sc.pre && sc.pre.length && !pq) el -= sc.P;
    const ctx = cv.getContext('2d'); if (!ctx) return true; const v = pq ? VIEW.pw : VIEW[sc.view], W = cv.width, H = cv.height, k = W / v.w;
    GLS = (!NOGL || sc.view === 'pitch' || !!pq) && !(typeof self !== 'undefined' && self.KBO_NOGL) && typeof KBOBody !== 'undefined' && KBOBody.available() ? { W, H: Math.max(1, Math.round(v.h * k)), v, k, day: !!sc.spec.day, cm: null, dmax: 0 } : null;
    ZM = { z: 1, dx: 0, dy: 0 }; ctx.setTransform(k, 0, 0, k, -v.x * k, -v.y * k); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const day = !!sc.spec.day, out = []; let done = false;
    if (pq) {
      const B = pq.B, t = B.tRel - PRE_LEAD + (el - pq.at), cm = cam(CFC.pos, [0, 0, 0.75], CFC.fl, v.cx, v.cy);
      ZM = camFeel(t, B.tW, 0); bgCached(ctx, cm, { day, dense: true, v, vn: 'pw' }, 'cfpw', W, H, k); setZ(ctx, k, v, W, H);
      const zq = [[-.216, .2, .48], [.216, .2, .48], [.216, .2, 1.05], [-.216, .2, 1.05]].map(cm.P); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = .7; ctx.beginPath(); zq.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
      pitchActors(B, t, cm, out);
    } else if (sc.view === 'pitch') {
      const B = sc.B, t = !B.res ? B.tW : Math.min(B.g(el), B.g(B.end)); done = el >= B.end; const cm = cam(CFC.pos, [0, 0, 0.75], CFC.fl, v.cx, v.cy);   /* 수 싸움 화면은 작으므로 더 당겨서 투수·타자를 크게 */
      ZM = camFeel(t, B.tW, 0); bgCached(ctx, cm, { day, dense: true, v, vn: 'p' }, 'cfp', W, H, k); setZ(ctx, k, v, W, H);
      const zq = [[-.216, .2, .48], [.216, .2, .48], [.216, .2, 1.05], [-.216, .2, 1.05]].map(cm.P); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = .7; ctx.beginPath(); zq.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
      pitchActors(B, t, cm, out);
    } else if (sc.B && el < sc.B.end + 0.5) {
      const B = sc.B, t = B.g(Math.min(el, B.end)); const cc = camAt(B, t, v);
      if (cc.key === 'cf') ZM = camFeel(t, B.tW, 0);
      if (cc.key) bgCached(ctx, cc.c, { day, dense: !!cc.dense, v, vn: 'f' }, cc.key, W, H, k); else drawBg(ctx, cc.c, { day, dense: false, v });
      if (cc.key === 'cf') setZ(ctx, k, v, W, H);
      fieldActors(B, t, cc.c, out, cc.key === 'cf' ? 0 : 16);
    } else {
      const cm = cam(CAN.pos, CAN.tgt, CAN.fl, v.cx, v.cy); bgCached(ctx, cm, { day, dense: false, v, vn: 'f' }, 'can', W, H, k);
      idleActors(sc.B ? sc.spec.after || {} : sc.spec, cm, out, 16); done = true;
    }
    out.sort((a, b) => b.d - a.d);
    const img = GLS && GLS.cm ? KBOBody.end() : null;
    if (img) { const pre = it => it.gr || it.d > GLS.dmax + 3; for (const it of out) if (pre(it)) it.f(ctx); ctx.drawImage(img, v.x, v.y, v.w, GLS.H / k); for (const it of out) if (!pre(it)) it.f(ctx); }
    else for (const it of out) it.f(ctx);
    GLS = null; return done;
  }
  /* 적응형 화질: 프레임이 자주 밀리는 기기(느린 휴대폰)에서는 캔버스 해상도를 낮추고, 그래도 느리면 3D 몸을 끄고 2D 그림으로 그린다 */
  /* 화면을 다시 만든 직후(mount)의 프레임은 재지 않고, 다시 부드러워지면 화질을 되돌린다. 가까이 비추는 투구 화면(작은 캔버스)은 항상 3D·높은 해상도 */
  let QMAX = 2, ema = 16.7, lastF = 0, good = 0, glTry = 0, upTry = 0;
  function size(cv, pv) { const r = cv.getBoundingClientRect(); if (!r.width) return false; const dpr = Math.min(pv ? Math.max(QMAX, 1.75) : QMAX, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } return true; }
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  function resizeAll() { for (const sc of scenes.values()) if (sc.cv && sc.cv.isConnected) size(sc.cv, sc.view === 'pitch'); }
  function frame() {
    raf = 0; let more = false; const tn = now(); if (lastF && tn - lastF < 120) { ema = ema * .9 + (tn - lastF) * .1; if (ema > 24 && QMAX > 1) { QMAX = Math.max(1, QMAX - .5); ema = 16.7; good = 0; resizeAll(); } else if (ema > 26 && QMAX <= 1 && !NOGL) { NOGL = true; ema = 16.7; good = 0; } else if (ema < 18.5) { if (++good > 150) { good = 0; if (NOGL && glTry < 2) { NOGL = false; glTry++; ema = 16.7; } else if (!NOGL && QMAX < 2 && upTry < 3) { QMAX = Math.min(2, QMAX + .5); upTry++; ema = 16.7; resizeAll(); } } } } lastF = tn;
    for (const sc of scenes.values()) { if (!sc.cv || !sc.cv.isConnected || sc.fin) continue; const el = reduce() ? 1e9 : (now() - sc.t0) / 1000; if (draw(sc, sc.cv, el)) sc.fin = true; else more = true; }
    if (more) raf = requestAnimationFrame(frame); else lastF = 0;
  }
  function mount(root) {
    if (!root || !root.querySelectorAll) return; let any = false;
    root.querySelectorAll('canvas.kcast').forEach(cv => {
      const sc = scenes.get(cv.dataset.cast); if (!sc || !size(cv, sc.view === 'pitch')) return; if (sc.t0 === null) sc.t0 = now(); sc.cv = cv; sc.fin = false;
      const el = reduce() ? 1e9 : (now() - sc.t0) / 1000; if (draw(sc, cv, el)) sc.fin = true; else any = true;
    });
    lastF = 0; if (any && !raf && typeof requestAnimationFrame !== 'undefined') raf = requestAnimationFrame(frame);
  }
  /* 공개: 한 타석 연출. 반환 { key, s(게임 시각 → 화면 초), end(화면 초) } */
  /* spec.pre: 결과 공 앞의 투구들 [{kind, res, seed}] — 공마다 PRE_LEAD+tC+PRE_TAIL초. 반환 s·end는 이 앞부분만큼 밀린 시각, preAt은 공마다 판정이 보이는 시각 */
  function field(spec) {
    const B = fieldBuild(spec); let P = 0;
    const pre = (spec.pre || []).map(q => { const Bp = pitchBuild({ kind: q.kind, res: q.res, seed: q.seed, lefty: spec.lefty, pL: spec.pL, bcol: spec.bc, pcol: spec.fc, pno: spec.pno, day: spec.day }), dur = PRE_LEAD + Bp.tC + (['foul', 'bunt'].includes(q.res) ? PRE_TAIL + .15 : PRE_TAIL), o = { B: Bp, at: P, dur }; P += dur; return o; });
    const key = add({ view: 'field', spec, B, t0: null, pre, P });
    return { key, s: t => P + B.s(t), end: P + B.end, inPlay: B.inPlay, P, preAt: pre.map(o => o.at + PRE_LEAD + o.B.tC + .05) };
  }
  function idle(spec) { const sig = JSON.stringify(spec); for (const [k, sc] of scenes) if (sc.sig === sig && !sc.B) return k; return add({ view: 'field', spec, sig, t0: null }); }
  function pitch(spec) { const B = pitchBuild(spec); if (!spec.anim) { const sig = 'p' + JSON.stringify(spec); for (const [k, sc] of scenes) if (sc.sig === sig) return { key: k, contact: B.s(B.tC), end: B.end }; return { key: add({ view: 'pitch', spec, B, sig, t0: -1e9 }), contact: B.s(B.tC), end: B.end }; } return { key: add({ view: 'pitch', spec, B, t0: null }), contact: B.s(B.tC), end: B.end }; }
  function running(key) { const sc = scenes.get(key); return !!(sc && sc.B && sc.t0 !== null && !sc.fin); }
  return { field, idle, pitch, pitchLoc, mount, running, VIEW };
});
