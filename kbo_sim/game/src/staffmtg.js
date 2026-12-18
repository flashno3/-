/* KBO 감독 모드: 주간 스태프 회의(몰입 7)
 *  매주(정규시즌 7일마다) 보직 코치가 기존 점검 함수 그대로의 수치로 권고를 올린다(값을 새로 만들지 않는다 — 업무 점검·퓨처스·투수 화면과 같은 근거):
 *   - 퓨처스 감독: 콜업 추천(callupList rec — 2군 점수가 1군 최약체보다 1 넘게 높음, 재등록 제한 없음)
 *   - 투수코치: 피로 높은 1군 투수(restInfo level low), 불펜 과부하(penWarn)
 *   - 타격코치: 최근 부진 선발 타자(recentForm 15타수 이상, 점수 −2 이하)
 *   - 수비·주루코치: 선발 라인업 포지션 부적합(fitTag bad)
 *   - 총괄(수석): 지지도 40 미만인 팀 리더·매우 영향력 선수(hierarchy)
 *  다음 회의 때 지난 권고를 다시 점검해 조건이 풀렸으면(구원 피로는 나열된 투수 절반 이상 회복) '해소', 아니면 '그대로'(감독이 따랐는지와 자연 회복을 구분하지 않는다 — 그래서 '해소'로만 적는다).
 *  게임에 주는 효과 없음(정보·기록만). 코치 이름은 그 보직에서 수준이 가장 높은 우리 코치(없으면 보직명). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news } = LG.OFFC;
  const K = { every: 7, from: 7, slump: -2, sup: 40, max: 8, keep: 30 };
  proto.smtgTerms = function () { return JSON.parse(JSON.stringify(K)); };
  const ROLE = { farm: '총괄', rest: '투수', pen: '투수', slump: '타격', fit: '수비·주루', hier: '총괄' };
  const TITLE = { farm: '퓨처스 감독', rest: '투수코치', pen: '투수코치', slump: '타격코치', fit: '수비·주루코치', hier: '수석코치' };
  const POSK = { C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', LF: '좌익', CF: '중견', RF: '우익', DH: '지명' };
  proto._smtgCoach = function (k) { const t = this.S.userTeam, cs = this.coachesOf ? this.coachesOf(t).filter(c => c && c.role === ROLE[k]) : []; const lv = c => typeof c.lv === 'number' ? c.lv : 0, c = cs.sort((a, b) => lv(b) - lv(a) || (a.origin === 'real') - (b.origin === 'real') || (a.id < b.id ? -1 : 1))[0]; return { title: TITLE[k], name: c ? c.name : null }; };
  /* 지금 상태로 권고 목록 */
  proto.smtgItems = function () {
    const S = this.S, t = S.userTeam, set = S.teams[t].set, out = [], add = (k, sev, pid, text, act, a, v) => out.push({ k, sev, pid, text, act, a, v, coach: this._smtgCoach(k) });
    for (const x of this.callupList(t).filter(x => x.rec).sort((a, b) => b.gap - a.gap || (a.p.id < b.p.id ? -1 : 1)).slice(0, 2))
      add('farm', 2, x.p.id, `${x.p.ko}(OVR ${x.ovr}${x.f && x.f.ok ? ` · 2군 최근 ${x.type === 'B' ? 'OPS ' + x.f.ops.toFixed(3).replace(/^0/, '') : 'RA9 ' + x.f.ra9.toFixed(2)}` : ''}) 콜업 준비 — 1군 ${x.down.ko}(OVR ${this.ovr(x.down)})보다 ${x.gap} 앞섭니다.`, 'go', 'farm', x.gap);
    { const tired = this.players(t).filter(p => p.type === 'P' && p.active && !this.isInj(p)).map(p => ({ p, r: this.restInfo(p) })).filter(x => x.r.level === 'low' && !x.r.inRot).sort((a, b) => a.r.left - b.r.left || (a.p.id < b.p.id ? -1 : 1));   /* 업무 점검의 '피로가 높은 투수'와 같은 기준(체력 65 이하), 로테이션 선발은 등판 간격대로 회복하므로 뺀다 */
      if (tired.length) add('rest', 2, null, `구원 피로 ${tired.length}명: ${tired.slice(0, 4).map(x => `${x.p.ko}(체력 ${x.r.left}·${x.r.label})`).join(', ')} — 연투를 피하세요. 지친 채 등판하면 구위가 떨어지고 부상 위험이 커집니다.`, 'go', 'pitching', tired.map(x => x.p.id)); }
    { const pw = this.penWarn ? this.penWarn() : null; if (pw && pw.on) add('pen', 2, null, `불펜 과부하: ${pw.why} — 구원 1명 더 등록 권장(1군 구원 ${pw.n}명 · 다른 구단 평균 ${pw.aiAvg}명).`, 'go', 'farm', pw.load); }
    for (const e of set.lineup || []) { const p = S.players[e.id]; if (!p || p.type !== 'B') continue; const f = this.recentForm(p);
      if (f && f.ok && f.score <= K.slump) add('slump', 1, p.id, `${p.ko} 최근 ${f.ab}타수 ${f.h}안타(OPS ${f.ops.toFixed(3).replace(/^0/, '')}) — 하위 타순이나 휴식을 권합니다.`, 'go', 'lineup', f.score);
      if (e.pos && e.pos !== 'DH' && this.fitTag(p, e.pos) === 'bad') add('fit', 2, p.id, `${p.ko} ${POSK[e.pos] || e.pos} 경험 부족(주포지션 ${POSK[p.pos] || p.pos}) — 수비가 크게 떨어집니다.`, 'go', 'lineup', e.pos); }
    if (this.hierarchy) { const h = this.hierarchy(t); for (const r of h.rows.filter(r => (r.tier === 'lead' || r.tier === 'high') && r.sup.v < K.sup).slice(0, 2)) add('hier', 1, r.p.id, `${r.p.ko}(${this.hierTierName ? this.hierTierName(r.tier) : r.tier}) 감독 지지도 ${r.sup.v} — 면담이나 기용으로 마음을 돌려야 라커룸이 흔들리지 않습니다.`, 'go', 'mood', r.sup.v); }
    return out.sort((a, b) => b.sev - a.sev || (ROLE[a.k] < ROLE[b.k] ? -1 : ROLE[a.k] > ROLE[b.k] ? 1 : 0)).slice(0, K.max);
  };
  /* 지난 권고가 풀렸는지 */
  proto._smtgSolved = function (it) {
    const S = this.S, p = it.pid ? S.players[it.pid] : null, mine = p && p.team === S.userTeam;
    if (it.k === 'farm') return !mine || !!p.active;
    if (it.k === 'rest') { const ids = it.v || [], still = ids.filter(id => { const q = S.players[id]; return q && q.team === S.userTeam && q.active && this.restInfo(q).level === 'low'; }); return still.length * 2 < ids.length; }   /* 나열된 구원 중 절반 이상 회복 */
    if (it.k === 'pen') { const pw = this.penWarn ? this.penWarn() : null; return !pw || !pw.on; }
    if (it.k === 'slump') { if (!mine) return true; const set = S.teams[S.userTeam].set; if (!(set.lineup || []).some(e => e.id === p.id)) return true; const f = this.recentForm(p); return !f || !f.ok || f.score > K.slump; }
    if (it.k === 'fit') { if (!mine) return true; const set = S.teams[S.userTeam].set; return !(set.lineup || []).some(e => e.id === p.id && e.pos === it.v); }
    if (it.k === 'hier') { if (!mine || !this.hierarchy) return true; const r = this.hierarchy(S.userTeam).rows.find(x => x.p.id === p.id); return !r || r.sup.v >= K.sup || (r.tier !== 'lead' && r.tier !== 'high'); }
    return true;
  };
  proto._smtgDay = function () {
    const S = this.S; if (S.phase !== 'regular') return; const d = S.day; if (d < K.from || d % K.every !== 0) return;
    const M = S.smtg = S.smtg || { list: [] }; if (M.list[0] && M.list[0].y === S.year && M.list[0].d === d) return;
    const prev = M.list[0] && M.list[0].y === S.year ? M.list[0] : null; if (prev) for (const it of prev.items) if (!it.st) it.st = this._smtgSolved(it) ? 'solved' : 'kept';
    const items = this.smtgItems(), wk = Math.floor(d / K.every), rec = { y: S.year, d, wk, items: items.map(x => ({ k: x.k, sev: x.sev, pid: x.pid, text: x.text, act: x.act, a: x.a, v: x.v, coach: x.coach, st: null })) };
    M.list.unshift(rec); if (M.list.length > K.keep) M.list.length = K.keep;
    const lab = this.dateStr ? this.dateStr(d) : `${d}일차`;
    news(this, `주간 스태프 회의(${lab}): ${items.length ? `권고 ${items.length}건 — ${[...new Set(items.map(x => x.coach.title))].join('·')}` : '특이 사항 없음'}${prev && prev.items.length ? ` · 지난주 권고 ${prev.items.length}건 중 ${prev.items.filter(x => x.st === 'solved').length}건 해소` : ''}`);
    if (S.news[0]) S.news[0].smtg = `${S.year}-${d}`;
  };
  { const o = proto.playDay; proto.playDay = function () { try { this._smtgDay(); } catch (e) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  proto.smtgList = function () { return (this.S.smtg && this.S.smtg.list) || []; };
  proto.smtgGet = function (key) { return this.smtgList().find(x => `${x.y}-${x.d}` === key) || null; };
  proto.smtgStats = function () { const its = this.smtgList().flatMap(x => x.items).filter(x => x.st), by = {}; for (const it of its) { const b = by[it.k] = by[it.k] || { n: 0, solved: 0 }; b.n++; if (it.st === 'solved') b.solved++; } return { n: its.length, solved: its.filter(x => x.st === 'solved').length, by }; };
});
