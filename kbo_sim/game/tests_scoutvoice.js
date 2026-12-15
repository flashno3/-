/* 스카우팅 S2: 스카우트 성향(원석 감별형·기록 중시형·균형형) · 서술형 의견 · 이름을 건 추천/거품 경고와 3년 뒤 정산 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
{const _oc=League.create;League.create=function(){const L=_oc.apply(this,arguments);if(L.S.userTeam==='Lions'&&L.S.fin&&L.S.fin.teams)L.S.fin.teams.Lions.lastRev+=40;return L};}   /* 2026-12 원태인 4년 195억 재계약(연 45억 비용) 뒤 삼성 FA 여유자금이 음수 → 스카우트 고용 시험용 예산(이 테스트는 예산 규칙이 아니라 스카우팅을 본다) */
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = seed => { const L = League.create(base, 'Lions', seed); L.faAdvance(75); L.closeFA(); return L; };
// 1) 시장·고용
{ const L = mk(9), S = L.S; ok(S.scoutMkt.every(c => ['raw', 'stat', 'bal'].includes(c.sty) || c.ex), '시장 스카우트 성향');
  const c = S.scoutMkt[0]; L.scoutHire(c.id); ok(L.scouts()[0].sty === c.sty, '고용해도 성향 유지'); ok(L.scoutStyle({}).k === 'bal', '성향 없는 기존 스카우트 = 균형형'); }
// 2) 균형형·성향 없음은 기존 관찰과 같다 / 성향별 체계적 편향
{ const L = mk(9), S = L.S, ps = L.prospectList(), mkSc = (id, sty) => ({ id, name: 't', high: 60, univ: 60, abroad: 45, tool: 50, proj: 50, char: 50, spec: '-', sty });
  const obs = (sc, p) => { delete p.sc; L._scoutObserve(p.id, sc, 3, 0); const b = p.sc.by[sc.id]; const v = b.mc; delete p.sc; return v; };
  for (const p of ps.slice(0, 20)) ok(obs(mkSc('SCX-1', 'bal'), p) === obs(mkSc('SCX-1', undefined), p), '균형형 = 기존과 동일');
  const young = ps.filter(p => p.age <= 19), avgErr = (sty, list) => { let a = 0, k = 0; for (const p of list) for (let i = 1; i <= 6; i++) { a += obs(mkSc('SCX-' + i, sty), p) - p.peak; k++; } return a / k; };
  const raw = avgErr('raw', young), stat = avgErr('stat', young), bal = avgErr('bal', young);
  ok(raw - bal > 1.2, `원석 감별형은 어린 후보를 후하게 ${raw.toFixed(2)} vs ${bal.toFixed(2)}`); ok(bal - stat > 1.2, `기록 중시형은 어린 후보를 박하게 ${stat.toFixed(2)} vs ${bal.toFixed(2)}`);
  const sp = (sty, list) => { let a = 0, k = 0; for (const p of list) { delete p.sc; L._scoutObserve(p.id, mkSc('SCY-1', sty), 3, 0); a += p.sc.by['SCY-1'].se; k++; delete p.sc; } return a / k; };
  ok(sp('raw', young) < sp('bal', young) && sp('stat', young) > sp('bal', young), '어린 후보 관찰 정확도: 원석 감별형 > 균형형 > 기록 중시형'); }
// 3) 의견·추천·정산
{ let stakes = 0, hitUp = 0, nUp = 0;
  for (const seed of [9, 12, 15]) { const L = mk(seed), S = L.S; for (let i = 0; i < 3; i++) L.scoutHire(S.scoutMkt[0].id);
    L.scoutAutoWatch(12); for (const p of L.prospectList().filter(p => p.hint && p.hint !== 'done').slice(0, 12)) L.scoutWatch(p.id); L.advance(140, false);
    for (const p of L.prospectList()) { const v = L.scoutVoices(p); for (const x of v) { ok(x.n >= 2 && typeof x.text === 'string' && x.text.length > 5, '의견은 관찰 2회 이상'); ok(!('peak' in x) && !/peak/.test(JSON.stringify(x)), '의견에 진짜 값 없음'); } }
    { const ps = L.prospectList(), snap = () => JSON.stringify(ps.map(p => L.scoutVoices(p).map(v => [v.k, v.text]))), v0 = snap(), sv = ps.map(p => [p, p.peak, p.hid]);
      for (const p of ps) { p.peak = Math.min(85, p.peak + 15); if (p.hid) p.hid = { k: 'x' }; } const v1 = snap(); ok(v0 === v1, '의견 분류에 진짜 정점 미사용');
      const S0 = JSON.stringify(S.scStake || []); delete S.scStake; L._scoutStakeCheck(); const s1 = JSON.stringify((S.scStake || []).map(x => [x.pid, x.kind])); S.scStake = JSON.parse(S0);
      for (const [p, pk, h] of sv) { p.peak = pk; p.hid = h; } delete S.scStake; L._scoutStakeCheck(); ok(JSON.stringify((S.scStake || []).map(x => [x.pid, x.kind])) === s1, '추천·경고 선정에 진짜 정점 미사용'); S.scStake = JSON.parse(S0); }
    const st = L.scoutStakes(); stakes += st.length;
    for (const sc of S.scouts) for (const k of ['up', 'down']) ok(st.filter(x => x.sid === sc.id && x.kind === k && x.y === S.year).length <= 1, '스카우트·종류별 시즌 1회');
    for (const x of st) { const p = S.players[x.pid], b = p.sc.by[x.sid]; ok(b.n >= 3, '관찰 3회 이상'); if (x.kind === 'up') { ok(x.est >= 57 && x.pub <= 62 && x.est - x.pub >= 10 - 0.1, '추천 조건 ' + JSON.stringify(x)); nUp++; if (p.peak >= x.pub + 4) hitUp++; } else ok(x.pub >= 58 && x.pub - x.est >= 10 - 0.1, '경고 조건'); }
    { const hasN = S.news.some(x => /제 이름을 걸겠습니다|이름값만큼/.test(x.text)); ok(hasN ? st.length > 0 : (st.length === 0 || S.news.length >= 120), '추천·경고 소식'); }   /* 소식함은 최근 120건만 보관 — 시즌 초 추천 소식은 밀려날 수 있다 */
    // 3년 뒤 정산
    const y0 = S.year; ok(L._scoutStakeSettle() === 0, '3년 전에는 정산 안 함'); S.year = y0 + 3; const m = L._scoutStakeSettle(); ok(m === st.filter(x => S.players[x.pid] && S.players[x.pid].peak !== undefined).length, '3년 뒤 정산');
    const H = S.scoutHist.scouts; for (const sc of S.scouts) { const mine = st.filter(x => x.sid === sc.id && x.res !== 'void'); if (mine.length) ok(H[sc.id].stk.n === mine.length && H[sc.id].stk.hit === mine.filter(x => x.res === 'hit').length, '신뢰 기록 = 판정 합'); }
    ok(L._scoutStakeSettle() === 0, '정산은 한 번만'); S.year = y0; }
  ok(stakes >= 6, '추천·경고가 실제로 나온다 ' + stakes); ok(nUp === 0 || hitUp / nUp >= 0.4, `이름을 건 추천 적중 ${hitUp}/${nUp}`);
  console.log(`(추천·경고 ${stakes}건 · 이름을 건 추천 적중 ${hitUp}/${nUp})`); }
console.log('scoutvoice tests ok', n);
