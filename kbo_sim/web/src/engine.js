/* KBO 시뮬레이션 엔진 (engine2.py 의 JavaScript 포팅 + 포스트시즌)
 * - 난수: Python random.Random(seed) 와 동일한 Mersenne Twister (random/choices/shuffle/gauss 동일 알고리즘)
 *   → 같은 시드·같은 데이터면 파이썬 엔진과 정규시즌 결과가 완전히 같다.
 * - 정규시즌 코드는 engine2.py 와 1:1 대응. 포스트시즌/추적(TRACK)은 웹용 추가분(난수 순서에 영향 없음).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KBOEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- Python 호환 난수 ---------------- */
  class PyRandom {
    constructor(seed) {
      this.mt = new Uint32Array(624); this.idx = 624; this.gaussNext = null;
      let a = Math.abs(Math.trunc(seed)); const key = [];
      if (a === 0) key.push(0);
      while (a > 0) { key.push(a % 4294967296); a = Math.floor(a / 4294967296); }
      this._initByArray(key);
    }
    _initGenrand(s) {
      const mt = this.mt; mt[0] = s >>> 0;
      for (let i = 1; i < 624; i++) { const p = mt[i - 1] ^ (mt[i - 1] >>> 30); mt[i] = (Math.imul(1812433253, p) + i) >>> 0; }
      this.idx = 624;
    }
    _initByArray(key) {
      this._initGenrand(19650218);
      const mt = this.mt; let i = 1, j = 0, k = Math.max(624, key.length);
      for (; k > 0; k--) {
        const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
        mt[i] = ((mt[i] ^ Math.imul(p, 1664525)) + key[j] + j) >>> 0;
        i++; j++; if (i >= 624) { mt[0] = mt[623]; i = 1; } if (j >= key.length) j = 0;
      }
      for (k = 623; k > 0; k--) {
        const p = mt[i - 1] ^ (mt[i - 1] >>> 30);
        mt[i] = ((mt[i] ^ Math.imul(p, 1566083941)) - i) >>> 0;
        i++; if (i >= 624) { mt[0] = mt[623]; i = 1; }
      }
      mt[0] = 0x80000000; this.idx = 624;
    }
    _next32() {
      const mt = this.mt;
      if (this.idx >= 624) {
        for (let kk = 0; kk < 624; kk++) {
          const y = (mt[kk] & 0x80000000) | (mt[(kk + 1) % 624] & 0x7fffffff);
          mt[kk] = (mt[(kk + 397) % 624] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0)) >>> 0;
        }
        this.idx = 0;
      }
      let y = mt[this.idx++];
      y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18;
      return y >>> 0;
    }
    random() { const a = this._next32() >>> 5, b = this._next32() >>> 6; return (a * 67108864 + b) / 9007199254740992; }
    getrandbits(k) { return this._next32() >>> (32 - k); }
    randbelow(n) { const k = 32 - Math.clz32(n); let r = this.getrandbits(k); while (r >= n) r = this.getrandbits(k); return r; }
    shuffle(x) { for (let i = x.length - 1; i >= 1; i--) { const j = this.randbelow(i + 1); const t = x[i]; x[i] = x[j]; x[j] = t; } }
    gauss(mu, sigma) {
      let z = this.gaussNext; this.gaussNext = null;
      if (z === null) {
        const x2pi = this.random() * 6.283185307179586;
        const g2rad = Math.sqrt(-2.0 * Math.log(1.0 - this.random()));
        z = Math.cos(x2pi) * g2rad; this.gaussNext = Math.sin(x2pi) * g2rad;
      }
      return mu + z * sigma;
    }
    /* random.choices(population, weights)[0] */
    choice(pop, weights) {
      const n = pop.length, cum = new Array(n); let s = 0;
      for (let i = 0; i < n; i++) { s += weights[i]; cum[i] = s; }
      const total = s + 0.0; if (!(total > 0)) throw new Error('total of weights must be greater than zero');
      const x = this.random() * total; let lo = 0, hi = n - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (x < cum[mid]) hi = mid; else lo = mid + 1; }
      return pop[lo];
    }
  }

  /* ---------------- 상수 ---------------- */
  const TEAMS = ['Bears', 'Dinos', 'Eagles', 'Giants', 'Heroes', 'Landers', 'Lions', 'Tigers', 'Twins', 'Wiz'];
  const PARKNAME = { Bears: '잠실', Twins: '잠실', Heroes: '고척', Landers: '문학', Wiz: '수원', Eagles: '대전', Tigers: '광주', Giants: '사직', Dinos: '창원', Lions: '대구' };
  const ORDER = ['C', 'SS', 'CF', '2B', '3B', '1B', 'LF', 'RF'];
  const WD = { '2B': .18, 'SS': .22, '3B': .16, '1B': .07, 'LF': .10, 'CF': .17, 'RF': .10 };
  const ENV = { gdp: 0.185, sf: 0.40, adv13: 0.33, sc2on1: 0.65, sc1on2: 0.48, roe: 0.016, hrs: 0.88, bbs: 1.02, hfa: 0.0075, tto: [[1.0806, 0.9732, 0.9183, 0.9826], [0.9766, 1.0092, 1.0495, 0.9969], [0.9189, 1.0248, 1.0495, 1.0280]], wp: 0.0215, pb: 0.00288, bk: 0.00098, ea: 0.01955, sb_mult: 1.6, prod: 0.30 };
  /* 주자 있을 때 타석 전 진루 사건(한 난수로 구간 판정 → 폭투 결과·난수 흐름은 그대로): 폭투 wp · 포일 pb · 보크 bk · 주자 진루 실책 ea. 빈도는 2026 실측 팀 경기당 폭투 0.424·포일 0.056·보크 0.019·실책 0.673 중 타자 출루 실책(엔진 ROE 0.293)을 뺀 0.38을 폭투 기회와 같은 비율로 환산. 진루 실책은 상황·진루 폭 자료가 없어 모든 주자 한 베이스 진루로 단순화(⚠) */
  /* 홈 어드밴티지(ENV.hfa): 홈팀 타자는 타구 질·홈런·볼넷을 올리고 원정팀은 같은 폭만큼 내린다(리그 평균 불변, 홈 승률 보정). 3바퀴째 효과(ENV.tto): 선발 투수를 상대하는 누적 타자 수(1~9 · 10~18 · 19~)별 삼진·볼넷·홈런·BABIP 배율 [k, bb, hr, babip] */
  const homeMod = sgn => ENV.hfa ? { babip: 1 + sgn * ENV.hfa, hr: 1 + sgn * 2.5 * ENV.hfa, bb: 1 + sgn * 0.5 * ENV.hfa } : null;   // sgn +1 홈 / −1 원정(리그 평균은 그대로, 홈-원정 격차만 만든다)
  const mulMod = (a, t) => Object.assign({}, a, { k: (a && a.k || 1) * t[0], bb: (a && a.bb || 1) * t[1], hr: (a && a.hr || 1) * t[2], babip: (a && a.babip || 1) * t[3] });   // 다른 보정 항목(mod.hbp 등)은 그대로 둔다
  const K2 = 0.004, BOFF = 0.003;
  /* 낯선 포지션(경험 0) 추가 손해 — 범위·실책 페널티 위에 더해 시즌 손해가 포수 35·유격 25·2루·중견 18·3루 14·우익 8·좌익 7·1루 4점 정도가 되도록 맞춘 값(⚠ 게임 가정). 내 팀 경기(penal)에만 적용 */
  const POSPX = { C: 2.31, SS: 1.17, '2B': 0.67, CF: 0.97, '3B': 0.64, RF: 0.48, LF: 0.39, '1B': 0.17 };
  // 좌우 매치업(플래툰). 단위 u: 타자 입장에서 유리할수록 +. 타자 유형별 평균 노출(투수 우투 약 72%)을 빼서 리그 평균은 변하지 않게 맞춘다.
  const PL = { dk: -0.07, dbb: 0.035, dhr: 0.16, dbabip: 0.02 };
  const platoonUnit = (bh, ph) => { if (!bh || !ph) return null; if (bh === 'S') return 0.03; if (bh === 'L') return ph === 'R' ? 0.28 : -0.72; return ph === 'L' ? 0.36 : -0.14; };
  /* 선수별 상성 배수(pls, 리그 평균 1): 실제 좌우 기록(2024~2026)을 리그 평균 쪽으로 축소 추정한 값. 없으면 1(기존과 같음) */
  const platoonMod = (b, p) => { const u0 = platoonUnit(b.hand, p.hand), u = u0 === null ? null : u0 * (b.pls || 1) * (p.pls || 1); return u === null ? null : { u, k: 1 + PL.dk * u, bb: 1 + PL.dbb * u, hr: 1 + PL.dhr * u, babip: 1 + PL.dbabip * u }; };
  // 감독 작전: 타석 확률 배수(트레이드오프가 있다)
  /* 감독 작전 배율(⚠ 게임 밸런스 값). 모든 타석에 계속 켜 두면 손해이고 상황에 맞게 써야 이득이 되도록 맞췄다(game/ASSUMPTIONS.md 「작전 효과 밸런스」).
   * 신중: 공을 오래 봐 볼넷↑ 대신 투스트라이크에 몰려 삼진↑. 컨택: 삼진↓ 대신 타구가 약해져 홈런·안타↓(3루 주자 땅볼·뜬공 득점↑는 _mods). */
  const BAT_APP = { normal: null, contact: { k: 0.86, hr: 0.75, babip: 0.985, bb: 0.94 }, power: { k: 1.10, hr: 1.15, babip: 0.985, bb: 0.98 }, patient: { bb: 1.15, k: 1.07, hr: 0.94, babip: 0.99 } };
  const PIT_APP = { normal: null, attack: { bb: 0.80, k: 0.97, hr: 1.09, babip: 1.02 }, careful: { bb: 1.15, hr: 0.90, k: 0.99, babip: 0.995 }, strikeout: { k: 1.08, bb: 1.10, hr: 1.04 } };
  const STINT = {
    'Matt Davidson 데이비슨': [['Dinos', 1, 60, 0.93], ['Heroes', 61, 144, 0.81]],
    'Ju-suk Ha 하주석': [['Eagles', 1, 95, 0.25], ['Tigers', 96, 144, 0.96]],
    'Ah-seop Son 손아섭': [['Bears', 1, 144, 54 / 144]], 'Seung Min Ryu 류승민': [['Bears', 1, 144, 43 / 144]],
    'Jeong-bum Lee 이정범': [['Wiz', 1, 144, 9 / 144]]
  };
  const PMOVE = { 'Hyeong-beom Lee 이형범': [['Tigers', 1, 95], ['Eagles', 96, 144]] };
  const odds = p => p / (1 - p);
  const comb = (pb, pp, pl) => { const o = odds(pb) * odds(pp) / odds(pl); return o / (1 + o); };

  /* ---------------- 엔진 ---------------- */
  function createEngine(DATA, modeKey) {
    const M = DATA.modes[modeKey], SH = DATA.shared, F = SH.fielding;
    const LB = M.league_bat, TEAMDEF = M.team_def, ERRLG = F.lg.err, SHARE = F.lg.share, CSLG = F.lg.cs;
    const PFS = {}; for (const t of Object.keys(M.pf)) PFS[t] = M.pf[t];   // 1군 10개 구단 + (있다면) 퓨처스 전용 구단
    let CURPF = PFS.Bears;

    class Bat {
      constructor(x) {
        this.name = x.name; this.key = x.key; this.id = x.id !== undefined ? x.id : x.key; this.p = x.p; this.PA = x.PA; this.G = x.G; this.team = x.team; this.hand = x.hand || null; this.pls = x.pls || 1;
        const p = this.p;
        this.obp = p.bb + p.hbp + p.hr + (1 - p.k - p.bb - p.hbp - p.hr) * p.babip * 0.97;
        this.slg = this.obp + 2 * p.hr + p.babip * p.xbh * 0.5;
        const dj = SH.defense[this.key] || {};
        this.gs = {}; let gsum = 0;
        for (const pos in dj) { this.gs[pos] = dj[pos][1]; gsum += dj[pos][1]; }
        const starts = Math.min(x.G, x.PA / 4.15);
        this.dh = Math.max(0.0, starts - gsum);
        this.fr = F.players[this.key] || {};
        const c = F.catchers[this.key]; this.cs = c ? c.cs_reg : CSLG;
        const st = M.noStint ? null : STINT[this.name];
        this.stints = st ? st : [[x.team, 1, 144, Math.min(1.0, Math.min(x.G, x.PA / 4.15) / 144)]];
      }
    }
    class Pit {
      constructor(x) {
        this.name = x.name; this.id = x.id !== undefined ? x.id : x.name; this.p = x.p; this.GS = x.GS; this.G = x.G; this.IP = x.IP; this.team = x.team; this.stamina = x.stamina; this.hand = x.hand || null; this.pls = x.pls || 1;
        this.ipgs = x.ip_per_start || 5.0; this.relief_ip = Math.max(x.IP - this.ipgs * x.GS, 0.0);
      }
    }
    const bats = M.batters.map(x => new Bat(x));
    const pits = M.pitchers.map(x => new Pit(x));
    const batById = {}, pitById = {}; for (const b of bats) batById[b.id] = b; for (const p of pits) pitById[p.id] = p;
    const BYT = {}; for (const t of TEAMS) BYT[t] = [];
    for (const b of bats) for (const [t, a, z, pr] of b.stints) { (BYT[t] = BYT[t] || []).push([b, a, z, pr]); }

    function staff(team, g) {
      const S = pits.filter(p => p.team === team);
      for (const p of pits) if (!M.noStint) for (const [t, a, z] of (PMOVE[p.name] || [])) if (t === team && a <= g && g <= z) S.push(p);
      return S;
    }

    function lineup(team, g, rng, post) {
      const cand = [];
      for (const [b, a, z, pr] of BYT[team]) {
        if (a <= g && g <= z && rng.random() < (post ? (pr >= 0.8 ? 1.0 : pr * 0.6) : pr)) cand.push(b);
      }
      if (cand.length < 10) {
        const pool = [];
        for (const [b, a, z, pr] of BYT[team]) if (a <= g && g <= z && !cand.includes(b)) pool.push([b, pr]);
        while (cand.length < 10 && pool.length) {
          const i = rng.choice(pool.map((_, k) => k), pool.map(q => Math.max(q[1] || 0, 0.02)));
          cand.push(pool.splice(i, 1)[0][0]);
        }
      }
      const used = new Set(); const assign = [];
      let el = cand.filter(b => b.dh > 0.5), dhb = null;
      if (el.length) { dhb = rng.choice(el, el.map(b => b.dh)); used.add(dhb.key); }
      for (const pos of ORDER) {
        let e2 = cand.filter(b => !used.has(b.key) && (b.gs[pos] || 0) > 0);
        if (!e2.length) e2 = cand.filter(b => !used.has(b.key));
        const w = e2.map(b => (b.gs[pos] || 0) + 0.3);
        const b = rng.choice(e2, w); used.add(b.key); assign.push([b, pos]);
      }
      if (dhb === null) {
        let e3 = cand.filter(b => !used.has(b.key)); if (!e3.length) e3 = assign.map(a => a[0]);
        const wp = e3.map(x => x.PA > 0 ? x.PA : 0); dhb = rng.choice(e3, wp.some(v => v > 0) ? wp : wp.map(() => 1));   // 후보 모두 타석 기록이 없으면(신인·가상 선수) 균등 — 기존 결과는 그대로
      }
      const L = assign.map(a => a[0]).concat([dhb]);
      L.sort((x, y) => -(x.obp * 2 + x.slg) - -(y.obp * 2 + y.slg));
      return [[L[3], L[1], L[0], L[2], L[4], L[5], L[6], L[7], L[8]], assign];
    }

    function defMods(team, assign, penal) {
      let s = 0.0, e = 0.0, wsum = 0.0, cs = CSLG;
      for (const [b, pos] of assign) {
        let fr = b.fr[pos];
        if (penal && !fr && !((b.gs[pos] || 0) > 0)) { const PR = { SS: 22, '2B': 26, '3B': 28, CF: 24, LF: 36, RF: 36, '1B': 44, C: 40 }, PE = { SS: 2.2, '2B': 2.2, '3B': 2.2, CF: 1.8, LF: 1.5, RF: 1.5, '1B': 1.2, C: 1.6 }; fr = { range: PR[pos] || 40, err_reg: ERRLG[pos] * (PE[pos] || 1.6), pen: true, px: POSPX[pos] || 0 }; }
        if (penal && fr && fr.px) s -= fr.px;   // 낯선 포지션 추가 손해(타구 처리 판단·송구·포구 전반): 범위 1단위 = 시즌 약 11.4점. 감독 모드 game/src/league.js POSPX와 같은 값
        if (pos === 'C') cs = (penal && fr && fr.pen) ? CSLG * 0.55 : b.cs;
        if (pos in WD) {
          const rr = fr ? fr.range : 50, avg = (F.team_avg_range[team][pos] !== undefined ? F.team_avg_range[team][pos] : 50);
          s += WD[pos] * (rr - avg) / 10;
        }
        const er = fr ? fr.err_reg : ERRLG[pos];
        e += SHARE[pos] * er / ERRLG[pos]; wsum += SHARE[pos];
      }
      return [(TEAMDEF[team] !== undefined ? TEAMDEF[team] : 0.0) - K2 * s, e / wsum, cs];
    }

    /* 투구 수 피로: 한계(선발 = 평균 이닝×4.15+3타자, 구원 = 9타자)를 넘긴 타자 수 over 만큼 볼넷·홈런·인플레이 안타↑, 삼진↓ (감독 모드 LiveGame 과 같은 식) */
    const fatMod = (mod, over) => { if (!(over > 0)) return mod; const m = Object.assign({}, mod || {}); m.bb = (m.bb || 1) * (1 + 0.03 * over); m.hr = (m.hr || 1) * (1 + 0.04 * over); m.babip = (m.babip || 1) * (1 + 0.008 * over); m.k = (m.k || 1) * Math.max(0.6, 1 - 0.015 * over); return m; };
    const pitLim = (ss, p) => ss.sp === p ? Math.round((p.ipgs || 5) * 4.15 + 3) : 9;
    function pa(b, p, rng, dm, mod) {
      const bp = b.p, pp = p.p;
      let k = comb(bp.k, pp.k, LB.k), bb = comb(bp.bb, pp.bb, LB.bb) * ENV.bbs; const hbp = comb(bp.hbp, pp.hbp, LB.hbp) * (mod && mod.hbp || 1); let hr = comb(bp.hr, pp.hr, LB.hr) * CURPF.hr * ENV.hrs;   /* mod.hbp: 감독 모드 승부처(인플레이 확정 타석)에서만 쓴다 */
      const pm = M.platoon ? platoonMod(b, p) : null;
      if (pm) { k *= pm.k; bb *= pm.bb; hr *= pm.hr; }
      if (mod) { if (mod.k) k *= mod.k; if (mod.bb) bb *= mod.bb; if (mod.hr) hr *= mod.hr; }
      let r = rng.random();
      if (r < k) return 'K'; r -= k;
      if (r < bb) return 'BB'; r -= bb;
      if (r < hbp) return 'HBP'; r -= hbp;
      if (r < hr) return 'HR';
      let babip = comb(bp.babip, pp.babip, LB.babip); babip = comb(babip, LB.babip + dm[0] + BOFF, LB.babip);
      if (pm) babip *= pm.babip;
      if (mod && mod.babip) babip *= mod.babip;
      const xb = bp.xbh, tr = bp.tri;
      const p1 = babip * (1 - xb) * CURPF.b1, p2 = babip * xb * (1 - tr) * CURPF.b2, p3 = babip * xb * tr * CURPF.b3, x = rng.random();
      if (x < p1) return '1B'; if (x < p1 + p2) return '2B'; if (x < p1 + p2 + p3) return '3B';
      if (rng.random() < ENV.roe * dm[1]) return 'ROE';
      return 'OUT';
    }

    /* 타석 결과 확률(읽기 전용): pa()와 같은 식으로 계산한 K·BB·HBP·HR·1B·2B·3B·ROE·OUT 확률. 감독 모드의 경기 전 타순 제안에 쓴다(경기 결과 계산에는 쓰이지 않는다).
     * dm: 수비 보정(defMods 결과 [babip 보정, 실책 비율, 도루저지]), home: 경기를 치르는 홈 구단(구장 효과), mod: 작전 보정(선택) */
    function paProbs(b, p, dm, home, mod) {
      const save = CURPF; if (home && PFS[home]) CURPF = PFS[home];
      try {
        const bp = b.p, pp = p.p;
        let k = comb(bp.k, pp.k, LB.k), bb = comb(bp.bb, pp.bb, LB.bb) * ENV.bbs; const hbp = comb(bp.hbp, pp.hbp, LB.hbp) * (mod && mod.hbp || 1); let hr = comb(bp.hr, pp.hr, LB.hr) * CURPF.hr * ENV.hrs;   /* mod.hbp: 감독 모드 승부처(인플레이 확정 타석)에서만 쓴다 */
        const pm = M.platoon ? platoonMod(b, p) : null;
        if (pm) { k *= pm.k; bb *= pm.bb; hr *= pm.hr; }
        if (mod) { if (mod.k) k *= mod.k; if (mod.bb) bb *= mod.bb; if (mod.hr) hr *= mod.hr; }
        const pK = Math.min(1, k), pBB = Math.min(1 - pK, bb), pHBP = Math.min(1 - pK - pBB, hbp), pHR = Math.min(1 - pK - pBB - pHBP, hr), inplay = Math.max(0, 1 - pK - pBB - pHBP - pHR);
        let babip = comb(bp.babip, pp.babip, LB.babip); babip = comb(babip, LB.babip + dm[0] + BOFF, LB.babip);
        if (pm) babip *= pm.babip;
        if (mod && mod.babip) babip *= mod.babip;
        const xb = bp.xbh, tr = bp.tri, p1 = babip * (1 - xb) * CURPF.b1, p2 = babip * xb * (1 - tr) * CURPF.b2, p3 = babip * xb * tr * CURPF.b3, rest = Math.max(0, 1 - p1 - p2 - p3), roe = Math.min(1, ENV.roe * dm[1]);
        return { K: pK, BB: pBB, HBP: pHBP, HR: pHR, '1B': inplay * p1, '2B': inplay * p2, '3B': inplay * p3, ROE: inplay * rest * roe, OUT: inplay * rest * (1 - roe) };
      } finally { CURPF = save; }
    }

    class StaffState {
      preBF(p) { const f = this.pre && p ? (this.pre.get(p.id) || 0) : 0; return f > 35 ? (f - 35) * 0.4 : 0; }
      constructor(S, rng, sp, fat, pre) {   // fat: Map(id → 피로 0~100, 감독 모드) — 35 이상인 구원은 등판 후보에서 뺀다(남는 구원이 3명 미만이면 덜 지친 순으로 3명)
        const st = S.filter(p => p.GS > 0); let rel = S.filter(p => p.relief_ip > 1);
        if (fat && rel.length) { const f = p => fat.get(p.id) || 0, ok = rel.filter(p => f(p) < 35); rel = ok.length >= 3 ? ok : rel.slice().sort((a, b) => f(a) - f(b)).slice(0, Math.max(3, ok.length)); }
        this.rel = rel.length ? rel : S; this.pre = pre || fat || null;   // pre: 경기 시작 때 피로(0~100) — 35 초과분을 '이미 상대한 타자 수'로 본다(지친 채 등판 = 한계에 빨리 도달)
        this.sp = sp || (st.length ? rng.choice(st, st.map(p => p.GS)) : rng.choice(S, S.map(() => 1)));   // 선발 기록이 있는 투수가 없으면 균등(기존 결과는 그대로)
        this.sp_outs = Math.max(3, Math.trunc(rng.gauss(this.sp.ipgs * 3, 4)));
        this.cur = this.sp; this.o = 0; this.runs = 0; this.rng = rng; this.used = new Set([this.sp.name]);
      }
      endInning() {
        this.o += 3;
        if (this.cur === this.sp) { if (this.o >= this.sp_outs || this.runs >= 6) this.change(); }
        else if (this.o >= 3) this.change();
      }
      change() {
        let el = this.rel.filter(p => !this.used.has(p.name)); if (!el.length) el = this.rel;
        const w = el.map(p => p.relief_ip > 0 ? p.relief_ip : 0); this.cur = this.rng.choice(el, w.some(v => v > 0) ? w : w.map(() => 1)); this.used.add(this.cur.name); this.o = 0;   // 구원 기록이 모두 0이면 균등
      }
    }

    const newStats = () => ({ K: 0, BB: 0, HBP: 0, HR: 0, '1B': 0, '2B': 0, '3B': 0, ROE: 0, OUT: 0, PA: 0, SB: 0, CS: 0, WP: 0, PB: 0, BK: 0, EA: 0, GDP: 0, SF: 0 });
    let PLAYER = {}, PITCH = {};   // 선수별 누적 (난수와 무관)
    const track = (b, e) => { const c = PLAYER[b.id] || (PLAYER[b.id] = { PA: 0, K: 0, BB: 0, HBP: 0, HR: 0, '1B': 0, '2B': 0, '3B': 0, ROE: 0, OUT: 0, SF: 0, RBI: 0, SB: 0, CS: 0 }); c.PA++; c[e]++; return c; };
    const trackRun = (b, k) => { const c = PLAYER[b.id] || (PLAYER[b.id] = { PA: 0, K: 0, BB: 0, HBP: 0, HR: 0, '1B': 0, '2B': 0, '3B': 0, ROE: 0, OUT: 0, SF: 0, RBI: 0, SB: 0, CS: 0 }); c[k]++; };
    const trackP = (p, e, outs, runs, ss, h) => {
      const c = PITCH[p.id] || (PITCH[p.id] = { BF: 0, K: 0, BB: 0, HBP: 0, H: 0, HR: 0, outs: 0, R: 0, ER: 0 });
      if (e) { c.BF++; if (e === 'K') c.K++; else if (e === 'BB') c.BB++; else if (e === 'HBP') c.HBP++; else if (e === 'HR') { c.H++; c.HR++; } else if (e === '1B' || e === '2B' || e === '3B') c.H++; }
      c.outs += outs; c.R += runs; c.ER = (c.ER || 0) + erOf(e, outs, runs, h);
      if (ss && h) noteDec(ss, h, p, outs, runs);
    };
    /* 자책점(난수와 무관 — 경기 결과는 바뀌지 않는다). 반 이닝 상태 h 에 실책 출루 주자(h.ue)·실책 없었다면의 아웃 수(h.xo)·포일/진루 실책 득점(h.urP)을 기록해
       이번 사건의 득점 중 비자책을 뺀다. 비자책 = ① 실책 출루(ROE) 주자의 득점 ② 포일·진루 실책으로 들어온 득점 ③ 실책 출루 타석에서 난 득점 ④ 실책이 없었다면 이닝이 끝났을 상황(아웃+ROE ≥ 3) 뒤의 모든 득점.
       ⚠ 단순화: 실책 출루 타석의 득점은 전부 비자책(실제로는 실책이 없어도 들어왔을 주자는 자책), 견제 악송구 진루·승계 주자 책임(실점은 마운드 투수에게)은 반영하지 않음 */
    const ueDel = (h, r) => { if (h && h.ue) h.ue.delete(r); };
    function erOf(e, outs, runs, h) {
      if (!h) return runs;
      const xo0 = h.xo || 0, ue = h.ue; let u = h.urP || 0; h.urP = 0;
      if (ue && ue.size) for (const r of Array.from(ue)) if (r !== h.bases[0] && r !== h.bases[1] && r !== h.bases[2]) { ue.delete(r); u++; }
      h.xo = xo0 + outs + (e === 'ROE' ? 1 : 0);
      if (!runs || xo0 >= 3 || e === 'ROE') return 0;
      return Math.max(0, runs - u);
    }
    /* 승·패·세이브·홀드(난수와 무관 — 경기 결과는 바뀌지 않는다). 등판 순서·등판 때 점수 차·잡은 아웃·리드가 바뀐 순간을 기록하고 경기 끝에 정한다.
       ⚠ 단순화: 실점은 (기존과 같이) 그 순간 마운드의 투수에게 매기므로 패전·홀드 판정도 이를 따른다(승계 주자 책임 미반영). 세이브 = 이긴 팀 마지막 투수(승리 투수 아님)가
       3점 차 이내 리드에서 나와 1이닝 이상 또는 리드 상태로 3이닝 이상. 홀드 = 3점 차 이내 리드에서 나와 아웃 1개 이상 잡고 리드를 지킨 채 내려간 구원(마무리·승리 투수 제외).
       선발승은 5이닝(15아웃) 이상, 못 채우면 이긴 팀 구원 중 가장 많은 아웃을 잡은 투수 */
    /* 경기별 박스(기사·하이라이트용): 누적 기록의 경기 전후 차이 — 난수와 무관 */
    const BK = ['PA', 'HR', '1B', '2B', '3B', 'BB', 'HBP', 'K', 'RBI', 'SB', 'SF'], PK = ['outs', 'R', 'K', 'BB', 'H', 'HR', 'ER'];
    const snapBox = (bats, pits) => ({ b: Object.fromEntries(bats.map(x => [x.id, BK.map(k => (PLAYER[x.id] || {})[k] || 0)])), p: Object.fromEntries(pits.map(x => [x.id, PK.map(k => (PITCH[x.id] || {})[k] || 0)])) });
    const diffBox = sn => { const bat = {}, pit = {};
      for (const id in sn.b) { const c = PLAYER[id]; if (!c) continue; const d = {}; let any = false; BK.forEach((k, i) => { const v = (c[k] || 0) - sn.b[id][i]; if (v) { d[k] = v; any = true; } }); if (any) bat[id] = d; }
      for (const id in sn.p) { const c = PITCH[id]; if (!c) continue; const d = {}; let any = false; PK.forEach((k, i) => { const v = (c[k] || 0) - sn.p[id][i]; if (v) { d[k] = v; any = true; } }); if (any) pit[id] = d; }
      return { bat, pit }; };
    const decOf = ss => ss.dec || (ss.dec = { apps: [], w: null, l: null });
    function noteDec(ss, h, p, outs, runs) {
      const D = decOf(ss), allowed = (ss.runs || 0) + h.runs, scored = ss.opp ? (ss.opp.runs || 0) : 0, before = scored - (allowed - runs), after = scored - allowed;
      let a = D.apps[D.apps.length - 1];
      if (!a || a.id !== p.id) { if (a) a.exit = before; a = { id: p.id, lead: before, outs: 0 }; D.apps.push(a); }
      a.outs += outs;
      if (runs > 0 && ss.opp) { const O = decOf(ss.opp), opPor = O.apps.length ? O.apps[O.apps.length - 1].id : (ss.opp.sp && ss.opp.sp.id);
        if (before >= 0 && after < 0) { O.w = opPor; D.l = p.id; D.w = null; O.l = null; }   // 공격 팀이 리드를 잡음: 그 팀 직전 투수가 승리 후보, 맞은 투수가 패전 후보
        else if (before > 0 && after === 0) { D.w = null; O.l = null; } }   // 동점: 지키던 팀의 승리 후보·상대 패전 후보 소멸
    }
    function decideGame(SH, SA, rh, ra) {
      const out = { W: null, L: null, SV: null, HLD: [] };
      for (const ss of [SH, SA]) { const D = decOf(ss); D.apps.forEach((a, i) => { const c = PITCH[a.id] || (PITCH[a.id] = { BF: 0, K: 0, BB: 0, HBP: 0, H: 0, HR: 0, outs: 0, R: 0, ER: 0 }); c.G = (c.G || 0) + 1; if (i === 0) c.GS = (c.GS || 0) + 1; }); }
      if (rh === ra) return out;
      const win = rh > ra ? SH : SA, lose = win === SH ? SA : SH, DW = decOf(win), DL = decOf(lose), A = DW.apps;
      if (!A.length) return out;
      let w = DW.w || A[0].id; const st = A[0];
      if (w === st.id && st.outs < 15 && A.length > 1) w = A.slice(1).reduce((m, x) => (x.outs > m.outs ? x : m)).id;
      const l = DL.l || (DL.apps[0] && DL.apps[0].id);
      const fin = A[A.length - 1];
      const sv = fin.id !== w && fin.lead > 0 && ((fin.lead <= 3 && fin.outs >= 3) || fin.outs >= 9) ? fin.id : null;
      const hold = [];
      for (const ss of [SH, SA]) { const ap = decOf(ss).apps; ap.forEach((a, i) => { if (i === 0 || i === ap.length - 1 || a.id === w || a.id === l) return; if (a.lead >= 1 && a.lead <= 3 && a.outs >= 1 && (a.exit || 0) > 0) hold.push(a.id); }); }
      const inc = (id, k) => { if (!id) return; const c = PITCH[id]; c[k] = (c[k] || 0) + 1; };
      inc(w, 'W'); inc(l, 'L'); inc(sv, 'SV'); hold.forEach(id => inc(id, 'HLD'));
      out.W = w; out.L = l; out.SV = sv; out.HLD = hold; return out;
    }

    /* 한 타석의 결과를 주자·아웃·득점에 반영. 반환: 'END'(이닝 종료) | 'CONT'(병살: 득점 한도 검사 생략) | null */
    function applyEvent(h, e, b, rng, stats, tc) {
      const bases = h.bases;
      if (e === 'K') {
        h.outs++;
        if (h.har && bases[0] && h.outs < 3) {   // 히트앤드런 중 삼진: 스타트한 주자는 도루 시도와 같은 결과
          const runner = bases[0];
          if (rng.random() < comb(runner.p.sbp - (h.holdPen || 0), 1 - h.dm[2], 1 - CSLG)) { bases[1] = runner; bases[0] = null; }
          else { ueDel(h, runner); bases[0] = null; h.outs++; stats.CS++; trackRun(runner, 'CS'); }
        }
      }
      else if (e === 'OUT') {
        if (bases[0] && h.outs < 2 && rng.random() < ENV.gdp * (h.har ? 0.55 : 1)) {
          ueDel(h, bases[0]); bases[0] = null; h.outs += 2; stats.GDP++;
          if (h.outs >= 3) return 'END';
          if (bases[2]) { h.runs++; bases[2] = null; }
          if (bases[1]) { bases[2] = bases[1]; bases[1] = null; }
          return 'CONT';
        }
        h.outs++;
        if (h.outs < 3 && bases[2] && rng.random() < ENV.sf * (h.sfMult || 1)) { h.runs++; bases[2] = null; stats.SF++; tc.SF++; }
        else {
          if (h.outs < 3 && bases[1] && !bases[2] && rng.random() < ENV.prod) { bases[2] = bases[1]; bases[1] = null; }
          if (h.outs < 3 && bases[0] && !bases[1] && rng.random() < (h.har ? Math.min(0.95, 0.55 + 0.2 * h.harS) : ENV.prod * 0.7)) { bases[1] = bases[0]; bases[0] = null; }
        }
      } else if (e === 'BB' || e === 'HBP') {
        if (bases[0]) { if (bases[1]) { if (bases[2]) h.runs++; bases[2] = bases[1]; } bases[1] = bases[0]; }
        bases[0] = b;
      } else if (e === 'HR') { h.runs += 1 + (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0); bases[0] = bases[1] = bases[2] = null; }
      else if (e === '3B') { h.runs += (bases[0] ? 1 : 0) + (bases[1] ? 1 : 0) + (bases[2] ? 1 : 0); bases[0] = null; bases[1] = null; bases[2] = b; }
      else if (e === '2B') {
        h.runs += (bases[2] ? 1 : 0) + (bases[1] ? 1 : 0); let n3 = null;
        if (bases[0]) { if (rng.random() < (h.har ? 0.40 + 0.22 * h.harS : ENV.sc1on2)) h.runs++; else n3 = bases[0]; }
        bases[0] = null; bases[1] = b; bases[2] = n3;
      } else {
        if (bases[2]) h.runs++;
        let n3 = null, n2 = null;
        if (bases[1]) { if (rng.random() < ENV.sc2on1) h.runs++; else n3 = bases[1]; }
        if (bases[0]) { if (n3 === null && rng.random() < (h.har ? 0.30 + 0.25 * h.harS : ENV.adv13)) n3 = bases[0]; else n2 = bases[0]; }
        bases[0] = b; bases[1] = n2; bases[2] = n3;
      }
      return null;
    }

    /* 반 이닝의 한 반복(도루/폭투 + 타석 1회). 반환 true 면 반 이닝 종료. h: {L, idx, outs, bases, runs, limit, log} */
    function advance(h, ss, rng, stats, dm) {
      const p = ss.cur, b = h.L[h.idx % 9], bases = h.bases, r0 = h.runs, o0 = h.outs; h.idx++; h.dm = dm;
      if (!h.har && bases[0] && !bases[1] && h.outs < 2 && rng.random() < bases[0].p.sba * ENV.sb_mult * (h.holdMult || 1)) {
        const runner = bases[0];
        if (rng.random() < comb(runner.p.sbp - (h.holdPen || 0), 1 - dm[2], 1 - CSLG)) { bases[1] = runner; bases[0] = null; stats.SB++; trackRun(runner, 'SB'); if (h.log) h.log.push({ k: 'SB', b: runner }); }
        else { ueDel(h, runner); bases[0] = null; h.outs++; stats.CS++; trackRun(runner, 'CS'); if (h.log) h.log.push({ k: 'CS', b: runner }); }
        if (h.outs >= 3) { h.idx--; trackP(p, null, h.outs - o0, h.runs - r0, ss, h); return true; }
      }
      if (bases[0] || bases[1] || bases[2]) {
        const x = rng.random(), c1 = ENV.wp, c2 = c1 + (ENV.pb || 0), c3 = c2 + (ENV.bk || 0), c4 = c3 + (ENV.ea || 0);
        const k = x < c1 ? 'WP' : x < c2 ? 'PB' : x < c3 ? 'BK' : x < c4 ? 'EA' : null;
        if (k) {
          stats[k] = (stats[k] || 0) + 1;
          if (bases[2]) { h.runs++; if (k === 'PB' || k === 'EA') { h.urP = (h.urP || 0) + 1; ueDel(h, bases[2]); } }   // 포일·진루 실책 득점은 비자책
          bases[2] = bases[1]; bases[1] = bases[0]; bases[0] = null;
          if (h.log) h.log.push({ k });
        }
      }
      let mod = h.mod; if (ss.cur === ss.sp) { const n = ss.bf || 0; if (ENV.tto) mod = mulMod(mod, ENV.tto[Math.min(2, Math.floor(n / 9))]); ss.bf = n + 1; }   // 선발 상대 타자 수(3바퀴째 효과)
      if (ss.inGameFat) { const c = ss.bfp || (ss.bfp = {}), n = c[p.id] || 0; mod = fatMod(mod, n + ss.preBF(p) - pitLim(ss, p)); c[p.id] = n + 1; }   // 감독 모드 AI 경기: 투구 수 피로(LiveGame 의 pitchFatigue 와 같은 식)
      const e = pa(b, p, rng, dm, mod); stats.PA++; stats[e]++;
      const tc = track(b, e), rb = h.runs, oa = h.outs;
      const sig = applyEvent(h, e, b, rng, stats, tc);
      if (e === 'ROE') (h.ue || (h.ue = new Set())).add(b);   // 실책 출루 주자(자책점 계산용)
      if (e !== 'ROE' && sig !== 'CONT') tc.RBI += h.runs - rb;
      trackP(p, e, h.outs - o0, h.runs - r0, ss, h);
      if (h.log) h.log.push({ k: 'PA', b, p, e, runs: h.runs - rb, outs: h.outs, dout: h.outs - oa });
      if (sig === 'END') return true;
      if (sig === 'CONT') return false;
      return h.limit !== null && h.runs > h.limit;
    }

    function half(L, idx, ss, rng, stats, dm, limit, mod) {
      const h = { L, idx, outs: 0, bases: [null, null, null], runs: 0, limit, log: null, mod: mod || undefined };
      while (h.outs < 3) { if (advance(h, ss, rng, stats, dm)) break; }
      ss.runs += h.runs;
      return [h.runs, h.idx];
    }

    /* 한 경기. o: {maxInn, post, spH, spA}. 반환 [홈득점, 원정득점, {inns, spH, spA}] */
    function game(home, away, gh, ga, rng, stats, o) {
      o = o || {}; const maxInn = o.maxInn || 11, post = !!o.post;
      CURPF = PFS[home];
      const [LH, AH] = lineup(home, gh, rng, post), [LA, AA] = lineup(away, ga, rng, post);
      const SHh = new StaffState(staff(home, gh), rng, o.spH, o.fatH), SAa = new StaffState(staff(away, ga), rng, o.spA, o.fatA); SHh.opp = SAa; if (o.fatigue) { SHh.inGameFat = true; SAa.inGameFat = true; } SAa.opp = SHh;
      const snap = snapBox(LH.concat(LA), staff(home, gh).concat(staff(away, ga)));
      const dmH = defMods(home, AH), dmA = defMods(away, AA);
      let rh = 0, ra = 0, ih = 0, ia = 0; const inns = [];
      for (let inn = 1; inn <= maxInn; inn++) {
        let r; [r, ia] = half(LA, ia, SHh, rng, stats, dmH, null, homeMod(-1)); ra += r; SHh.endInning();
        if (inn >= 9 && rh > ra) { inns.push([r, null]); break; }
        const lim = inn >= 9 ? (ra - rh) : null;
        const away_r = r;
        [r, ih] = half(LH, ih, SAa, rng, stats, dmA, lim, homeMod(1)); rh += r; SAa.endInning();
        inns.push([away_r, r]);
        if (inn >= 9 && rh !== ra) break;
      }
      const pk = PARKNAME[home]; (PARKR[pk] = PARKR[pk] || [0, 0]); PARKR[pk][0] += rh + ra; PARKR[pk][1] += 1;
      const dec = decideGame(SHh, SAa, rh, ra);
      return [rh, ra, { inns, spH: SHh.sp.name, spA: SAa.sp.name, dec, box: diffBox(snap) }];
    }

    /* ---------------- 타석 단위 경기 (감독 모드) ----------------
     * o: {home, away, lineups:{home:{L,assign}, away:{...}}, staff:{home,away}(StaffState), rng, maxInn, post,
     *     hook:{home,away}(이닝 종료 시 투수 교체 결정 함수, 없으면 StaffState.endInning), penal:{home,away}(낯선 포지션 페널티) }
     * 난수 호출 순서는 game() 과 같아서, 같은 입력이면 같은 결과가 나온다(테스트로 확인). */
    class LiveGame {
      constructor(o) {
        this.home = o.home; this.away = o.away; this.rng = o.rng; this.maxInn = o.maxInn || 11; this.hook = o.hook || {}; this.penal = o.penal || {};
        this.L = { home: o.lineups.home.L.slice(), away: o.lineups.away.L.slice() };
        this.assign = { home: o.lineups.home.assign.map(x => x.slice()), away: o.lineups.away.assign.map(x => x.slice()) };
        this.staff = { home: o.staff.home, away: o.staff.away }; this.staff.home.opp = this.staff.away; this.staff.away.opp = this.staff.home; this.staff.home.dec = null; this.staff.away.dec = null;
        this._snap = snapBox(Object.values(batById).filter(b => b.team === this.home || b.team === this.away), Object.values(pitById).filter(p => p.team === this.home || p.team === this.away));
        this.idx = { home: 0, away: 0 }; this.score = { home: 0, away: 0 }; this.inns = []; this.inning = 1; this.top = true;
        this.finished = false; this.stats = newStats(); this.log = []; this.curInn = null; this.subs = { home: [], away: [] };
        this.fatigue = !!o.fatigue; this.bf = {}; this.visits = { home: 0, away: 0 }; this.calm = { home: 0, away: 0 };
        this.tact = { home: { bat: 'normal', pit: 'normal', inf: false, hold: false }, away: { bat: 'normal', pit: 'normal', inf: false, hold: false } };
        this._dm();
        this._startHalf();
      }
      _dm() { this.dm = { home: defMods(this.home, this.assign.home, this.penal.home), away: defMods(this.away, this.assign.away, this.penal.away) }; }
      get batSide() { return this.top ? 'away' : 'home'; }
      get fldSide() { return this.top ? 'home' : 'away'; }
      get batter() { return this.L[this.batSide][this.idx[this.batSide] % 9]; }
      get pitcher() { return this.staff[this.fldSide].cur; }
      get outs() { return this.h.outs; }
      get bases() { return this.h.bases; }
      _startHalf() {
        const bat = this.batSide;
        this.h = { L: this.L[bat], idx: this.idx[bat], outs: 0, bases: [null, null, null], runs: 0, limit: (!this.top && this.inning >= 9) ? this.score.away - this.score.home : null, log: [] };
      }
      _flush(fld0) { const l = this.h.log; this.h.log = []; const fld = fld0 || this.fldSide; for (const e of l) if (e.k === 'PA' && e.p) { this.bf[e.p.id] = (this.bf[e.p.id] || 0) + 1; if (this.calm[fld] > 0) this.calm[fld]--; } this.log.push(...l); return l; }
      /* 마운드 방문: 경기당 3번까지, 한 이닝에 두 번은 불가(두 번째는 투수를 바꿔야 한다). 체력을 조금 회복하고 다음 3타자 동안 안정감을 준다 */
      canVisit(side) { return side === this.fldSide && this.visits[side] < 3 && this.h.visitHalf !== this.inning * 2 + (this.top ? 0 : 1); }
      moundVisit(side) {
        if (!this.canVisit(side)) return [];
        const ss = this.staff[side], p = ss.cur; this.visits[side]++; this.h.visitHalf = this.inning * 2 + (this.top ? 0 : 1); this.calm[side] = 3;
        this.bf[p.id] = Math.max(0, (this.bf[p.id] || 0) - 2); const e = { k: 'MV', side, p, n: this.visits[side] }; this.log.push(e); return [e];
      }
      /* 투수 체력: 선발은 평균 이닝 기준, 구원은 약 1이닝. 한계를 넘기면 볼넷·피홈런·피안타가 늘고 삼진이 줄어든다 */
      pitchLimit(side) { const ss = this.staff[side], p = ss.cur; return ss.sp === p ? Math.round((p.ipgs || 5) * 4.15 + 3) : 9; }
      pitchFatigue(side) { const ss = this.staff[side], bf = (this.bf[ss.cur.id] || 0) + (ss.preBF ? ss.preBF(ss.cur) : 0), lim = this.pitchLimit(side); return { bf, lim, pct: bf / lim, over: Math.max(0, bf - lim) }; }
      setTactic(side, key, val) { this.tact[side][key] = val; }
      _mods() {
        const bat = this.batSide, fld = this.fldSide, B = BAT_APP[this.tact[bat].bat], Pm = PIT_APP[this.tact[fld].pit], h = this.h;
        let mod = null; const mul = (k, v) => { if (!v) return; if (!mod) mod = {}; mod[k] = (mod[k] || 1) * v; };
        if (B) for (const k in B) mul(k, B[k]); if (Pm) for (const k in Pm) mul(k, Pm[k]);
        if (this.calm[fld] > 0) { mul('bb', 0.85); mul('hr', 0.92); mul('k', 1.04); mul('babip', 0.99); }   // 마운드 방문 직후 3타자: 투수가 안정을 찾는다
        if (this.fatigue) { const f = this.pitchFatigue(fld); if (f.over > 0) { mul('bb', 1 + 0.03 * f.over); mul('hr', 1 + 0.04 * f.over); mul('babip', 1 + 0.008 * f.over); mul('k', Math.max(0.6, 1 - 0.015 * f.over)); } }
        h.holdMult = undefined; h.holdPen = undefined;
        if (this.tact[fld].hold && h.bases[0]) { h.holdMult = 0.4; h.holdPen = 0.10; mul('bb', 1.04); }   // 주자 견제 지시: 도루 시도·성공 억제, 투구엔 약간 부담
        h.sfMult = 1;
        if (this.tact[bat].bat === 'contact' && h.bases[2] && h.outs < 2) h.sfMult = 1.35;   // 3루 주자: 컨택 접근은 땅볼·플라이로도 불러들인다
        if (this.tact[fld].inf && h.bases[2] && h.outs < 2) { mul('babip', 1.07); h.sfMult *= 0.55; }
        { const hm = homeMod(bat === 'home' ? 1 : -1); if (hm) { mul('babip', hm.babip); mul('hr', hm.hr); mul('bb', hm.bb); } }   // 홈 어드밴티지(원정은 반대로)
        if (this.duelMod) for (const k in this.duelMod) mul(k, this.duelMod[k]);   // 감독 모드 승부처 수 싸움(game/src/duel.js): 이번 한 타석에만 적용
        h.mod = mod || undefined;
      }
      _endHalf() {
        const bat = this.batSide, fld = this.fldSide, ss = this.staff[fld], r = this.h.runs;
        ss.runs += r; this.score[bat] += r; this.idx[bat] = this.h.idx;
        if (this.top) this.curInn = [r, null]; else { this.curInn[1] = r; this.inns.push(this.curInn); }
        if (this.hook[fld]) this.hook[fld](this, ss); else ss.endInning();
        if (this.top) {
          if (this.inning >= 9 && this.score.home > this.score.away) { this.inns.push(this.curInn); this.finished = true; this.dec = decideGame(this.staff.home, this.staff.away, this.score.home, this.score.away); this.box = diffBox(this._snap); return; }
          this.top = false;
        } else {
          if (this.inning >= 9 && this.score.home !== this.score.away) { this.finished = true; this.dec = decideGame(this.staff.home, this.staff.away, this.score.home, this.score.away); this.box = diffBox(this._snap); return; }
          if (this.inning >= this.maxInn) { this.finished = true; this.dec = decideGame(this.staff.home, this.staff.away, this.score.home, this.score.away); this.box = diffBox(this._snap); return; }
          this.inning++; this.top = true;
        }
        this._startHalf();
      }
      _after(ended) { const fld0 = this.fldSide; this.idx[this.batSide] = this.h.idx; if (ended || this.h.outs >= 3) { const l = this._flush(fld0); this._endHalf(); return l; } return this._flush(fld0); }   // 이닝을 끝내기 전에 로그를 먼저 넘긴다(이닝 마지막 타석이 로그·투수 상대 타자 수에서 빠지지 않게)
      /* 한 타석 진행 */
      _pre() { const fld = this.fldSide; if (!this.h.preDone) { this.h.preDone = true; if (this.pre && this.pre[fld]) this.pre[fld](this, this.staff[fld]); } }
      step() {
        if (this.finished) return [];
        this._pre(); CURPF = PFS[this.home]; this._mods();
        const ended = advance(this.h, this.staff[this.fldSide], this.rng, this.stats, this.dm[this.fldSide]); this.duelMod = null;
        return this._after(ended);
      }
      playInning() { const s = this.inning, t = this.top, out = []; while (!this.finished && this.inning === s && this.top === t) out.push(...this.step()); return out; }
      playToEnd() { const out = []; while (!this.finished) out.push(...this.step()); return out; }
      /* ---- 감독 개입 ---- */
      changePitcher(side, pit) { if (side === this.fldSide) this.h.preDone = true; this.calm[side] = 0; const ss = this.staff[side]; ss.cur = pit; ss.used.add(pit.name); ss.o = 0; this.log.push({ k: 'PC', side, p: pit }); return [{ k: 'PC', side, p: pit }]; }
      pinchHit(side, slot, nb, kind) {   // 타순 slot(0~8) 선수를 nb 로 교체. 수비 위치도 nb 가 이어받는다.
        const old = this.L[side][slot]; this.L[side][slot] = nb;
        const as = this.assign[side].find(x => x[0] === old); if (as) as[0] = nb;
        if (side === this.batSide) this.h.L = this.L[side];
        this.subs[side].push({ out: old, in: nb, slot }); this._dm(); const e = { k: kind || 'PH', side, out: old, in: nb, pos: as ? as[1] : 'DH' }; this.log.push(e); return [e];
      }
      swapField(side, slot, nb) {   // 수비 교체(타순 slot 선수를 nb 가 같은 수비 위치에서 대신)
        return this.pinchHit(side, slot, nb, 'DS');
      }
      _finishTactic() { return this._after(false); }
      pinchRun(side, base, nb) {   // 주자 교체(대주자): 타순과 수비 위치를 이어받는다
        const old = this.h.bases[base]; if (side !== this.batSide || !old) return [];
        const slot = this.L[side].indexOf(old); this.L[side][slot] = nb; this.h.bases[base] = nb; if (this.h.ue && this.h.ue.delete(old)) this.h.ue.add(nb); const as = this.assign[side].find(x => x[0] === old); if (as) as[0] = nb;
        this.subs[side].push({ out: old, in: nb, slot }); this._dm(); const e = { k: 'PR', side, out: old, in: nb }; this.log.push(e); return [e];
      }
      swapPos(side, a, b) {   // 두 선수의 수비 위치 맞교환(지명타자 포함)
        const A = this.L[side][a], B = this.L[side][b], pos = x => { const f = this.assign[side].find(y => y[0] === x); return f ? f[1] : 'DH'; };
        const pa_ = pos(A), pb_ = pos(B); if (pa_ === pb_) return [];
        this.assign[side] = this.assign[side].filter(y => y[0] !== A && y[0] !== B);
        if (pb_ !== 'DH') this.assign[side].push([A, pb_]); if (pa_ !== 'DH') this.assign[side].push([B, pa_]);
        this._dm(); const e = { k: 'SW', side, a: A, b: B, pa: pb_, pb: pa_ }; this.log.push(e); return [e];
      }
      /* 히트앤드런: 1루 주자가 스타트, 타자는 어떻게든 맞힌다. 삼진·볼넷은 줄고 병살이 줄며 주자가 한 베이스 더 가기 쉽다. 헛스윙 삼진이면 도루 실패 위험 */
      hitAndRun() {
        this._pre(); CURPF = PFS[this.home]; this._mods();
        const h = this.h, bs = h.bases; if (!(bs[0] && !bs[1]) || h.outs >= 2) return [];
        const runner = bs[0], bat = this.batter, m = h.mod || (h.mod = {});
        h.harS = Math.max(0.3, Math.min(1.8, runner.p.sba / 0.07));                           // 주자의 발: 진루·득점 확률에 반영
        const ck = Math.max(-1, Math.min(1, (0.19 - bat.p.k) / 0.07));                         // 타자의 컨택: 좋을수록 억지로 맞혀도 질 좋은 타구
        m.k = (m.k || 1) * (0.88 - 0.05 * ck); m.bb = (m.bb || 1) * 0.72; m.hr = (m.hr || 1) * 0.78; m.babip = (m.babip || 1) * (0.90 + 0.06 * ck);
        h.har = true; h.log.push({ k: 'HAR', b: bs[0] });
        const ended = advance(h, this.staff[this.fldSide], this.rng, this.stats, this.dm[this.fldSide]); h.har = false;
        return this._after(ended);
      }
      /* 견제구: 주자를 잡을 수도 있지만 횟수가 늘수록 효과가 줄고 가끔 악송구가 나온다 */
      pickoff(base) {
        this._pre(); const h = this.h, bs = h.bases, b = base === undefined ? (bs[0] ? 0 : (bs[1] ? 1 : 2)) : base, runner = bs[b]; if (!runner) return [];
        h.pk = (h.pk || 0) + 1; const pit = this.staff[this.fldSide].cur; this.bf[pit.id] = (this.bf[pit.id] || 0) + 0.5;
        if (h.pk >= 3) { const rb0 = h.runs; for (let i = 2; i >= 0; i--) if (bs[i] && i < 2 && !bs[i + 1]) { bs[i + 1] = bs[i]; bs[i] = null; } else if (bs[i] && i === 2) { h.runs++; bs[2] = null; }   // 3번째 견제는 보크: 주자 전원 진루
          if (h.runs > rb0) trackP(pit, null, 0, h.runs - rb0, this.staff[this.fldSide], h);   // 보크 득점도 마운드 투수 실점
          h.log.push({ k: 'PO', b: runner, balk: true }); return this._after(h.limit !== null && h.runs > h.limit); }
        const speed = Math.min(1, runner.p.sba / 0.15), pOut = (0.03 + 0.08 * (1 - speed)) * Math.pow(0.6, h.pk - 1), x = this.rng.random();
        if (x < pOut) { ueDel(h, runner); bs[b] = null; h.outs++; this.stats.CS++; trackRun(runner, 'CS'); trackP(this.staff[this.fldSide].cur, null, 1, 0, this.staff[this.fldSide], h); h.log.push({ k: 'PO', b: runner, out: true }); }
        else if (x > 0.985 && b < 2 && !bs[b + 1]) { bs[b + 1] = runner; bs[b] = null; h.log.push({ k: 'PO', b: runner, err: true }); }
        else h.log.push({ k: 'PO', b: runner });
        return this._after(false);
      }
      ibb() {
        this._pre(); CURPF = PFS[this.home]; const h = this.h, b = this.batter, ss = this.staff[this.fldSide], r0 = h.runs; h.idx++;
        this.stats.PA++; this.stats.BB++; const tc = track(b, 'BB'); applyEvent(h, 'BB', b, this.rng, this.stats, tc); tc.RBI += h.runs - r0;
        trackP(ss.cur, 'BB', 0, h.runs - r0, ss, h); h.log.push({ k: 'PA', b, p: ss.cur, e: 'IBB', runs: h.runs - r0, outs: h.outs });
        return this._after(h.limit !== null && h.runs > h.limit);
      }
      steal() {   // 선두 주자 도루 시도
        this._pre();
        const h = this.h, bs = h.bases, ss = this.staff[this.fldSide], dm = this.dm[this.fldSide], o0 = h.outs;
        let from = -1; if (bs[1] && !bs[2]) from = 1; else if (bs[0] && !bs[1]) from = 0; if (from < 0 || h.outs >= 2) return [];
        const runner = bs[from], pen = from === 1 ? 0.12 : 0;
        const ok = this.rng.random() < Math.max(0.05, comb(runner.p.sbp - (this.tact[this.fldSide].hold ? 0.10 : 0), 1 - dm[2], 1 - CSLG) - pen);
        if (ok) { bs[from + 1] = runner; bs[from] = null; this.stats.SB++; trackRun(runner, 'SB'); h.log.push({ k: 'SB', b: runner }); }
        else { ueDel(h, runner); bs[from] = null; h.outs++; this.stats.CS++; trackRun(runner, 'CS'); trackP(ss.cur, null, 1, 0, ss, h); h.log.push({ k: 'CS', b: runner }); }
        return this._after(false);
      }
      bunt() {    // 희생번트(주자 있고 2사 미만)
        this._pre(); CURPF = PFS[this.home]; const h = this.h, bs = h.bases, b = this.batter, ss = this.staff[this.fldSide], r0 = h.runs, o0 = h.outs;
        if (!(bs[0] || bs[1] || bs[2]) || h.outs >= 2) return [];
        const x = this.rng.random(); h.idx++; this.stats.PA++;
        let res;
        if (x < 0.66) {   // 성공: 타자 아웃, 주자 한 베이스씩
          res = 'SH'; h.outs++; if (bs[2]) { h.runs++; bs[2] = null; } if (bs[1]) { bs[2] = bs[1]; bs[1] = null; } if (bs[0]) { bs[1] = bs[0]; bs[0] = null; }
        } else if (x < 0.82) { res = 'OUT'; h.outs++; }                                   // 실패: 타자만 아웃
        else if (x < 0.92) { res = 'FC'; const lead = bs[2] ? 2 : (bs[1] ? 1 : 0); ueDel(h, bs[lead]); bs[lead] = null; h.outs++; if (bs[0]) { if (bs[1]) { if (bs[2]) h.runs++; bs[2] = bs[1]; } bs[1] = bs[0]; } bs[0] = b; } // 야수선택: 선두 주자 아웃, 타자는 1루 — 1루 주자는 타자에게 밀려(강제) 진루하고 뒤 주자도 연쇄로 밀린다(주자가 사라지지 않게)
        else { res = '1B'; const e = '1B'; this.stats['1B']++; const tc = track(b, e); applyEvent(h, e, b, this.rng, this.stats, tc); tc.RBI += h.runs - r0; }
        if (res !== '1B') { const c = PLAYER[b.id] || (PLAYER[b.id] = { PA: 0, K: 0, BB: 0, HBP: 0, HR: 0, '1B': 0, '2B': 0, '3B': 0, ROE: 0, OUT: 0, SF: 0, RBI: 0, SB: 0, CS: 0 }); c.PA++; if (res === 'SH') c.SF++; else c.OUT++; }
        trackP(ss.cur, res === '1B' ? '1B' : null, h.outs - o0, h.runs - r0, ss, h);
        h.log.push({ k: 'PA', b, p: ss.cur, e: res === 'SH' ? '번트' : (res === '1B' ? '번트안타' : (res === 'FC' ? '번트(선택)' : '번트실패')), runs: h.runs - r0, outs: h.outs });
        return this._after(h.limit !== null && h.runs > h.limit);
      }
    }
    // 감독 모드의 AI 경기: game() 과 같은 순서로 라인업·투수를 만든 LiveGame
    function liveAI(home, away, gh, ga, rng, o) {
      o = o || {}; const post = !!o.post;
      const lh = lineup(home, gh, rng, post), la = lineup(away, ga, rng, post);
      const sh = new StaffState(staff(home, gh), rng, o.spH, o.fatH), sa = new StaffState(staff(away, ga), rng, o.spA, o.fatA);
      return new LiveGame({ home, away, lineups: { home: { L: lh[0], assign: lh[1] }, away: { L: la[0], assign: la[1] } }, staff: { home: sh, away: sa }, rng, maxInn: o.maxInn || 11 });
    }
    function makeLineup(spec) {   // spec: [{id,pos}]*9 (타순 순서, pos: 'C','1B',…,'DH')
      const L = [], assign = [];
      for (const s of spec) { const b = batById[s.id]; if (!b) throw new Error('선수 없음 ' + s.id); L.push(b); if (s.pos !== 'DH') assign.push([b, s.pos]); }
      return { L, assign };
    }
    let PARKR = {};

    /* ---------------- 시즌 ---------------- */
    class Season {
      constructor(seed) {
        this.seed = seed; this.rng = new PyRandom(seed);
        const sched = [];
        TEAMS.forEach((a, i) => { for (const b of TEAMS.slice(i + 1)) for (let k = 0; k < 16; k++) sched.push(k % 2 === 0 ? [a, b] : [b, a]); });
        this.rng.shuffle(sched); this.sched = sched; this.pos = 0;
        this.gn = {}; this.rec = {}; this.h2h = {};
        for (const t of TEAMS) { this.gn[t] = 0; this.rec[t] = [0, 0, 0, 0, 0]; this.h2h[t] = {}; for (const u of TEAMS) this.h2h[t][u] = [0, 0, 0]; }
        this.stats = newStats(); this.results = [];
        PLAYER = {}; PITCH = {}; PARKR = {};
      }
      get done() { return this.pos >= this.sched.length; }
      play(n) {
        const end = Math.min(this.sched.length, this.pos + n);
        for (; this.pos < end; this.pos++) {
          const [h, a] = this.sched[this.pos];
          this.gn[h]++; this.gn[a]++;
          const [rh, ra] = game(h, a, this.gn[h], this.gn[a], this.rng, this.stats, null);
          const R = this.rec; R[h][3] += rh; R[h][4] += ra; R[a][3] += ra; R[a][4] += rh;
          if (rh > ra) { R[h][0]++; R[a][1]++; this.h2h[h][a][0]++; this.h2h[a][h][1]++; }
          else if (ra > rh) { R[a][0]++; R[h][1]++; this.h2h[a][h][0]++; this.h2h[h][a][1]++; }
          else { R[h][2]++; R[a][2]++; this.h2h[h][a][2]++; this.h2h[a][h][2]++; }
          this.results.push([h, a, rh, ra]);
        }
        return this.done;
      }
      playAll() { return this.play(1e9); }
      /* 순위: 승률 → 상대전적 → 득실차 → (그래도 같으면 팀명 순) */
      standings() {
        const R = this.rec, pct = t => (R[t][0] + R[t][1]) ? R[t][0] / (R[t][0] + R[t][1]) : 0;
        const order = TEAMS.slice().sort((x, y) => {
          if (pct(y) !== pct(x)) return pct(y) - pct(x);
          const hx = this.h2h[x][y], hy = hx[0] + hx[1] ? hx[0] / (hx[0] + hx[1]) : 0.5;
          if (hy !== 0.5) return 0.5 - hy < 0 ? -1 : 1;
          const dx = R[x][3] - R[x][4], dy = R[y][3] - R[y][4];
          if (dx !== dy) return dy - dx;
          return x < y ? -1 : 1;
        });
        return order.map((t, i) => ({ rank: i + 1, team: t, w: R[t][0], l: R[t][1], d: R[t][2], pct: pct(t), rs: R[t][3], ra: R[t][4] }));
      }
    }

    /* ---------------- 포스트시즌 ---------------- */
    // 로테이션: 시즌 선발 이닝(GS×이닝/선발) 상위 4명. 라인업: 주전(출전확률 0.8↑)은 항상 출전.
    const ROT = {};
    function rotation(team) {
      if (!ROT[team]) ROT[team] = staff(team, 144).filter(p => p.GS > 0).sort((a, b) => b.GS * b.ipgs - a.GS * a.ipgs).slice(0, 4);
      return ROT[team];
    }
    function playPostGame(home, away, sp, rng, stats) {
      const spH = rotation(home)[sp[home]++ % 4], spA = rotation(away)[sp[away]++ % 4];
      const [rh, ra, info] = game(home, away, 144, 144, rng, stats, { maxInn: 15, post: true, spH, spA });
      return { home, away, rh, ra, inns: info.inns, spH: info.spH, spA: info.spA };
    }
    // hi: 상위 시드, lo: 하위 시드, need: 선승 수, pattern: 'H'=상위 시드 홈
    function playSeries(name, hi, lo, need, pattern, rng, stats) {
      const w = { [hi]: 0, [lo]: 0 }, sp = { [hi]: 0, [lo]: 0 }, games = []; let slot = 0, guard = 0;
      while (w[hi] < need && w[lo] < need && guard++ < 40) {
        const hiHome = pattern[slot % pattern.length] === 'H';
        const g = playPostGame(hiHome ? hi : lo, hiHome ? lo : hi, sp, rng, stats);
        if (g.rh === g.ra) { g.draw = true; games.push(g); continue; }      // 무승부: 승패 불인정, 같은 경기 재편성
        const winner = g.rh > g.ra ? g.home : g.away; w[winner]++; games.push(g); slot++;
      }
      return { name, hi, lo, need, games, wins: { [hi]: w[hi], [lo]: w[lo] }, winner: w[hi] >= need ? hi : lo };
    }
    // 와일드카드 결정전: 4위(hi)는 1승을 안고 시작, 최대 2경기(모두 4위 홈). 5위(lo)는 2연승해야 진출.
    function playWildcard(hi, lo, rng, stats) {
      const sp = { [hi]: 0, [lo]: 0 }, games = []; let loWins = 0, hiAdv = false;
      for (let i = 0; i < 2 && !hiAdv; i++) {
        const g = playPostGame(hi, lo, sp, rng, stats);
        if (g.rh === g.ra) g.draw = true; else if (g.rh > g.ra) hiAdv = true; else loWins++;
        games.push(g);
      }
      const winner = (hiAdv || loWins < 2) ? hi : lo;
      return { name: '와일드카드 결정전', hi, lo, need: 2, wcAdvantage: true, games, wins: { [hi]: 1 + (games.filter(g => !g.draw && g.rh > g.ra).length), [lo]: loWins }, winner };
    }
    function playPostseason(season) {
      const st = season.standings(), T = i => st[i].team, rng = season.rng, stats = newStats();
      const rounds = [];
      const wc = playWildcard(T(3), T(4), rng, stats); rounds.push(wc);
      const sf = playSeries('준플레이오프', T(2), wc.winner, 3, ['H', 'H', 'L', 'L', 'H'], rng, stats); rounds.push(sf);
      const po = playSeries('플레이오프', T(1), sf.winner, 3, ['H', 'H', 'L', 'L', 'H'], rng, stats); rounds.push(po);
      const ks = playSeries('한국시리즈', T(0), po.winner, 4, ['H', 'H', 'L', 'L', 'L', 'H', 'H'], rng, stats); rounds.push(ks);
      return { rounds, champion: ks.winner, runnerUp: ks.winner === ks.hi ? ks.lo : ks.hi, seeds: st.slice(0, 5).map(s => s.team) };
    }

    function leaders(season, minPAperG) {
      const g = 144, minPA = Math.round(3.1 * g * (minPAperG === undefined ? 1 : minPAperG)), out = [];
      for (const b of bats) {
        const c = PLAYER[b.id]; if (!c || !c.PA) continue;
        const ab = c.PA - c.BB - c.HBP - c.SF, h = c['1B'] + c['2B'] + c['3B'] + c.HR;
        const tb = c['1B'] + 2 * c['2B'] + 3 * c['3B'] + 4 * c.HR;
        const obp = (h + c.BB + c.HBP) / c.PA, slg = ab ? tb / ab : 0;
        out.push({ key: b.key, name: b.name.split(' ').pop(), team: b.stints[b.stints.length - 1][0], PA: c.PA, AB: ab, H: h, HR: c.HR, BB: c.BB, K: c.K, avg: ab ? h / ab : 0, obp, slg, ops: obp + slg, qualified: c.PA >= minPA });
      }
      return out;
    }

    return {
      TEAMS, PARKNAME, PyRandom, Season, playPostseason, leaders, game, newStats,
      parkRuns: () => PARKR, teamOf: t => t,
      bats: () => bats, pits: () => pits,
      LiveGame, StaffState, liveAI, makeLineup, defMods, staff, lineup, batById, pitById, pfs: PFS, paProbs, env: ENV, homeMod,
      tracking: () => ({ bat: PLAYER, pit: PITCH }), resetTracking: () => { PLAYER = {}; PITCH = {}; }
    };
  }

  return { createEngine, PyRandom, TEAMS, PARKNAME, BAT_APP, PIT_APP, platoonUnit };
});
