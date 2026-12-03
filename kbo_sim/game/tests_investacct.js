/* 투자 1단계(결과 회계): 의무 센터 = 모든 부상 경로의 복귀 단축 · 성과 보고서(정확값) · 성과 계산이 실제 결과를 바꾸지 않음 · 착공 기회비용 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (inv) => { const L = League.create(base, 'Eagles', 4), S = L.S; L.faAdvance(75); L.closeFA(); if (inv) { const I = L._inv(true); for (const k of inv) { I.eff[k] = 3; I.since = Object.assign(I.since || {}, { [k]: S.year - 4 }); } L.invalidate(); } return L; };
// 1) 의무 센터: 감독 결정·이야기 부상도 복귀 기간 ×0.85, 다른 팀·투자 없음은 그대로
{ const L = mk(['med']), S = L.S, p = L.players('Eagles').find(x => x.active && !L.isInj(x)), q = L.players('Eagles').filter(x => x.active && !L.isInj(x))[1], o = L.players('Tigers').find(x => !L.isInj(x)), now = L.todayN();
  L._decInjure(p, 20, '시험'); ok(p.inj.retN - now === 17, '감독 결정 부상 20일 → 17일 ' + (p.inj.retN - now));
  L._arcInjure(q, 40, '시험', 'x'); ok(q.inj.retN - now === 34, '이야기 부상 40일 → 34일 ' + (q.inj.retN - now));
  L._decInjure(o, 20, '시험'); ok(o.inj.retN - now === 20, '다른 팀 선수는 그대로');
  const A = L._invAcct(); ok(A.med.saved === 9 && A.med.n === 2, '단축 일수 집계 3+6 ' + JSON.stringify(A.med));
  const L0 = mk(null), p0 = L0.players('Eagles').find(x => x.active && !L0.isInj(x)), n0 = L0.todayN(); L0._decInjure(p0, 20, '시험'); ok(p0.inj.retN - n0 === 20 && !L0.investReport(), '투자 없음: 그대로·보고서 없음'); }
// 2) 성과 보고서: 시즌 진행 + 연말 성장 → 육성 성장 차이(양수)·팬 관중·의무 일수, 보고서가 재정 보정을 되돌려 놓음
{ const L = mk(['med', 'farm', 'fan']), S = L.S, f = S.fin.teams.Eagles; f.attMult = (f.attMult || 1) * (1 + L.investFan()); const am = f.attMult;
  L.advance(60, false); const r1 = L.investReport(); ok(r1.length === 3 && f.attMult === am, '보고서 3종 · 관중 보정 원상 복구');
  const fan = r1.find(x => x.k === 'fan'); ok(/관중 \+\d/.test(fan.main), '팬 경험 관중 증가 ' + fan.main);
  L.advance(84, false); L.startOffseason(); const g = L._invAcct().grow; ok(g.n > 20 && g.farm > 0, `육성 시설 성장 차이 +${g.farm.toFixed(1)} (${g.n}명)`);
  const r2 = L.investReport(S.year); ok(/연말 성장 \+/.test(r2.find(x => x.k === 'farm').main), '보고서 육성 성장 표시'); }
// 3) 성과 계산(복제본 성장)은 실제 성장 결과를 바꾸지 않는다
{ const run = cf => { const L = mk(['farm', 'train']); L.setTrainSide('B', 'focus', 'power'); if (!cf) L._invGrowthCF = () => null; L.advance(144, false); L.startOffseason(); return L.players('Eagles').map(p => p.id + ':' + JSON.stringify(p.p)).join('|'); };
  ok(run(true) === run(false), '성과 계산 유무와 무관하게 연말 성장 결과 동일'); }
// 4) 착공 기회비용: 약정 예산 안이면 재정 평가 변화 없음, 약정을 넘기면 −6 → 내년 FA 여유자금 감소로 표시
{ const L = mk(null), S = L.S; const m = L.investImpact('med'); ok(m && m.cost === 6 && m.op1 === Math.round((m.op0 - 6) * 10) / 10, '손익 감소 = 착공비(5단계표 1단계 6억)');
  const pv = L.finPreview; L.finPreview = t => Object.assign(pv.call(L, t), { op: 3 }); const m2 = L.investImpact('med'); L.finPreview = pv;
  ok(m2.trust0 === 1 && m2.trust1 === 1 && m2.fa === 0, `흑자 3억 → 적자 −3억(약정 안): 재정 평가 +1 → +1(손익 부호는 평가하지 않음), 내년 FA 여유자금 ${m2.fa}억`);
  const al = L.finAllowed('Eagles'); L.finPreview = t => Object.assign(pv.call(L, t), { op: -al + 4 }); const m3 = L.investImpact('med'); L.finPreview = pv;
  ok(m3.trust0 === 1 && m3.trust1 === -6 && m3.fa < 0, `약정 여유 4억 → 착공 6억으로 초과: +1 → −6, 내년 FA 여유자금 ${m3.fa}억`); }
console.log('investacct tests ok', n);
