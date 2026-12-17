/* 감독 배경(mgrbg.js): 배경별 시작 보정, 한 번만, 미리보기는 상태를 바꾸지 않음, 분석관 관찰 +1은 첫 시즌만 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = () => League.create(base, 'Lions', 3); const st = L => { const S = L.S, t = S.userTeam, ps = L.players(t); return { trust: S.fin.teams[t].trust, fan: L.fanBase(t).c, loy: ps.map(p => p.loyAdj || 0), age: ps.map(p => p.age), acc: JSON.parse(JSON.stringify(L._trainAcc())) }; };
const K = mk().mgrBgTerms();
{ const L = mk(); ok(L.mgrBgList().map(x => x.k).join() === 'star,analyst,farm,front,coach', '배경 5종'); ok(L.mgrBgList().every(x => x.n && x.head && Array.isArray(x.pro) && Array.isArray(x.con)), '표시 정보');
  ok(L.mgrBgList().filter(x => x.k !== 'coach').every(x => x.pro.length === 1 || x.pro.length === 2) && L.mgrBgList().filter(x => x.k !== 'coach').every(x => x.con.length === 1), '장점·단점 하나씩'); ok(!L.setMgrBg('x') && !L.S.mgrBg, '잘못된 배경 거부'); }
// 미리보기는 상태를 바꾸지 않는다
{ const L = mk(); const s0 = JSON.stringify(L.S); for (const x of L.mgrBgList()) { const p = L.mgrBgPreview(x.k); ok(p.before && p.after, '미리보기 ' + x.k); } ok(JSON.stringify(L.S) === s0, '미리보기 뒤 상태 그대로'); }
const run = k => { const L = mk(), a = st(L), pv = L.mgrBgPreview(k); ok(L.setMgrBg(k), '적용 ' + k); const b = st(L); ok(!L.setMgrBg('star') && L.S.mgrBg.k === k, '한 번만'); return { L, a, b, pv }; };
{ const { a, b, pv } = run('star'); ok(b.trust === a.trust + K.starTrust && b.fan === a.fan + K.starFan && b.loy.every((v, i) => v === a.loy[i] + K.starLoy), '스타 출신'); ok(pv.after.trust === b.trust && pv.after.fan === b.fan && pv.after.sup > pv.before.sup, '미리보기 = 실제 적용 결과'); }
{ const { L, a, b } = run('analyst'); ok(b.trust === a.trust && b.fan === a.fan && b.loy.every((v, i) => v === a.loy[i] + K.anaLoy), '분석관 출신');
  const sc = { high: 50, univ: 50 }, L0 = mk(); ok(L.scoutCap(sc) === L0.scoutCap(sc) + K.anaObs, '첫 시즌 관찰 +1'); L.S.year++; ok(L.scoutCap(sc) === L0.scoutCap(sc), '다음 시즌부터 기본'); }
{ const { a, b } = run('farm'); ok(b.acc.total === a.acc.total + K.farmDays && b.acc.B.all === K.farmDays && b.acc.P.all === K.farmDays && b.fan === a.fan + K.farmFan && b.trust === a.trust && b.loy.join() === a.loy.join(), '2군 감독 출신'); }
{ const { a, b } = run('front'); ok(b.trust === a.trust + K.frontTrust && b.fan === a.fan && b.loy.every((v, i) => v === a.loy[i] + (a.age[i] >= K.vetAge ? K.frontLoy : 0)), '프런트 출신'); ok(a.age.some(x => x >= K.vetAge), '베테랑 있음'); }
{ const L = mk(), a = JSON.stringify(st(L)); ok(L.setMgrBg('coach') && JSON.stringify(st(L)) === a, '코치 경력 = 보정 없음'); }
// 저장·불러오기 유지, 시즌 진행 가능
{ const L = mk(); L.setMgrBg('star'); const L2 = League.load(L.save()); ok(L2.mgrBg().k === 'star' && L2.mgrBg().y === 2027, '저장 유지'); L2.faAdvance(75); L2.closeFA(); const r = L2.advance(3, false, false); ok(r.played === 3, '시즌 진행'); }
console.log(`감독 배경 테스트 통과 (${n}개 확인)`);
