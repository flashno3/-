/* 선수 성적 이력(2018~2026 KBO 1군 + 게임 시즌)으로 성장 정점·노화 속도 보정
 *  - 데이터: gamedata 의 p.yh = [연도, 타석(타자수), 리그 대비 비율 k·bb·hr·babip(·xbh)] — 연도별 리그 합계(KBO 팀 기록)로 나눈 값.
 *  - 시즌 OVR 환산: 비율 × 게임 리그 평균(calib.lb)을 표본 크기로 리그 평균 쪽으로 당긴 뒤(사전 표본 150) 지금 선수의 나머지 능력(수비·주루 등)과 합쳐 OVR 공식에 넣는다.
 *    → p.oh = [{y, o, n}] (연도, 시즌 OVR 환산, 타석/타자수). 게임 시즌이 끝날 때마다 그 시즌 OVR 을 이어 붙인다(최근 10개).
 *  - 나이 곡선: 이력에서 연속 두 시즌(둘 다 150 이상) OVR 변화의 나이별 평균(±1세 평활) = '보통 선수의 변화'.
 *  - 나이 곡선은 나이별 평균을 2차식으로 매끄럽게 맞춘 값(20~39세).
 *  - 초과 추세 = (이력 기울기 − 곡선 기대 기울기) × τ²/(τ²+표준오차²) — 시즌 성적이 들쭉날쭉할수록(투수, 짧은 이력) 크게 줄인다(τ 1.5 OVR/년 ⚠).
 *  - 어린 선수(25세 이하, 시작 시 1회): 정점 += 초과 추세 × 1.5 (±4 제한).
 *  - 중견(26~32세): 이력의 들쭉날쭉함(추세선 잔차 표준편차 ÷ 리그 중앙값)을 해마다 변동 폭에 곱함(0.75~1.25).
 *  - 고참(31세 이상, 하락할 때): 상위권 완화 기준을 '지금 OVR' → '지금 OVR 절반 + 통산 수준 절반'으로, 최근 4시즌 초과 추세 1당 하락 ∓10%(0.8~1.25).
 *  ⚠ 계수(사전 표본 150·1.5·±4·0.06 등)는 게임 가정. 생존 편향(지금 현역인 선수만 이력이 있음)으로 나이 곡선의 고령 하락이 실제보다 완만할 수 있다. 구장 효과는 보정하지 않음.
 *  이력이 없는 선수(신인·외국인·가상 선수)는 예전 규칙 그대로. 경기 엔진·당일 경기는 건드리지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { League, clamp } = LG;
  const proto = League.prototype;
  const N0 = 150, NMIN = 50, PAIR = 150, YOUNG_K = 1.5, YOUNG_CAP = 4, VET_K = 0.1, KEEP = 10, TAU = 1.5;   // TAU: 선수 간 '진짜' 초과 추세의 표준편차(연 OVR, ⚠ 가정)
  const KB = ['k', 'bb', 'hr', 'babip', 'xbh'], KP = ['k', 'bb', 'hr', 'babip'];
  /* 한 시즌 비율 → OVR 환산 */
  proto.seasonOvr = function (p, row) {
    const lb = this.S.calib.lb, ks = p.type === 'B' ? KB : KP, n = row[1], q = Object.assign({}, p.p);
    ks.forEach((k, i) => { const rel = row[2 + i]; if (rel === null || rel === undefined || !(lb[k] > 0)) return; q[k] = (rel * lb[k] * n + lb[k] * N0) / (n + N0); });
    return this.ovr(Object.assign({}, p, { p: q }));
  };
  proto._histInit = function () {
    const S = this.S; if (S.hist) return S.hist;
    for (const id in S.players) { const p = S.players[id]; if (!p.yh) continue; p.oh = p.yh.map(r => ({ y: r[0], o: this.seasonOvr(p, r), n: r[1] })); delete p.yh; }
    const curve = { B: {}, P: {} }, sds = { B: [], P: [] };
    for (const t of ['B', 'P']) {
      const acc = {};
      for (const id in S.players) {
        const p = S.players[id]; if (p.type !== t || !p.oh) continue;
        for (let i = 1; i < p.oh.length; i++) { const a = p.oh[i - 1], b = p.oh[i]; if (b.y !== a.y + 1 || a.n < PAIR || b.n < PAIR) continue; const ag = p.age - (S.year - b.y), w = Math.min(a.n, b.n); const c = acc[ag] || (acc[ag] = { s: 0, w: 0, n: 0 }); c.s += w * (b.o - a.o); c.w += w; c.n++; }
        const sd = this._histResSd(p); if (sd !== null) sds[t].push(sd);
      }
      /* 나이별 평균 변화 → 2차식 가중 최소제곱(20~39세 구간, 바깥은 끝값 유지): Δ = c0 + c1·(나이−28) + c2·(나이−28)² */
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], V = [0, 0, 0]; let np = 0;
      for (const k in acc) { const ag = +k; if (ag < 20 || ag > 39) continue; const c = acc[k], x = ag - 28, f = [1, x, x * x], m = c.s / c.w; np += c.n; for (let i = 0; i < 3; i++) { V[i] += c.w * f[i] * m; for (let j = 0; j < 3; j++) M[i][j] += c.w * f[i] * f[j]; } }
      const sol = np >= 30 ? solve3(M, V) : null;
      if (sol) for (let ag = 18; ag <= 42; ag++) { const x = clamp(ag, 20, 39) - 28; curve[t][ag] = Math.round((sol[0] + sol[1] * x + sol[2] * x * x) * 100) / 100; }
      sds[t].sort((a, b) => a - b);
    }
    S.hist = { curve, sdMed: { B: sds.B.length ? sds.B[sds.B.length >> 1] : null, P: sds.P.length ? sds.P[sds.P.length >> 1] : null } };
    return S.hist;
  };
  function solve3(A, b) { const m = A.map((r, i) => r.concat([b[i]])); for (let i = 0; i < 3; i++) { let pv = i; for (let r = i + 1; r < 3; r++) if (Math.abs(m[r][i]) > Math.abs(m[pv][i])) pv = r; [m[i], m[pv]] = [m[pv], m[i]]; if (Math.abs(m[i][i]) < 1e-12) return null; for (let r = 0; r < 3; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c < 4; c++) m[r][c] -= f * m[i][c]; } } return [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]]; }
  const pts = p => (p.oh || []).filter(x => x.n >= NMIN);
  /* 가중 기울기(연 OVR) — 신뢰 가중 w = n/(n+N0) */
  const fit = a => { let sw = 0, sx = 0, sy = 0; for (const x of a) { const w = x.n / (x.n + N0); sw += w; sx += w * x.y; sy += w * x.o; } if (a.length < 2 || !sw) return null; const mx = sx / sw, my = sy / sw; let sxx = 0, sxy = 0; for (const x of a) { const w = x.n / (x.n + N0); sxx += w * (x.y - mx) ** 2; sxy += w * (x.y - mx) * (x.o - my); } if (sxx < 0.5) return null; const b = sxy / sxx; return { b, a: my - b * mx, sw, sxx }; };
  proto._histResSd = function (p) { const a = pts(p); if (a.length < 4) return null; const f = fit(a); if (!f) return null; let s = 0, w = 0; for (const x of a) { const ww = x.n / (x.n + N0); s += ww * (x.o - (f.a + f.b * x.y)) ** 2; w += ww; } return Math.sqrt(s / w); };
  proto._histExpSlope = function (p, ys) { const H = this._histInit(), c = H.curve[p.type]; if (!ys.length) return 0; let s = 0; for (const y of ys) s += c[p.age - (this.S.year - y)] || 0; return s / ys.length; };
  /* 초과 추세: 관측 기울기 − 같은 나이대 보통 선수의 기울기 */
  proto.histTrend = function (p, last) {
    let a = pts(p); if (last) a = a.slice(-last); const f = fit(a); if (!f) return null;
    const ys = []; for (let i = 1; i < a.length; i++) for (let y = a[i - 1].y + 1; y <= a[i].y; y++) ys.push(y);
    const H = this._histInit(), sd = H.sdMed[p.type] || 6, se2 = sd * sd / f.sxx, shr = TAU * TAU / (TAU * TAU + se2), ex = f.b - this._histExpSlope(p, ys);   // 기울기 표준오차² = 시즌 잔차 분산(리그 중앙값) / Σw(연도 편차)²
    return { obs: Math.round(f.b * 100) / 100, exp: Math.round(this._histExpSlope(p, ys) * 100) / 100, ex: Math.round(ex * 100) / 100, rel: Math.round(shr * 100) / 100, post: Math.round(ex * shr * 100) / 100, n: a.length };
  };
  proto.histPeakAdj = function (p) { const t = this.histTrend(p); if (!t) return 0; return Math.round(clamp(t.post * YOUNG_K, -YOUNG_CAP, YOUNG_CAP) * 10) / 10; };
  proto.histNoiseMul = function (p) { const H = this._histInit(), sd = this._histResSd(p), m = H.sdMed[p.type]; if (sd === null || !m) return 1; return clamp(sd / m, 0.75, 1.25); };
  proto.histLevel = function (p) { const a = pts(p); if (!a.length) return null; let s = 0, w = 0; for (const x of a) { const ww = x.n / (x.n + N0) * Math.pow(0.85, this.S.year - x.y); s += ww * x.o; w += ww; } return w ? s / w : null; };
  proto.histVetMul = function (p) { const t = this.histTrend(p, 4); if (!t) return 1; return clamp(1 - VET_K * t.post, 0.8, 1.25); };
  /* 시즌 종료 성장 직전: 그 시즌 OVR 을 이력에 붙인다(오프시즌 성장 계산이 최근 시즌까지 보도록) */
  /* 성장 계산(progress) 직전: 지난 시즌을 이력에 붙이고, 이 선수의 보정값을 계산해 둔다(나이가 바뀌기 전 기준) */
  { const o = proto.progress; if (o) proto.progress = function (p, r, play) {
    this._histAppend(p, this._histPlay !== undefined ? this._histPlay : play); const lv = this.histLevel(p); this._hcur = { noise: this.histNoiseMul(p), lv, vet: this.histVetMul(p) };
    try { return o.apply(this, arguments); } finally { this._hcur = null; }
  }; }
  proto._histAppend = function (p, play) {
    if (!p.oh) return; const y = this.S.year; if (p.oh.length && p.oh[p.oh.length - 1].y >= y) return;
    p.oh.push({ y, o: this.ovr(p), n: Math.round(550 * clamp(play === undefined ? 1 : play, 0, 1)) }); if (p.oh.length > KEEP) p.oh.splice(0, p.oh.length - KEEP);
  };
});
