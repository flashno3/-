/* 예산 약정·집행 평가: 약정 안 +1·초과 −6·자체 수입 비중 상승 +1(손익 부호 무관) · 정산과 일치 · 추가 지원 요청(연 1회·확률은 게임 안 상태만, 모기업 수입 비중과 무관) · 투자 재량 예산 배수 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Heroes', 5), S = L.S, t = 'Heroes', f = S.fin.teams[t];
// 1) 규칙: 손익 부호가 아니라 약정 대비
{ const allow = f.lastRev * 0.03 * (0.5 + f.trust / 100), v = { gate: 100, other: 50, bc: 144, ev: 0, par: 100 }; const sp = f.selfPrev;
  f.selfPrev = 0.75; ok(L._finTrustRule(t, f, -allow * 0.5, v, 0, 0) === 1, '적자여도 약정 안이면 +1'); f.selfPrev = 0.75; ok(L._finTrustRule(t, f, 30, v, 0, 0) === 1, '흑자 +1(예전 +2)');
  f.selfPrev = 0.75; ok(L._finTrustRule(t, f, -allow - 5, v, 0, 0) === -6, '약정 초과 −6'); f.selfPrev = 0.75; f.boardExtra = 10; ok(L._finTrustRule(t, f, -allow - 5, v, 0, 0) === 1, '추가 승인 예산 안이면 +1'); f.boardExtra = 0;
  f.selfPrev = 0.60; ok(L._finTrustRule(t, f, 0, v, 0, 0) === 2, '자체 수입 비중 1%p 이상 상승 +1 (0.60 → ' + (294 / 394).toFixed(3) + ')'); f.selfPrev = sp; delete f.overHist; }
// 2) 추가 지원: 모기업 수입 비중과 무관 · 요청 규모가 클수록 낮음 · 연 1회
{ const o1 = L.supportOdds(5), par0 = f.par; f.par = 0.6; const o2 = L.supportOdds(5); f.par = par0; ok(o1.p === o2.p, '모기업 수입 비중을 바꿔도 승인 확률 같음');
  ok(L.supportOdds(2).p >= L.supportOdds(8).p, '요청 규모↑ → 확률↓'); ok(/오프시즌|개막 전/.test(L.supportAskCheck() || '') || L.supportAskCheck() === null, '시기 검사');
  const ex0 = f.boardExtra || 0, tr0 = f.trust, r = L.supportAsk(3); ok(r.ok, '요청 ' + r.msg); ok(r.win ? f.boardExtra === Math.round((ex0 + 3) * 10) / 10 : f.trust === Math.round((tr0 - 1) * 10) / 10, '결과 반영 ' + r.msg);
  ok(/이미/.test(L.supportAsk(3).msg), '연 1회'); ok(Math.abs(L.autonomyMult() - 1) < 1e-9, '시작 재량 배수 1'); }
// 3) 시즌 정산 = 순위 + 약정 평가(기록)
L.faAdvance(75); L.closeFA(); L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
const tr0 = f.trust; L.startOffseason(); const row = S.fin.hist[S.fin.hist.length - 1].teams[t]; ok(row.bud && (row.bud.d1 === 1 || row.bud.d1 === -6), '정산 기록 ' + JSON.stringify(row.bud));
ok(S.report.goals.some(x => x.k === 'profit' && /약정 예산/.test(x.label)), '시즌 목표에 약정 예산 행');
for (const tt of Object.keys(S.teams)) ok(S.fin.hist[S.fin.hist.length - 1].teams[tt].bud, tt + ' 같은 규칙 적용');
ok(L.supportAskCheck() === null, '오프시즌 요청 가능');
console.log('budget tests ok', n);
