/* 리그 서사(스토리 재검토 E): 다른 구단 이야기를 회차가 이어지는 '연재' 기사로 쌓는다(S.lgs). 기사 문장은 모두 게임 기록(순위·최근 성적·통산 기록·계약·감독 교체 기록)에서 만든다.
 *  - 감독 거취: 9위 이하·승률 .420 미만(40일차 이후)인 구단 → 2주마다 최근 성적 회차 → 반등(5위와 5경기 이내)하면 마무리, 아니면 오프시즌 실제 감독 교체 기록(lineage mgrLog)으로 결말.
 *  - 대기록 카운트다운: 다른 구단 선수의 큰 이정표(MAJOR) 또는 역대 순위권 진입 기록이 2%(최소 5) 이내 → 남은 수가 반으로 줄 때 회차 → 달성 날짜·상대로 결말. 동시에 3개까지.
 *    우리 팀과 붙기 전날 2개 이내면 결정 카드(선수·시즌당 1번).
 *  - 순위 싸움: 90일차 이후 1·2위 또는 5·6위 승차 1.5경기 이내 → 주 1회 회차 → 승차 4경기 이상이면 마무리.
 *  - FA 거취: 60일차 이후 계약 마지막 해·FA 자격·리그 상위 30 OVR의 다른 구단 선수 → 오프시즌 실제 계약(소속 변화)으로 결말. FA 시장이 열리면 우리 수신함에 알림.
 *  연재 기사 분류는 '연재'. 효과가 있는 것은 대기록 결정 카드뿐(팀 컨디션 ±1, 2일) ⚠ 가정. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, TEAMS, KO0, news } = LG.OFFC;
  const jo = (n, a, b) => { const c = String(n).charCodeAt(String(n).length - 1); return n + ((c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b); };
  const MAJOR = { H: 2000, HR: 300, RBI: 1500, SB: 400, W: 150, SV: 200, HLD: 150, SO: 1500 };   /* 연재로 다룰 큰 이정표(그 밖에는 역대 순위권 진입 기록만) ⚠ 가정 */
  const K = { chaseMax: 3, mgrRank: 9, mgrPct: 0.42, mgrFrom: 40, mgrGap: 14, raceFrom: 90, raceGap: 1.5, raceEnd: 4, chaseFrom: 5, faFrom: 60, faTop: 30, keepY: 3 };
  proto.lgsTerms = function () { return Object.assign({}, K); };
  proto.lgs = function () { const S = this.S; S.lgs = S.lgs || { list: [] }; return S.lgs; };
  proto.lgsList = function (open) { return this.lgs().list.filter(x => !open || !x.done); };
  const gbOf = (a, b) => ((a.w - a.l) - (b.w - b.l)) / 2;
  const recent = (S, t, n) => { const g = S.results.filter(x => x.home === t || x.away === t).slice(-n); let w = 0, l = 0; for (const x of g) { const my = x.home === t ? x.rh : x.ra, op = x.home === t ? x.ra : x.rh; if (my > op) w++; else if (my < op) l++; } return { w, l, n: g.length }; };
  /* 연재 한 회 */
  proto._lgsEp = function (th, head, body, end) {
    const S = this.S; th.ep = (th.ep || 0) + 1; th.last = S.day; th.lastY = S.year; th.log.push({ y: S.year, d: S.day, h: head }); if (end) { th.done = true; th.end = { y: S.year, d: S.day, text: head }; }
    this.lgNews && this.lgNews('연재', `[연재 · ${th.title} ${th.ep}회] ${head}`, body, { teams: th.teams || [], pid: th.pid || null, imp: end ? 2 : 1 });
    return th;
  };
  proto._lgsOpen = function (key, o) { const L = this.lgs(); let th = L.list.find(x => x.key === key && !x.done); if (th) return null; th = Object.assign({ key, y: this.S.year, d0: this.S.day, ep: 0, log: [], done: false }, o); L.list.unshift(th); if (L.list.length > 60) { const i = L.list.map(x => x.done).lastIndexOf(true); if (i >= 0) L.list.splice(i, 1); } return th; };
  const openOf = (L, key) => L.lgs().list.find(x => x.key === key && !x.done);

  /* ---------- 매일 ---------- */
  proto._lgsDay = function (d) {
    const S = this.S; if (S.phase !== 'regular' || !S.schedule[d]) return; const st = this.standings(), me = S.userTeam;
    /* 1) 감독 거취 */
    if (d >= K.mgrFrom && d % 7 === 0) for (const r of st) { if (r.team === me) continue; const g = r.w + r.l, pct = g ? r.w / g : 0.5, key = 'mgr:' + r.team + ':' + S.year, th = openOf(this, key);
      if (!th && r.rank >= K.mgrRank && pct < K.mgrPct && !this.lgs().list.some(y => y.key === key)) { const n = this._lgsOpen(key, { kind: 'mgr', t: r.team, title: `${KO0[r.team]} 감독 거취`, teams: [r.team] }); if (n) { const m = S.coach && S.coach.mgr && S.coach.mgr[r.team]; n.mgr = m ? m.name : null; this._lgsEp(n, `${KO0[r.team]}, ${r.rank}위(${r.w}승 ${r.l}패) — 사령탑 거취에 시선`, `${jo(KO0[r.team], '이', '가')} 승률 ${pct.toFixed(3)}로 ${r.rank}위에 머물고 있습니다.${n.mgr ? ` ${n.mgr} 감독 체제의 반등이 필요합니다.` : ''}`); } }
      else if (th && d - th.last >= K.mgrGap) { const rc = recent(S, r.team, 14), fifth = st[4]; if (r.rank <= 7 && gbOf(fifth, r) <= 5) this._lgsEp(th, `${KO0[r.team]} 반등 — 최근 14경기 ${rc.w}승 ${rc.l}패, ${r.rank}위`, `${jo(KO0[r.team], '이', '가')} 5위와 ${gbOf(fifth, r).toFixed(1)}경기 차로 따라붙었습니다. 거취 논란은 일단 잦아들었습니다.`, true);
        else this._lgsEp(th, rc.w > rc.l ? `${KO0[r.team]}, 최근 14경기 ${rc.w}승 ${rc.l}패 상승세 — 아직 ${r.rank}위` : `${KO0[r.team]} 반등 실패 — 최근 14경기 ${rc.w}승 ${rc.l}패, ${r.rank}위`, `시즌 ${r.w}승 ${r.l}패. 5위와 ${gbOf(fifth, r).toFixed(1)}경기 차. 시즌 뒤 결정에 관심이 모입니다.`); } }
    /* 2) 대기록 카운트다운(다른 구단) */
    if (this.atChase) { const CH = d % 3 ? [] : this.atChase().filter(x => x.kind === 'ms' && x.team !== me && KO0[x.team] && (x.nth || x.goal >= (MAJOR[x.c] || 1e9))), nOpen = () => this.lgsList(true).filter(y => y.kind === 'chase').length;
      for (const x of CH) { const key = `chase:${x.id}:${x.c}:${x.goal}`, th = openOf(this, key), lim = Math.max(K.chaseFrom, Math.round(x.goal * 0.02));
        if (!th && x.left <= lim && nOpen() < K.chaseMax && !this.lgs().list.some(y => y.key === key)) { const n = this._lgsOpen(key, { kind: 'chase', pid: x.id, c: x.c, goal: x.goal, lab: x.lab, title: `${x.name} 통산 ${x.lab} ${x.goal}`, teams: [x.team], left: x.left }); if (n) this._lgsEp(n, `${KO0[x.team]} ${x.name}, 통산 ${x.lab} ${x.goal}까지 ${x.left}`, `현재 통산 ${x.v}. ${x.nth ? `달성하면 KBO 역대 ${x.nth}번째입니다.` : ''}`); }
        else if (th && x.left < th.left && x.left <= Math.ceil(th.left / 2)) { th.left = x.left; this._lgsEp(th, `${x.name}, 통산 ${x.lab} ${x.goal}까지 ${x.left}`, `현재 통산 ${x.v}.`); } }
      for (const th of this.lgsList(true).filter(x => x.kind === 'chase')) { const p = S.players[th.pid]; if (!p || p.retired) { th.done = true; continue; } const v = this.careerTotal(p, th.c);
        if (v >= th.goal) { const vs = (S.results || []).filter(r => r.day === S.day - 1 && (r.home === p.team || r.away === p.team))[0], opp = vs ? (vs.home === p.team ? vs.away : vs.home) : null; th.endVs = opp; th.endGd = vs ? vs.day : null;
          this._lgsEp(th, `${KO0[p.team]} ${p.ko}, 통산 ${th.lab} ${th.goal} 달성${opp === me ? ' — 우리 팀 상대로' : ''}`, `${S.year}시즌 ${this.dateStr(Math.max(0, S.day - 1))}${opp ? ` ${KO0[opp]}전` : ''}에서 대기록을 세웠습니다(통산 ${v}).`, true); if (opp === me) news(this, `상대 ${p.ko}이(가) 우리를 상대로 통산 ${th.lab} ${th.goal}을(를) 달성했습니다.`); }
        else th.left = th.goal - v; } }
    /* 3) 순위 싸움 */
    if (d >= K.raceFrom && d % 7 === 0) for (const [a, b, lab] of [[0, 1, '선두 싸움'], [4, 5, '5위 싸움']]) { const A = st[a], B = st[b]; if (!A || !B) continue; const gap = gbOf(A, B), key = `race:${lab}:${S.year}`, th = openOf(this, key);
      if (!th && gap <= K.raceGap) { const n = this._lgsOpen(key, { kind: 'race', title: `${S.year} ${lab}`, teams: [A.team, B.team] }); if (n) this._lgsEp(n, `${KO0[A.team]}·${KO0[B.team]}, 승차 ${gap.toFixed(1)}`, `${a + 1}위 ${KO0[A.team]}(${A.w}-${A.l}), ${b + 1}위 ${KO0[B.team]}(${B.w}-${B.l}).${[A.team, B.team].includes(me) ? ' 우리 팀이 걸린 싸움입니다.' : ''}`); }
      else if (th) { th.teams = [A.team, B.team]; if (gap >= K.raceEnd) this._lgsEp(th, `${KO0[A.team]}, ${KO0[B.team]}에 ${gap.toFixed(1)}경기 앞서며 한발 앞으로`, `${a + 1}위 ${KO0[A.team]}(${A.w}-${A.l}), ${b + 1}위 ${KO0[B.team]}(${B.w}-${B.l}).`, true); else this._lgsEp(th, `${KO0[A.team]}·${KO0[B.team]}, 승차 ${gap.toFixed(1)}`, `${a + 1}위 ${KO0[A.team]}(${A.w}-${A.l}), ${b + 1}위 ${KO0[B.team]}(${B.w}-${B.l}).`); } }
    /* 4) FA 거취 */
    if (d >= K.faFrom && d % 14 === 0) { const all = TEAMS.filter(t => t !== me).flatMap(t => this.players(t)).filter(p => !p.foreign && p.contract && p.contract.years <= 1 && this.faEligible && (this.faEligible(p) || (p.fa && p.fa.svc + 1 >= this.faReq(p))));
      const top = Object.values(S.players).filter(p => p.team in S.teams && !p.retired).map(p => this.ovr(p)).sort((a, b) => b - a)[K.faTop - 1] || 99;
      for (const p of all.filter(p => this.ovr(p) >= top).slice(0, 2)) { const key = 'fa:' + p.id + ':' + S.year; if (this.lgs().list.some(x => x.key === key)) continue; const n = this._lgsOpen(key, { kind: 'fa', pid: p.id, from: p.team, title: `FA 앞둔 ${p.ko}`, teams: [p.team] }); if (n) this._lgsEp(n, `${KO0[p.team]} ${p.ko}(${p.age}세), 시즌 뒤 FA — 거취 관심`, `계약 마지막 해입니다. OVR ${this.ovr(p)}, 구단 ${this._cerTenure ? this._cerTenure(p, p.team) : '?'}시즌.`); } }
  };
  /* 대기록 결정 카드(우리 팀이 걸릴 때만) */
  proto._lgsEvent = function (th, p, gd) {
    return this._evAdd({ type: 'lgs', ttl: 2, def: 'quiet', rec: 'quiet', data: { key: th.key, pid: p.id, opp: p.team, goal: th.goal, gd }, title: `상대 ${p.ko}, 대기록 도전`,
      text: `다음 경기(${this.dateStr(gd)}) 상대 ${KO0[p.team]}의 ${p.ko}이(가) 통산 ${th.lab} ${th.goal}까지 ${th.left} 남았습니다. 기자들이 우리 쪽 반응을 묻습니다.`,
      choices: [{ k: 'press', label: '"우리 상대로는 안 된다"', hint: '팀 컨디션 +1(2일) · 그 경기에서 달성되면 팀 컨디션 −1(2일)' }, { k: 'quiet', label: '담담하게 넘긴다', hint: '변화 없음' }] });
  };
  { const o = proto.resolveEvent; proto.resolveEvent = function (id, k, auto) {
    const S = this.S, e = ((S.events || {}).list || []).find(x => x.id === id); if (!e || e.type !== 'lgs' || e.status !== 'open') return o.apply(this, arguments);
    let res = '담담하게 넘겼습니다.'; if (k === 'press') { S.teamMood = { v: 1, until: S.day + 2 }; this.invalidate(); e.data.press = S.year * 1000 + S.day; res = '선수단에 각오를 다졌습니다(팀 컨디션 +1, 2일).'; }
    e.status = 'done'; e.choice = k; e.result = res; e.auto = !!auto; news(this, `${e.title}: ${res}`); return { ok: true, msg: res };
  }; }
  /* 다음 경기일에 우리와 붙는 상대 선수가 2개 이내면 결정 카드(경기 전에 고를 수 있게 전날 경기 뒤에 연다) */
  proto._lgsWarn = function (d) { const S = this.S, me = S.userTeam; if (S.phase !== 'regular' || !S.schedule[d] || this.eventsOpen().some(e => e.type === 'lgs')) return null;
    for (const th of this.lgsList(true).filter(x => x.kind === 'chase')) { const p = S.players[th.pid]; if (!p || p.retired) continue; const left = th.goal - this.careerTotal(p, th.c); if (left < 1 || left > 2) continue; th.left = left;
      if (!S.schedule[d].some(x => (x[0] === me || x[1] === me) && (x[0] === p.team || x[1] === p.team)) || th.warnY === S.year) continue; th.warnY = S.year; return this._lgsEvent(th, p, d); }
    return null; };
  /* 각오를 밝힌 경기에서 대기록이 나오면 역효과 */
  proto._lgsPressCheck = function () { const S = this.S; for (const e of ((S.events || {}).list || [])) { if (e.type !== 'lgs' || !e.data.press || e.data.pressDone || e.year !== S.year || S.day <= e.data.gd) continue; const p = S.players[e.data.pid], th = this.lgs().list.find(x => x.key === e.data.key); e.data.pressDone = true; if (!p || !th) continue;
      if (th.done && th.endVs === S.userTeam && th.endGd === e.data.gd) { S.teamMood = { v: -1, until: S.day + 2 }; this.invalidate(); news(this, `${p.ko}이(가) 끝내 우리를 상대로 대기록을 세웠습니다. 큰소리친 만큼 분위기가 가라앉습니다(팀 컨디션 −1, 2일).`); } } };
  { const o = proto.playDay; proto.playDay = function () { const S = this.S, d = S.day; try { if (!(S.lgsDay === S.year * 1000 + d)) { S.lgsDay = S.year * 1000 + d; this._lgsDay(d); } this._lgsPressCheck(); } catch (x) { /* 기사 실패는 진행에 영향 없음 */ } const r = o.apply(this, arguments); try { if (this.S.day !== d) this._lgsWarn(this.S.day); } catch (x) { /* 진행 우선 */ } return r; }; }
  /* ---------- 오프시즌 결말 ---------- */
  { const o = proto._aiMgrChange; if (o) proto._aiMgrChange = function () { const r = o.apply(this, arguments); try { const S = this.S, log = (S.lineage || {}).mgrLog || [];
      for (const th of this.lgsList(true).filter(x => x.kind === 'mgr')) { const ch = log.find(x => x.y === S.year && x.t === th.t);
        if (ch) this._lgsEp(th, `${KO0[th.t]}, 결국 감독 교체 — ${ch.old || '전임'} → ${ch.name}`, `시즌 중 ${th.ep}회에 걸쳐 이어진 부진 끝에 사령탑이 바뀌었습니다.`, true);
        else this._lgsEp(th, `${KO0[th.t]}, ${th.mgr ? th.mgr + ' 감독 ' : ''}재신임`, `부진에도 구단은 현 체제를 이어 가기로 했습니다.`, true); } } catch (x) { /* 진행 우선 */ } return r; }; }
  proto._lgsFaEnd = function () { const S = this.S; for (const th of this.lgsList(true).filter(x => x.kind === 'fa')) { const p = S.players[th.pid]; if (!p) { th.done = true; continue; }
      if (p.retired) this._lgsEp(th, `${p.ko}, 현역 은퇴`, '', true); else if (p.team === th.from) this._lgsEp(th, `${p.ko}, ${KO0[th.from]} 잔류`, `원소속팀에 남았습니다.`, true); else if (KO0[p.team]) this._lgsEp(th, `${p.ko}, ${KO0[p.team]}행${p.team === S.userTeam ? ' — 우리 유니폼' : ''}`, `${KO0[th.from]}를 떠나 ${KO0[p.team]}에서 새 출발합니다.`, true); else th.done = true; } };
  { const o = proto.startNewSeason; proto.startNewSeason = function () { try { this._lgsFaEnd(); for (const th of this.lgsList(true)) if (th.kind === 'race' || th.kind === 'chase' && !this.S.players[th.pid]) th.done = true; const L = this.lgs(); L.list = L.list.filter(x => !x.done || this.S.year - (x.end ? x.end.y : x.y) < K.keepY); } catch (x) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { for (const th of this.lgsList(true).filter(x => x.kind === 'race')) { th.done = true; th.end = { y: this.S.year, d: this.S.day, text: '정규시즌 종료' }; }
      const fa = this.lgsList(true).filter(x => x.kind === 'fa').map(x => this.S.players[x.pid]).filter(Boolean); if (fa.length) news(this, `연재 중이던 FA 대어: ${fa.map(p => `${p.ko}(${KO0[p.team] || ''})`).join(', ')} — FA 시장에서 직접 영입을 노려 볼 수 있습니다.`); } catch (x) { /* 진행 우선 */ } return r; }; }
});
