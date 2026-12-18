/* 시설 특화·노후화·시너지(로드맵 D) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const near = (a, b, e) => Math.abs(a - b) < (e || 1e-9);
const L = League.create(base, 'Eagles', 7), S = L.S, I = L._inv(true); const P = L.investProjects();
const B = Object.values(S.players).find(p => p.team === 'Eagles' && p.type === 'B'), Pi = Object.values(S.players).find(p => p.team === 'Eagles' && p.type === 'P');
// 특화
I.eff.train = 3; const t0 = L.investMult('train', B) - 1; ok(near(L.investMult('train', Pi) - 1, t0), '특화 전 타자=투수');
ok(/3단계/.test((I.eff.train = 2, L.investSetSpec('train', 'bat')) || ''), '2단계 특화 불가'); I.eff.train = 3;
ok(L.investSetSpec('train', 'bat') === null && L.investSpecCost('train') > 0, '첫 선택 무료, 이후 전환 비용'); ok(near(L.investMult('train', B) - 1, t0 * 1.3, 1e-9) && near(L.investMult('train', Pi) - 1, t0 * 0.8, 1e-9), '타격 특화: 타자 ×1.3 / 투수 ×0.8');
const sp0 = L.investSpent(), cc = L.investSpecCost('train'); ok(near(cc, Math.round(P.train.cost[2] * 0.3 * 10) / 10), '전환 비용 = 3단계 30%'); ok(L.investSetSpec('train', 'pit') === null && near(L.investSpent() - sp0, cc, 0.01), '전환 비용 집행');
I.eff.med = 3; const m0 = 1 - L.investMult('med'), d0 = 1 - L.investDur(); L.investSetSpec('med', 'prev'); ok(near(1 - L.investMult('med'), m0 * 1.3, 1e-9) && near(1 - L.investDur(), d0 * 0.8, 1e-9), '예방 중심: 부상 확률 ×1.3 · 복귀 기간 ×0.8');
L.investSpec = null; L.investSetSpec('med', 'rehab'); ok(near(1 - L.investMult('med'), m0 * 0.8, 1e-9) && near(1 - L.investDur(), d0 * 1.3, 1e-9), '재활 중심: 반대');
// 노후화
I.eff.fan = 2; const f0 = L.investFan(); ok(L.investSetMode('cut') === null && L.investMode() === 'cut', '감축 모드'); const upF = L.investUpkeepT(S.userTeam, true), upC = L.investUpkeep(); ok(near(upC, Math.round(upF * 0.5 * 10) / 10, 0.11), '감축 = 유지비 50% ' + upC + '/' + upF);
L._invAge(I, []); ok(L.invCond('fan') === 88, '한 시즌 −12'); ok(near(L.investFan(), f0 * (0.5 + 0.5 * 0.88), 1e-9), '효과 × (0.5+0.5×상태)'); for (let i = 0; i < 10; i++) L._invAge(I, []); ok(L.invCond('fan') === 20, '하한 20');
const rc = L.investRepairCost('fan'); ok(near(rc, Math.round(0.8 * (P.fan.cost[0] + P.fan.cost[1]) * 0.3 * 10) / 10, 0.01), '보수비 = (100−상태)% × 누적 × 0.3 ' + rc);
ok(L.investRepair('fan') === null && L.invCond('fan') === 100 && near(L.investFan(), f0), '보수 → 100 회복'); ok(/필요/.test(L.investRepair('fan')), '이미 100이면 보수 불필요');
L.investSetMode('full'); const c1 = L.invCond('med'); L._invAge(I, []); ok(L.invCond('med') === c1, '전액 납부 시 노후화 없음');
// 시너지
I.eff.scout = 3; I.eff.farm = 2; const fa2 = L.invEffT('farm', S.userTeam); I.eff.farm = 3; const fa3 = L.invEffT('farm', S.userTeam); I.eff.scout = 2; const fa3n = L.invEffT('farm', S.userTeam); ok(near(fa3, fa3n * 1.1, 1e-12) && fa2 > 0, '스카우팅·육성 3단계 시너지 ×1.1');
I.eff.fan = 3; I.eff.md = 3; const md3 = L.invEffT('md', S.userTeam); I.eff.fan = 2; ok(near(md3, L.invEffT('md', S.userTeam) * 1.1, 1e-12), '팬 경험·MD 3단계 시너지 ×1.1');
// 저장 왕복
const L2 = League.fromJSON(JSON.parse(JSON.stringify(S))); ok(L2.invSpec('med') === 'rehab' && L2.invSpec('train') === 'pit' && L2.investMode() === 'full', '저장 후 특화·모드 유지');
console.log('facspec tests ok', n);
