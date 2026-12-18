/* KBO 감독 모드: 일정 달력(월간, FM식)
 *  - calMonth(y, m): 그 달의 날짜 칸(월요일 시작). 칸마다 내 경기(상대·홈/원정·결과)·리그 일정(올스타 휴식기·트레이드 마감·확대 엔트리·드래프트·정규시즌 종료)·휴식 사유.
 *  - calDay(d): 경기일 d의 상세(시리즈 몇 번째·상대 시즌 전적·상대 순위·결과·오늘부터 남은 경기일·가는 길의 리그 일정).
 *  - calRange(): 정규시즌이 걸친 달 목록(이전·다음 달 이동용).
 * 모든 값은 실제 경기 일정(S.schedule)·결과(S.results)·순위에서 계산한다. 예상 선발 같은 추측 값은 넣지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { League } = LG;
  const proto = League.prototype;
  const key = d => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

  proto._calIdx = function () {   // 경기일 → 날짜 키 (해·일정 길이별로 한 번만 계산)
    const S = this.S, len = (S.schedule || []).length, ck = S.year + ':' + len;
    if (this._calC && this._calC.k === ck) return this._calC;
    const byKey = new Map(), dates = [], d = this.dateOf(0);
    for (let i = 0; i < len; i++) { const x = i === 0 ? d : this.dateOf(i); dates.push(x); byKey.set(key(x), i); }
    return (this._calC = { k: ck, byKey, dates, len });
  };
  proto.calRange = function () { const c = this._calIdx(); if (!c.len) return []; const a = c.dates[0], b = c.dates[c.len - 1], out = []; for (let y = a.getUTCFullYear(), m = a.getUTCMonth() + 1; y * 12 + m <= b.getUTCFullYear() * 12 + b.getUTCMonth() + 1; m === 12 ? (y++, m = 1) : m++) out.push({ y, m }); return out; };
  proto.calLive = function () { const S = this.S; return (S.phase === 'regular' || S.phase === 'preseason') && !(S.faMkt && !S.faMkt.closed); };   // 시즌 달력이 실제로 흐르는 중인가(FA 협상 기간·오프시즌·포스트시즌은 아님 — 그때 오늘은 경기일이 아니다)
  proto.calToday = function () { const S = this.S, c = this._calIdx(); if (!c.len) return null; const live = this.calLive(), i = live ? Math.min(S.day || 0, c.len - 1) : (S.day || 0) >= c.len ? c.len - 1 : 0, d = c.dates[i]; return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: live ? i : null }; };   // 시즌 중이 아니면 오늘 표시 없이 개막(또는 마지막) 달
  proto._calMine = function (i) {
    const S = this.S, U = S.userTeam, g = (S.schedule[i] || []).find(x => x[0] === U || x[1] === U); if (!g) return null;
    const home = g[0] === U, opp = home ? g[1] : g[0], r = (S.results || []).find(x => x.day === i && (x.home === U || x.away === U));
    return { opp, home, res: r ? { my: home ? r.rh : r.ra, op: home ? r.ra : r.rh } : null };
  };
  proto.calMonth = function (y, m) {
    const S = this.S, c = this._calIdx(), marks = (c.len ? [{ d: 0, k: 'op', t: '정규시즌 개막' }] : []).concat(this.seasonMarks ? this.seasonMarks().marks : []), mk = new Map(); for (const x of marks) { if (!mk.has(x.d)) mk.set(x.d, []); mk.get(x.d).push(x); }
    const asD = this.allStarBreakDay ? this.allStarBreakDay() : null, asA = asD !== null && c.dates[asD] ? key(c.dates[asD]) : null, asB = asD !== null && c.dates[asD + 1] ? key(c.dates[asD + 1]) : null;
    const first = new Date(Date.UTC(y, m - 1, 1)), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7, s0 = c.len ? key(c.dates[0]) : 0, s1 = c.len ? key(c.dates[c.len - 1]) : 0;
    const cells = [];
    for (let dd = 1; dd <= n; dd++) {
      const dt = new Date(Date.UTC(y, m - 1, dd)), k = key(dt), i = c.byKey.has(k) ? c.byKey.get(k) : null, dow = dt.getUTCDay();
      const cell = { dd, dow, d: i, today: i !== null && i === S.day && this.calLive(), past: i !== null && i < (S.day || 0), marks: i !== null ? (mk.get(i) || []) : [], game: i !== null ? this._calMine(i) : null, off: null };
      if (i === null) cell.off = k < s0 || k > s1 ? (k < s0 ? '개막 전' : '정규시즌 뒤') : asA !== null && k > asA && k < asB ? '올스타 휴식기' : dow === 1 ? '휴식일' : '경기 없음';
      else if (!cell.game) cell.off = '경기 없음';
      cells.push(cell);
    }
    return { y, m, lead, cells };
  };
  proto.calDay = function (i) {
    const S = this.S, c = this._calIdx(); if (i === null || i === undefined || i < 0 || i >= c.len) return null; const g = this._calMine(i), dt = c.dates[i];
    const out = { d: i, y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, dd: dt.getUTCDate(), dow: dt.getUTCDay(), game: g, marks: (this.seasonMarks ? this.seasonMarks().marks : []).filter(x => x.d === i), ahead: this.calLive() ? i - (S.day || 0) : null };
    if (g) {
      let a = i, b = i; const same = j => { const x = this._calMine(j); return x && x.opp === g.opp && x.home === g.home; };
      while (a > 0 && same(a - 1)) a--; while (b < c.len - 1 && same(b + 1)) b++; out.series = { k: i - a + 1, n: b - a + 1 };
      const U = S.userTeam, rs = (S.results || []).filter(r => (r.home === U && r.away === g.opp) || (r.away === U && r.home === g.opp)); let w = 0, l = 0, t = 0;
      for (const r of rs) { const my = r.home === U ? r.rh : r.ra, op = r.home === U ? r.ra : r.rh; if (my > op) w++; else if (my < op) l++; else t++; } out.h2h = { w, l, t };
      const st = this.standings(), o = st.find(x => x.team === g.opp); out.opp = o ? { rank: o.rank, w: o.w, l: o.l, d: o.d } : null;
    }
    if (out.ahead !== null && out.ahead > 0) { const mine = []; for (let j = S.day || 0; j < i; j++) if (this._calMine(j)) mine.push(j); out.gamesBefore = mine.length; out.passMarks = (this.seasonMarks ? this.seasonMarks().marks : []).filter(x => x.d >= (S.day || 0) && x.d < i); }
    return out;
  };
});
