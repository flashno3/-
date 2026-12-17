/* 포지션 적합도: 자동 라인업의 수비 추정(fieldEff/fieldRuns)이 엔진(defMods, 내 팀 낯선 포지션 페널티)과 같은 값인지, 낯선 포지션 손해 크기, 자동 라인업 결과 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const POS = ['C', 'SS', '2B', 'CF', '3B', 'RF', 'LF', '1B'], WD = { '2B': .18, 'SS': .22, '3B': .16, '1B': .07, 'LF': .10, 'CF': .17, 'RF': .10, C: 0.12 };
const L = League.create(base, 'Lions', 1); L.faAdvance(75); L.closeFA();

/* 1) 완전 낯선 포지션의 시즌 손해(설계값 ±0.5점) */
{ const blank = { pos: 'DH', gs: {}, px: {}, fr: {} }, want = { C: 35, SS: 25, '2B': 18, CF: 18, '3B': 14, RF: 8, LF: 7, '1B': 4 };
  for (const k of POS) ok(Math.abs(-L.fieldRuns(blank, k) - want[k]) <= 0.5, `완전 낯선 ${k} 손해 ${(-L.fieldRuns(blank, k)).toFixed(1)} ≈ ${want[k]}`);
  ok(-L.fieldRuns(blank, 'C') > -L.fieldRuns(blank, 'SS') && -L.fieldRuns(blank, 'SS') > -L.fieldRuns(blank, '1B'), '포수 > 유격 > 1루 순으로 손해가 큼');
  const part = { pos: 'DH', gs: { SS: 8 }, px: {}, fr: {} };
  ok(-L.fieldRuns(part, 'SS') < -L.fieldRuns(blank, 'SS') && -L.fieldRuns(part, 'SS') > 0, '경험 8경기는 손해가 줄지만 0은 아님');
  ok(L.fieldRuns(blank, 'DH') === 0 && L.fitPenalty(blank, 'DH') === 0, '지명타자는 수비 손해 없음'); }

/* 2) 추정 = 엔진: 내 팀 타자 × 모든 수비 위치에서 범위(+추가 손해)·실책 배율이 엔진 defMods와 일치 */
{ const E = L.engine(), t = L.S.userTeam, avgR = L.S.calib.fielding.team_avg_range[t] || {}, K2 = 0.004;
  const d0 = E.defMods(t, [], true)[0]; let cnt = 0, unf = 0;
  for (const p of L.hitters(t, true)) { const b = E.batById[p.id]; if (!b) continue;
    for (const k of POS) { const r = E.defMods(t, [[b, k]], true), f = L.fieldEff(p, k), avg = avgR[k] !== undefined ? avgR[k] : 50;
      const sEng = (d0 - r[0]) / K2, sEst = (k === 'C' ? 0 : WD[k] * (f.range - avg) / 10) - f.px;   /* 엔진은 포수 범위를 쓰지 않는다 */
      ok(Math.abs(sEng - sEst) < 1e-9, `범위 일치 ${p.ko} ${k}: 엔진 ${sEng.toFixed(4)} / 추정 ${sEst.toFixed(4)}`);
      ok(Math.abs(r[1] - f.err / L.S.calib.fielding.lg.err[k]) < 1e-9, `실책 배율 일치 ${p.ko} ${k}`);
      if (k === 'C' && f.pen) ok(Math.abs(r[2] - L.S.calib.fielding.lg.cs * 0.55) < 1e-12, `낯선 포수 도루저지 0.55배 ${p.ko}`);
      cnt++; if (L.fitLevel(p, k) === 0) unf++; } }
  ok(cnt >= 100 && unf >= 30, `비교 표본 ${cnt}칸(낯선 포지션 ${unf}칸)`);
  /* AI 팀(페널티 없음)은 경험 0 포지션에 추가 손해가 붙지 않는다(리그 환경 불변) */
  const ai = L.hitters('Bears', true).find(p => p.pos !== 'C' && !L.posExp(p, 'C')), bb = ai && E.batById[ai.id];
  if (bb) ok(E.defMods('Bears', [[bb, 'C']], false)[0] === E.defMods('Bears', [[bb, 'C']], false)[0] && Math.abs(E.defMods('Bears', [], false)[0] - E.defMods('Bears', [[bb, 'C']], false)[0] ) < 1e-12, 'AI 팀 경기(penal 없음)는 낯선 포지션 추가 손해 없음'); }

/* 3) 자동 라인업: 포수는 늘 포수 경험자, 낯선 포지션 배치는 소수 */
{ let bad = 0, tot = 0, cOk = true;
  for (const t of Object.keys(L.S.teams)) { L.autoSettings(t, 'lineup'); for (const x of L.S.teams[t].set.lineup) { if (x.pos === 'DH') continue; const p = L.S.players[x.id]; tot++; if (L.fitLevel(p, x.pos) === 0) bad++; if (x.pos === 'C' && L.fitLevel(p, 'C') === 0) cOk = false; } }
  ok(tot === 80, '10개 팀 수비 8자리'); ok(cOk, '자동 라인업 포수는 모두 포수 경험자'); ok(bad <= 8, `낯선 포지션 배치 ${bad}/80 (8 이하)`); }

/* 4) 대체·휴식 선택도 같은 기준(fieldRuns) — fitPenalty는 표시용 0 이상 */
{ const p = L.hitters(L.S.userTeam, true)[0]; for (const k of POS) ok(L.fitPenalty(p, k) >= 0, `fitPenalty 0 이상 ${k}`); ok(L.fitPenalty(p, p.pos) === 0, '주포지션 페널티 0'); }

console.log('posfit tests ok', n);
