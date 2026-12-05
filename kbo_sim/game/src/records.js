/* KBO 통산 기록 도전(장기 A): 역대 통산 순위표·통산 이정표·순위 추월.
 *  - 정적 순위: gamedata.alltime(game/data/kbo_alltime_2026.csv) — KBO 공식 통산기록(정규시즌), 2026 시즌 종료 기준, 항목별 '기준선' 이상 전원.
 *    기준선 = KBO 주간 예상 달성 기록(2024~2026)의 '역대 N번째'와 대조해 빠진 선수가 없음을 확인한 가장 낮은 기준(game/tools/alltime/).
 *  - 게임 안 통산 = 실제 KBO 통산(~2026, p.real) + 게임 시즌 1군 정규시즌 기록(p.seasons) + 진행 중 시즌(S.stats). 득점은 경기 엔진이 선수별로 세지 않아 제외.
 *  - '역대 N번째'는 기준선 이상(명단이 완전한 구간)일 때만 붙인다. 기준선 아래 이정표는 번째 없이 알린다(데이터로 확인할 수 없는 숫자를 만들지 않는다). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, KO0, news } = LG.OFFC;
  const CATS = {
    H: { k: 'B', lab: '안타', ri: 4, ms: [1000, 1500, 2000, 2500, 3000] }, HR: { k: 'B', lab: '홈런', ri: 7, ms: [100, 200, 300, 400, 500, 600] },
    RBI: { k: 'B', lab: '타점', ri: 8, ms: [1000, 1500, 2000] }, SB: { k: 'B', lab: '도루', ri: 9, ms: [300, 400, 500, 600] },
    W: { k: 'P', lab: '승', ri: 1, ms: [100, 150, 200, 250] }, SV: { k: 'P', lab: '세이브', ri: 3, ms: [100, 200, 300, 400, 500] },
    HLD: { k: 'P', lab: '홀드', ri: 4, ms: [100, 150, 200, 250] }, SO: { k: 'P', lab: '탈삼진', ri: 9, ms: [1000, 1500, 2000, 2500] } };
  const TOPN = 10;   // 순위 추월 소식은 역대 10위 안에서만
  let STATIC = null;
  const staticBoard = function () {
    if (STATIC) return STATIC;
    try { if (typeof KBO_BASE !== 'undefined' && KBO_BASE.alltime) STATIC = KBO_BASE.alltime; } catch (e) { /* 브라우저 전역 없음 */ }
    if (!STATIC && typeof require === 'function') try { STATIC = require('./gamedata.json').alltime || null; } catch (e) { /* 데이터 없음 */ }
    return STATIC;
  };
  { const oc = LG.OFFC.League.create; LG.OFFC.League.create = function (base) { if (base && base.alltime) STATIC = base.alltime; return oc.apply(this, arguments); }; }
  proto.atCats = function () { return Object.keys(CATS).map(c => ({ c, lab: CATS[c].lab, k: CATS[c].k })); };
  proto.atReady = function () { return !!staticBoard(); };
  /* 실제 KBO 통산(~2026) */
  const realTot = (p, c) => { const r = p.real, C = CATS[c]; if (!r || r.k !== C.k || p.type !== C.k) return 0; if (r.t) return r.t[C.ri] || 0; return r.y.reduce((a, y) => a + (y[2 + C.ri] || 0), 0); };
  /* 게임 1군 정규시즌 카운터(타자 CB·투수 CP 순서 — world.js) */
  const fromCounters = (k, c, x) => {
    if (k === 'B') return c === 'H' ? (x['1B'] || 0) + (x['2B'] || 0) + (x['3B'] || 0) + (x.HR || 0) : (x[c] || 0);
    return c === 'SO' ? (x.K || 0) : (x[c] || 0);
  };
  proto._atRowVal = function (row, c) {
    const cols = this.careerCols()[row.k], x = {}; if (!row.c) return 0; cols.forEach((k, i) => { x[k] = row.c[i]; }); return fromCounters(row.k, c, x);
  };
  /* 통산 = 실제 + 지난 게임 시즌 + 진행 중 시즌(S.stats). 이번 시즌 저장 행이 있고 S.stats가 비었으면 저장 행을 쓴다 */
  proto.careerTotal = function (p, c) {
    const S = this.S, C = CATS[c]; if (!p || !C || p.type !== C.k) return 0;
    /* 오프시즌에는 S.stats가 지난 시즌 기록으로 남아 있고(연도 넘김 뒤에도) 시즌 행이 이미 저장돼 있으므로 저장 행만 센다 */
    const off = S.phase === 'offseason', cur = off ? null : (C.k === 'B' ? S.stats.bat[p.id] : S.stats.pit[p.id]);
    const ss = p.seasons || [], bk = S.year + (off ? 'o' : 'r') + ss.length + (ss.length ? ss[ss.length - 1].y : ''), B = this._atB = this._atB || {}; let e = B[p.id];   /* 실제+지난 시즌 합은 시즌 행이 바뀔 때만 다시 센다 */
    if (!e || e.k !== bk || e.p !== p) e = B[p.id] = { k: bk, p, v: {} };
    let v = e.v[c];
    if (v === undefined) { v = realTot(p, c); for (const row of ss) { if (row.farmOnly || row.k !== C.k || !row.c) continue; if (row.y > S.year || (row.y === S.year && !off)) continue; v += this._atRowVal(row, c); } e.v[c] = v; }
    if (cur) v += fromCounters(C.k, c, cur);
    return v;
  };
  /* 게임 안 선수 색인(KBO 선수 ID → 선수) */
  proto._atIdx = function () { const S = this.S; if (this._atI && this._atIn === Object.keys(S.players).length) return this._atI; const m = {}; for (const id in S.players) { const p = S.players[id]; if (p.kid) m[p.kid] = p; } this._atI = m; this._atIn = Object.keys(S.players).length; return m; };
  const live = (L, p) => p && !p.retired && L.S.players[p.id] === p;
  /* 역대 순위표: 정적 명단(게임에 있는 선수는 현재 통산으로) + 기준선을 넘은 게임 안 선수 + 게임 안에서 은퇴한 선수(S.atk 고정값) */
  proto.alltimeBoard = function (c) {
    const S = this.S, st = staticBoard(); if (!st || !st[c]) return null; const cut = st[c].cut, idx = this._atIdx(), seen = new Set(), out = [];
    const atk = S.atk || {}, atkK = {}; for (const id in atk) if (atk[id].kid) atkK[atk[id].kid] = id;
    for (const [kid, name, val, retired, team, ly] of st[c].list) {
      const p = idx[kid] || (atkK[kid] ? { id: atkK[kid] } : null);
      if (p && live(this, p)) { seen.add(p.id); out.push({ id: p.id, kid, name: p.ko, v: this.careerTotal(p, c), active: true, team: p.team, real: true }); }
      else if (p && atk[p.id] && atk[p.id].v[c] !== undefined) { seen.add(p.id); out.push({ id: p.id, kid, name: atk[p.id].n, v: atk[p.id].v[c], active: false, team: atk[p.id].t, ly: atk[p.id].y, real: true }); }
      else out.push({ id: p ? p.id : null, kid, name, v: val, active: false, retired, team: team, ly, real: true, gone: !!p });
    }
    for (const id in atk) { if (seen.has(id) || atk[id].v[c] === undefined || atk[id].v[c] < cut) continue; const p = S.players[id]; if (p && live(this, p)) continue; seen.add(id); out.push({ id, name: atk[id].n, v: atk[id].v[c], active: false, team: atk[id].t, ly: atk[id].y, real: !!atk[id].kid }); }
    for (const id of this._atHot(c)) { if (seen.has(id)) continue; const p = S.players[id], v = this.careerTotal(p, c); if (v >= cut) { seen.add(id); out.push({ id, kid: p.kid || null, name: p.ko, v, active: true, team: p.team, real: !!p.kid }); } }
    out.sort((a, b) => b.v - a.v || (a.active - b.active)); let r = 0; out.forEach((x, i) => { if (i === 0 || x.v < out[i - 1].v) r = i + 1; x.rank = r; });
    return { c, lab: CATS[c].lab, cut, list: out };
  };
  /* 기준선 근처 이상인 게임 안 현역(정적 명단 밖 선수 포함) — 매일 계산 대상 줄이기 */
  proto._atHot = function (c) {   /* 하루에 한 번 모든 항목을 한꺼번에 고른다(선수 전체 순회 1회) */
    const S = this.S, mk = S.year + '|' + S.day + '|' + S.phase + '|' + Object.keys(S.players).length;
    if (!this._atHC || this._atHC.k !== mk) {
      const st = staticBoard(), lim = {}, res = {}; for (const k of Object.keys(CATS)) { lim[k] = Math.min(st && st[k] ? st[k].cut : Infinity, CATS[k].ms[0]) * 0.9; res[k] = []; }
      const ks = { B: Object.keys(CATS).filter(k => CATS[k].k === 'B'), P: Object.keys(CATS).filter(k => CATS[k].k === 'P') };
      for (const id in S.players) { const p = S.players[id]; if (!(p.team in S.teams) || !live(this, p) || !ks[p.type]) continue; for (const k of ks[p.type]) if (this.careerTotal(p, k) >= lim[k]) res[k].push(id); }
      this._atHC = { k: mk, v: res };
    }
    return this._atHC.v[c] || [];
  };
  /* 매일(정규시즌): 통산 이정표·역대 순위 추월(10위 안)·신기록. 처음 보는 선수는 지금 상태를 기준으로 삼는다(지난 기록은 알리지 않음) */
  proto._atDay = function () {
    const S = this.S, st = staticBoard(); if (!st || S.phase !== 'regular') return;
    const seen = S.atSeen = S.atSeen || {}, mine = S.userTeam, atk = S.atk = S.atk || {};
    for (const c of Object.keys(CATS)) {
      const C = CATS[c], B = this.alltimeBoard(c); if (!B) continue; const top = B.list;
      for (const x of top) { if (!x.active) continue; const p = S.players[x.id]; atk[p.id] = atk[p.id] || { n: p.ko, kid: p.kid || null, v: {} }; atk[p.id].v[c] = x.v; atk[p.id].t = p.team; atk[p.id].y = S.year; }
      const hot = new Set(this._atHot(c).concat(top.filter(x => x.active).map(x => x.id)));
      for (const id of hot) {
        const p = S.players[id], v = this.careerTotal(p, c), key = id + '|' + c, s = seen[key];
        const msNow = C.ms.filter(m => v >= m).pop() || 0, rk = (top.find(x => x.id === id) || {}).rank || null;
        if (!s) { const mo0 = (top.find(x => x.id !== id) || { v: 0 }).v; seen[key] = { m: msNow, r: rk, v, r1: v > mo0 ? 'rec' : v === mo0 ? 'tie' : null }; continue; }
        if (v === s.v) continue;
        const team = KO0[p.team] || p.team, my = p.team === mine;
        for (const m of C.ms) if (m > s.m && v >= m) {   // 이정표(여러 개를 하루에 넘는 일은 드물지만 모두 알린다)
          const nth = m >= B.cut ? 1 + top.filter(x => x.id !== id && x.v >= m).length : null;
          const head = `${p.ko}, 통산 ${m.toLocaleString()}${C.lab}${nth ? ` — KBO 역대 ${nth}번째` : ''}`;
          this.lgNews('기록', head, `${team} ${p.ko}이(가) 통산 ${m.toLocaleString()}${C.lab} 고지를 밟았습니다(통산 ${v.toLocaleString()}). ${nth ? `KBO 리그 역사상 ${nth}번째 기록입니다.` : ''}`.trim(), { teams: [p.team], pid: p.id, imp: m >= C.ms[Math.min(2, C.ms.length - 1)] ? 3 : 2 });
          if (my) { news(this, `기록 달성: ${p.ko} 통산 ${m.toLocaleString()}${C.lab}${nth ? `(KBO 역대 ${nth}번째)` : ''}`); if (this.note) this.note(p, `통산 ${m.toLocaleString()}${C.lab}${nth ? ` — 역대 ${nth}번째` : ''}`); if (this._bondShift) this._bondShift(p, 1, '통산 기록'); }
          s.m = m;
        }
        const others = top.filter(x => x.id !== id), mo = others.length ? others[0].v : 0;
        if ((v > mo && s.r1 !== 'rec') || (v === mo && !s.r1)) {   // 통산 1위: 타이 → 신기록 순서로 한 번씩
          { const prev = others[0], tie = v === mo; s.r1 = tie ? 'tie' : 'rec';
            const head = tie ? `${p.ko}, KBO 통산 최다 ${C.lab} 타이(${v.toLocaleString()})` : `${p.ko}, KBO 통산 최다 ${C.lab} 신기록(${v.toLocaleString()})`;
            this.lgNews('기록', head, `${team} ${p.ko}이(가) ${prev ? `${prev.name}(${prev.v.toLocaleString()})${tie ? '와 같은' : '을 넘어'}` : ''} KBO 리그 통산 ${C.lab} ${tie ? '최다 타이' : '1위'}에 올랐습니다.`, { teams: [p.team], pid: p.id, imp: 3 });
            if (my) { news(this, `대기록: ${head}`); if (this.note) this.note(p, head); if (this.story) this.story('record', head, 3); } }
          s.r = 1;
        } else if (rk && rk > 1 && rk <= TOPN && (!s.r || rk < s.r)) {   // 역대 10위 안에서 순위 상승(오늘 넘어선 선수들)
          const passed = others.filter(x => x.v < v && x.v >= s.v).slice(0, 3);
          if (passed.length) {
            const head = `${p.ko}, 통산 ${C.lab} 역대 ${rk}위 — ${passed.map(x => `${x.name}(${x.v.toLocaleString()})`).join('·')} 추월`;
            this.lgNews('기록', head, `${team} ${p.ko}이(가) 통산 ${v.toLocaleString()}${C.lab}로 KBO 역대 ${rk}위에 올랐습니다.`, { teams: [p.team], pid: p.id, imp: rk <= 3 ? 3 : 2 });
            if (my) { news(this, `기록: ${head}`); if (this.note) this.note(p, `통산 ${C.lab} 역대 ${rk}위`); }
          }
          s.r = rk;
        }
        s.v = v;
      }
    }
  };
  { const o = proto._clinchDay; proto._clinchDay = function () { const r = o ? o.apply(this, arguments) : undefined; try { this._atDay(); } catch (e) { /* 기록 계산 실패는 진행에 영향 없음 */ } return r; }; }
  /* 기록 도전: 내 팀(또는 리그) 현역 중 다음 이정표·다음 순위까지 남은 수가 적은 순 */
  proto.atChase = function (o) {
    const S = this.S, out = [], onlyMine = o && o.mine;
    for (const c of Object.keys(CATS)) {
      const C = CATS[c], B = this.alltimeBoard(c); if (!B) continue;
      for (const id of this._atHot(c)) {
        const p = S.players[id]; if (onlyMine && p.team !== S.userTeam) continue; const v = this.careerTotal(p, c), next = C.ms.find(m => m > v);
        const me = B.list.find(x => x.id === id), above = me ? B.list.filter(x => x.v > v).pop() : null;
        if (next) out.push({ id, name: p.ko, team: p.team, c, lab: C.lab, v, goal: next, left: next - v, kind: 'ms', nth: next >= B.cut ? 1 + B.list.filter(x => x.id !== id && x.v >= next).length : null });
        if (me && above && me.rank <= 30) out.push({ id, name: p.ko, team: p.team, c, lab: C.lab, v, goal: above.v + 1, left: above.v + 1 - v, kind: 'rank', rank: me.rank, target: above.name, trank: above.rank });
      }
    }
    return out.sort((a, b) => a.left / Math.max(1, a.goal) - b.left / Math.max(1, b.goal));
  };
});
