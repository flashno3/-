/* 자책점(ERA)·세이버 지표 정합성: 엔진 자책점 집계(난수 흐름 불변) + 리그 평균 기준 지표가 정의대로 맞는지 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const near = (a, b, e) => Math.abs(a - b) <= e;
const L = League.create(base, 'Lions', 7), S = L.S; L.faAdvance(75); L.closeFA(); L.advance(300, false);
ok(L.erComplete(), '새 리그는 첫 시즌부터 자책점 집계');
/* 1) 자책점 범위: 0 ≤ ER ≤ R(투수별·리그), 리그 비자책 비율이 실제(2019~2026 KBO 현역 투수 기록 ER/R 0.90~0.915)와 크게 다르지 않음 */
let R = 0, ER = 0, bad = 0; for (const c of Object.values(S.stats.pit)) { R += c.R || 0; ER += c.ER || 0; if (!(c.ER >= 0 && c.ER <= c.R)) bad++; }
ok(bad === 0, '투수별 0 ≤ 자책 ≤ 실점 ' + bad); ok(ER / R > 0.88 && ER / R < 0.97, '리그 자책/실점 ' + (ER / R).toFixed(3));
for (const c of Object.values(S.stats2.pit)) ok((c.ER || 0) <= (c.R || 0), '2군 자책 ≤ 실점');
/* 2) 같은 시드면 자책점 추가 전후 경기 결과가 같아야 한다(난수 흐름 불변) — 실점 합계로 확인: 실점은 엔진 원래 집계 */
const L2 = League.create(base, 'Lions', 7); L2.faAdvance(75); L2.closeFA(); L2.advance(300, false); let R2 = 0; for (const c of Object.values(L2.S.stats.pit)) R2 += c.R || 0; ok(R2 === R, '결정적(같은 시드 같은 실점)');
/* 3) 리그 상수 정의: 리그 wOBA = 리그 출루율, 이닝 가중 FIP = 리그 ERA, 타석 가중 wRC+ ≈ 100(구장 보정 오차) */
const lg = L.saberLg(); let wb = 0, pa = 0, wr = 0, fip = 0, ip = 0, war = 0, warP = 0;
for (const id in S.stats.bat) { const m = L.saberB(S.players[id]); if (!m) continue; wb += m.wOBA * m.PA; wr += m['wRC+'] * m.PA; pa += m.PA; war += m.WAR; }
for (const id in S.stats.pit) { const m = L.saberP(S.players[id]); if (!m) continue; fip += m.FIP * m.IP; ip += m.IP; warP += m.WAR; ok(m.ERA !== null && m.ERA >= 0, 'ERA 계산'); }
ok(near(wb / pa, lg.obp, 0.002), `리그 wOBA ${(wb / pa).toFixed(4)} = 출루율 ${lg.obp.toFixed(4)}`); ok(near(fip / ip, lg.era, 0.01), `리그 FIP ${(fip / ip).toFixed(3)} = ERA ${lg.era.toFixed(3)}`);
ok(near(wr / pa, 100, 4), '타석 가중 wRC+ ≈ 100 ' + (wr / pa).toFixed(1));
/* 4) WAR 총량: FanGraphs 기준 MLB 1000 WAR/2430경기를 KBO 720경기로 환산하면 약 296 — 게임 합계가 그 근처, 타자 비중 50~65% */
const tot = war + warP; ok(tot > 230 && tot < 360, '리그 WAR 합 ' + tot.toFixed(0)); ok(war / tot > 0.5 && war / tot < 0.65, '타자 WAR 비중 ' + (war / tot).toFixed(2));
/* 5) 백분위: 0~100, 방향(ERA 최저 → 높은 백분위, 삼진% 최고 타자 → 낮은 백분위) */
const qp = Object.keys(S.stats.pit).map(id => [S.players[id], S.stats.pit[id]]).filter(([p, c]) => c.outs >= 300).map(([p]) => [p, L.saberP(p)]).sort((a, b) => a[1].ERA - b[1].ERA);
{ const pv = L.saberPool('P').vals.ERA, mn = pv[0], mx = pv[pv.length - 1];   /* 백분위 비교 집단(1.5이닝×경기 이상)에는 구원 투수도 있어 규정 이닝 1위가 집단 1위는 아닐 수 있다(2026-12-18 시드 7: 규정 1위 94 — 더 낮은 구원 3명) → 집단 최저·최고로 방향, 규정 투수는 순서로 확인 */
  ok(L.saberPct('P', 'ERA', mn) >= 95 && L.saberPct('P', 'ERA', mx) <= 5, `ERA 백분위 방향(집단 최저 ${mn.toFixed(2)}·최고 ${mx.toFixed(2)})`);
  ok(L.saberPct('P', 'ERA', qp[0][1].ERA) >= 85 && L.saberPct('P', 'ERA', qp[qp.length - 1][1].ERA) <= 10 && L.saberPct('P', 'ERA', qp[0][1].ERA) > L.saberPct('P', 'ERA', qp[qp.length - 1][1].ERA), 'ERA 백분위 방향(규정 투수)'); }
const qb = Object.keys(S.stats.bat).map(id => [S.players[id], S.stats.bat[id]]).filter(([p, c]) => c.PA >= 400).map(([p]) => [p, L.saberB(p)]).sort((a, b) => b[1]['K%'] - a[1]['K%']);
ok(L.saberPct('B', 'K%', qb[0][1]['K%']) <= 10, '삼진% 많을수록 낮은 백분위'); ok(L.saberPct('B', 'wRC+', 1e9) === 100 && L.saberPct('B', 'wRC+', -1e9) === 0, '백분위 범위');
/* 6) 시즌 기록 보관: 커리어 행·리그 기록 행에 자책점 */
L.startPostseason && 0; L._careerSnapshot(); const cp = L.careerCols().P, ei = cp.indexOf('ER'); ok(ei >= 0, '커리어 열에 ER');
const sp = qp[0][0], row = sp.seasons.find(x => x.y === S.year); ok(row && row.c[ei] === S.stats.pit[sp.id].ER, '커리어 행 자책점');
/* 7) 예전 저장(자책점 집계 이전 시즌): ERA 는 '-'(null), 다음 시즌부터 집계 */
const L3 = League.load(L.save()); delete L3.S.erYear; ok(!L3.erComplete() && L3.saberP(sp).ERA === null, '집계 이전 시즌 ERA 숨김'); L3._careerSnapshot(); ok(sp.id && L3.S.players[sp.id].seasons.find(x => x.y === S.year).c[ei] === null, '집계 이전 시즌 커리어 자책점 null');
console.log(`saber tests ok ${n} (ER/R ${(ER / R).toFixed(3)}, ERA ${lg.era.toFixed(2)}, RA9 ${lg.ra9.toFixed(2)}, WAR 타자 ${war.toFixed(0)}·투수 ${warP.toFixed(0)})`);
