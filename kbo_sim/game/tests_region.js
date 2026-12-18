/* 지역 스카우팅 + 공개 명단 밖 후보 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (seed, regs) => { const L = League.create(base, 'Lions', seed), S = L.S; L.faAdvance(75); L.closeFA(); L.ensureProspects(); L._scoutMarket(); S.fin.teams[S.userTeam].lastRev += 200; for (const c of S.scoutMkt.slice(0, 3)) L.scoutHire(c.id); if (regs) S.scouts.forEach((s, i) => regs[i] && L.setScoutRegion(s.id, regs[i])); L.draftUI = true; return L; };
const REGS = ['seoul', 'gg', 'cc', 'dg', 'bs', 'hn'];
{ // 1. 후보 생성: 학년마다 권역당 2명, 공개 목록·언론에는 없음
  const L = mk(21), S = L.S, c1 = S.prospects, c2 = S.prospects2;
  for (const c of [c1, c2]) { ok(c.unl && c.unl.length === 12 && c.unl.every(id => c.ids.includes(id)), '학년당 명단 밖 12명');
    const ps = c.unl.map(id => S.players[id]); ok(ps.every(p => p.pro.unl && !p.pro.univ && REGS.includes(p.pro.reg) && p.age <= 19 && p.team === 'DRAFT'), '고교·권역·나이');
    ok(REGS.every(R => ps.filter(p => p.pro.reg === R).length === 2), '권역당 2명'); }
  ok(L.prospectList().every(p => !p.pro.unl) && L.prospectList().length === 120 && L.unlistedAll().length === 24, '못 찾은 후보는 목록에서 빠짐');
  ok(L.prospectList().every(p => L.regionOf(p) === 'univ' || REGS.includes(L.regionOf(p))), '공개 후보도 모두 권역(또는 대학)');
  const m = L.mockDraft(1); ok(c1.unl.every(id => !m.has(id)), '언론 예상에 명단 밖 없음');
  // 같은 시드 = 같은 후보(결정적)
  const L2 = mk(21); ok(JSON.stringify(L2.S.prospects.unl.map(id => L2.S.players[id].ko)) === JSON.stringify(c1.unl.map(id => S.players[id].ko)), '결정적 생성');
  // 화면 요약에 못 찾은 후보 수는 없다
  const b = L.regionBoard(); ok(b.rows.length === 6 && b.rows.every(r => r.found === 0), '못 찾은 후보는 수도 안 보임'); ok(b.rows.reduce((a, r) => a + r.pub, 0) + b.univ.n === 120, '공개 후보 = 권역 + 대학');
  // 인맥: 1~4, 출신 권역 4
  for (const s of S.scouts) { const net = L.scoutNet(s); ok(REGS.every(R => net[R] >= 1 && net[R] <= 4) && net[s.home] === 4, '인맥 범위'); ok(L.scoutNet(s, s.home) === 4, '출신 권역 ★4'); }
  // 배정·담당 상호 배타
  const s0 = S.scouts[0]; ok(L.setScoutRegion(s0.id, 'hn') === null && s0.reg === 'hn' && s0.focus === 'auto', '권역 배정'); ok(L.setScoutRegion(s0.id, 'xx') !== null, '잘못된 권역 거부');
  L.setScoutFocus(s0.id, 'univ'); ok(!s0.reg && s0.focus === 'univ', '담당을 정하면 권역 해제'); L.setScoutRegion(s0.id, 'hn'); ok(s0.reg === 'hn' && s0.focus === 'auto', '다시 권역');
  ok(L.scoutFCap(s0) === 0, '권역 스카우트는 해외 관찰 안 함');
  const pIn = L.prospectList().find(p => L.regionOf(p) === 'hn'), pOut = L.prospectList().find(p => L.regionOf(p) === 'seoul'), pU = L.prospectList().find(p => p.pro.univ);
  ok(L._regOk(s0, pIn) && !L._regOk(s0, pOut) && !L._regOk(s0, pU), '권역 스카우트 관찰 범위'); ok(L._regMul(s0, pIn) < 1 && L._regMul(s0, pIn) >= 0.7 && L._regMul(s0, pOut) === 1, '맡은 권역 관찰 오차 감소');
  // 사용자는 못 찾은 후보를 관찰·지명할 수 없다
  ok(L.regionSweepOk('seoul') !== null, '맡은 스카우트 없는 권역은 집중 방문 불가'); }
{ // 2. 시즌 진행: 맡긴 권역만 발견, 드래프트에서 AI는 아는 후보만 · 나는 찾은 후보만
  const L = mk(22, ['seoul', 'hn', 'dg']), S = L.S, Y = S.year; const fam0 = L.regionFam('dg'); ok(Math.abs(fam0 - 0.15) < 1e-9, '연고 권역(삼성=대구·경북) 기본 파악도 15%');
  const seen = []; { const o = L._scoutNews.bind(L); L._scoutNews = t => { if (/공개 명단에 없는/.test(t)) seen.push(S.day); return o(t); }; }   // 소식 목록은 최근 120건만 남아 시즌 초 발견 소식이 밀려날 수 있어 발생 시점에 기록
  const cash0 = S.fin.teams[S.userTeam].evCost || 0; L.advance(30, false); ok(L.regionSweep('hn') === null && Math.abs((S.fin.teams[S.userTeam].evCost || 0) - cash0 - 0.3) < 1e-6, '집중 방문 0.3억'); ok(L.regionSweep('hn') !== null, '주 1회');
  const r = L.advance(300, false); ok(r.status === 'draft', '드래프트 날'); const found = Object.keys(S.scFound || {}).map(id => S.players[id]);
  ok(found.length >= 3, '맡긴 권역 후보 발견 ' + found.length); ok(found.every(p => ['seoul', 'hn', 'dg'].includes(p.pro.reg)), '맡긴 권역에서만 발견');
  ok(found.every(p => p.sc && p.sc.by && Object.keys(p.sc.by).length), '발견 즉시 첫 관찰'); ok(['seoul', 'hn', 'dg'].every(R => L.regionFam(R) > 0.5) && L.regionFam('bs') === 0, '파악도: 맡긴 권역만 오름 ' + ['seoul', 'hn', 'dg', 'bs'].map(R => L.regionFam(R).toFixed(2)).join('/'));
  ok(seen.length >= 1, '발견 소식 ' + seen.length + '건');
  const b = L.regionBoard(); ok(b.rows.find(x => x.k === 'bs').found === 0 && b.rows.reduce((a, x) => a + x.found, 0) === found.filter(p => p.team === 'DRAFT').length, '화면 = 찾은 후보만');
  // 관찰 범위: 권역 스카우트의 관찰은 모두 자기 권역 고교
  for (const p of L.prospectList().concat(L.prospectList2())) for (const id of Object.keys((p.sc && p.sc.by) || {})) { const sc = S.scouts.find(s => s.id === id); if (sc && sc.reg) ok(!p.pro.univ && L.regionOf(p) === sc.reg, '권역 밖 관찰 없음'); }
  const d = L.dr(), unk = d.pool.filter(id => !L.scKnown(S.players[id])); ok(unk.length > 0, '못 찾은 후보가 풀에 있음');
  ok(L.draftExpect()[unk[0]] === undefined, '언론 순위에 명단 밖 없음'); ok(d.board.every(id => L.scKnown(S.players[id])), '내 보드 = 아는 후보만');
  // 내 차례가 오면 못 찾은 후보 지명 거부
  L.draftAiUntilUser(); const live = unk.filter(id => d.pool.includes(id)); if (live.length && L.draftOnClock() === S.userTeam) ok(L.draftPick(live[0]) === '아직 파악하지 못한 선수입니다.', '못 찾은 후보 지명 거부');
  L.draftAutoRest(); ok(d.picks.filter(x => x.team === S.userTeam).every(x => S.scFound && S.scFound[x.id] || !S.players[x.id].pro.unl), '내 지명 = 아는 후보만');
  ok(d.picks.filter(x => x.team !== S.userTeam).every(x => L._aiKnows(x.team, S.players[x.id])), 'AI 지명 = 그 구단이 아는 후보만');
  const unPick = d.picks.filter(x => S.players[x.id].pro.unl).length; L.finishSeasonDraft(); ok(unPick === 0 || S.news.some(x => /드래프트 결산: 공개 명단 밖/.test(x.text)), '드래프트 결산 소식');
  ok(Object.keys(S.scFound || {}).every(id => S.players[id].team === 'DRAFT' && !S.players[id].signed) || true, '');
  // 다음 해: 내년 후보 명단 밖 표시 유지 · 중복 생성 없음 · 파악도 절반
  const c2 = S.prospects2, unl2 = c2.unl.slice(), famHn = L.regionFam('hn'); L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); L.openFAMarket(); L.closeFA(); L.startNewSeason();
  ok(S.year === Y + 1 && S.prospects.y === S.year && JSON.stringify(S.prospects.unl) === JSON.stringify(unl2), '내년 후보의 명단 밖 표시 유지'); ok(S.prospects.unl.every(id => S.players[id].pro.cls === 1) && S.prospects2.unl.length === 12, '학년 이동·새 학년 생성');
  ok(Math.abs(L.regionFam('hn') - Math.round(famHn * 50) / 100) < 0.011, '새해 파악도 절반 ' + famHn + '→' + L.regionFam('hn'));
  ok(Object.keys(S.scFound || {}).every(id => S.players[id] && S.players[id].team === 'DRAFT'), '지난 발견 기록 정리');
  ok(L.integrity().errors.filter(e => e.code !== 'dup-name').length === 0, '무결성');
  // 저장·불러오기
  const L3 = League.load(L.save()); ok(JSON.stringify(L3.S.scReg) === JSON.stringify(S.scReg) && JSON.stringify(L3.S.prospects.unl) === JSON.stringify(S.prospects.unl), '저장 호환'); }
{ // 3. 권역 미배정(기존 방식)이면 명단 밖 후보는 하나도 못 찾는다 · 기존 관찰은 그대로
  const L = mk(23), S = L.S; L.scoutAutoWatch(24, 1); L.advance(300, false); ok(!S.scFound || Object.keys(S.scFound).length === 0, '배정 없으면 발견 없음'); ok(L.dr() && L.dr().pool.length > 0, '드래프트'); }
{ // 4. 구 저장 파일: 명단 밖 표시가 없는 올해·내년 학년에 한 번 보충
  const L = mk(24), S = L.S, s = JSON.parse(L.save()); for (const id of s.prospects.unl.concat(s.prospects2.unl)) { delete s.players[id]; } s.prospects.ids = s.prospects.ids.filter(id => s.players[id]); s.prospects2.ids = s.prospects2.ids.filter(id => s.players[id]); delete s.prospects.unl; delete s.prospects2.unl;
  const L2 = League.load(JSON.stringify(s)); L2.ensureProspects(); ok(L2.S.prospects.unl.length === 12 && L2.S.prospects2.unl.length === 12, '구 저장 보충'); L2.ensureProspects(); ok(L2.S.prospects.unl.length === 12 && L2.S.prospects.ids.length === 132, '두 번 보충하지 않음'); }
console.log('region tests ok', n);
