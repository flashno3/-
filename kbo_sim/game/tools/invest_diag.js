/* 투자 균형 진단: node invdiag.js <config> <seeds...>  config = none|train|med|scout|farm|fan|scout0
 * ops_<예산><단계>(예: ops_staff3, ops_dev3, ops_mkt3): 운영 예산만 바꿔 측정
 * 같은 시드에서 시설 하나만 3단계(육성은 완공 5년차 = 효과 100%)로 두고 정규시즌 1회 + 오프시즌 성장까지 측정 */
const fs = require('fs'); const { League } = require(__dirname + '/../src/league.js'); require(__dirname + '/../src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/../src/gamedata.json'));
const cfg = process.argv[2], seeds = process.argv.slice(3).map(Number), TEAM = process.env.TEAM || 'Eagles', out = [];   /* TEAM=Heroes 처럼 구단 지정 */
for (const sd of seeds) {
  const res0 = {}; const L = League.create(base, TEAM, sd), S = L.S;
  const ops = cfg.startsWith('ops_') ? cfg.slice(4).split('+') : []; for (const k of ops) { const m = k.match(/^([a-z]+)(-?\d)$/), e = L.setOps(m[1], +m[2]); if (e) throw new Error(e); }   /* ops_staff3·ops_dev3·ops_mkt3 (운영 예산, 개막 전 설정) */
  L.faAdvance(75); L.closeFA();
  if (!['none', 'scout0'].includes(cfg) && !ops.length) { const I = L._inv(true); const LVD = +(process.env.LV || 5); I.eff[cfg] = LVD; I.since = { [cfg]: S.year - 4 }; I.paid[cfg] = L.investProjects()[cfg].cost.slice(0, LVD).reduce((a, b) => a + b, 0);   /* LV=단계(기본 5단계 최고) */ if (L._investApply) { /* 관중 보정은 개막 적용 함수가 하므로 팬 경험은 직접 반영 */ if (cfg === 'fan') { const f = S.fin.teams[TEAM]; f.attMult = (f.attMult || 1) * (1 + L.investFan()); } } L.invalidate(); }
  if (process.env.TRAINSET) { L.setTrainSide('B', 'focus', 'power'); L.setTrainSide('B', 'inten', 'heavy'); L.setTrainSide('P', 'focus', 'control'); L.setTrainSide('P', 'inten', 'heavy'); }
  if (cfg === 'scout' || cfg === 'scout0') { L.setScoutAuto && L.setScoutAuto('on', true); const want = cfg === 'scout' ? L.scoutLimit() : 3; L.ensureProspects(); const fr = L.faRoom; L.faRoom = () => 999; let k = 0; const mk = (S.scoutMkt || []).slice().sort((a, b) => (b.high + b.univ) - (a.high + a.univ)); while (L.scouts().length < want && k < mk.length) { L.scoutHire(mk[k++].id); } L.faRoom = fr; res0.nScout = L.scouts().length; }
  const me = () => L.players(TEAM); const ovr0 = Object.fromEntries(me().map(p => [p.id, L.ovr(p)])); let injDays = 0;
  for (let d = 0; d < 144; d++) { if (process.env.WEEKLY !== '0' && d % 7 === 0) { L.autoSettings(TEAM); L.repairSettings(TEAM); L.invalidate(); }   /* 주 1회 라인업 재정비(감독이 하는 일) — 없으면 부상자 복귀 뒤 라인업이 고정돼 측정이 왜곡된다(2026-12-03 의무 센터 진단) */ L.advance(1, false); for (const p of me()) if (L.isInj(p) && L.ovr(p) >= 52) injDays++; for (const e of L.eventsOpen()) L.resolveEvent(e.id, e.rec || e.def, true); }
  const st = L.standings().find(x => x.team === TEAM), pv = L.finPreview(TEAM);
  const res = Object.assign(res0, { sd, w: st.w, l: st.l, injDays, att: pv.att, op: pv.op });
  if (cfg === 'scout' || cfg === 'scout0') { const pr = L.prospectList(); const err = pr.map(p => { const e = L.scoutEst(p); return e && e.ceil !== undefined ? Math.abs(e.ceil - p.peak) : null; }).filter(x => x !== null); res.err = err.reduce((a, b) => a + b, 0) / Math.max(1, err.length); res.nObs = pr.filter(p => p.sc && p.sc.by && Object.keys(p.sc.by).length).length; }
  // 오프시즌 성장(27세 이하, 시즌 전부터 있던 선수)
  if (L.startPost) { try { L.startPost(); while (S.phase === 'post') { if (!L.postNext()) break; } } catch (e) { } }
  const young = me().filter(p => p.age <= 26 && ovr0[p.id] !== undefined).map(p => p.id); L.startOffseason();
  res.grow = young.reduce((a, id) => a + (S.players[id] && S.players[id].team === TEAM ? L.ovr(S.players[id]) - ovr0[id] : 0), 0); res.nYoung = young.length;
  if (cfg === 'scout' || cfg === 'scout0') { try { L.resignAll(); L.finishContracts(); L.buildDraft(); L.draftAutoRest(); L.finishDraft(); const picks = Object.values(S.players).filter(p => p.team === TEAM && p.rookie === S.year + 1 && p.dh === undefined && p.peak !== undefined); res.pickPeak = picks.length ? picks.reduce((a, p) => a + p.peak, 0) / picks.length : null; res.nPick = picks.length; } catch (e) { res.draftErr = String(e).slice(0, 80); } }
  out.push(res);
}
console.log(JSON.stringify({ cfg, out }));
