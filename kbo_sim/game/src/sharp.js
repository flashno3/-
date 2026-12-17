/* KBO 감독 모드: 실전 감각 + 스프링캠프 청백전·연습경기(Stove Office 비교 차용 3)
 *  - 실전 감각(p.shp = { v0, n0, n, why }): 경기 능력치 보정 v0 × n / n0. n = 남은 '1군 경기일'(팀 경기가 있는 날 1군 엔트리에 있으면 1 줄어든다).
 *    엔진 입력(_modRates)만 바꾸므로 시뮬레이션 규칙은 그대로다. 보정 1.0 = 컨디션(분위기) 약 14단계, 0.07 = 컨디션 1단계(≈ OVR 0.55).
 *  - 부상 공백 감각 저하(모든 구단 같은 규칙): 시즌 중 15일 이상 결장(부상·무단이탈·개인 사유)한 뒤 복귀하면
 *    −min(0.07, 0.0175 + 0.0015 × 결장일)을 받고, 1군 경기일 5일(40일 이상 결장이면 8일)에 걸쳐 선형으로 사라진다.
 *    대표팀 차출(경기를 뛰는 공백)은 제외. 오프시즌 휴식은 공백으로 치지 않으며, 새 시즌 개막 때 모든 감각 보정을 지운다.
 *  - 스프링캠프 청백전(FA 시장 44일차 = 2월 14일, 내 팀만): 운영 방침 선택 — 기본은 '고르게'(변화 없음).
 *    '주전 위주' = 개막 라인업 9명·선발 5명 +0.03(5경기일), 그 밖의 1군 −0.03(3경기일).
 *    '유망주 시험' = 24세 이하 상위 4명 개별 훈련 누적 +2일, 주전 9명·선발 5명 −0.02(3경기일).
 *  - 연습경기(52·58일차, 내 팀만): 다른 KBO 구단과 간이 계산 경기(올스타전과 같은 방식: 능력치 합 → 득점 기대 → 시드 난수).
 *    승패·순위·기록에는 들어가지 않는다. 경기 수훈 선수(타자·투수 각 1명)는 개막 감각 +0.03(5경기일).
 *  - AI 구단은 캠프 선택이 없다(= '고르게'와 같음). 캠프 효과 크기는 게임 설정값(⚠ ASSUMPTIONS). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, clamp, rngFor, TEAMS, KO0 } = LG.OFFC;
  const K = { minOut: 15, base: 0.0175, perDay: 0.0015, cap: 0.07, nShort: 5, nLong: 8, longOut: 40, star: 0.03, bench: -0.03, proStar: -0.02, mvp: 0.03 };
  const SCRIM_DAY = 44, PRAC_DAYS = [52, 58];
  const r3 = x => Math.round(x * 1000) / 1000;
  proto.shpTerms = function () { return Object.assign({ scrimDay: SCRIM_DAY, pracDays: PRAC_DAYS.slice() }, K); };
  proto.shpOf = function (p) { const s = p && p.shp; if (!s || !(s.n > 0) || !(s.n0 > 0) || !s.v0) return 0; return s.v0 * s.n / s.n0; };
  proto.shpTag = function (p) { if (this.S.phase === 'offseason') return null; const v = this.shpOf(p); if (!v) return null; return { v: r3(v), n: p.shp.n, why: p.shp.why || '', steps: Math.round(v / 0.07 * 10) / 10, txt: v < 0 ? `감각 저하 · ${p.shp.n}경기일` : `감각 좋음 · ${p.shp.n}경기일` }; };
  proto._shpSet = function (p, v0, n0, why) {   /* 같은 부호면 큰 쪽, 다른 부호면 새 값으로 바꾼다 */
    const cur = this.shpOf(p); if (cur && Math.sign(cur) === Math.sign(v0) && Math.abs(cur) >= Math.abs(v0)) return false;
    p.shp = { v0: r3(v0), n0, n: n0, why }; return true;
  };
  proto.shpRustFor = function (outD) { if (!(outD >= K.minOut)) return null; return { v0: -Math.min(K.cap, K.base + K.perDay * outD), n0: outD >= K.longOut ? K.nLong : K.nShort }; };

  const o0 = proto._modRates;
  proto._modRates = function (p) { const q = o0.call(this, p), s = this.shpOf(p); return s ? this._shifted({ type: p.type, p: q }, s) : q; };

  /* 하루 처리: 결장일 집계 → 복귀 시 감각 저하 부여 → 1군 경기일 차감(모든 구단) */
  const oInj = proto._injuryDay;
  proto._injuryDay = function (d) {
    const S = this.S, playing = new Set(); for (const g of (S.schedule[d] || [])) { playing.add(g[0]); playing.add(g[1]); }
    let dirty = false;
    for (const t of TEAMS) for (const p of this.players(t)) if (p.shp && p.shp.n > 0 && p.active && playing.has(t)) { p.shp.n--; if (p.shp.n <= 0) delete p.shp; dirty = true; }
    const r = oInj ? oInj.apply(this, arguments) : undefined;
    for (const t of TEAMS) for (const p of this.players(t)) {
      const out = this.isInj(p) && !(p.inj && p.inj.natl);
      if (out) { p.outD = (p.outD || 0) + 1; continue; }
      if (p.outD) { const rr = this.shpRustFor(p.outD); if (rr && this._shpSet(p, rr.v0, rr.n0, `부상 공백 ${p.outD}일`)) { dirty = true; if (t === S.userTeam) news(this, `실전 감각: ${p.ko} — ${p.outD}일 공백 뒤 복귀, 감각을 찾는 데 1군 ${rr.n0}경기일 정도 걸립니다.`); } delete p.outD; }
    }
    if (dirty) this.invalidate();
    return r;
  };

  /* 새 시즌: 감각 보정·결장일 초기화 → 캠프 결과 반영 */
  const oApply = proto._campEvApply;
  proto._campEvApply = function () {
    const S = this.S; for (const id in S.players) { const p = S.players[id]; delete p.shp; delete p.outD; }
    const r = oApply ? oApply.apply(this, arguments) : undefined;
    const c = S.campShp; if (c && c.y === S.year - 1) {
      let n = 0; for (const id of Object.keys(c.p)) { const p = S.players[id], x = c.p[id]; if (!p || p.team !== S.userTeam || p.retired) continue; p.shp = { v0: x.v, n0: x.n, n: x.n, why: x.why }; n++; }
      if (n) news(this, `스프링캠프 실전 감각 반영: ${n}명`);
      this.invalidate();
    }
    S.campShp = null; return r;
  };
  proto.campShp = function () { const S = this.S; if (!S.campShp || S.campShp.y !== S.year) S.campShp = { y: S.year, p: {}, games: [], scrim: null }; return S.campShp; };
  proto.campGames = function () { const c = this.S.campShp; return c && c.y === this.S.year ? c : null; };
  const put = (c, p, v, n, why) => { const cur = c.p[p.id]; if (cur && Math.abs(cur.v) >= Math.abs(v) && Math.sign(cur.v) === Math.sign(v)) return; c.p[p.id] = { v, n, why }; };

  const starters = L => { const S = L.S, set = S.teams[S.userTeam].set || {}, ids = new Set(); for (const x of (set.lineup || [])) ids.add(x.id); for (const id of (set.rotation || [])) ids.add(id); return ids; };
  const oEv = proto._campEvents;
  proto._campEvents = function (day) {
    const r = oEv ? oEv.apply(this, arguments) : undefined, S = this.S; if (S.phase !== 'offseason') return r;
    if (day === SCRIM_DAY) {
      S.events = S.events || { seq: 0, list: [] }; if (S.events.list.some(e => e.type === 'camp' && e.data && e.data.y === S.year && e.data.kind === 'scrim')) return r;
      const st = starters(this), act = this.players(S.userTeam).filter(p => p.active), young = this.players(S.userTeam).filter(p => p.age <= 24 && !this.isInj(p)).length;
      const e = this._evAdd({ type: 'camp', title: '스프링캠프: 청백전 운영', ttl: 9999, def: 'skip', rec: young >= 6 ? 'young' : 'skip', data: { y: S.year, kind: 'scrim' },
        text: `캠프 청백전 일정이 잡혔습니다. 주전(라인업·선발) ${st.size}명, 1군 ${act.length}명, 24세 이하 ${young}명. 운영 방침에 따라 개막 직후 실전 감각이 달라집니다(1군 경기일 기준으로 사라짐).`,
        choices: [{ k: 'star', label: '주전 위주', hint: '개막 주전 9명·선발 5명 감각 좋음(5경기일), 나머지 1군 감각 저하(3경기일)' },
          { k: 'young', label: '유망주 시험', hint: '24세 이하 상위 4명 개별 훈련 +2일, 주전 감각 저하(3경기일)' },
          { k: 'skip', label: '고르게 (변화 없음)', hint: '모두 고르게 출전' }] });
      e.exp = 1e9;
    }
    if (PRAC_DAYS.includes(day)) this._campPractice(day);
    return r;
  };
  const oRes = proto._campEvResolve;
  proto._campEvResolve = function (e, k) {
    const D = e.data || {}; if (D.kind !== 'scrim') return oRes.apply(this, arguments);
    const S = this.S; if (D.y !== S.year) return '지난 캠프 소식입니다.';
    const c = this.campShp(), cv = this.campEv(), st = starters(this), act = this.players(S.userTeam).filter(p => p.active); let res;
    if (k === 'star') { for (const p of act) put(c, p, st.has(p.id) ? K.star : K.bench, st.has(p.id) ? K.nShort : 3, st.has(p.id) ? '청백전 주전 위주' : '청백전 출전 적음'); res = `청백전 주전 위주: 주전 ${act.filter(p => st.has(p.id)).length}명 개막 감각 좋음, 나머지 1군 감각 저하.`; }
    else if (k === 'young') {
      const ys = this.players(S.userTeam).filter(p => p.age <= 24 && !this.isInj(p)).sort((a, b) => this.ovr(b) - this.ovr(a)).slice(0, 4);
      for (const p of ys) cv.p[p.id] = (cv.p[p.id] || 0) + 2; for (const p of act) if (st.has(p.id)) put(c, p, K.proStar, 3, '청백전 출전 적음');
      res = `청백전 유망주 시험: ${ys.map(p => p.ko).join('·') || '대상 없음'} 개별 훈련 +2일, 주전 개막 감각 저하.`;
    } else res = '청백전을 고르게 운영합니다(변화 없음).';
    c.scrim = k; cv.log.push(res); return res;
  };
  proto._campPractice = function (day) {
    const S = this.S, t = S.userTeam, c = this.campShp(); if (c.games.some(g => g.day === day)) return null;
    const r = rngFor(S.seed, S.year, 8900, day), opps = TEAMS.filter(x => x !== t), opp = opps[Math.floor(r.random() * opps.length)];
    const top = tm => { const H = this.players(tm).filter(p => p.type === 'B' && !this.isInj(p)).sort((a, b) => this._runsB(b, true) - this._runsB(a, true)).slice(0, 9), P = this.players(tm).filter(p => p.type === 'P' && !this.isInj(p)).sort((a, b) => this._runsP(b) - this._runsP(a)).slice(0, 6);
      return { H, P, s: H.reduce((a, p) => a + this._runsB(p, true), 0) + 0.6 * P.reduce((a, p) => a + this._runsP(p), 0) }; };
    const A = top(t), B = top(opp), z = A.s - B.s, pois = m => { const L2 = Math.exp(-m); let k = 0, q = 1; do { k++; q *= r.random(); } while (q > L2); return k - 1; };
    const rs = pois(clamp(4.4 + z * 0.02, 2.8, 6.4)), ra = pois(clamp(4.4 - z * 0.02, 2.8, 6.4));
    const pick = (arr, f) => { const tot = arr.reduce((a, p) => a + Math.exp(clamp(f(p) / 8, -2, 3)), 0); let x = r.random() * tot; for (const p of arr) { x -= Math.exp(clamp(f(p) / 8, -2, 3)); if (x <= 0) return p; } return arr[0]; };
    const mb = A.H.length ? pick(A.H, p => this._runsB(p, true)) : null, mp = A.P.length ? pick(A.P, p => this._runsP(p)) : null;
    const g = { day, opp, rs, ra, res: rs > ra ? 'W' : rs < ra ? 'L' : 'D', mvpB: mb ? mb.id : null, mvpP: mp ? mp.id : null };
    c.games.push(g); if (mb) put(c, mb, K.mvp, K.nShort, '연습경기 수훈'); if (mp) put(c, mp, K.mvp, K.nShort, '연습경기 수훈');
    news(this, `스프링캠프 연습경기: vs ${KO0[opp] || opp} ${rs}:${ra} ${g.res === 'W' ? '승' : g.res === 'L' ? '패' : '무'}${mb ? ` — 수훈 ${mb.ko}` : ''}${mp ? `·${mp.ko}` : ''} (개막 감각 좋음 5경기일 · 시즌 기록과 무관)`);
    return g;
  };
});
