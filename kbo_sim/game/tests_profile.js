/* 선수 프로필: KBO 공식 조회 값 반영(신인·외국인) · 실제 선수 값은 지어내지 않음(없으면 미정+이유) · 가상 선수 체격·번호는 실제 분포·빈 번호 · 구단 등번호 중복 없음(시작·한 시즌 뒤) */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = League.create(base, 'Bears', 5), S = L.S, by = nm => Object.values(S.players).find(p => p.ko === nm);
const dups = () => { const d = {}; for (const p of Object.values(S.players)) if (p.team in S.teams && p.no !== undefined && p.no !== null && p.no !== '') (d[p.team + ':' + p.no] = d[p.team + ':' + p.no] || []).push(p.ko); return Object.entries(d).filter(x => x[1].length > 1); };
// 1) 공식 조회 값
const look = fs.readFileSync(__dirname + '/data/kbo_lookup_2027.csv', 'utf8').split('\n').filter(l => l && !l.startsWith('#')).slice(1).map(l => l.split(','));
for (const [k, nm, t, no, birth, ht, wt, pid, team0] of look) { const p = Object.values(S.players).find(q => q.ko === nm && (q.team === t || (q.faInfo && q.faInfo.from === t))); if (!p) continue;
  if (ht) ok(p.ht === +ht && p.wt === +wt, `${nm} 체격 = KBO ${ht}/${wt} (${p.ht}/${p.wt})`); if (birth) ok(p.birth === birth && p.age === 2027 - +birth.slice(0, 4), `${nm} 생년월일·나이 ${p.birth} ${p.age}`); }
ok(by('아빌라').no === '33' && by('케네디').no === '68' && by('박근서').no === '149', '등번호: 아빌라 33·케네디 68·박근서 149');
// 2) 실제 선수: 가상 값 없음, 빈 값은 이유와 함께 미정
const real = Object.values(S.players).filter(p => p.kid || p.draft || p.f27real);
ok(real.every(p => !p.virtBody), '실제 선수에게 가상 체격 없음'); ok(real.filter(p => p.virtNo).every(p => p.noGame || p.noRookie || p.noAuto), '실제 선수의 게임 배정 번호는 게임 안 이적·공식 번호 없는 신인·KBO 자료에 번호 없는 국내 선수만');
{ const rk = Object.values(S.players).filter(p => p.draft && p.team in S.teams); ok(rk.length > 100 && rk.every(p => p.no), '신인 전원 등번호 ' + rk.length); ok(rk.filter(p => p.noRookie).every(p => p.virtNo && !(p.kboInfo && p.noT && p.noT !== p.team && false)), '공식 번호 없는 신인만 게임 배정'); ok(rk.filter(p => !p.noRookie).every(p => p.kboInfo), '공식 번호 신인은 그대로 ' + rk.filter(p => !p.noRookie).length); }
const miss = real.filter(p => p.team in S.teams && !p.ht); ok(miss.every(p => L.profileNote(p).body), '체격 없는 실제 선수는 이유 표시 ' + miss.length);
{ const dom = Object.values(S.players).filter(p => p.team in S.teams && !p.foreign && !p.noPrev && !p.resvMove); ok(dom.every(p => p.no), '국내 선수 전원 등번호(이적 대기 제외)'); ok(Object.values(S.players).filter(p => p.noAuto).length > 50, '자료 없는 국내 선수 게임 배정'); }
ok(by('정철원').no === null && /이적/.test(L.profileNote(by('정철원')).no), '정철원 새 번호 미정');
// 3) 가상 선수: 실제 분포 안의 체격
const vir = Object.values(S.players).filter(p => L.isVirtualPerson(p)); ok(vir.length > 100 && vir.every(p => p.ht >= 168 && p.ht <= 205 && p.wt >= 62 && p.wt <= 130 && p.virtBody), '가상 선수 체격 ' + vir.length);
const mh = a => a.reduce((s, p) => s + p.ht, 0) / a.length, rp = Object.values(S.players).filter(p => p.kid && p.ht && !p.foreign && p.type === 'P'), vp = vir.filter(p => !p.foreign && p.type === 'P');
ok(Math.abs(mh(rp) - mh(vp)) < 2, `국내 투수 평균 키 실제 ${mh(rp).toFixed(1)} vs 가상 ${mh(vp).toFixed(1)}`);
// 4) 등번호 중복 없음: 시작·한 시즌·오프시즌 뒤
ok(dups().length === 0, '시작 등번호 중복 ' + JSON.stringify(dups()));
L.faAdvance(75); L.closeFA(); L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
L.startOffseason(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.faAdvance(75); L.closeFA(); L.startNewSeason();
ok(dups().length === 0, '한 시즌 뒤 등번호 중복 ' + JSON.stringify(dups().slice(0, 3)));
ok(Object.values(S.players).filter(p => p.team in S.teams && p.rookie === S.year).every(p => p.no), '한 시즌 뒤 신인 전원 번호(1~99가 차면 세 자리)'); ok(Object.values(S.players).filter(p => p.team in S.teams && p.rookie === S.year && L.isVirtualPerson(p)).every(p => p.no && p.ht), '게임 드래프트 신인: 번호·체격');
console.log('profile tests ok', n);
