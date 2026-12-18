/* KBO 감독 모드: 우천 취소·순연(제안 5)
 *  - 그날 경기 직전에 날씨를 정한다: 전국 비 전선(그날 하나) + 구장별 국지성 비. 돔 구장(고척, 2028~ 청라돔, 2032~ 잠실돔 — 게임에 이미 들어간 구장 계획과 같은 가정)은 취소 없음.
 *  - 취소된 경기는 정규 일정(144경기일) 뒤의 잔여 경기일로 순연한다(두 팀 모두 비는 가장 이른 날, 잠실 두 팀 동시 홈 금지). 실제 KBO처럼 정규시즌이 길어지고 포스트시즌이 그만큼 밀린다.
 *  - 실제 KBO의 더블헤더·월요일 예비일 편성은 넣지 않았다(엔진이 팀당 하루 한 경기 전제) → ⚠ 단순화.
 *  - 빈도 ⚠ 가정: 2025 KBO는 8월 19일 잔여 일정 발표 때 우천 순연 등 재편성 대상이 53경기(KBO 보도자료). 월별 전선 확률은 장마철(7월)을 가장 높게 둔 게임 설정.
 *  - 다음 내 경기까지는 날씨를 미리 확정한다(하루 전 발표하는 상대 선발이 무효가 되지 않게). 그다음 경기의 예보(☔ %)는 실제 결과를 정하는 전선 값의 조건부 확률 그대로. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, news, KO0, TEAMS } = LG.OFFC;
  const K = { front: { 3: 0.05, 4: 0.1, 5: 0.1, 6: 0.12, 7: 0.22, 8: 0.12, 9: 0.08, 10: 0.06, 11: 0.05 }, inFront: 0.6, local: 0.025, hist: 10 };
  proto.rainTerms = function () { return JSON.parse(JSON.stringify(K)); };
  proto.isDome = function (t, y) { y = y === undefined ? this.S.year : y; return t === 'Heroes' || (t === 'Landers' && y >= 2028) || ((t === 'Bears' || t === 'Twins') && y >= 2032); };
  proto.rain = function () {
    const S = this.S; if (!S.rain || S.rain.y !== S.year) { const h = S.rain && S.rain.hist ? S.rain.hist : []; if (S.rain && S.rain.y !== S.year && S.rain.list) { h.unshift({ y: S.rain.y, n: S.rain.list.length, ext: Math.max(0, (S.rain.len || S.rain.base) - S.rain.base) }); h.length = Math.min(h.length, K.hist); }
      S.rain = { y: S.year, base: 144, done: {}, list: [], hist: h }; }
    return S.rain;
  };
  const month = (L, d) => L.dateOf(d).getUTCMonth() + 1;
  proto._rainFront = function (d) { const S = this.S, f = K.front[month(this, d)] || 0.05; return rngFor(S.seed, S.year, d, 6601).random() < f; };
  proto.rainChance = function (t, d) { if (this.isDome(t)) return 0; return Math.round(((this._rainFront(d) ? K.inFront : 0) + K.local) * 100) / 100; };   /* 홈 구장 t의 d일 취소 확률(예보) */
  /* d일 일정에서 그날 비로 취소될 경기를 빼고 잔여 경기일로 옮긴다(하루 한 번, 결정적) */
  proto._rainDay = function (d) {
    const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return; if (!S.schedule || d >= S.schedule.length) return;
    const R = this.rain(); if (R.done[d]) return; R.done[d] = 1;
    if (S.pendingDay === d || (S.userGameDone && S.userGameDone[d])) return;   /* 이미 시작한 날은 건드리지 않는다(이전 저장 호환) */
    const front = this._rainFront(d), rd = S.schedule[d], keep = [], off = [];
    for (const g of rd) { if (this.isDome(g[0])) { keep.push(g); continue; } const p = (front ? K.inFront : 0) + K.local; if (rngFor(S.seed, S.year, d, 6610 + TEAMS.indexOf(g[0])).random() < p) off.push(g); else keep.push(g); }
    if (!off.length) return;
    S.schedule[d] = keep; const out = [];
    for (const g of off) { const to = this._rainSlot(g, d); const x = { d, h: g[0], a: g[1], to, front }; R.list.push(x); out.push(x); }
    R.len = S.schedule.length; this.invalidate();
    const me = S.userTeam, mine = out.find(x => x.h === me || x.a === me), nm = t => KO0[t] || t;
    if (mine) news(this, `☔ ${this.dateStr(d)} ${nm(mine.h === me ? mine.a : mine.h)}전(${mine.h === me ? '홈' : '원정'})이 비로 취소됐습니다 — ${this.dateStr(mine.to)}로 순연.`);
    if (this.lgNews) this.lgNews('우천 취소', `☔ ${this.dateStr(d)} 우천 취소 ${out.length}경기`, out.map(x => `${nm(x.a)}-${nm(x.h)}(${nm(x.h)} 홈) → ${this.dateStr(x.to)}`).join(' · ') + (front ? ' — 전국에 비 소식.' : ' — 국지성 비.'), { teams: [].concat(...out.map(x => [x.h, x.a])), imp: mine ? 2 : 1 });
  };
  proto._rainSlot = function (g, d) {
    const S = this.S, R = this.rain(), [h, a] = g, jam = t => t === 'Bears' || t === 'Twins';
    for (let j = Math.max(R.base, d + 1); j < S.schedule.length; j++) { const rd = S.schedule[j]; if (rd.some(x => x.includes(h) || x.includes(a))) continue; if (jam(h) && rd.some(x => jam(x[0]))) continue; rd.push([h, a]); return j; }
    S.schedule.push([[h, a]]); return S.schedule.length - 1;
  };
  /* 조회 */
  proto.rainList = function (t) { const R = this.rain(); return R.list.filter(x => !t || x.h === t || x.a === t); };
  proto.rainOn = function (d, t) { return this.rainList(t).filter(x => x.d === d); };
  proto.rainStats = function () {
    const R = this.rain(), byT = {}, byM = {}; for (const t of TEAMS) byT[t] = 0;
    for (const x of R.list) { byT[x.h]++; byT[x.a]++; const m = month(this, x.d); byM[m] = (byM[m] || 0) + 1; }
    return { y: R.y, n: R.list.length, byT, byM, ext: Math.max(0, this.S.schedule.length - R.base), hist: R.hist.slice() };
  };
  /* 아직 날씨가 정해지지 않은 가장 가까운 내 경기(3일 안)의 예보: 실제 결과를 정할 값(전선)과 같은 값. 다음 내 경기는 이미 확정(_rainAhead)이라 그다음 경기가 대상 */
  proto.rainForecast = function () {
    const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return null; const me = S.userTeam;
    for (let j = S.day; j < S.schedule.length && j <= S.day + 3; j++) { const g = S.schedule[j].find(x => x[0] === me || x[1] === me); if (!g) continue; if (this.rain().done[j]) continue; const p = this.rainChance(g[0], j); return { d: j, home: g[0], p, dome: this.isDome(g[0]) }; }
    return null;
  };
  /* 오늘부터 다음 내 경기일까지 날씨를 확정한다: 하루 전에 발표하는 상대 선발(oppscout)이 비로 무효가 되지 않게.
   * 날씨는 시드·해·날짜로만 정해지고 항상 날짜 순서로 처리하므로, 언제 확정해도 결과(순연 위치 포함)는 같다. */
  proto._rainAhead = function () { const S = this.S; if (S.phase !== 'regular' && S.phase !== 'preseason') return; if (!S.schedule) return; const me = S.userTeam;
    for (let j = S.day; j < S.schedule.length && j <= S.day + 12; j++) { this._rainDay(j); if (S.schedule[j].some(g => g[0] === me || g[1] === me)) break; } };
  /* 진행 연결: 하루를 시작하기 직전·끝난 직후(다음 날 화면에 이미 반영)·상대 선발 발표 직전 */
  { const o = proto.playDay; proto.playDay = function () { this._rainAhead(); const r = o.apply(this, arguments); if (this.S.phase === 'regular') this._rainAhead(); return r; }; }
  { const o = proto.finishUserGame; proto.finishUserGame = function () { const r = o.apply(this, arguments); if (this.S.phase === 'regular') this._rainAhead(); return r; }; }
  if (proto._oppPredScan) { const o = proto._oppPredScan; proto._oppPredScan = function () { this._rainAhead(); return o.apply(this, arguments); }; }
  /* 달력: 취소된 날·순연 경기 표시 */
  if (proto.calMonth) { const o = proto.calMonth; proto.calMonth = function () { const r = o.apply(this, arguments), me = this.S.userTeam, R = this.rain();
    for (const c of (r && r.cells) || []) { if (c.d === null || c.d === undefined) continue; const x = R.list.find(z => z.d === c.d && (z.h === me || z.a === me)); if (x && !c.game) c.off = '☔ 우천 취소'; const y = R.list.find(z => z.to === c.d && (z.h === me || z.a === me)); if (y && c.game && !c.marks.some(m => m.k === 'rain')) c.marks = c.marks.concat([{ d: c.d, k: 'rain', t: '순연 경기' }]); }
    return r; }; }
});
