/* 은퇴·방출 근황: 새 시즌 시작 전 은퇴 기록이 남고, 실존 선수는 '은퇴'만, 코치 출신은 코치 기록과 일치, 결정성·저장/불러오기 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const BAD = /undefined|NaN|\[object|null/;
const season = L => { const S = L.S; L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); const o = S.off; for (const id of o.rep.expiring.slice()) if (L.ovr(S.players[id]) >= 48) L.resign(id, 2); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.finishFA();
  const gone = Object.values(S.players).filter(p => p.retired || p.team === 'RET').map(p => p.id); L.startNewSeason(); return gone; };
const runs = {};
for (const [team, seed, yrs] of [['Lions', 3, 3], ['Bears', 8, 3]]) {
  const L = League.create(base, team, seed), S = L.S; L.faAdvance(75); L.closeFA(); ok(L.retireeNews(false).length === 0, '시작: 기록 없음');
  for (let y = 0; y < yrs; y++) { const y0 = S.year, gone = season(L), logY = S.retLog.filter(x => x.y === y0);
    ok(logY.length > 0, `${y0}: 은퇴 기록 ${logY.length}명`); ok(logY.every(x => gone.includes(x.id)), `${y0}: 기록 = 그해 은퇴·이탈 선수`);
    ok(logY.every(x => !S.players[x.id]), `${y0}: 기록된 선수는 저장에서 정리됨(기록만 남음)`); }
  const all = L.retireeNews(false), mine = L.retireeNews(true);
  ok(new Set(all.map(x => x.id)).size === all.length, '중복 없음'); ok(mine.length <= all.length && mine.every(x => x.mine), '우리 구단 출신 필터');
  ok(all.every(x => x.seasons >= 0 && x.y <= S.year && x.name && !BAD.test(x.now + x.note)), '표시 문구 정상');
  ok(all.filter(x => x.real && !x.foreign).every(x => x.kind === 'real' || x.kind === 'coach') && all.filter(x => x.real && !x.foreign && x.kind === 'coach').length === 0, '실존 선수: 은퇴만(코치·해설 경력 만들지 않음)');
  ok(all.filter(x => x.foreign).every(x => x.kind === 'leftF' || x.kind === 'coach'), '외국인: KBO를 떠남');
  ok(all.filter(x => x.cut && x.kind === 'real').every(x => x.now === '방출 후 미계약') && all.filter(x => !x.cut && x.kind === 'real').every(x => x.now === '은퇴'), '실존: 방출 미계약 / 은퇴 구분');
  const C = S.coach, cf = (S.lineage || {}).coachFrom || {};
  for (const x of all.filter(x => x.kind === 'coach')) { ok(cf[x.id] === x.path.cid, `코치 출신 연결: ${x.name}`); const c = C.list[x.path.cid]; if (c && c.team) ok(x.now.includes(c.role), `코치 근황 = 코치 기록: ${x.name}`); }
  for (const x of all.filter(x => x.kind === 'tv')) ok(x.seasons >= 8 && x.peak >= 60, `해설위원 조건: ${x.name}`);
  const L2 = League.load(L.save()); ok(JSON.stringify(L2.retireeNews(false)) === JSON.stringify(all), '저장/불러오기 유지');
  runs[team + seed] = JSON.stringify(S.retLog.map(x => [x.id, x.path.k]));
  console.log(team, '기록', all.length, '우리 출신', mine.length, '진로', JSON.stringify(all.reduce((m, x) => (m[x.kind] = (m[x.kind] || 0) + 1, m), {})));
}
{ const L = League.create(base, 'Lions', 3); L.faAdvance(75); L.closeFA(); season(L); const a = JSON.stringify(L.S.retLog.map(x => [x.id, x.path.k])); ok(JSON.parse(runs.Lions3).slice(0, JSON.parse(a).length).join() === JSON.parse(a).join(), '같은 시드 같은 기록(결정성)'); }
/* 가상 은퇴 선수 진로(코치·해설·아마추어·스카우트·떠남) — 시즌 몇 번으로는 가상 은퇴자가 안 나오므로 tests_longterm 처럼 가상 선수로 만든다 */
{ const L = League.create(base, 'Eagles', 5), S = L.S; L.faAdvance(75); L.closeFA();
  const vs = Object.values(S.players).filter(p => p.team && p.team !== 'RET' && !p.foreign).sort((a, b) => L.ovr(b) - L.ovr(a)).slice(0, 120);
  vs.forEach((p, i) => { const k = [1, 2, 4, 6, 9, 12][i % 6]; p.pro = p.pro || { school: '가상고' }; p.kid = false; p.draft = false; p.seasons = Array.from({ length: k }, (_, j) => ({ y: 2027 + j, t: i % 3 ? 'Eagles' : 'Twins' })); p.retired = true; p.team = 'RET'; });
  ok(vs.every(p => L.isVirtual(p)), '픽스처: 가상 선수'); L._lineageYear(vs); L._retCapture(); const cf = S.lineage.coachFrom;
  const R = L.retireeNews(false).filter(x => vs.some(p => p.id === x.id)), cnt = R.reduce((m, x) => (m[x.kind] = (m[x.kind] || 0) + 1, m), {});
  ok(R.length === vs.length, '가상 은퇴자 모두 기록 ' + R.length); for (const k of ['coach', 'tv', 'amateur', 'scout', 'left']) ok(cnt[k] > 0, `진로 ${k} 발생 ${cnt[k]}`);
  ok(R.every(x => (x.kind === 'coach') === !!cf[x.id]), '코치 진로 = 지도자 계보 전향자와 정확히 일치');
  ok(R.filter(x => x.kind === 'tv').every(x => x.seasons >= 8 && x.peak >= 60), '해설위원: 8시즌·전성기 60 이상');
  ok(R.filter(x => x.kind === 'amateur' || x.kind === 'scout').every(x => x.seasons >= 3), '아마추어·스카우트: 3시즌 이상');
  ok(R.filter(x => x.kind === 'coach').every(x => /코치|감독|코치 시장|계약 종료/.test(x.now)), '코치 근황 문구');
  ok(R.filter(x => x.alma === 'Eagles').every(x => x.mine), '우리 구단 출신 표시'); ok(R.filter(x => x.kind !== 'coach').every(x => x.note === '게임 설정 근황'), '가상 근황 표시');
  const again = S.retLog.length; L._retCapture(); ok(S.retLog.length === again, '두 번 잡아도 중복 기록 없음');
  const L3 = League.create(base, 'Eagles', 5); L3.faAdvance(75); L3.closeFA(); const v3 = vs.map(p => L3.S.players[p.id]);
  v3.forEach((p, i) => { const k = [1, 2, 4, 6, 9, 12][i % 6]; p.pro = p.pro || { school: '가상고' }; p.kid = false; p.draft = false; p.seasons = Array.from({ length: k }, (_, j) => ({ y: 2027 + j, t: i % 3 ? 'Eagles' : 'Twins' })); p.retired = true; p.team = 'RET'; });
  L3._lineageYear(v3); L3._retCapture(); ok(JSON.stringify(L3.S.retLog.map(x => [x.id, x.path.k])) === JSON.stringify(S.retLog.map(x => [x.id, x.path.k])), '진로 결정성');
  console.log('가상 진로', JSON.stringify(cnt)); }
console.log('retirees tests ok', n);
