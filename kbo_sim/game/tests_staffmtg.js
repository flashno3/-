/* 주간 스태프 회의: 주기, 권고 근거 = 기존 점검 함수, 해소 판정, 합계, 경기 영향 없음, 결정성·저장, 수신함 연결 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const T = League.prototype.smtgTerms.call({});
for (const [team, seed] of [['Lions', 3], ['Heroes', 6]]) {
  const L = League.create(base, team, seed), S = L.S; L.faAdvance(75); L.closeFA(); const cap = [];
  const o = L._smtgDay; L._smtgDay = function () { const d = this.S.day, due = this.S.phase === 'regular' && d >= T.from && d % T.every === 0, prev = this.smtgList()[0];
    const pre = due ? { d, items: JSON.parse(JSON.stringify(this.smtgItems())), rec: this.callupList().filter(x => x.rec).map(x => x.p.id), pen: !!(this.penWarn && this.penWarn().on),
      tired: this.players(this.S.userTeam).filter(p => p.type === 'P' && p.active && !this.isInj(p) && this.restInfo(p).level === 'low' && !this.restInfo(p).inRot).map(p => p.id),
      solved: prev && prev.y === this.S.year ? prev.items.map(it => it.st || (this._smtgSolved(it) ? 'solved' : 'kept')) : null } : null;
    const r = o.apply(this, arguments); if (pre) cap.push(pre); return r; };
  L.advance(110, false); const list = L.smtgList().slice().reverse();
  ok(list.length === cap.length && list.length === Math.floor((Math.min(S.day, S.schedule.length) - 1 - T.from) / T.every) + 1, `${team}: 회의 수 ${list.length}`);
  ok(list.every((m, i) => m.d === T.from + i * T.every), '7일마다');
  list.forEach((m, i) => { const c = cap[i];
    ok(JSON.stringify(m.items.map(x => [x.k, x.pid, x.text])) === JSON.stringify(c.items.map(x => [x.k, x.pid, x.text])), '회의 기록 = 그날 상태의 권고');
    ok(m.items.length <= T.max, '최대 건수');
    ok(m.items.filter(x => x.k === 'farm').every(x => c.rec.includes(x.pid)), '콜업 권고 ⊂ 콜업 추천 목록');
    ok(m.items.some(x => x.k === 'pen') === c.pen, '불펜 과부하 권고 = penWarn');
    const rest = m.items.find(x => x.k === 'rest'); ok(rest ? JSON.stringify(rest.v.slice().sort()) === JSON.stringify(c.tired.slice().sort()) : c.tired.length === 0, '구원 피로 권고 = 체력 65 이하 구원 전원');
    ok(m.items.every(x => x.coach && x.coach.title), '코치 보직');
    if (i > 0) ok(JSON.stringify(list[i - 1].items.map(x => x.st)) === JSON.stringify(c.solved), '지난 권고 해소 판정 = 다음 회의 시점 상태'); });
  ok(list.slice(0, -1).every(m => m.items.every(x => x.st)), '지난 회의는 모두 판정');
  const st = L.smtgStats(); ok(st.n === list.slice(0, -1).reduce((a, m) => a + m.items.length, 0) && st.solved === list.flatMap(m => m.items).filter(x => x.st === 'solved').length, '해소율 합계');
  ok(S.news.some(x => x.smtg && L.smtgGet(x.smtg)), '수신함 연결');
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.smtgList()) === JSON.stringify(L.smtgList()), '저장/불러오기');
  console.log(team, '회의', list.length, '권고', st.n, '해소', st.solved, JSON.stringify(st.by));
}
/* 경기 영향 없음·결정성 */
{ const mk = noop => { const L = League.create(base, 'Twins', 4); L.faAdvance(75); L.closeFA(); if (noop) L._smtgDay = function () {}; L.advance(80, false); return L; };
  const A = mk(false), B = mk(true), C = mk(false); ok(A.smtgList().length > 0 && B.smtgList().length === 0, '비교 조건');
  ok(JSON.stringify(A.S.results) === JSON.stringify(B.S.results) && JSON.stringify(A.standings()) === JSON.stringify(B.standings()), '회의는 경기 결과를 바꾸지 않는다');
  ok(JSON.stringify(A.S.smtg) === JSON.stringify(C.S.smtg), '같은 시드 같은 회의'); }
console.log(`staffmtg tests ok (${n})`);
