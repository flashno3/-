/* 리그 뉴스(47단계): 리그 전체의 주요 사건을 분류·제목·본문이 있는 기사로 쌓는다(S.lgnews, 최근 480건).
 *  매일: 선두 변화 · 연승·연패(5·8·10) · 기록 달성(홈런 20·30·40, 안타 150·200, 타점 100, 도루 30·50, 탈삼진 150·200) · 주전급 장기 부상 · 7일마다 파워랭킹 · 28일마다 수상 레이스.
 *  사건 훅: 구단 간 트레이드 · FA 계약 · 감독 교체 · 가을야구 확정·탈락 · 포스트시즌 시리즈·우승 · 국제대회. 기사 문장은 게임 기록으로 만든 가상 기사. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, TEAMS, KO0 } = LG.OFFC;
  const ro = n => { const c = String(n).charCodeAt(String(n).length - 1), j = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 : 0; return n + (j === 0 || j === 8 ? '로' : '으로'); };   // 받침 없음·ㄹ받침 → 로
  const jo = (n, a, b) => { const c = String(n).charCodeAt(String(n).length - 1); return n + ((c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28) ? a : b); };
  proto.lgNews = function (cat, head, body, o) {
    const S = this.S, o2 = o || {}, L = S.lgnews = S.lgnews || [], last = L[0]; if (last && last.head === head && last.y === S.year) return last;
    const it = { id: (S.lgnewsSeq = (S.lgnewsSeq || 0) + 1), y: S.year, d: S.day, ph: S.phase, cat, head, body: body || '', teams: o2.teams || [], pid: o2.pid || null, imp: o2.imp || 1 };
    L.unshift(it); if (L.length > 480) L.length = 480; return it;   /* 경기 기사(하루 약 2건)가 늘어 300 → 400, 리그 연재(시즌 30~45건)가 더해져 → 480 */
  };
  proto.lgNewsList = function (f) { const S = this.S, me = S.userTeam; return (S.lgnews || []).filter(x => (!f || !f.cat || x.cat === f.cat) && (!f || !f.mine || x.teams.includes(me))); };
  const statB = (S, id) => S.stats.bat[id] || {}, hits = b => (b['1B'] || 0) + (b['2B'] || 0) + (b['3B'] || 0) + (b.HR || 0);
  const MILE = [['HR', [20, 30, 40, 50], '홈런'], ['H', [150, 200], '안타'], ['RBI', [100, 120], '타점'], ['SB', [30, 50], '도루']], PMILE = [['K', [150, 200], '탈삼진']];
  proto._lgNewsDay = function (d) {
    const S = this.S; if (S.phase !== 'regular') return; const st = this.standings(), M = S.lgMem = S.lgMem && S.lgMem.y === S.year ? S.lgMem : { y: S.year, lead: null, streak: {}, mile: {}, inj: {} };
    // 선두 변화
    const top = st[0]; if (d >= 10 && top.w + top.l > 0 && M.lead && M.lead !== top.team) this.lgNews('순위', `${KO0[top.team]}, 선두 탈환`, `${jo(KO0[top.team], '이', '가')} ${top.w}승 ${top.l}패로 ${jo(KO0[M.lead], '을', '를')} 끌어내리고 1위에 올랐습니다. 2위와 ${((top.w - top.l) - (st[1].w - st[1].l)) / 2}경기 차.`, { teams: [top.team, M.lead], imp: 2 }); M.lead = top.team;
    // 연승·연패
    for (const t of TEAMS) { const g = S.results.filter(x => x.home === t || x.away === t); let n = 0, w = null; for (let i = g.length - 1; i >= 0; i--) { const x = g[i], win = x.home === t ? x.rh > x.ra : x.ra > x.rh, draw = x.rh === x.ra; if (draw) break; if (w === null) w = win; if (win !== w) break; n++; }
      const key = (w ? 'W' : 'L') + n, prev = M.streak[t] || 0; if ([5, 8, 10, 12].includes(n) && prev !== key) { M.streak[t] = key; this.lgNews('연승·연패', w ? `${KO0[t]}, 파죽의 ${n}연승` : `${KO0[t]}, ${n}연패 수렁`, w ? `${jo(KO0[t], '이', '가')} ${n}경기 연속 승리를 거두며 순위를 끌어올리고 있습니다(현재 ${st.find(x => x.team === t).rank}위).` : `${jo(KO0[t], '이', '가')} ${n}경기 연속 패배에 빠졌습니다(현재 ${st.find(x => x.team === t).rank}위). 반등의 계기가 필요합니다.`, { teams: [t], imp: n >= 8 ? 2 : 1 }); } }
    // 기록 달성
    for (const [id, b] of Object.entries(S.stats.bat)) { const p = S.players[id]; if (!p || !(p.team in S.teams)) continue; const v = { HR: b.HR || 0, H: hits(b), RBI: b.RBI || 0, SB: b.SB || 0 };
      for (const [k, th, nm] of MILE) for (const x of th) if (v[k] >= x && !M.mile[id + k + x]) { M.mile[id + k + x] = 1; if (th.indexOf(x) === 0 && v[k] > x + 3) continue; this.lgNews('기록', `${KO0[p.team]} ${p.ko}, 시즌 ${x}${nm}`, `${jo(p.ko, '이', '가')} ${this.dateStr(Math.min(S.day, 143))} 경기에서 시즌 ${x}${nm}${jo(nm, '을', '를').slice(nm.length)} 기록했습니다.${k === 'HR' && x >= 40 ? ' 홈런왕 경쟁에 불이 붙었습니다.' : ''}`, { teams: [p.team], pid: id, imp: x >= th[th.length - 1] ? 2 : 1 }); } }
    for (const [id, s] of Object.entries(S.stats.pit)) { const p = S.players[id]; if (!p || !(p.team in S.teams)) continue; const v = { K: s.K || 0 };
      for (const [k, th, nm] of PMILE) for (const x of th) if (v[k] >= x && !M.mile[id + k + x]) { M.mile[id + k + x] = 1; this.lgNews('기록', `${KO0[p.team]} ${p.ko}, 시즌 ${x}${nm}`, `${jo(p.ko, '이', '가')} 시즌 ${x}번째 삼진을 잡았습니다.`, { teams: [p.team], pid: id, imp: 1 }); } }
    // 주전급 장기 부상(OVR 58 이상, 20일 이상)
    for (const t of TEAMS) for (const p of this.players(t)) if (p.inj && p.inj.generated && this.isInj(p) && this.injLeft(p) >= 20 && this.ovr(p) >= 58) { const k = p.id + ':' + p.inj.since; if (M.inj[k]) continue; M.inj[k] = 1; this.lgNews('부상', `${KO0[t]} ${p.ko}, ${ro(p.inj.dx)} 이탈`, `${KO0[t]}의 핵심 ${p.type === 'P' ? '투수' : '타자'} ${jo(p.ko, '이', '가')} ${ro(p.inj.dx)} 약 ${this.injLeft(p)}일 동안 나서지 못합니다(복귀 예정 ${this.injDateStr(p)}).`, { teams: [t], pid: p.id, imp: 2 }); }
    // 4주마다 수상 레이스(48단계): awardRace = 시즌 뒤 시상과 같은 계산
    if (d >= 28 && d % 28 === 0 && this.awardRace) { const R = this.awardRace(), m = R.mvp.slice(0, 3), tm = x => (KO0[x.p.team] ? KO0[x.p.team] + ' ' : '');
      if (m.length) { const a = m[0].x, chg = M.mvp && M.mvp !== a.p.id, rk = R.rookie[0]; M.mvp = a.p.id;
        this.lgNews('수상 레이스', `MVP 레이스 — ${tm(a)}${a.p.ko} ${chg ? '선두 등극' : '선두'}`, `현재 MVP 레이스 순위는 ${m.map((y, i) => `${i + 1}. ${tm(y.x)}${y.x.p.ko}(${y.x.ops !== undefined ? `OPS ${y.x.ops.toFixed(3)} ${y.x.HR}홈런` : `RA9 ${y.x.ra9.toFixed(2)} ${Math.floor(y.x.outs / 3)}이닝`})`).join(' · ')}입니다.${rk ? ` 신인왕 레이스는 ${tm(rk.x)}${jo(rk.x.p.ko, '이', '가')} 앞서 있습니다.` : ''}`, { teams: [...new Set(m.map(y => y.x.p.team).concat(rk ? [rk.x.p.team] : []).filter(t => t in S.teams))], pid: a.p.id, imp: 2 }); } }
    // 주간 파워랭킹
    if (d > 0 && d % 7 === 0) { const pr = st.map(x => { const g = S.results.filter(y => y.home === x.team || y.away === x.team).slice(-7), w = g.filter(y => (y.home === x.team ? y.rh > y.ra : y.ra > y.rh)).length; return { t: x.team, rank: x.rank, w7: w, n7: g.length }; });
      const hot = pr.slice().sort((a, b) => b.w7 - a.w7)[0], cold = pr.slice().sort((a, b) => a.w7 - b.w7)[0];
      this.lgNews('파워랭킹', hot.t === st[0].team ? `주간 파워랭킹 — ${KO0[st[0].team]} 독주` : `주간 파워랭킹 — 1위 ${KO0[st[0].team]}, 상승세 ${KO0[hot.t]}`, `${st.slice(0, 5).map(x => `${x.rank}. ${KO0[x.team]}(${x.w}-${x.l})`).join(' · ')}. 최근 7경기 최고는 ${KO0[hot.t]}(${hot.w7}승), 가장 부진한 팀은 ${KO0[cold.t]}(${cold.w7}승)입니다.`, { teams: [st[0].team, hot.t, cold.t], imp: 1 }); }
  };
  /* ---- 사건 훅: 기존 함수를 감싸 기사 추가 ---- */
  const wrap = (name, fn) => { const orig = proto[name]; if (!orig) return; proto[name] = function (...a) { const r = orig.apply(this, a); try { fn.call(this, r, a); } catch (e) { /* 기사 실패는 게임 진행에 영향 없음 */ } return r; }; };
  wrap('_aiSwap', function (rec) { if (rec) this.lgNews('트레이드', `${KO0[rec.a]}·${KO0[rec.b]} 트레이드 — ${rec.pa.ko} ↔ ${rec.pb.ko}`, `${jo(KO0[rec.a], '이', '가')} ${rec.pa.ko}(${rec.pa.pos}·${rec.pa.age}세)${jo(rec.pa.ko, '을', '를').slice(rec.pa.ko.length)} 내주고 ${KO0[rec.b]}의 ${rec.pb.ko}(${rec.pb.pos}·${rec.pb.age}세)${jo(rec.pb.ko, '을', '를').slice(rec.pb.ko.length)} 받았습니다.`, { teams: [rec.a, rec.b], imp: 2 }); });
  wrap('executeTrade', function (ev, a) { if (ev && ev.ok) { const S = this.S, X = this._pkExec, nz = id => this._tiName ? this._tiName(id) : S.players[id].ko, give = (X ? X.give : a[1]).map(nz), get = (X ? X.get : a[2]).map(nz); this.lgNews('트레이드', `${KO0[S.userTeam]}·${KO0[a[0]]} 트레이드 — ${give.join('·')} ↔ ${get.join('·')}`, `${jo(KO0[S.userTeam], '이', '가')} ${jo(give.join(', '), '을', '를')} 내주고 ${KO0[a[0]]}의 ${jo(get.join(', '), '을', '를')} 영입했습니다.`, { teams: [S.userTeam, a[0]], imp: 2 }); } });
  wrap('_aiSign', function (ok, a) { if (!ok) return; const [t, p, per, y] = a; if (!p || this.war(p) < 1.5) return; this.lgNews('FA', `FA ${p.ko}, ${KO0[t]}행 — ${y}년 총 ${(per * y).toFixed(1)}억`, `${jo(p.ko, '이', '가')} ${jo(KO0[t], '과', '와')} ${y}년 총 ${(per * y).toFixed(1)}억 원에 계약했습니다.`, { teams: [t], pid: p.id, imp: per * y >= 50 ? 3 : 2 }); });
  wrap('postRecord', function (ended) { const P = this.S.post; if (!ended || !P) return; if (P.done) { const k = this.titleStreak ? this.titleStreak(P.champion, this.S.year, true) : 1, sx = k >= 2 ? this.streakText(P.champion, this.S.year, k) : ''; this.lgNews('포스트시즌', k >= 2 ? `${KO0[P.champion]}, 한국시리즈 ${k}연패!${k >= 3 ? ' 왕조' : ''}` : `${KO0[P.champion]}, ${this.S.year} 한국시리즈 우승!`, `${jo(KO0[P.champion], '이', '가')} ${jo(KO0[P.runnerUp], '을', '를')} 꺾고 정상에 올랐습니다.${sx ? ' ' + sx + '.' : ''}`, { teams: [P.champion, P.runnerUp], imp: 3 }); }
    else { const prev = P.rounds.filter(Boolean).filter(s => s.winner && s !== P.cur).slice(-1)[0]; if (prev) this.lgNews('포스트시즌', `${KO0[prev.winner]}, ${prev.name} 통과`, `${jo(KO0[prev.winner], '이', '가')} ${prev.name}에서 ${jo(KO0[prev.winner === prev.hi ? prev.lo : prev.hi], '을', '를')} 꺾고 ${P.cur.name}에 진출했습니다.`, { teams: [prev.hi, prev.lo], imp: 2 }); } });
  wrap('_intlRun', function (h) { if (!h) return; this.lgNews('국제대회', h.out ? `한국 야구, ${h.name} 본선 진출 실패` : `${h.name}: 한국 ${h.res || h.medal || h.place + '위'}`, h.out ? h.note : `${h.games.filter(g => g.ks > g.os).length}승 ${h.games.filter(g => g.ks < g.os).length}패${h.note ? ' · ' + h.note : ''}${h.exempt && h.exempt.length ? ` · 병역 특례 ${h.exempt.length}명` : ''}`, { imp: h.medal ? 3 : 2 }); });
  wrap('_clinchDay', function () { const S = this.S, C = S.clinch || {}; for (const t of TEAMS) { const k = this.postClinch ? this.postClinch(t) : null; const M = S.lgCl = S.lgCl && S.lgCl.y === S.year ? S.lgCl : { y: S.year, cl: {} }; if (!k || M.cl[t] === k) continue; M.cl[t] = k; if (k === 'in') this.lgNews('순위', `${KO0[t]}, 가을야구 확정`, `${jo(KO0[t], '이', '가')} 포스트시즌 진출을 확정했습니다.`, { teams: [t], imp: 2 }); else if (k === 'out') this.lgNews('순위', `${KO0[t]}, 가을야구 탈락 확정`, `${KO0[t]}의 포스트시즌 진출이 좌절됐습니다.`, { teams: [t], imp: 1 }); } });

  /* ---- 경기 리뷰 기사(우리 팀 모든 경기 + 그날 빅매치 1~2경기): 이닝별 득점·경기별 박스(엔진, 난수 무관)·승패 투수로
   *  승부처(결승점이 난 반이닝)·역전 폭·수훈 선수·마운드를 골라 문장 틀(여러 개 중 경기마다 고정 선택)로 쓴다. 코멘트는 성격·상황에 맞춘 가상 문장('(가상)' 표시) ---- */
  const pickV = (arr, seed) => arr[Math.abs(seed) % arr.length];
  /* 조사 '로/으로': 마지막 글자 소리 기준(숫자는 읽는 소리 — 0영·3삼·6육·10십은 받침 있음, 1일·7칠은 ㄹ받침이라 '로') */
  const roS = str => { const t = String(str).replace(/[)\s]+$/, ''), c = t.slice(-1); if (/[0-9]/.test(c)) { const tail = t.match(/[0-9]+$/)[0], last = tail.slice(-1), zeros = tail.length > 1 && last === '0'; return str + (zeros ? '으로' : '0367'.includes(last) && last !== '7' ? '으로' : '로'); } const k = c.charCodeAt(0); if (k >= 0xAC00 && k <= 0xD7A3) { const j = (k - 0xAC00) % 28; return str + (j === 0 || j === 8 ? '로' : '으로'); } return str + '로'; };
  const hsh = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const inn = (i, top) => `${i + 1}회${top ? '초' : '말'}`;
  function storyOf(o) {
    const n = o.inns || [], ha = [0, 0], tl = []; let maxDefH = 0, maxDefA = 0;   // tl: 반이닝별 [이닝, 초?, 원정 누적, 홈 누적, 득점]
    n.forEach((x, i) => { ha[0] += x[0] || 0; tl.push([i, true, ha[0], ha[1], x[0] || 0]); maxDefH = Math.max(maxDefH, ha[0] - ha[1]); if (x[1] !== null && x[1] !== undefined) { ha[1] += x[1]; tl.push([i, false, ha[0], ha[1], x[1]]); maxDefA = Math.max(maxDefA, ha[1] - ha[0]); } });
    const homeWin = o.rh > o.ra, tie = o.rh === o.ra, win = tie ? null : homeWin ? o.home : o.away, lose = tie ? null : homeWin ? o.away : o.home;
    let go = null; if (!tie) for (let k = tl.length - 1; k >= 0; k--) { const [i, top, a, h] = tl[k], lead = homeWin ? h - a : a - h, prev = k ? (homeWin ? tl[k - 1][3] - tl[k - 1][2] : tl[k - 1][2] - tl[k - 1][3]) : 0; if (lead > 0 && prev <= 0) { go = { i, top, runs: tl[k][4] }; break; } }
    const last = tl[tl.length - 1], walk = !tie && homeWin && last && !last[1] && last[0] >= 8 && last[4] > 0 && go && go.i === last[0] && !go.top;
    const comeback = tie ? 0 : homeWin ? maxDefH : maxDefA, extra = n.length > 9, margin = Math.abs(o.rh - o.ra), tot = o.rh + o.ra;
    const kind = tie ? 'tie' : walk ? 'walk' : comeback >= 3 ? 'comeback' : (homeWin ? o.ra : o.rh) === 0 ? 'shutout' : margin >= 8 ? 'blowout' : extra ? 'extra' : tot >= 17 ? 'slug' : tot <= 3 ? 'duel' : margin === 1 ? 'close' : 'normal';
    return { win, lose, homeWin, tie, go, walk, comeback, extra, margin, tot, kind, innN: n.length };
  }
  function heroOf(L, o, team) {
    const S = L.S; let best = null;
    for (const [id, b] of Object.entries((o.box && o.box.bat) || {})) { const p = S.players[id]; if (!p || p.team !== team) continue; const h = (b['1B'] || 0) + (b['2B'] || 0) + (b['3B'] || 0) + (b.HR || 0), sc = 4 * (b.HR || 0) + 1.6 * h + 0.6 * ((b['2B'] || 0) + (b['3B'] || 0)) + 1.3 * (b.RBI || 0) + 0.4 * ((b.BB || 0) + (b.HBP || 0)) + 0.3 * (b.SB || 0);
      if (!best || sc > best.sc) best = { p, b, h, sc, ab: (b.PA || 0) - (b.BB || 0) - (b.HBP || 0) - (b.SF || 0) }; }
    return best && best.sc >= 3 ? best : null;
  }
  const batLine = x => `${x.ab}타수 ${x.h}안타${x.b.HR ? `(${x.b.HR > 1 ? x.b.HR + '홈런' : '홈런'})` : ''}${x.b.RBI ? ` ${x.b.RBI}타점` : ''}`;
  const ipS = o => `${Math.floor(o / 3)}${o % 3 ? ' ' + (o % 3) + '/3' : ''}이닝`;
  const QUOTE = {
    /* 타자 코멘트는 기록과 맞는 상황 문구만: hr(홈런 친 날) · walk(끝내기) · multi(3안타 이상) · gen(그 밖) — 홈런이 없으면 홈런 문구를 쓰지 않는다 */
    bat: {
      hr: { clutch: ['찬스에서 피하고 싶지 않았습니다. 노린 공이 왔어요.'], leader: ['홈런보다 팀이 이긴 게 더 기쁩니다.'], model: ['준비한 코스로 공이 들어왔습니다.'], free: ['솔직히 맞는 순간 넘어간 줄 알았어요. 팬분들 함성이 최고였습니다!'], shy: ['넘어갈 줄 몰랐어요. 운이 좋았습니다.'] },
      walk: { clutch: ['마지막 타석은 꼭 끝내고 싶었습니다.'], leader: ['동료들이 만들어 준 기회라 꼭 살리고 싶었어요.'], model: ['끝까지 집중하자는 생각만 했습니다.'], free: ['더그아웃 쪽으로 뛰어가는데 아직도 얼떨떨해요!'], shy: ['떨렸는데 결과가 좋아서 다행입니다.'] },
      multi: { clutch: ['오늘은 타석에서 공이 잘 보였습니다.'], leader: ['앞뒤 타자들이 잘해 줘서 저도 편하게 쳤습니다.'], model: ['코치님들과 연습한 부분이 잘 나왔습니다.'], free: ['오늘은 그냥 마음 편하게 휘둘렀습니다.'], shy: ['운이 좋았던 것 같습니다. 팀에 도움이 돼서 다행이에요.'] },
      gen: { clutch: ['중요한 순간에 도움이 돼서 기분 좋습니다.'], leader: ['다 같이 만든 승리라 더 기쁩니다.'], model: ['준비한 대로 했을 뿐입니다. 내일도 똑같이 준비하겠습니다.'], free: ['재밌는 경기였어요. 내일도 이겨야죠!'], shy: ['긴장했는데 결과가 좋아서 다행입니다.'] }
    },
    pit: { clutch: ['위기에서 더 집중이 잘 됐습니다. 포수 리드를 믿고 던졌어요.'], leader: ['야수들이 뒤에서 잘 막아 줬습니다. 고맙다고 전하고 싶어요.'], model: ['제구에 신경 쓴 게 잘 통했습니다.'], free: ['오늘은 공이 손에서 아주 잘 빠져나갔어요.'], shy: ['한 타자 한 타자 집중하려고 했습니다.'] },
    winBench: ['선수들이 끝까지 집중해 준 경기였다.', '흐름을 내주지 않은 게 승인이다.', '오늘 같은 경기를 이겨야 위로 올라간다.'],
    loseBench: ['아쉬운 경기지만 다음 경기를 준비하겠다.', '찬스에서 한 방이 부족했다.', '내일은 다른 경기를 보여 주겠다.']
  };
  proto._gameArticle = function (o) {
    const S = this.S, st = storyOf(o), seed = hsh(`${S.year}:${S.day}:${o.home}:${o.away}`), A = KO0[o.away], H = KO0[o.home];
    if (st.tie) return { head: `${A}·${H}, ${st.innN}회 혈투 끝 ${o.ra}-${o.rh} 무승부`, body: `${jo(A, '과', '와')} ${H}의 경기는 ${st.innN}회까지 승부를 가리지 못하고 ${o.ra}-${o.rh} 무승부로 끝났다.`, quotes: [], st, imp: 1 };
    const W = KO0[st.win], Lo = KO0[st.lose], ws = st.homeWin ? o.rh : o.ra, ls = st.homeWin ? o.ra : o.rh, hero = heroOf(this, o, st.win), dec = o.dec || {};
    const wp = dec.W && S.players[dec.W], sv = dec.SV && S.players[dec.SV], lp = dec.L && S.players[dec.L], wpb = wp && o.box && o.box.pit && o.box.pit[wp.id];
    const hn = hero ? hero.p.ko : null, score = `${ws}-${ls}`, wb = st.walk && o.walkBy ? S.players[o.walkBy] : null;   /* 끝내기 주인공은 경기 기록으로 확인될 때만(직접 지휘 경기). 박스만 있는 경기는 이름을 붙이지 않는다 */
    const heads = {
      walk: [`${W}, ${st.innN}회말 끝내기! ${Lo} 꺾고 환호`, `${wb ? wb.ko + ', ' : ''}끝내기로 ${W} 웃었다`, `${W} 극적인 끝내기 ${score} 승리`],
      comeback: [`${W}, ${st.comeback}점 차 뒤집었다 — ${score} 역전승`, `포기를 모르는 ${W}, ${Lo}에 ${score} 역전승`, `${hn ? hn + ' 앞세운 ' : ''}${W}, ${st.comeback}점 열세 딛고 역전`],
      shutout: [`${W} 마운드, ${Lo} 타선 꽁꽁 — ${score} 완봉승`, `${wp ? wp.ko + ' 호투' : W + ' 마운드 철벽'}, ${Lo}에 ${score} 영봉승`],
      blowout: [`${W} 타선 폭발, ${Lo}에 ${score} 대승`, `${hn ? hn + ' 맹타' : W + ' 화력쇼'} — ${score} 완승`],
      extra: [`${st.innN}회 연장 혈투, ${jo(W, '이', '가')} 웃었다`, `${W}, ${st.innN}회 연장 끝 ${score} 승리`],
      slug: [`난타전 끝 ${W} ${score} 승리`, `홈런·안타 쏟아진 밤, ${jo(W, '이', '가')} 마지막에 웃었다`],
      duel: [`투수전 승자는 ${W} — ${score}`, `${wp ? wp.ko + ' 호투' : W + ' 마운드'}로 버틴 ${W}, ${score} 승리`],
      close: [`${W}, 한 점 차 승부 잡았다 — ${score}`, `${W} ${score} 진땀승, ${Lo} 추격 뿌리쳐`],
      normal: [`${W}, ${Lo} 꺾고 ${score} 승리`, `${hn ? hn + ' 활약, ' : ''}${W} ${score} 승`, `${W}, ${Lo}전 ${score} 승리`]
    };
    let head = pickV(heads[st.kind], seed).replace(/  +/g, ' ');
    const sent = [];
    sent.push(st.walk ? `${jo(W, '이', '가')} ${st.innN}회말 ${wb ? wb.ko + '의 ' : ''}끝내기로 ${jo(Lo, '을', '를')} ${roS(score)} 물리쳤다.` : st.comeback >= 3 ? `${jo(W, '이', '가')} 한때 ${st.comeback}점 차까지 끌려가다 경기를 뒤집어 ${jo(Lo, '을', '를')} ${roS(score)} 꺾었다.` : `${jo(W, '이', '가')} ${jo(Lo, '을', '를')} ${roS(score)} ${pickV(['이겼다', '제압했다', '눌렀다'], seed >> 11)}.`);
    if (st.go && !st.walk) sent.push(st.go.i <= 1 ? `${jo(W, '은', '는')} ${inn(st.go.i, st.go.top)}부터 ${st.go.runs}점을 뽑아 기선을 제압했고 한 번도 리드를 내주지 않았다.` : st.go.i >= 7 ? `균형은 ${inn(st.go.i, st.go.top)}에 무너졌다. ${jo(W, '은', '는')} 이 이닝에만 ${st.go.runs}점을 몰아치며 승부를 갈랐다.` : `승부처는 ${jo(inn(st.go.i, st.go.top), '이었다', '였다')}. ${jo(W, '은', '는')} 이 이닝에 ${st.go.runs}점을 내며 앞서 나갔고 끝까지 리드를 지켰다.`);
    if (hero) sent.push(`${pickV(['타선에서는', '공격에서는', '타석에서는'], seed >> 3)} ${jo(hero.p.ko, '이', '가')} ${roS(batLine(hero))} ${hero.h >= 3 || (hero.b.HR || 0) >= 2 ? pickV(['맹활약했다.', '팀 공격을 이끌었다.', '상대 마운드를 두들겼다.'], seed >> 5) : hero.b.HR ? pickV(['결정적인 한 방을 날렸다.', '귀중한 홈런을 보탰다.'], seed >> 5) : pickV(['제 몫을 했다.', '해결사 역할을 했다.'], seed >> 5)}`);
    if (wp) sent.push(`마운드에서는 ${jo(wp.ko, '이', '가')} ${wpb ? ipS(wpb.outs || 0) + ' ' + (wpb.R || 0) + '실점' + ((wpb.K || 0) ? ' ' + wpb.K + '탈삼진' : '') + '으로 ' : ''}승리를 챙겼다${sv ? `. ${jo(sv.ko, '은', '는')} 세이브를 올렸다` : ''}.`);
    if (lp) sent.push(`${Lo} ${jo(lp.ko, '은', '는')} 패전의 멍에를 썼다.`);
    const sa = this._stakeAfter ? this._stakeAfter(o, st) : null;   /* 판돈(stakes.js): 맞대결 승차·상대 전적 확정·연승/연패 끝 */
    if (sa) { sent.splice(1, 0, ...sa.lines); if (sa.tag) head = `[${sa.tag}] ${head}`; }
    const quotes = [];
    const qp = hero ? hero.p : wp; if (qp) { const tr = this.traitOf ? this.traitOf(qp) : 'model', sit = hero ? (wb && wb.id === hero.p.id ? 'walk' : (hero.b.HR || 0) > 0 ? 'hr' : hero.h >= 3 ? 'multi' : 'gen') : null, grp = hero ? QUOTE.bat[sit] : QUOTE.pit, pool = grp[tr] || grp.model; quotes.push({ who: qp.ko, team: qp.team, text: pickV(pool, seed >> 7) }); }
    if (st.lose !== S.userTeam) quotes.push({ who: `${Lo} 벤치`, team: st.lose, text: pickV(QUOTE.loseBench, seed >> 9) });
    else quotes.push({ who: `${W} 벤치`, team: st.win, text: pickV(QUOTE.winBench, seed >> 9) });
    const imp = sa && sa.tag ? 3 : st.walk || st.comeback >= 4 ? 3 : (st.kind === 'shutout' || st.kind === 'extra' || st.kind === 'blowout') ? 2 : 1;
    return { head, body: sent.join(' '), quotes, st, hero: hero && hero.p.id, imp };
  };
  /* 팬 반응 재료(실제 경기 기록만): 수훈 타자 줄 · 승/패/세이브 투수 줄 · 결승 이닝 · 팀 안타 · 경기 직후 순위·연승연패. 반응 문구는 이 값만 인용한다 */
  /* 투수 줄: 박스에 기록이 있으면 아웃 0개(타자만 상대하고 강판)여도 '0이닝 n실점'으로 적는다(예전에는 줄이 비어 화면에 undefined) */
  proto._fanFacts = function (o, st, table) {
    const S = this.S, box = o.box || {}, P = S.players, fx = { k: st.kind, m: st.margin, n: st.innN, cb: st.comeback || 0 };
    if (st.tie) return fx;
    const pl = id => { const b = box.pit && box.pit[id]; return b ? { id, ln: `${ipS(b.outs || 0)} ${b.R || 0}실점`, o: b.outs || 0, r: b.R || 0 } : (P[id] ? { id } : null); };
    const dec = o.dec || {}, hero = heroOf(this, o, st.win);
    if (hero) fx.hero = { id: hero.p.id, ln: batLine(hero), hr: hero.b.HR || 0, h: hero.h };
    if (dec.W) fx.wp = pl(dec.W); if (dec.L) fx.lp = pl(dec.L); if (dec.SV) fx.sv = pl(dec.SV);
    if (st.go) fx.go = { t: inn(st.go.i, st.go.top), r: st.go.runs };
    if (st.walk && o.walkBy && P[o.walkBy]) fx.wb = o.walkBy;
    if (box.bat) { const H = {}; for (const [id, b] of Object.entries(box.bat)) { const p = P[id]; if (!p || (p.team !== o.home && p.team !== o.away)) continue; H[p.team] = (H[p.team] || 0) + (b['1B'] || 0) + (b['2B'] || 0) + (b['3B'] || 0) + (b.HR || 0); } fx.hits = H; }
    if (S.phase === 'regular' && table) { fx.rec = {}; for (const t of [o.home, o.away]) { const r = table.find(x => x.team === t); if (!r) continue; const g = S.results.filter(x => x.home === t || x.away === t); let n = 0, w = null; for (let i = g.length - 1; i >= 0; i--) { const x = g[i], win = x.home === t ? x.rh > x.ra : x.ra > x.rh; if (x.rh === x.ra) break; if (w === null) w = win; if (win !== w) break; n++; } fx.rec[t] = { rk: r.rank, w: r.w, l: r.l, d: r.d, s: w === null ? 0 : (w ? n : -n), left: Math.max(0, 144 - (r.w + r.l + r.d)) }; } }
    return fx;
  };
  proto._reviewDay = function (games, d) {
    const S = this.S, u = S.userTeam, st = this.standings(), rank = Object.fromEntries(st.map(x => [x.team, x.rank]));
    const sc = o => { const s = storyOf(o); return (s.walk ? 5 : 0) + (s.comeback >= 3 ? 4 : 0) + (s.extra ? 3 : 0) + (s.kind === 'shutout' ? 2 : 0) + (s.kind === 'slug' ? 2 : 0) + ((rank[o.home] <= 3 && rank[o.away] <= 3) ? 2 : 0) + (this.isRival && this.isRival(o.home, o.away) ? 2 : 0) + (s.margin === 1 ? 1 : 0); };
    const mine = games.filter(o => o.user || o.home === u || o.away === u), oth = games.filter(o => !mine.includes(o)).map(o => ({ o, s: sc(o) })).sort((a, b) => b.s - a.s);
    const pick = mine.concat(oth.filter((x, i) => i === 0 ? x.s >= 2 : x.s >= 5).slice(0, 2).map(x => x.o));
    for (const o of pick) { const a = this._gameArticle(o); if (!a) continue; const it = this.lgNews('경기', a.head, a.body, { teams: [o.home, o.away], pid: a.hero, imp: (mine.includes(o) ? Math.max(2, a.imp) : a.imp) }); if (it) { it.q = a.quotes; it.sc = [o.away, o.ra, o.home, o.rh]; it.kind = a.st.kind; try { it.fx = this._fanFacts(o, a.st, st); } catch (e) { /* 팬 반응 재료는 없어도 기사는 남긴다 */ } } }
  };
});
