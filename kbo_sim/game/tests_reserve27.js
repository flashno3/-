/* KBO 2027 보류선수 명단(2026-11-30 공시) 반영: 제외 명단 선수는 시작 때 자유계약(원소속 복귀 불가) · 공시 구단 이동 · 보류 선수는 원소속 유지 · 손아섭(뉴스 기반 NC 계약은 공시와 불일치 → 미반영) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const rd = f => fs.readFileSync(__dirname + '/data/' + f, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).slice(1).map(l => l.trim().split(','));
const R = rd('kbo_reserve_2027.csv'), X = rd('kbo_reserve_excluded_2027.csv');
ok(R.length === 568 && X.length === 44, `공시 인원 보류 ${R.length}·제외 ${X.length}`);
ok(new Set(base.players.map(p => p.id)).size === base.players.length, '선수 ID 중복 없음');
const L = League.create(base, 'Bears', 5), S = L.S, ko = (n, f) => Object.values(S.players).filter(p => p.ko === n && (!f || f(p)));
// 1) 제외 명단: 게임에 있는 42명은 어느 구단에도 원소속으로 남아 있지 않다(국내 = 시장, 외국인 = 시장 또는 다른 구단)
let found = 0; for (const [t, pos, nm] of X) { const ps = ko(nm, p => p.resv27 === 'out'); if (!ps.length) continue; found++; for (const p of ps) ok(p.team !== t, `${nm} 원소속 ${t} 복귀 없음(현재 ${p.team})`); }
ok(found === 42, '제외 명단 매칭 42명 ' + found);
const son = ko('손아섭')[0]; ok(son && son.team === 'FA' && son.faInfo && son.faInfo.from === 'Bears', '손아섭: 두산 제외 → 자유계약 ' + (son && son.team));
// 2) 공시 구단 이동·추가
ok(ko('정철원')[0].team === 'Heroes' && ko('임지열')[0].team === 'Giants', '정철원 키움·임지열 롯데');
ok(ko('이지강', p => p.team === 'Twins').length === 1, '이지강 LG 추가');
// 3) 보류 선수는 원소속 유지(시작 시점, 국내): 게임에 있는 보류 선수 중 다른 구단·시장에 있는 선수 없음
const dom = new Set(); for (const [t, pos, nm, note] of R) if (!note || /^\d{4}/.test(note) || note === 'FA') dom.add(t + '|' + nm);
let miss = 0; for (const k of dom) { const [t, nm] = k.split('|'); const ps = ko(nm, p => !p.foreign && p.team !== 'DRAFT' && !(S.compLog || []).some(x => x.pid === p.id));   /* 드래프트 후보(가상 아마추어)의 동명이인 제외 — 예: 게임 자료에 없는 삼성 보류선수 박진우와 같은 이름의 후보 */ if (!ps.length || ko(nm, p => p.compFrom === t).length) continue;   /* 게임 안 FA 보상으로 옮긴 선수 제외 · 실제 보상으로 옮긴 선수(박시후 SSG→삼성)의 동명이인(NC 신인 박시후)도 제외 */ if (!ps.some(p => p.team === t || (p.team === 'MIL' && p.milTeam === t))) { miss++; console.log('  보류 선수 원소속 아님:', nm, t, ps.map(p => p.team).join('/')); } }
ok(miss <= 2, '보류 선수 원소속 유지(동명이인 예외 ≤2) ' + miss);
// 4) FA 시장 한 바퀴 뒤에도 원소속 복귀 없음, 사용자 구단은 영입 불가 메시지
L.faAdvance(75); L.closeFA(); for (const p of Object.values(S.players)) if (p.resv27 === 'out' && p.noReturn) ok(p.team !== p.noReturn.t, `${p.ko} 시장 마감 뒤에도 원소속(${p.noReturn.t}) 아님 → ${p.team}`);
const M = League.create(base, 'Bears', 5), sp = Object.values(M.S.players).find(p => p.ko === '손아섭'); ok(/보류선수 명단에서 제외/.test(M.signFA(sp.id) || ''), '사용자 구단: 제외 선수 재영입 불가');
{ const I = League.create(base, 'Lions', 3).integrity(); ok(I.errors.length === 0, '시작 정합성 ' + JSON.stringify(I.errors.slice(0, 2))); }
// 5) 구자욱 FA 이적(SSG 공식 발표 2026-12-03): SSG 소속·8년 308억(계약금 150·연봉 연 16.1억)·외부 FA 1명·보상 = 실제 결정(2026-12-11 삼성이 SSG 좌완 박시후 지명 + 보상금 10억)
{ for (const ut of ['Bears', 'Lions']) { const K = League.create(base, ut, 5), KS = K.S, g = Object.values(KS.players).find(p => p.ko === '구자욱'), c = g.contract;
    ok(g.team === 'Landers' && c.years === 8 && c.total === 308 && c.bonus === 150 && Math.abs(c.salary - 16.12) < 0.01, `${ut}: 구자욱 SSG 8년 308억 ${JSON.stringify(c)}`);
    ok(K._faCount('Landers') === 1, 'SSG 외부 FA 영입 1명'); const lg = (KS.compLog || []).find(x => x.id === g.id); ok(lg && lg.from === 'Lions' && lg.to === 'Landers', '보상 기록');
    const ps = Object.values(KS.players).filter(p => p.ko === '박시후' && p.type === 'P' && p.compFrom === 'Landers');
    ok(!lg.pending && lg.real === '2026-12-11' && lg.text === '보상선수 박시후 + 보상금 10.0억' && ps.length === 1 && ps[0].team === 'Lions' && KS.teams.Lions.ids.includes(ps[0].id) && !KS.teams.Landers.ids.includes(ps[0].id), `${ut}: 실제 보상 — 삼성이 SSG 박시후 지명 + 보상금 10억 ${lg.text}`);
    ok(!K.eventsOpen().some(e => e.type === 'comp' && e.data && e.data.fa === g.id), '이미 결정된 보상이라 선택 이벤트 없음');
    const fl = KS.fin.teams.Landers.dead || [], fr = KS.fin.teams.Lions.evRev || 0; ok(fl.some(d => d.amt === 10 && /구자욱/.test(d.who)) && fr >= 10, 'SSG 보상금 10억 지출 · 삼성 수입');
    ok((KS.news || []).some(x => /구자욱/.test(x.text) && /박시후/.test(x.text) && /실제 지명/.test(x.text)), '실제 결정 소식'); } }
console.log('reserve27 tests ok', n);
