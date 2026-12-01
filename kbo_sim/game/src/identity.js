/* 가상 선수 정체성(장기 B): 10년 뒤 리그 대부분이 가상 선수로 바뀌어도 '아는 선수들의 리그'가 되도록,
 *  드래프트 때부터 선수를 따라가는 이야기(지명 기록·기대치·드래프트 세대·고교 라이벌·별명)를 만든다.
 *  - 대상: 게임이 만든 가상 국내 신인(p.pro 있음, 실제 KBO 선수 ID·실제 2027 지명 기록 없음). 실제 인물에게는 별명·서사를 붙이지 않는다.
 *  - 재료는 게임 안에서 일어난 사실뿐: 지명 순번·출신 학교(가상)·시즌 가치(p.lwy — 영구결번용 WAR 대용, legends.js)·1군 출전·수상.
 *  - 별명은 게임이 붙인 것(화면에 '게임 속 별명'으로 표시). 실존 인물·가족 관계 같은 설정은 쓰지 않는다.
 *  기준값(⚠ 게임 설정): 시즌 가치 '주전급' 1.5·'스타급' 3.0(영구결번 WAR 대용 규모, tests_identity 로 분포 확인), 세대 평가는 지명 3·5·8년차에 다른 가상 세대와 같은 연차 누적 비교. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, KO0, news } = LG.OFFC;
  const GOOD = 1.5, STAR = 3.0, CHECK = [3, 5, 8];
  const r1 = x => Math.round(x * 10) / 10;
  proto.isVirtual = function (p) { return !!(p && p.pro && !p.kid && !p.draft && !p.foreign); };
  const expOf = (pick, rd) => pick === 1 ? '전체 1순위' : pick <= 3 ? '최대어' : rd === 1 ? '1라운드 유망주' : rd <= 3 ? '상위 라운드' : rd >= 7 ? '하위 라운드' : '중위 라운드';
  const posKo = p => p.type === 'P' ? (p.role === 'SP' ? '선발 투수' : '투수') : ({ C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '외야수', CF: '중견수', RF: '외야수', DH: '지명타자' }[p.pos] || '야수');
  proto.classes = function () { const S = this.S; return S.cls = S.cls || {}; };
  /* 지명 순간: 지명 기록·기대치, 1순위·최대어 소식, 같은 해 1라운드 동기 중 같은 유형·다른 학교 선수와 고교 라이벌 */
  { const o = proto._draftTake; proto._draftTake = function (t, id) {
    const r = o.apply(this, arguments), S = this.S, d = S.off && S.off.draft, p = S.players[id];
    try {
      if (p && d && this.isVirtual(p)) {
        const pick = d.pick, rd = Math.ceil(pick / 10); p.dr = { y: S.year, pick, rd, t, sch: p.pro.school || null, univ: !!p.pro.univ, exp: expOf(pick, rd) };
        const C = this.classes(); C[S.year] = C[S.year] || { y: S.year, ids: [], w: {}, reg: {}, tag: null, tags: [] }; C[S.year].ids.push(id);
        if (pick <= 3) this.lgNews('드래프트', `${S.year + 1} 신인 드래프트 전체 ${pick}순위 — ${p.ko}(${p.dr.sch || '출신 미상'}·${posKo(p)})`, `${KO0[t] || t}가 ${p.ko}을(를) 전체 ${pick}순위로 지명했습니다. ${p.dr.exp}로 꼽힌 ${p.age}세 ${posKo(p)}입니다.`, { teams: [t], pid: id, imp: pick === 1 ? 3 : 2 });
        if (rd === 1) { const mate = C[S.year].ids.map(x => S.players[x]).find(q => q && q.id !== id && q.dr && q.dr.rd === 1 && q.type === p.type && !q.rv && q.dr.sch !== p.dr.sch && (p.type === 'P' || (q.pos === p.pos || (['SS', '2B', '3B'].includes(q.pos) && ['SS', '2B', '3B'].includes(p.pos))))); if (mate && !p.rv) { p.rv = mate.id; mate.rv = id; } }
        if (this.note) this.note(p, `${S.year + 1} 드래프트 ${rd}라운드 전체 ${pick}순위 — ${KO0[t] || t} 지명(${p.dr.exp})`);
      }
    } catch (e) { /* 진행 우선 */ }
    return r;
  }; }
  /* 시즌 가치(그 해 WAR 대용)와 통산 */
  const seasonVal = (p, y) => (p.lwy && p.lwy[y]) || 0;
  const careerVal = p => Object.values(p.lwy || {}).reduce((a, b) => a + b, 0);
  /* 시즌 종료(오프시즌 시작, 시즌 가치 누적 직후): 세대 집계 · 별명 · 세대 평가 · 세대 리포트 */
  proto._idSeason = function () {
    const S = this.S, y = S.year, C = this.classes(), out = [];
    for (const k in C) {
      const c = C[k], n = y - c.y; if (n < 1) continue; let w = 0, reg = 0; const alive = c.ids.map(id => S.players[id]).filter(p => p && !p.retired);
      for (const p of alive) { const v = seasonVal(p, y); w += v; if (v >= GOOD) reg++; }
      c.w[n] = r1(w); c.reg[n] = reg; c.alive = alive.length;
    }
    for (const id in S.players) {
      const p = S.players[id]; if (!this.isVirtual(p) || !p.dr || p.retired) continue;
      const n = y - p.dr.y, v = seasonVal(p, y), car = careerVal(p), best0 = Math.max(0, ...Object.entries(p.lwy || {}).filter(([yy]) => +yy < y).map(([, x]) => x));
      let nick = null;
      if (n === 1 && v >= STAR * 0.8) nick = '괴물 신인';
      else if (p.dr.rd >= 5 && v >= STAR && !(p.nick || '').includes('라운드 신화')) nick = `${p.dr.rd}라운드 신화`;
      else if (p.age >= 28 && v >= STAR && best0 < GOOD) nick = '늦깎이 신화';
      else if (p.dr.pick <= 3 && n >= 4 && car < GOOD * 2 && !p.weight) { p.weight = y; out.push({ k: 'weight', p, txt: `${p.ko}(${p.dr.y + 1} 전체 ${p.dr.pick}순위), ${n}년차 — 아직 기대에 못 미친 '${p.dr.exp}'의 무게` }); }
      else if (p.weight && v >= STAR && p.nick !== '늦게 핀 1순위') nick = '늦게 핀 1순위';
      if (nick && nick !== p.nick) { p.nick = nick; p.nickY = y; out.push({ k: 'nick', p, txt: `${p.ko}, '${nick}'(${KO0[p.team] || p.team}) — ${p.dr.y + 1} 드래프트 ${p.dr.rd}라운드 출신, 올해 시즌 가치 ${r1(v)}` }); if (this.note) this.note(p, `게임 속 별명 '${nick}'`); }
    }
    /* 세대 평가: 같은 연차 누적을 다른 가상 세대와 비교(다른 세대 2개 이상) */
    const cum = (c, n) => { let s = 0; for (let j = 1; j <= n; j++) s += c.w[j] || 0; return s; };
    for (const k in C) {
      const c = C[k], n = y - c.y; if (!CHECK.includes(n) || c.tags.some(t => t.n === n)) continue;
      const others = Object.values(C).filter(o => o !== c && y - o.y >= n).map(o => cum(o, n)); if (others.length < 2) continue;
      const me = cum(c, n), srt = others.slice().sort((a, b) => a - b), med = srt[Math.floor(srt.length / 2)];
      let tag = null; if (me > Math.max(...others) && me >= med * 1.25) tag = '황금 세대'; else if (me < Math.min(...others) && me <= med * 0.7) tag = '흉작 세대';
      if (tag) { c.tag = tag; c.tags.push({ n, tag, me: r1(me), med: r1(med) }); const best = c.ids.map(id => S.players[id]).filter(Boolean).sort((a, b) => careerVal(b) - careerVal(a)).slice(0, 3);
        out.push({ k: 'class', c, txt: `${c.y + 1} 드래프트 ${tag} — 지명 ${n}년차 누적 가치 ${r1(me)}(다른 세대 중간값 ${r1(med)})${best.length ? ` · 대표 ${best.map(p => p.ko).join('·')}` : ''}` }); }
    }
    /* 고교 라이벌 비교(지명 3년차·5년차) */
    for (const id in S.players) { const p = S.players[id]; if (!p.rv || !p.dr || id > p.rv) continue; const q = S.players[p.rv]; if (!q || !q.dr) continue; const n = y - p.dr.y; if (n !== 3 && n !== 5) continue;
      const a = careerVal(p), b = careerVal(q); if (Math.max(a, b) < GOOD) continue;   /* 둘 다 1군에 자리 잡지 못했으면 생략 */
      out.push({ k: 'rival', p, q, mx: Math.max(a, b), txt: `${p.dr.y + 1} 드래프트 1라운드 동기 라이벌 ${n}년차: ${p.ko}(${p.dr.sch || '-'}) ${r1(a)} vs ${q.ko}(${q.dr.sch || '-'}) ${r1(b)} — ${Math.abs(a - b) < 1 ? '팽팽' : (a > b ? p.ko : q.ko) + ' 우세'}` }); }
    { const rv = out.filter(x => x.k === 'rival').sort((a, b) => b.mx - a.mx); for (const x of rv.slice(2)) out.splice(out.indexOf(x), 1); }   /* 라이벌 비교 소식은 시즌당 2건(가치가 큰 쌍) */
    for (const x of out) {
      const teams = x.k === 'class' ? [] : [x.p.team].concat(x.q ? [x.q.team] : []).filter(t => t in S.teams);
      this.lgNews('드래프트', x.txt, x.k === 'nick' ? '게임 속 별명은 게임 안 기록으로 붙였습니다.' : '', { teams, pid: x.p ? x.p.id : null, imp: x.k === 'class' ? 3 : 2 });
      if (teams.includes(S.userTeam)) news(this, x.txt);
    }
    S.idLog = (S.idLog || []).concat(out.map(x => ({ y, k: x.k, t: x.txt }))).slice(-80);
    return out;
  };
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { this._idSeason(); } catch (e) { /* 진행 우선 */ } return r; }; }
  /* 화면용: 선수 정체성 */
  proto.identityOf = function (p) {
    if (!this.isVirtual(p) || !p.dr) return null; const S = this.S, c = this.classes()[p.dr.y], mates = c ? c.ids.map(id => S.players[id]).filter(Boolean) : [];
    const rank = 1 + mates.filter(q => careerVal(q) > careerVal(p)).length, rv = p.rv ? S.players[p.rv] : null;
    return { dr: p.dr, nick: p.nick || null, weight: !!p.weight, cls: c ? { tag: c.tag, n: mates.length, rank } : null, career: r1(careerVal(p)), rival: rv ? { id: rv.id, name: rv.ko, team: rv.team, sch: rv.dr && rv.dr.sch, career: r1(careerVal(rv)) } : null };
  };
  /* 화면용: 드래프트 세대 목록(최근 순) */
  proto.classList = function () {
    const S = this.S, C = this.classes();
    return Object.values(C).sort((a, b) => b.y - a.y).map(c => { const ps = c.ids.map(id => S.players[id]).filter(Boolean), n = S.year - c.y + (S.phase === 'offseason' ? 0 : 0);
      const tot = Object.values(c.w).reduce((a, b) => a + b, 0), top = ps.slice().sort((a, b) => careerVal(b) - careerVal(a)).slice(0, 4);
      return { y: c.y, n: Math.max(0, S.year - c.y - (S.phase === 'offseason' ? 0 : 1)), tag: c.tag, drafted: c.ids.length, alive: ps.filter(p => !p.retired && p.team in S.teams).length, tot: r1(tot), regNow: Math.max(0, ...Object.values(c.reg || {}), 0), top: top.map(p => ({ id: p.id, name: p.ko, team: p.team, pick: p.dr.pick, rd: p.dr.rd, nick: p.nick || null, v: r1(careerVal(p)) })), mine: ps.filter(p => p.dr.t === S.userTeam).map(p => ({ id: p.id, name: p.ko, team: p.team, pick: p.dr.pick, rd: p.dr.rd, nick: p.nick || null, v: r1(careerVal(p)) })) }; });
  };
});
