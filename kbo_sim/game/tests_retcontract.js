/* 은퇴 판정과 남은 계약: 계약 기간이 남은 소속 선수는 은퇴 확률 10%(⚠ 가정) — 이전에는 다년 계약 1년 차 37~39세가
 *  한 오프시즌에 10명 안팎 은퇴해 경쟁균형세 합계가 1년 만에 SSG·KIA·LG 30~60억씩 줄었다 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Eagles', 3), S = L.S; L.faAdvance(75); L.closeFA(); L.advance(300, false);
const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
const old = Object.values(S.players).filter(p => !p.retired && p.team in S.teams && p.age >= 36 && p.contract && p.contract.years > 1);
const old1 = Object.values(S.players).filter(p => !p.retired && p.team in S.teams && p.age >= 36 && p.contract && p.contract.years === 1);
L.startOffseason();
const r = old.filter(p => p.retired), r1 = old1.filter(p => p.retired);
ok(old.length >= 8, '계약 남은 36세 이상 ' + old.length);
ok(r.length <= Math.max(2, Math.ceil(old.length * 0.25)), `계약 남은 36세 이상 은퇴 ${r.length}/${old.length}: ${r.map(p => p.ko).join(',')}`);
ok(r1.length / Math.max(1, old1.length) > r.length / old.length, `계약 끝난 고참이 더 많이 은퇴 ${r1.length}/${old1.length} vs ${r.length}/${old.length}`);
ok(['양의지', '박해민', '오지환', '박동원', '김태군', '오태곤'].every(nm => { const p = Object.values(S.players).find(q => q.ko === nm && q.ct); return !p || !p.retired || p.contract.years <= 1; }) || r.length <= 2, '다년 계약 고참이 무더기로 은퇴하지 않음');
console.log('retcontract tests ok', n, `(계약 남은 은퇴 ${r.length}/${old.length}, 계약 끝난 은퇴 ${r1.length}/${old1.length})`);
