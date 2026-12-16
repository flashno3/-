/* 이야기 확장(스토리 재검토 B): 팀 상황별 이야기 풀 + 게임 속 사실에서 출발하는 새 이야기 7종.
 *  - 팀 상황(_arcSit): 우승 경쟁(1~2위 또는 1위와 3경기 이내) · 가을야구 경합(5위와 ±4경기, 4~7위) · 리빌딩(운영 방향 '육성' 또는 8위 이하) · 감독 위기(이사회 신뢰 35 미만).
 *    무작위로 시작하는 이야기는 상황별 가중치(_arcWeight)로 순서를 정한다. 상황에 맞지 않아도 0이 되지는 않는다(가중 1 미만).
 *  - 새 이야기는 모두 실제 게임 기록에서만 출발한다: 통산 기록 남은 수(atChase), 신인왕 레이스(awardRace), 선수의 시즌별 소속(seasons), 2차 드래프트 지명 기록(S.d2.picks),
 *    주장 자리(S.captain), 계약 마지막 해·FA 자격(contract.years·faEligible), 코치의 선수 시절(coach.pid)과 겹친 시즌.
 *  - 효과는 기존 값(컨디션·충성도·팀 컨디션·구단 비용·주장 임명)에만 반영하며 크기는 ⚠ 가정. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, TRAITS, KO0 } = LG.OFFC;
  const P = (L, id) => L.S.players[id];
  const mood = (L, p, v, days) => { if (p) { p.mood = { v, until: L.S.day + days }; L.invalidate(); } }, adj = (p, v) => { if (p) p.loyAdj = clamp((p.loyAdj || 0) + v, -15, 15); };
  const addLoy = (L, p, key, v, text) => { if (!p) return; p.arcLoy = (p.arcLoy || []).filter(x => !(x.k === key && x.y === L.S.year && x.t === text)); p.arcLoy.push({ k: key, v, t: text, y: L.S.year }); };
  const cost = (L, c) => { const f = L.S.fin && L.S.fin.teams[L.S.userTeam]; if (f && c > 0) f.evCost = Math.round(((f.evCost || 0) + c) * 10) / 10; };
  const tmood = (L, v, days) => { L.S.teamMood = { v, until: L.S.day + days }; L.invalidate(); };
  const voice = (L, p, m) => m[L.traitOf(p)] || m.def;
  const rr = (L, a, salt) => rngFor(L.S.seed, L.S.year, L.S.day, 9600 + salt * 7 + (parseInt(String(a.id).slice(1)) || 0)).random();
  const fin = (L, a, kind, tone, text, mem) => { for (const id of [a.pid, a.pid2]) { const p = P(L, id); if (p) { p.arcMem = Object.assign(p.arcMem || {}, { [kind]: Object.assign({ y: L.S.year }, mem || {}) }); L.note(p, `이야기 「${a.title}」: ${text}`); } } return { end: { tone, text }, msg: '' }; };
  const mine = L => L.players(L.S.userTeam);
  const gb = (a, b) => ((b.w - b.l) - (a.w - a.l)) / 2;   /* a가 b보다 몇 경기 뒤인지(+면 뒤) */

  /* ---------- 팀 상황 ---------- */
  proto._arcSit = function () {
    const S = this.S, t = S.userTeam, st = this.standings(), me = st.find(x => x.team === t), f = S.fin && S.fin.teams[t], out = [];
    if (!me) return out; const g = me.w + me.l + (me.d || 0), first = st[0], fifth = st[4];
    if (f && f.trust < 35) out.push('crisis');
    if ((S.dec && S.dec.dir === 'build') || (g >= 20 && me.rank >= 8)) out.push('rebuild');
    if (g >= 20 && (me.rank <= 2 || gb(me, first) <= 3)) out.push('title');
    else if (g >= 20 && me.rank >= 4 && me.rank <= 7 && Math.abs(gb(me, fifth)) <= 4) out.push('race');
    return out;
  };
  const W = {
    title: { ace: 1.5, battery: 1.3, milestone: 2, rookie: 1.3, homecoming: 1.5, captain: 0.8, d2: 0.6, franchise: 0.4, mentor: 0.8, prospect: 0.6, vet: 1 },
    race: { homecoming: 1.6, battery: 1.4, d2: 1.2, milestone: 1.3, rookie: 1.2, captain: 1, contract: 1.2, ace: 1.2 },
    rebuild: { prospect: 2, d2: 1.8, franchise: 2, rookie: 1.6, mentor: 1.8, vet: 1.3, ace: 0.6, contract: 0.8, milestone: 0.8 },
    crisis: { captain: 2, franchise: 1.5, vet: 1.2, battery: 1.3, mentor: 1, rookie: 0.7, milestone: 0.8 }
  };
  proto._arcWeight = function (k) { let w = 1; for (const s of this._arcSit()) w *= (W[s] && W[s][k]) || 0.85; return w; };
  proto.arcSitTerms = function () { return JSON.parse(JSON.stringify(W)); };

  /* ============ 1) 대기록 카운트다운 ============ */
  const chase = L => (L.atChase ? L.atChase({ mine: true }) : []).filter(x => x.kind === 'ms' && x.left > 0 && x.left <= Math.max(3, Math.round(x.goal * 0.02)));
  const milestone = {
    kind: 'milestone', title: '대기록 카운트다운', acts: 3, first: 'eve',
    gauges: [{ k: 'press', label: '부담감', good: 'low' }],
    can(L) { const c = chase(L).filter(x => { const p = P(L, x.id); return p && !L.isInj(p); })[0]; return c ? { pid: c.id, c: c.c } : null; },
    trig(L) { return this.can(L); },
    init(L, a, ctx) { const p = P(L, a.pid), x = chase(L).find(y => y.id === a.pid && (!ctx || y.c === ctx.c)) || chase(L).find(y => y.id === a.pid); if (x) { a.mem.c = x.c; a.mem.lab = x.lab; a.mem.goal = x.goal; a.mem.v0 = x.v; } return { press: L.traitOf(p) === 'shy' ? 60 : L.traitOf(p) === 'clutch' ? 30 : 45 }; },
    nodes: {
      eve: {
        act: 1, title: '대기록 앞에서', ttl: 6, def: 'normal', rec: (L, a) => a.g.press >= 55 ? 'shield' : 'fans',
        text(L, a) { const p = P(L, a.pid), v = L.careerTotal(p, a.mem.c); return `${p.ko}이(가) 통산 ${a.mem.lab} ${a.mem.goal} 고지까지 ${a.mem.goal - v} 남았습니다(현재 ${v}). 언론의 관심이 쏠립니다. ${voice(L, p, { clutch: '"빨리 끝내고 팀 승리에 집중하겠습니다."', shy: '"…기록 얘기는 좀 덜 나왔으면 좋겠습니다."', leader: '"동료들 덕분입니다. 팀이 이기는 날 나왔으면 합니다."', model: '"하던 대로 하겠습니다."', free: '"기념 세리머니 미리 생각해 뒀습니다."', def: '"의식하지 않으려 합니다."' })}`; },
        choices: [
          { k: 'fans', label: '구단 차원의 기념 행사 준비(0.2억)', hint: '달성 시 팀 컨디션 +1(14일) · 부담감 +10', fx(L, a) { cost(L, 0.2); a.mem.event = true; return { g: { press: 10 }, next: 'watch', wait: 6, msg: `${P(L, a.pid).ko}의 대기록 기념 행사를 준비합니다.` }; } },
          { k: 'shield', label: '취재를 막아 부담을 덜어 준다', hint: '부담감 −20 · 컨디션 +1(14일)', fx(L, a) { mood(L, P(L, a.pid), 1, 14); return { g: { press: -20 }, next: 'watch', wait: 6, msg: `${P(L, a.pid).ko}에 대한 취재를 줄였습니다.` }; } },
          { k: 'normal', label: '평소대로', hint: '변화 없음', fx(L, a) { return { next: 'watch', wait: 6, msg: '평소처럼 경기를 치릅니다.' }; } }
        ]
      },
      watch: {
        act: 2, title: '카운트다운', run(L, a) {
          const p = P(L, a.pid), v = L.careerTotal(p, a.mem.c), n = a.mem.tries = (a.mem.tries || 0) + 1;
          if (v >= a.mem.goal) { if (a.mem.event) tmood(L, 1, 14); adj(p, 2); addLoy(L, p, 'milestone', 2, '대기록을 함께 축하한 기억'); return fin(L, a, 'milestone', 'ok', `${p.ko}이(가) 통산 ${a.mem.lab} ${a.mem.goal}을(를) 달성했습니다(현재 ${v}).${a.mem.event ? ' 기념 행사로 선수단 분위기가 올랐습니다(팀 컨디션 +1, 14일).' : ''} 충성도 +2.`, { goal: a.mem.goal, lab: a.mem.lab, c: a.mem.c, done: true }); }
          if (n >= 4 || L.isInj(p)) { if (a.g.press >= 55) mood(L, p, -1, 14); return fin(L, a, 'milestone', 'mixed', `${p.ko}의 통산 ${a.mem.lab} ${a.mem.goal}은(는) 아직입니다(현재 ${v}, ${a.mem.goal - v} 남음). 기록은 다음 기회로.${a.g.press >= 55 ? ' 부담이 쌓여 컨디션 −1(14일).' : ''}`, { goal: a.mem.goal, lab: a.mem.lab, c: a.mem.c, done: false }); }
          return { g: { press: 5 }, next: 'watch', wait: 6, msg: `${p.ko}, 통산 ${a.mem.lab} ${a.mem.goal}까지 ${a.mem.goal - v} 남았습니다.` };
        }
      }
    }
  };

  /* ============ 2) 신인왕 레이스 ============ */
  const rookRank = (L, id) => { const R = L.awardRace().rookie; const i = R.findIndex(x => x.x.p.id === id); return { i, R }; };
  const rookie = {
    kind: 'rookie', title: '신인왕 레이스', acts: 3, first: 'race',
    gauges: [{ k: 'focus', label: '집중', good: 'high' }],
    can(L) { if (L.S.day < 45) return null; const R = L.awardRace().rookie.slice(0, 3), x = R.find(y => y.x.p.team === L.S.userTeam && !L.isInj(y.x.p)); return x ? { pid: x.x.p.id } : null; },
    trig(L) { return this.can(L); },
    init(L, a) { return { focus: 55 }; },
    nodes: {
      race: {
        act: 1, title: '레이스 합류', ttl: 7, def: 'quiet', rec: (L, a) => L.traitOf(P(L, a.pid)) === 'shy' ? 'quiet' : 'push',
        text(L, a) { const p = P(L, a.pid), { i, R } = rookRank(L, a.pid), top = R[0], rival = i === 0 ? R[1] : top; a.mem.r0 = i + 1;
          return `${p.ko}이(가) 신인왕 레이스 ${i + 1}위에 올라 있습니다(시즌 가치 ${R[i].v.toFixed(1)}${rival ? ` · ${i === 0 ? '2위' : '1위'} ${rival.x.p.ko}(${KO0[rival.x.p.team] || rival.x.p.team}) ${rival.v.toFixed(1)}` : ''}). 어떻게 밀어 줄까요?`; },
        choices: [
          { k: 'push', label: '꾸준한 출전 보장 약속', hint: '컨디션 +1(25일) · 집중 +10 · 충성도 +1', fx(L, a) { const p = P(L, a.pid); mood(L, p, 1, 25); adj(p, 1); return { g: { focus: 10 }, next: 'mid', wait: 25, msg: `${p.ko}에게 꾸준한 출전을 약속했습니다.` }; } },
          { k: 'quiet', label: '레이스 얘기는 꺼내지 않는다', hint: '집중 +5', fx(L, a) { return { g: { focus: 5 }, next: 'mid', wait: 25, msg: '레이스 얘기는 접어 두었습니다.' }; } },
          { k: 'pr', label: '구단 홍보로 표심 다지기(0.2억)', hint: '집중 −10 · 컨디션 +1(14일) — 시상 계산(시즌 가치)은 바뀌지 않음', fx(L, a) { cost(L, 0.2); mood(L, P(L, a.pid), 1, 14); return { g: { focus: -10 }, next: 'mid', wait: 25, msg: '구단 홍보를 시작했습니다.' }; } }
        ]
      },
      mid: {
        act: 2, title: '중간 점검', ttl: 6, def: 'keep', rec: (L, a) => rookRank(L, a.pid).i === 0 ? 'keep' : 'talk',
        text(L, a) { const p = P(L, a.pid), { i, R } = rookRank(L, a.pid); a.mem.r1 = i + 1; return i < 0 ? `${p.ko}이(가) 신인왕 레이스 순위권(최소 기록)에서 빠졌습니다.` : `${p.ko}의 신인왕 레이스 순위: ${a.mem.r0}위 → ${i + 1}위(시즌 가치 ${R[i].v.toFixed(1)}). ${i === 0 ? '선두를 지키고 있습니다.' : `선두 ${R[0].x.p.ko}와 ${(R[0].v - R[i].v).toFixed(1)} 차이.`}`; },
        choices: [
          { k: 'keep', label: '지금처럼', hint: '변화 없음', fx(L, a) { return { next: 'close', wait: 20, msg: '지금 흐름을 지킵니다.' }; } },
          { k: 'talk', label: '면담으로 마음 다잡기', hint: (L, a) => `집중 ${a.g.focus >= 55 ? '+8' : '+4'} · 컨디션 +1(14일)`, fx(L, a) { mood(L, P(L, a.pid), 1, 14); return { g: { focus: a.g.focus >= 55 ? 8 : 4 }, next: 'close', wait: 20, msg: '면담으로 마음을 다잡았습니다.' }; } }
        ]
      },
      close: {
        act: 3, title: '레이스 결산', run(L, a) {
          const p = P(L, a.pid), { i, R } = rookRank(L, a.pid);
          if (i === 0) { adj(p, 2); addLoy(L, p, 'rookie', 2, '신인왕 레이스를 함께 달린 기억'); return fin(L, a, 'rookie', 'ok', `${p.ko}이(가) 신인왕 레이스 선두로 막판에 들어섭니다(시즌 가치 ${R[0].v.toFixed(1)}). 최종 결과는 시즌 뒤 시상식에서. 충성도 +2.`, { lead: true }); }
          if (a.g.focus < 45) mood(L, p, -1, 14);
          return fin(L, a, 'rookie', 'mixed', `${p.ko}은(는) 신인왕 레이스 ${i < 0 ? '순위권 밖' : i + 1 + '위'}로 막판을 맞습니다${i > 0 ? `(선두 ${R[0].x.p.ko}와 ${(R[0].v - R[i].v).toFixed(1)} 차이)` : ''}.${a.g.focus < 45 ? ' 레이스에 신경 쓰다 컨디션 −1(14일).' : ''}`, { lead: false });
        }
      }
    }
  };

  /* ============ 3) 친정팀 맞대결 ============ */
  const nextVs = (L, opp, from, to) => { const S = L.S, t = S.userTeam; for (let d = from; d <= to && d < S.schedule.length; d++) if ((S.schedule[d] || []).some(g => (g[0] === t && g[1] === opp) || (g[1] === t && g[0] === opp))) return d; return -1; };
  const homecoming = {
    kind: 'homecoming', title: '친정팀 맞대결', acts: 2, first: 'eve',
    gauges: [{ k: 'heat', label: '각오', good: 'high' }],
    can(L) {
      const S = L.S, t = S.userTeam;
      for (const p of mine(L).filter(x => x.active && !L.isInj(x) && !x.foreign)) { const al = L._almaOf ? L._almaOf(p) : null; if (!al || al.t === t || !KO0[al.t] || al.n < 3) continue; const d = nextVs(L, al.t, S.day + 1, S.day + 4); if (d >= 0) return { pid: p.id, opp: al.t, n: al.n, gd: d }; }
      return null;
    },
    init(L, a, ctx) { Object.assign(a.mem, { opp: ctx.opp, n: ctx.n, gd: ctx.gd }); return { heat: L.traitOf(P(L, a.pid)) === 'clutch' ? 70 : 55 }; },
    nodes: {
      eve: {
        act: 1, title: '다시 만난 친정', ttl: 3, def: 'normal', rec: (L, a) => a.g.heat >= 60 ? 'start' : 'normal',
        text(L, a) { const p = P(L, a.pid), o = KO0[a.mem.opp]; return `${p.ko}이(가) ${o}에서 ${a.mem.n}시즌을 뛰었습니다. ${L.dateStr(a.mem.gd)} ${o}전을 앞두고 ${voice(L, p, { clutch: '"이번엔 꼭 보여 주겠습니다."', shy: '"…옛 동료들 얼굴 보기가 좀 그렇네요."', leader: '"옛 팀이지만 지금은 우리 팀이 먼저입니다."', model: '"평소처럼 준비하겠습니다."', free: '"친구들한테 밥은 제가 산다고 했습니다."', def: '"남다른 경기가 될 것 같습니다."' })}`; },
        choices: [
          { k: 'start', label: '그 경기에 맞춰 중심으로 기용', hint: '컨디션 +1(5일) · 각오 +15 · 경기 뒤 우리 팀이 지면 컨디션 −1(10일)', fx(L, a) { mood(L, P(L, a.pid), 1, 5); a.mem.star = true; return { g: { heat: 15 }, next: 'after', wait: Math.max(1, a.mem.gd - L.S.day + 1), msg: `${P(L, a.pid).ko}을(를) 친정팀전 중심으로 내세웁니다.` }; } },
          { k: 'normal', label: '평소대로', hint: '변화 없음', fx(L, a) { return { next: 'after', wait: Math.max(1, a.mem.gd - L.S.day + 1), msg: '평소처럼 준비합니다.' }; } },
          { k: 'ease', label: '부담을 덜도록 말을 아낀다', hint: '각오 −10 · 결과와 무관하게 충성도 +1', fx(L, a) { adj(P(L, a.pid), 1); return { g: { heat: -10 }, next: 'after', wait: Math.max(1, a.mem.gd - L.S.day + 1), msg: '조용히 경기를 맞습니다.' }; } }
        ]
      },
      after: {
        act: 2, title: '경기 뒤', run(L, a) {
          const S = L.S, t = S.userTeam, p = P(L, a.pid), o = KO0[a.mem.opp], g = (S.results || []).filter(x => x.day >= a.mem.gd && ((x.home === t && x.away === a.mem.opp) || (x.away === t && x.home === a.mem.opp)))[0];
          if (!g) { if (L.S.day - a.mem.gd > 6) return fin(L, a, 'homecoming', 'mixed', `${o}전이 미뤄져 ${p.ko}의 친정팀 맞대결은 다음 기회로 넘어갔습니다.`, { opp: a.mem.opp }); return { next: 'after', wait: 2, msg: '' }; }
          const my = g.home === t ? g.rh : g.ra, op = g.home === t ? g.ra : g.rh, win = my > op, sc = `${my}:${op}`;
          if (win) { mood(L, p, 1, 14); return fin(L, a, 'homecoming', 'ok', `${o}전 ${sc} 승리. ${p.ko}이(가) 친정팀을 상대로 웃었습니다(컨디션 +1, 14일).`, { opp: a.mem.opp, win: true }); }
          if (a.mem.star) mood(L, p, -1, 10);
          return fin(L, a, 'homecoming', 'mixed', `${o}전 ${sc} ${my === op ? '무승부' : '패배'}. ${p.ko}의 친정팀 맞대결은 아쉽게 끝났습니다${a.mem.star ? '(중심으로 내세웠던 만큼 컨디션 −1, 10일)' : ''}.`, { opp: a.mem.opp, win: false });
        }
      }
    }
  };

  /* ============ 4) 2차 드래프트 이적생의 재기 ============ */
  const d2Pick = L => { const S = L.S, D = S.d2; if (!D || !D.picks || D.y < S.year - 1) return null; return D.picks.filter(x => !x.pass && x.t === S.userTeam).map(x => ({ x, p: P(L, x.id) })).filter(o => o.p && o.p.team === S.userTeam && !L.isInj(o.p)).sort((u, v) => L.ovr(v.p) - L.ovr(u.p))[0] || null; };
  const d2 = {
    kind: 'd2', title: '2차 드래프트 이적생의 재기', acts: 2, first: 'chance',
    gauges: [{ k: 'hunger', label: '절실함', good: 'high' }],
    can(L) { const o = d2Pick(L); return o ? { pid: o.p.id, from: o.x.from, r: o.x.r } : null; },
    init(L, a, ctx) { Object.assign(a.mem, { from: ctx.from, r: ctx.r }); return { hunger: 65 }; },
    nodes: {
      chance: {
        act: 1, title: '새 팀에서의 기회', ttl: 7, def: 'watch', rec: (L, a) => P(L, a.pid).active ? 'trust' : 'up',
        text(L, a) { const p = P(L, a.pid); return `${L.S.d2.y} 2차 드래프트 ${a.mem.r}라운드에 ${KO0[a.mem.from] || a.mem.from}에서 데려온 ${p.ko}(${p.age}세, OVR ${L.ovr(p)}, 지금 ${p.active ? '1군' : '2군'}). ${voice(L, p, { clutch: '"전 팀에 보란 듯이 해 보이겠습니다."', shy: '"…불러 주셔서 감사합니다."', leader: '"여기서 자리를 잡겠습니다."', model: '"주어진 역할을 하겠습니다."', free: '"새 출발이라 마음은 편합니다."', def: '"기회를 살리고 싶습니다."' })}`; },
        choices: [
          { k: 'up', label: '1군에서 기회를 준다', req: (L, a) => P(L, a.pid).active ? '이미 1군' : null, hint: '1군 등록 시도(엔트리 여유 필요) · 컨디션 +1(20일) · 충성도 +2', fx(L, a) { const p = P(L, a.pid), err = L.moveActive(p.id, true); if (err) return { next: 'look', wait: 30, msg: `1군 등록 불가(${err}). 2군에서 지켜봅니다.` }; mood(L, p, 1, 20); adj(p, 2); a.mem.up = true; return { g: { hunger: 10 }, next: 'look', wait: 30, msg: `${p.ko}을(를) 1군에 올렸습니다.` }; } },
          { k: 'trust', label: '믿고 쓴다고 말해 준다', req: (L, a) => P(L, a.pid).active ? null : '1군 선수에게만', hint: '컨디션 +1(25일) · 충성도 +2', fx(L, a) { const p = P(L, a.pid); mood(L, p, 1, 25); adj(p, 2); return { g: { hunger: 5 }, next: 'look', wait: 30, msg: `${p.ko}에게 믿음을 보였습니다.` }; } },
          { k: 'watch', label: '지켜본다', hint: '변화 없음', fx(L, a) { return { next: 'look', wait: 30, msg: '조금 더 지켜보기로 했습니다.' }; } }
        ]
      },
      look: {
        act: 2, title: '한 달 뒤', run(L, a) {
          const p = P(L, a.pid), f = L._arcForm(p);
          if (f !== null && f >= 0.8) { adj(p, 2); addLoy(L, p, 'd2', 3, '2차 드래프트로 데려와 기회를 준 구단'); return fin(L, a, 'd2', 'ok', `${p.ko}이(가) 새 팀에서 살아났습니다(최근 폼 ▲). 충성도 +2, 재계약 때 +3.`, { revive: true }); }
          if (f !== null && f <= -0.8) { mood(L, p, -1, 14); return fin(L, a, 'd2', 'bad', `${p.ko}의 반등은 아직입니다(최근 폼 ▼, 컨디션 −1·14일).`, { revive: false }); }
          return fin(L, a, 'd2', 'mixed', `${p.ko}은(는) ${f === null ? '출전 기록이 적어 평가를 미뤘습니다' : '무난하게 적응 중입니다'}.`, { revive: null });
        }
      }
    }
  };

  /* ============ 5) 주장 선임 ============ */
  const capCands = L => { const t = L.S.userTeam, H = L.hierarchy ? L.hierarchy(t) : null, inf = {}; if (H) for (const r of H.rows) inf[r.p.id] = r.inf.v; return mine(L).filter(p => !p.foreign && !L.isInj(p) && p.age >= 27).sort((a, b) => (inf[b.id] || 0) - (inf[a.id] || 0) || (a.id < b.id ? -1 : 1)); };
  const captain = {
    kind: 'captain', title: '주장 선임', acts: 2, first: 'pick',
    gauges: [{ k: 'unity', label: '결속', good: 'high' }],
    can(L) { if (L.captain && L.captain()) return null; const c = capCands(L), a = c[0], b = c.find(x => x !== a && L.traitOf(x) === 'leader') || c[1]; return a && b ? { pid: a.id, pid2: b.id } : null; },
    trig(L) { const S = L.S; if (L.captain && L.captain()) return null; const g = (S.results || []).filter(x => x.home === S.userTeam || x.away === S.userTeam).slice(-4); return g.length === 4 && g.every(x => (x.home === S.userTeam ? x.rh < x.ra : x.ra < x.rh)) ? this.can(L) : null; },
    init(L, a) { return { unity: 45 }; },
    nodes: {
      pick: {
        act: 1, title: '빈 주장 자리', ttl: 7, def: 'vote', rec: (L, a) => L.traitOf(P(L, a.pid2)) === 'leader' ? 'b' : 'a',
        text(L, a) { const p = P(L, a.pid), q = P(L, a.pid2), t = L.S.userTeam; return `주장 자리가 비어 있습니다. 선수단에서 두 이름이 오르내립니다.\n· ${p.ko}(${p.age}세, 구단 ${L._cerTenure(p, t)}시즌, ${TRAITS[L.traitOf(p)] || '-'}) — 선수단 위계 최상위\n· ${q.ko}(${q.age}세, 구단 ${L._cerTenure(q, t)}시즌, ${TRAITS[L.traitOf(q)] || '-'})`; },
        choices: [
          { k: 'a', label: (L, a) => `${P(L, a.pid).ko} 임명`, hint: (L, a) => `주장 임명(팀 컨디션 보너스는 성격별) · ${P(L, a.pid2).ko} 충성도 −2`, fx(L, a) { const p = P(L, a.pid), q = P(L, a.pid2); L.setCaptain(p.id); adj(q, -2); a.mem.cap = p.id; return { g: { unity: L.traitOf(p) === 'leader' ? 15 : 5 }, next: 'after', wait: 20, msg: `${p.ko}을(를) 주장으로 임명했습니다.` }; } },
          { k: 'b', label: (L, a) => `${P(L, a.pid2).ko} 임명`, hint: (L, a) => `주장 임명 · ${P(L, a.pid).ko} 충성도 −3(위계 최상위를 건너뜀)`, fx(L, a) { const p = P(L, a.pid), q = P(L, a.pid2); L.setCaptain(q.id); adj(p, -3); a.mem.cap = q.id; return { g: { unity: L.traitOf(q) === 'leader' ? 12 : 0 }, next: 'after', wait: 20, msg: `${q.ko}을(를) 주장으로 임명했습니다.` }; } },
          { k: 'vote', label: '선수단 투표에 맡긴다', hint: '위계·성격이 반영된 결과 · 결속 +10 · 누가 되든 반발 없음', fx(L, a) { const p = P(L, a.pid), q = P(L, a.pid2), w = rr(L, a, 1) < (L.traitOf(q) === 'leader' ? 0.45 : 0.3) ? q : p; L.setCaptain(w.id); a.mem.cap = w.id; a.mem.vote = true; return { g: { unity: 10 }, next: 'after', wait: 20, msg: `선수단 투표로 ${w.ko}이(가) 주장이 되었습니다.` }; } }
        ]
      },
      after: {
        act: 2, title: '주장 체제 3주', run(L, a) {
          const c = P(L, a.mem.cap); if (!c || L.S.captain !== c.id) return fin(L, a, 'captain', 'mixed', '주장이 바뀌어 이야기는 여기서 마무리됩니다.', { cap: a.mem.cap });
          if (a.g.unity >= 55) { tmood(L, 1, 14); return fin(L, a, 'captain', 'ok', `${c.ko} 주장 체제가 자리를 잡았습니다(결속 ${Math.round(a.g.unity)}, 팀 컨디션 +1·14일).`, { cap: c.id }); }
          return fin(L, a, 'captain', 'mixed', `${c.ko} 주장 체제는 아직 시험대입니다(결속 ${Math.round(a.g.unity)}).`, { cap: c.id });
        }
      }
    }
  };

  /* ============ 6) 프랜차이즈 스타의 고민 ============ */
  const franchise = {
    kind: 'franchise', title: '프랜차이즈 스타의 고민', acts: 2, first: 'doubt',
    gauges: [{ k: 'heart', label: '잔류 마음', good: 'high' }],
    can(L) { const S = L.S, t = S.userTeam, me = L.standings().find(x => x.team === t); if (S.day < 40 || !me || me.rank < 6) return null;
      const p = mine(L).filter(x => !x.foreign && x.age >= 28 && x.contract && x.contract.years <= 1 && L._cerTenure(x, t) >= 7 && (L.faEligible(x) || (x.fa && x.fa.svc + 1 >= L.faReq(x)))).sort((a, b) => L.ovr(b) - L.ovr(a))[0]; return p ? { pid: p.id } : null; },
    init(L, a) { const p = P(L, a.pid), l = L.loyalty(p); return { heart: clamp(Math.round(l ? l.v : 45), 20, 80) }; },
    nodes: {
      doubt: {
        act: 1, title: '흔들리는 마음', ttl: 8, def: 'wait', rec: (L, a) => a.g.heart >= 50 ? 'promise' : 'honest',
        text(L, a) { const p = P(L, a.pid), t = L.S.userTeam, me = L.standings().find(x => x.team === t); return `${p.ko}(구단 ${L._cerTenure(p, t)}시즌)은 올 시즌 뒤 FA가 됩니다. 팀이 ${me.rank}위에 머물자 "우승할 수 있는 팀에서 뛰고 싶다"는 마음이 커졌다는 이야기가 들립니다(잔류 마음 ${Math.round(a.g.heart)}).`; },
        choices: [
          { k: 'promise', label: '전력 보강을 약속한다', hint: '잔류 마음 +15 · 이 약속은 시즌 뒤 협상 충성도에 +3(⚠)', fx(L, a) { addLoy(L, P(L, a.pid), 'franchise', 3, '전력 보강을 약속받은 기억'); a.mem.promise = true; return { g: { heart: 15 }, next: 'end', wait: 20, msg: '보강을 약속했습니다.' }; } },
          { k: 'honest', label: '리빌딩 계획을 솔직히 설명', hint: (L, a) => `잔류 마음 ${L.traitOf(P(L, a.pid)) === 'leader' || L.traitOf(P(L, a.pid)) === 'model' ? '+10(리더형·모범생)' : '+3'} · 충성도 +1`, fx(L, a) { const p = P(L, a.pid); adj(p, 1); return { g: { heart: ['leader', 'model'].includes(L.traitOf(p)) ? 10 : 3 }, next: 'end', wait: 20, msg: '계획을 솔직하게 털어놓았습니다.' }; } },
          { k: 'wait', label: '시즌 뒤에 이야기한다', hint: '잔류 마음 −5', fx(L, a) { return { g: { heart: -5 }, next: 'end', wait: 20, msg: '이야기를 시즌 뒤로 미뤘습니다.' }; } }
        ]
      },
      end: {
        act: 2, title: '시즌 막바지의 마음', run(L, a) {
          const p = P(L, a.pid), h = a.g.heart;
          if (h >= 60) { addLoy(L, p, 'franchise', 2, '흔들릴 때 붙잡아 준 기억'); return fin(L, a, 'franchise', 'ok', `${p.ko}의 마음이 다시 팀 쪽으로 기울었습니다(잔류 마음 ${Math.round(h)}, 협상 충성도 +2).`, { heart: h, promise: !!a.mem.promise }); }
          if (h < 40) { addLoy(L, p, 'franchise', -3, '구단의 미래를 믿지 못하게 된 기억'); return fin(L, a, 'franchise', 'bad', `${p.ko}의 마음이 멀어졌습니다(잔류 마음 ${Math.round(h)}, 협상 충성도 −3).`, { heart: h, promise: !!a.mem.promise }); }
          return fin(L, a, 'franchise', 'mixed', `${p.ko}의 거취는 FA 시장에서 정해집니다(잔류 마음 ${Math.round(h)}).`, { heart: h, promise: !!a.mem.promise });
        }
      }
    }
  };

  /* ============ 7) 옛 동료가 코치로 ============ */
  const mentorPair = L => { const S = L.S, t = S.userTeam; if (!S.coach || !S.coach.teams || !S.coach.teams[t]) return null;
    for (const c of L.coachesOf(t)) { if (!c || !c.pid) continue; const cp = P(L, c.pid); if (!cp) continue; const ys = new Set((cp.seasons || []).map(x => x.y + ':' + x.t));
      const q = mine(L).filter(p => !L.isInj(p) && p.id !== cp.id && (p.seasons || []).some(x => ys.has(x.y + ':' + x.t))).map(p => ({ p, n: (p.seasons || []).filter(x => ys.has(x.y + ':' + x.t)).length })).sort((u, v) => v.n - u.n)[0];
      if (q) return { c, cp, p: q.p, n: q.n }; }
    return null; };
  const mentor = {
    kind: 'mentor', title: '옛 동료가 코치로', acts: 2, first: 'meet',
    gauges: [{ k: 'bond', label: '사제 유대', good: 'high' }],
    can(L) { const m = mentorPair(L); return m ? { pid: m.p.id, coach: m.c.id, cname: m.c.name, n: m.n } : null; },
    init(L, a, ctx) { Object.assign(a.mem, { coach: ctx.coach, cname: ctx.cname, n: ctx.n }); return { bond: clamp(40 + ctx.n * 6, 40, 80) }; },
    nodes: {
      meet: {
        act: 1, title: '선배 코치', ttl: 7, def: 'normal', rec: 'focus',
        text(L, a) { const p = P(L, a.pid); return `${a.mem.cname} 코치(선수 시절 ${p.ko}과 ${a.mem.n}시즌을 함께 뜀)가 ${p.ko}을(를) 따로 봐 주고 싶어 합니다. ${voice(L, p, { clutch: '"형한테 배우면 확실히 달라질 겁니다."', shy: '"…편하게 물어볼 수 있을 것 같습니다."', leader: '"선배님 방식이면 믿을 수 있습니다."', model: '"꼼꼼히 배우겠습니다."', free: '"잔소리만 안 하시면 좋습니다."', def: '"잘 부탁드린다고 했습니다."' })}`; },
        choices: [
          { k: 'focus', label: '전담 지도를 맡긴다(0.2억)', hint: '컨디션 +2(30일) · 사제 유대 +10', fx(L, a) { cost(L, 0.2); mood(L, P(L, a.pid), 2, 30); return { g: { bond: 10 }, next: 'end', wait: 30, msg: `${a.mem.cname} 코치에게 ${P(L, a.pid).ko} 전담 지도를 맡겼습니다.` }; } },
          { k: 'normal', label: '평소 훈련 체계대로', hint: '변화 없음', fx(L, a) { return { next: 'end', wait: 30, msg: '평소 체계대로 갑니다.' }; } }
        ]
      },
      end: {
        act: 2, title: '한 달의 지도', run(L, a) {
          const p = P(L, a.pid), f = L._arcForm(p);
          if (f !== null && f >= 0.5 && a.g.bond >= 55) { adj(p, 2); return fin(L, a, 'mentor', 'ok', `${a.mem.cname} 코치의 지도 아래 ${p.ko}의 최근 폼이 좋습니다(▲). 충성도 +2.`, { coach: a.mem.coach }); }
          return fin(L, a, 'mentor', 'mixed', `${p.ko}과 ${a.mem.cname} 코치의 한 달이 지났습니다(최근 폼 ${f === null ? '기록 부족' : f >= 0.5 ? '▲' : f <= -0.5 ? '▼' : '보합'}).`, { coach: a.mem.coach });
        }
      }
    }
  };

  const G = proto._arcGraph;
  for (const d of [milestone, rookie, homecoming, d2, captain, franchise, mentor]) proto._arcRegister(d.kind, G(d));
});
