/* 구장(로드맵 S1~S5): 실제 자료 연결 · 일정 연동 차단 · 지자체 협의 · 공사·완공 · 사용권 갱신·만료 · 대관 시설 잠금 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const toOff = L => { const S = L.S; L.advance(300, false); const P = L.startPostseason(); let k = 0; while (!P.done && k++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); } L.startOffseason(); };
const toNext = L => { L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA(); L.startNewSeason(); };
// 1) 자료: 10개 구장, 확인된 사용권만 규칙에
{ const L = League.create(base, 'Lions', 1), S = L.S; ok(Object.keys(S.stadRef).length === 10, '구장 자료 10개'); ok(L.stadRef('Lions').to === 2040 && L.stadRef('Dinos').to === 2044 && L.stadRef('Eagles').to === 2049 && L.stadRef('Tigers').to === null, '사용권 종료: 확인된 3개만(KIA 기산점 불명)');
  ok(S.stad.Lions.rights && S.stad.Lions.rights.to === 2040 && !S.stad.Tigers.rights, '사용권 상태'); ok(L.stadRef('Eagles').owner === '대전시' && Object.values(S.stadRef).every(r => /시|공단/.test(r.owner)), '모두 지자체 소유'); }
// 2) 일정 연동(S5): 돔·임시 구장·이전·재건축·예정 증축 전에는 협의 불가, 시즌 중 불가
{ const L = League.create(base, 'Lions', 1); for (const t of ['Heroes', 'Twins', 'Bears', 'Landers', 'Giants']) ok(!!L.stadBlock(t), t + ' 차단: ' + L.stadBlock(t)); ok(/2028년 20,000석/.test(L.stadBlock('Eagles')), '한화 2028 증축 전 차단 ' + L.stadBlock('Eagles')); ok(/오프시즌/.test(L.stadBlock('Lions')), '시즌 중 차단'); }
// 3) 협의·공사·완공(삼성: 점유율 98%)
{ const L = League.create(base, 'Lions', 2), S = L.S; toOff(L); ok(!L.stadBlock('Lions'), '오프시즌 삼성 협의 가능');
  const o25 = L.stadOdds(4000, 0.25), o75 = L.stadOdds(4000, 0.75); ok(o75.p > o25.p && o25.occ >= 0.95, `분담이 클수록 승인 쉬움 ${o25.p}→${o75.p}`);
  const c = L.stadCost(4000, 0.25); ok(Math.abs(c.total - 173.3) < 0.1 && Math.abs(c.club - 43.3) < 0.1 && c.build === 2, '단가: 대전 증축 협약 130억/3000석 ' + JSON.stringify(c));
  const ev0 = S.fin.teams.Lions.evCost || 0, cap0 = L.finCap('Lions', S.year + 1); let r = null, tries = 0;
  L.stadOdds = () => ({ p: 0.85, why: [], occ: 1 }); r = L.stadAsk(4000, 0.75); delete L.stadOdds;
  ok(r.ok && r.win, '승인 ' + r.msg); const P = S.stad.Lions.proj; ok(P && P.open === S.year + 3 && Math.abs((S.fin.teams.Lions.evCost || 0) - ev0 - P.per) < 1e-6, '첫 분담금 다음 시즌 비용');
  ok(L.finCap('Lions', S.year + 1) === Math.round(cap0 * 0.95) && L.finCap('Lions', S.year + 3) === cap0 + 4000, '공사 중 −5%, 완공 +4000');
  ok(S.stad.Lions.rights.to === 2050, '분담 50% 이상 → 사용권 10년 연장 ' + S.stad.Lions.rights.to); ok(/공사 중/.test(L.stadBlock('Lions')), '공사 중 재협의 불가');
  toNext(L); ok(S.stad.Lions.proj && S.stad.Lions.proj.left === 1 && L.finCap('Lions') === Math.round(cap0 * 0.95), '1년차 공사(좌석 −5%)');
  toOff(L); toNext(L); ok(S.stad.Lions.proj && S.stad.Lions.proj.left === 0, '2년차 분할금 납부'); toOff(L); toNext(L); ok(!S.stad.Lions.proj && S.stad.Lions.add === 4000 && L.finCap('Lions') === cap0 + 4000, '완공 ' + L.finCap('Lions'));
  const L2 = League.fromJSON(JSON.parse(JSON.stringify(S))); ok(L2.finCap('Lions') === cap0 + 4000 && L2.S.stad.Lions.add === 4000, '저장 후 유지'); }
// 4) 결렬 → 2시즌 쿨다운
{ const L = League.create(base, 'Lions', 3), S = L.S; toOff(L); L.stadOdds = () => ({ p: 0, why: [], occ: 1 }); const r = L.stadAsk(2000, 0.25); delete L.stadOdds; ok(r.ok && !r.win && S.stad.Lions.cool === S.year + 3, '결렬 쿨다운'); ok(/다시 협의/.test(L.stadBlock('Lions')), '쿨다운 중 차단'); }
// 5) 사용권 갱신·만료
{ const L = League.create(base, 'Lions', 4), S = L.S, R = S.stad.Lions.rights; R.to = S.year + 2; toOff(L); const st = L.rightsStatus(); ok(st.due && st.long > 0 && st.short > st.long, '만료 3시즌 전 협상 ' + JSON.stringify(st));
  ok(Math.abs(st.long - 500 / 25 * 1.5) < 0.05, '25년 갱신 연 사용료 = 500/25×1.5'); ok(L.rightsDecide('long') === null && R.next.years === 25, '갱신 합의');
  const opex0 = S.fin.teams.Lions.opex; R.to = S.year; toNext(L); ok(R.to === S.year - 1 + 25 && Math.abs(S.fin.teams.Lions.opex - opex0 - st.long) < 0.05 && !R.lost, '발효: 운영비 +사용료 ' + R.to); }
{ const L = League.create(base, 'Lions', 5), S = L.S, R = S.stad.Lions.rights; R.to = S.year; toOff(L); L.rightsDecide('decline'); const v0 = L.finPreview('Lions'); toNext(L); ok(R.lost, '거부 → 만료'); const v1 = L.finPreview('Lions'); ok(v1.lostRights > 0, '직영: 기타 수입 감소 ' + v1.lostRights);
  ok(L.rightsDecide('short') === null && R.next.years === 10, '만료 뒤 재계약 가능'); }
// 6) AI 구단은 자동 25년 갱신
{ const L = League.create(base, 'Eagles', 6), S = L.S, R = S.stad.Lions.rights; R.to = S.year + 1; toOff(L); ok(R.next && R.next.years === 25, 'AI 자동 갱신'); }
// 7) 대관 시설 잠금: 수익권 확인 구단만
{ const L = League.create(base, 'Twins', 1); ok(/대관을 운영/.test(L.investCheck('event')), 'LG(잠실): 서울시 대관'); const L2 = League.create(base, 'Wiz', 1); ok(/확인되지 않아/.test(L2.investCheck('event')), 'KT: 미확인'); const L3 = League.create(base, 'Eagles', 1); ok(!L3.investLock('event'), '한화: 가능');
  L3._inv(true).eff.event = 2; const v = L3.finPreview('Eagles'); ok(v.evtInv === 4.3, '대관 수입 2단계 4.3억 ' + v.evtInv); }
console.log('stadium tests ok', n);
