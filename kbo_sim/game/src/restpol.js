/* KBO 감독 모드: 주전 휴식 정책(운영 방침 'rest')
 *  - 주전 우선(star, 기본): 자동 휴식 없음 — 이전과 완전히 같다.
 *  - 균형(bal): 32세 이상 또는 포수는 연속 선발 12경기를 채우면 다음 경기 하루 쉰다.
 *  - 휴식 우선(rest): 30세 이상 또는 포수는 7경기, 나머지는 14경기 연속 선발 뒤 하루 쉰다.
 *  쉬는 날은 저장 라인업을 건드리지 않고 그 경기만 같은 수비 위치 최적 후보(결장 대체와 같은 기준)가 나선다.
 *  효과: 쉰 선수는 그날 경기 노출이 없으므로 부상 판정 1회를 건너뛴다(off_injury.js). 경기력 회복 보너스는 근거가 없어 넣지 않았다(⚠ ASSUMPTIONS).
 *  연속 선발 수는 S.restCs = {y, n:{id: 경기 수}} — 해가 바뀌면 0부터. 직접 짠 오늘 타순(경기 전 브리핑)이 있으면 휴식을 적용하지 않는다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const proto = LG.League.prototype;
  const RULE = {
    star: () => 0,
    bal: (p, pos) => (p.age >= 32 || pos === 'C') ? 12 : 0,
    rest: (p, pos) => (p.age >= 30 || pos === 'C') ? 7 : 14
  };
  proto.restPolicy = function () { return this.policy().rest; };
  proto.restLimit = function (p, pos) { const f = RULE[this.restPolicy()] || RULE.star; return f(p, pos); };
  proto._restCs = function () { const S = this.S; if (!S.restCs || S.restCs.y !== S.year) S.restCs = { y: S.year, n: {} }; return S.restCs.n; };
  proto._restPick = function (spec) {
    if (this.restPolicy() === 'star') return [];
    const S = this.S, t = S.userTeam, cs = this._restCs(), out = [];
    const H = this.hitters(t, true).filter(h => h.active && !this.isInj(h));
    spec.forEach((x, i) => {
      const p = S.players[x.id]; if (!p) return; const lim = this.restLimit(p, x.pos);
      if (!lim || (cs[p.id] || 0) < lim) return;
      const pool = H.filter(h => !spec.some(s => s.id === h.id)); if (!pool.length) return;
      const v = b => this._runsB(b, true) + this.defRuns(b, x.pos) - this.fitPenalty(b, x.pos), pl = pool.sort((a, b) => v(b) - v(a))[0];
      spec[i] = { id: pl.id, pos: x.pos }; p.restSkip = true; cs[p.id] = 0; out.push({ out: p, in: pl, pos: x.pos });
    });
    if (out.length) S.news.unshift({ year: S.year, day: S.day, text: `휴식 정책: ${out.map(o => `${o.out.ko} 휴식 → ${o.in.ko}`).join(', ')}` });
    return out;
  };
  proto._restAfter = function (spec) {
    const S = this.S, cs = this._restCs(), ids = new Set(spec.map(x => x.id));
    for (const h of this.hitters(S.userTeam)) { if (ids.has(h.id)) cs[h.id] = (cs[h.id] || 0) + 1; else if (cs[h.id]) cs[h.id] = 0; }
  };
  /* 라인업 화면용: 선발 9명의 연속 선발 수와 한도(0 = 자동 휴식 대상 아님) */
  proto.restStatus = function () {
    const S = this.S, cs = this._restCs(), set = S.teams[S.userTeam].set;
    return set.lineup.map(x => { const p = S.players[x.id]; return p ? { id: p.id, cs: cs[p.id] || 0, lim: this.restLimit(p, x.pos) } : null; }).filter(Boolean);
  };
  /* 자동 배치 고정(핀): 내 팀 set.pins — 자동 설정 때 반드시 라인업에 넣을 타자(최대 9명) */
  proto.togglePin = function (id) {
    const S = this.S, set = S.teams[S.userTeam].set, p = S.players[id]; if (!p || p.team !== S.userTeam || p.type !== 'B') return false;
    const a = set.pins = (set.pins || []).filter(x => S.players[x] && S.players[x].team === S.userTeam);
    const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else { if (a.length >= 9) return false; a.push(id); }
    return true;
  };
  proto.pins = function () { const S = this.S, set = S.teams[S.userTeam].set; return (set.pins || []).filter(x => S.players[x] && S.players[x].team === S.userTeam); };
});
