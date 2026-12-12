// 중계 B안 엔진 값: 다음 타자 = 타순, 구원 순위 = 투입 가능 투수(던진·현재·부상 제외), 점수 공식·정렬·7회 전 마무리 아껴 두기
const fs = require('fs'), path = require('path'), assert = require('assert'); const { League } = require('./src/league.js'); require('./src/offseason.js');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'src/gamedata.json'), 'utf8')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
let states = 0, field = 0, closerEarlyTop = 0, closerEarly = 0;
for (const [team, seed] of [['Lions', 2027], ['Eagles', 31], ['Twins', 7]]) {
  const L = League.create(base, team, seed); for (let gm = 0; gm < 3; gm++) {
    let r = L.advance(5, true); if (r.status !== 'userGame') continue; const ctx = L.startUserGame(r.game, r.idx), g = ctx.live, us = ctx.userSide, E = ctx.E, S = L.S;
    while (!g.finished) {
      states++; const nb = L.nextBatters(g, 3), bs = g.batSide;
      ok(nb.length === 3 && nb.every((x, i) => x.id === g.L[bs][(g.idx[bs] + i) % 9].id && x.ord === (g.idx[bs] + i) % 9 + 1), '다음 타자 = 타순');
      ok(nb[0].id === g.batter.id, '첫 번째 = 지금 타자');
      if (g.fldSide === us) { field++;
        const rk = L.relRank(g, us, E), used = new Set([...g.staff[us].used]);
        ok(rk.every(x => !used.has(E.pitById[x.id].name) && x.id !== g.pitcher.id && !L.isInj(S.players[x.id])), '던진·현재·부상 투수 제외');
        const all = L.pitchers(g[us], true).filter(p => E.pitById[p.id] && !used.has(E.pitById[p.id].name) && !L.isInj(p) && p.id !== g.pitcher.id); ok(all.length === rk.length, '투입 가능 투수 전원 포함');
        for (let i = 1; i < rk.length; i++) ok(rk[i - 1].sp < rk[i].sp || (rk[i - 1].sp === rk[i].sp && rk[i - 1].score >= rk[i].score), '구원 먼저, 점수 내림차순');
        for (const x of rk) { const mv = x.vs.reduce((a, v, i) => a + [1, .5, .5][i] * (v === 'good' ? 5 : v === 'bad' ? -5 : 0), 0), sc = x.left * .5 + x.ovr * .5 + (x.closer ? 4 : 0) + mv - (x.tired ? 20 : 0) - (x.closer && g.inning < 7 ? 30 : 0); ok(Math.abs(sc - x.score) < 0.06, '점수 공식'); ok(x.tired === ((S.players[x.id].fat || 0) >= 35), '지침 판정'); }
        const top = rk.filter(x => !x.sp && !x.tired); if (g.inning < 7 && top.some(x => x.closer)) { closerEarly++; if (top[0].closer && top.length > 1) closerEarlyTop++; }
      }
      if (g.fldSide === us && g.inning >= 6 && g.pitchFatigue(us).pct > 0.9) { const rk = L.relRank(g, us, E).filter(x => !x.sp && !x.tired); if (rk.length) g.changePitcher(us, E.pitById[rk[0].id]); }
      g.step();
    }
    L.finishUserGame(ctx);
  }
}
ok(states > 300 && field > 150, `상태 ${states} · 수비 ${field}`);
ok(closerEarlyTop / Math.max(1, closerEarly) < 0.2, `7회 전 마무리가 1순위인 비율 ${closerEarlyTop}/${closerEarly}`);
console.log(`(상태 ${states} · 수비 ${field} · 7회 전 마무리 1순위 ${closerEarlyTop}/${closerEarly})`); console.log('livepanel tests ok', n);
