/* 중계 정합성: ① 타석 직전 주자·아웃(livePreState)이 엔진 실제 상태와 같다(도루·폭투 등 타석 전 이벤트 포함)
 *  ② 경기 중계 기록 저장(pbpSave)·찾기(pbpFind)·최근 N경기 보관·저장/불러오기 왕복 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
let steps = 0, withPre = 0, kinds = {};
for (const [team, seed] of [['Eagles', 3], ['Lions', 5], ['Twins', 7], ['Bears', 9]]) {
  const L = League.create(base, team, seed);
  for (let gm = 0; gm < 4; gm++) {
    const r = L.advance(5, true); if (r.status !== 'userGame') continue; const ctx = L.startUserGame(r.game, r.idx), g = ctx.live;
    while (!g.finished) {
      const l0 = g.log.length, h = g.h, bb0 = g.bases.map(x => x ? x.id : null), o0 = g.outs; let snap = null;
      h.log.push = function (e) { if (e.k !== 'PA') snap = { bb: h.bases.map(x => x ? x.id : null), o: h.outs }; return Array.prototype.push.apply(this, arguments); };
      g.step(); steps++;
      const ev = g.log.slice(l0), pa = ev.filter(e => e.k === 'PA').pop(); if (!pa) continue;
      const ps = L.livePreState(bb0, o0, ev), truth = snap || { bb: bb0, o: o0 };
      if (ps.n) { withPre++; ev.filter(e => e.k !== 'PA').forEach(e => { kinds[e.k] = (kinds[e.k] || 0) + 1; }); }
      ok(JSON.stringify(ps.bb) === JSON.stringify(truth.bb), `타석 직전 주자 ${JSON.stringify(ps.bb)} ≠ 엔진 ${JSON.stringify(truth.bb)} (${ev.map(e => e.k).join(',')})`);
      ok(ps.o === truth.o, `타석 직전 아웃 ${ps.o} ≠ 엔진 ${truth.o}`);
      if (pa.dout !== undefined) ok(ps.o === pa.outs - pa.dout, `타석 직전 아웃 ${ps.o} ≠ 기록 ${pa.outs}-${pa.dout}`);
    }
    L.finishUserGame(ctx);
  }
  if (team === 'Eagles') {   /* ② 저장·찾기·보관 개수 */
    const res = L.S.results.filter(x => x.user);
    ok(res.length >= 3, '직접 지휘 경기 결과 ' + res.length);
    const feed = [{ w: '1회초', t: '김선수 안타' }, { w: '', t: '— 1회초 —', sys: true }, { w: '1회초', t: '박선수 홈런', run: true, hot: true }, { w: '', t: '▶ 해설', sys: true, cm: true }];
    const x = res[0], rec = L.pbpSave({ day: x.day, home: x.home, away: x.away, rh: x.rh, ra: x.ra, lbl: '테스트' }, feed);
    ok(rec.lines.length === 4 && rec.lines[0][1] === '▶ 해설' && rec.lines[3][1] === '김선수 안타', '시간 순(오래된 것 먼저)으로 저장');
    ok(L.pbpFlags(rec.lines[1][2]).run && L.pbpFlags(rec.lines[1][2]).hot && L.pbpFlags(rec.lines[0][2]).cm && L.pbpFlags(rec.lines[0][2]).sys, '플래그 보존');
    ok(L.pbpFind(x.day, x.home, x.away) === rec, '결과 행으로 찾기');
    ok(L.pbpFind(x.day, x.away, x.home) === null && L.pbpFind(x.day, x.home, x.away, L.S.year - 1) === null, '다른 팀 순서·다른 해는 못 찾음');
    for (let i = 0; i < L.PBP_N + 5; i++) L.pbpSave({ day: 1000 + i, home: 'A', away: 'B', rh: 0, ra: 0 }, feed);
    ok(L.S.pbp.length === L.PBP_N && L.S.pbp[L.PBP_N - 1].day === 1000 + L.PBP_N + 4, `최근 ${L.PBP_N}경기만 보관`);
    const L2 = League.load(L.save());
    ok(L2.S.pbp && L2.S.pbp.length === L.PBP_N && L2.S.pbp[0].lines[0][1] === '▶ 해설', '저장·불러오기 후 유지');
  }
}
ok(steps > 1000 && withPre >= 20, `표본 ${steps}진행 · 타석 전 이벤트 ${withPre}`);
console.log(`livefeed ok (${n} checks · ${steps} steps · 타석 전 이벤트 ${withPre}건 ${JSON.stringify(kinds)})`);
