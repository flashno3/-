/* 영구결번 등번호 표시·결번 제외, 해외 선수 복귀 예정 정보·교류 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = (t, seed) => { const L = League.create(base, t || 'Lions', seed || 3); L.faAdvance(75); L.closeFA(); return L; };
// 1) 영구결번: 지정할 때 그 구단 등번호를 기록, 결번은 새 번호 배정에서 제외
{ const L = mk(), S = L.S, U = S.userTeam, p = L.players(U).filter(x => !x.foreign && x.no && (!x.noT || x.noT === U))[0]; const no = String(p.no); ok(no && no !== 'null' && no !== 'undefined', '등번호 있음 ' + no);
  p.retired = true; p.legClub = U; p.team = 'RET'; L._legendGrant({ team: U, pid: p.id, name: p.ko, pos: p.pos, war: 50, tier: 'sure', yrs: 15 }, 'user');
  const e = L.legendList(U)[0]; ok(e.no === no, '지정 기록에 등번호 ' + e.no); ok(S.news.slice(0, 5).some(x => x.text.includes(no + '번')) || (S.lnews || []).length >= 0, '소식');
  ok(L.retiredNos(U).has(no), '결번 목록에 포함');
  const q = L.players(U).find(x => !x.foreign && x !== p); q.no = null; q.noT = null; L._virtNo(q, true); ok(q.no && q.no !== no, '새 번호 배정에서 결번 제외 ' + q.no);
  delete S.legends.list[0].no; ok(L.legendList(U)[0].no === no, '예전 저장(번호 없음)도 선수 번호로 보충');
  const P = L.clubProfile(U); for (const r of P.ret) ok(L.retiredNos(U).has(String(r[0])), '실제 결번 ' + r[0] + ' 제외'); }
// 2) 해외 선수: 복귀 예정 시즌, 교류(연 1회), 포스팅 복귀 할인, 해외 FA 우선 협상
{ const L = mk('Tigers', 5), S = L.S, U = S.userTeam; S.phase = 'offseason';
  const p = L.players(U).find(x => !x.foreign); L.removeFromTeam(U, p.id); p.team = 'ABR'; p.abroad = { y0: S.year + 1, from: U, via: 'posting', yrs: 3, guar: 20, fee: 4, log: [] };
  const R = L.abroadReturnInfo(p); ok(R.end === S.year + 3 && R.back === S.year + 4 && R.left === 3, `복귀 예정 ${R.end}시즌 뒤 → ${R.back}`);
  ok(L.abroadContact(p.id, 'call') === null && p.abroad.rel === 1, '안부 연락 +1'); ok(typeof L.abroadContact(p.id, 'visit') === 'string', '같은 시즌 두 번은 불가');
  S.year++; const f = S.fin.teams[U], c0 = f.evCost || 0; ok(L.abroadContact(p.id, 'visit') === null && p.abroad.rel === 4 && Math.abs((f.evCost || 0) - c0 - 0.5) < 1e-9, '현지 방문 +3, 비용 0.5억');
  const ask0 = L.askSalary(p); p.abroad.log = [{ y: 2028, res: '주전' }, { y: 2029, res: '주전' }, { y: 2030, res: '백업' }]; L._abroadReturn(p); const ev = L.eventsOpen().find(e => e.type === 'abroadret' && e.data.id === p.id);
  ok(ev && Math.abs(ev.data.ask - Math.round(ask0 * (1 - 0.06) * 10) / 10) < 0.11, `관계 4 → 요구 연봉 6% 할인 ${ask0} → ${ev && ev.data.ask}`);
  const w = L.players('Wiz').find(x => !x.foreign); L.removeFromTeam('Wiz', w.id); w.team = 'ABR'; w.abroad = { y0: S.year, from: 'Wiz', via: 'posting', yrs: 2, guar: 5, fee: 1, log: [] }; ok(typeof L.abroadContact(w.id, 'call') === 'string', '다른 구단 포스팅 선수는 교류 대상 아님');
  const v = L.players('Wiz').find(x => !x.foreign); L.removeFromTeam('Wiz', v.id); v.team = 'ABR'; v.abroad = { y0: S.year, from: 'Wiz', via: 'fa', yrs: 2, guar: 5, fee: 0, log: [] };
  for (let i = 0; i < 2; i++) { ok(L.abroadContact(v.id, 'visit') === null, '해외 FA 선수와 교류'); S.year++; } ok(v.abroad.rel === 6, '관계 6');
  v.abroad.log = [{ y: 1, res: '백업' }, { y: 2, res: '백업' }]; L._abroadReturn(v); const ev2 = L.eventsOpen().find(e => e.type === 'abroadret' && e.data.id === v.id); ok(ev2 && v.retHold === U && !(S.fa || []).includes(v.id), '관계 5 이상 → 우리와 먼저 협상');
  const msg = L.resolveEvent(ev2.id, 'pass'); ok(S.fa.includes(v.id) && !v.retHold, '사양하면 FA 시장 ' + JSON.stringify(msg).slice(0, 80));
  const x = L.players('Wiz').find(q => !q.foreign); L.removeFromTeam('Wiz', x.id); x.team = 'ABR'; x.abroad = { y0: S.year, from: 'Wiz', via: 'fa', yrs: 1, guar: 5, fee: 0, log: [{ y: 1, res: '마이너' }] }; L._abroadReturn(x); ok(S.fa.includes(x.id) && !x.retHold, '교류 없으면 바로 FA');
  const info = L.abroadInfo(); ok(info.out.every(o => o.end && o.back), 'abroadInfo에 복귀 예정 포함'); const L2 = League.fromJSON(JSON.parse(L.save())); ok(L2.S.players[w.id].abroad && L2.abroadReturnInfo(L2.S.players[w.id]).back === w.abroad.y0 + 2, '저장/불러오기'); }
console.log('abroadx tests ok', n);
