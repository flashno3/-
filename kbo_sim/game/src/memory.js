/* 장기 기억(스토리 재검토 D): 지난 시즌의 선택이 몇 시즌 뒤의 장면을 바꾼다. 모든 문장은 기록(arcMem·arcLoy·evMem)에 있는 사실만 쓴다.
 *  - 후일담 확장: 「그때의 일」(echo)이 새 이야기 6종(대기록·신인왕·2차 드래프트·주장·프랜차이즈·옛 동료 코치)의 결말을 다음 시즌에 이어 받는다. 결말·선택에 따라 장면과 선택지가 다르다.
 *  - 작별 인사: 오프시즌에 팀을 떠난 선수(FA·트레이드·방출·2차 드래프트, 은퇴 제외)가 기억에 남은 일을 한 줄 남긴다(가장 큰 기억 1건 + 외면 횟수 같은 기록).
 *  - 재회: 떠난 선수가 다른 팀 유니폼을 입고 처음 우리와 맞붙는 날(시즌마다 1회) 소식으로 알린다.
 *  - 은퇴 소감: 은퇴식 카드에 우리 팀에서 겪은 이야기(제목·연도)와 기억을 붙인다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, rngFor, clamp, news, KO0, TRAITS } = LG.OFFC;
  const P = (L, id) => L.S.players[id];
  const mood = (L, p, v, days) => { if (p) { p.mood = { v, until: L.S.day + days }; L.invalidate(); } };
  const addLoy = (L, p, key, v, text) => { if (!p) return; p.arcLoy = (p.arcLoy || []).filter(x => !(x.k === key && x.y === L.S.year && x.t === text)); p.arcLoy.push({ k: key, v, t: text, y: L.S.year }); };
  const voice = (L, p, m) => m[L.traitOf(p)] || m.def;
  const NEW = ['milestone', 'rookie', 'd2', 'captain', 'franchise', 'mentor'];
  const TITLE = { ace: '에이스의 팔꿈치', battery: '배터리의 갈등', rising: '떠오르는 유망주', vet: '베테랑의 마지막 시즌', contract: '계약의 계절', prospect: '유망주의 성장통', foreign: '외국인 선수', milestone: '대기록 카운트다운', rookie: '신인왕 레이스', homecoming: '친정팀 맞대결', d2: '2차 드래프트 이적생의 재기', captain: '주장 선임', franchise: '프랜차이즈 스타의 고민', mentor: '옛 동료가 코치로' };
  proto.memTerms = function () { return { keys: NEW.slice(), titles: Object.assign({}, TITLE) }; };

  /* ---------- 1) 후일담 확장 ---------- */
  const D = proto._arcDefs(), E = D.echo, oCan = E.can, oStart = E.start;
  const pickNew = (L, p) => { const S = L.S, m = p.arcMem || {}; for (const key of NEW) { const e = m[key]; if (!e || e.echoed || e.y >= S.year) continue;
      if (key === 'milestone' && (e.done || !e.c || L.careerTotal(p, e.c) >= e.goal)) { e.echoed = true; continue; } if (key === 'captain' && S.captain !== p.id) { e.echoed = true; continue; }
      if (key === 'mentor' && !(L.S.coach && L.coachesOf(S.userTeam).some(c => c && c.id === e.coach))) { e.echoed = true; continue; }
      return key; } return null; };
  E.can = function (L) { const c = oCan.call(this, L); if (c) return c; const A = L.arcs();
    for (const p of L.players(L.S.userTeam)) { if (A.list.some(x => x.kind === 'echo' && x.status === 'active' && x.pid === p.id)) continue; const key = pickNew(L, p); if (key) return { pid: p.id, key }; } return null; };
  E.start = function (L, a, ctx) { if (!NEW.includes(ctx.key)) return oStart.call(this, L, a, ctx); a.mem.key = ctx.key; L._arcGo(a, 'echo2', 0); a.wait = L.S.day; };
  const scene = (L, p, key, m) => {
    const yr = L.S.year - m.y, ago = yr === 1 ? '작년' : `${yr}년 전`;
    if (key === 'milestone') return { v: 'again', title: '다시 대기록 앞에서', text: `${ago} 통산 ${m.lab} ${m.goal}을(를) 눈앞에서 놓친 ${p.ko}이(가) 새 시즌을 맞았습니다(현재 ${L.careerTotal(p, m.c)}, ${m.goal - L.careerTotal(p, m.c)} 남음). ${voice(L, p, { clutch: '"올해는 꼭 채우겠습니다."', shy: '"…그때 생각이 자꾸 납니다."', def: '"올해는 마음 편히 하겠습니다."' })}`, choices: [{ k: 'calm', label: '기록 얘기는 꺼내지 않는다', hint: '컨디션 +1(30일)' }, { k: 'goal', label: '올해 목표로 함께 못 박는다', hint: '컨디션 +2(20일) 뒤 부담 — 충성도 +1' }], def: 'calm' };
    if (key === 'rookie') return m.lead ? { v: 'soph', title: '2년차 징크스', text: `${ago} 신인왕 레이스 선두를 달렸던 ${p.ko}. 올해는 상대 분석이 끝났다는 말이 나옵니다.`, choices: [{ k: 'shield', label: '기대치를 낮춰 준다', hint: '컨디션 +1(40일)' }, { k: 'push', label: '더 큰 역할을 맡긴다', hint: '컨디션 +2(20일) · 충성도 +2' }], def: 'shield' }
      : { v: 'chip', title: '못다 한 레이스', text: `${ago} 신인왕 레이스에서 밀렸던 ${p.ko}이(가) 이를 악물었습니다.`, choices: [{ k: 'trust', label: '믿는다고 말해 준다', hint: '컨디션 +1(40일) · 충성도 +2' }, { k: 'plain', label: '평소대로', hint: '변화 없음' }], def: 'plain' };
    if (key === 'd2') return m.revive ? { v: 'settled', title: '자리 잡은 이적생', text: `${ago} 2차 드래프트로 와서 살아난 ${p.ko}. 이제는 우리 팀 사람입니다.`, choices: [{ k: 'role', label: '역할을 키워 준다', hint: '컨디션 +2(30일) · 충성도 +2' }, { k: 'plain', label: '지금처럼', hint: '변화 없음' }], def: 'plain' }
      : { v: 'last', title: '마지막 기회', text: `${ago} 반등하지 못한 ${p.ko}(2차 드래프트 이적)이 한 번 더 기회를 달라고 합니다.`, choices: [{ k: 'chance', label: '한 번 더 믿는다', hint: '컨디션 +1(30일) · 충성도 +3' }, { k: 'plain', label: '실력으로 증명하라고 한다', hint: '변화 없음' }], def: 'plain' };
    if (key === 'captain') return { v: 'cap2', title: '주장 2년차', text: `${ago} 주장이 된 ${p.ko}(${TRAITS[L.traitOf(p)] || '-'}). 올해도 완장을 찹니다.`, choices: [{ k: 'back', label: '주장에게 힘을 실어 준다', hint: '팀 컨디션 +1(14일)' }, { k: 'plain', label: '그대로', hint: '변화 없음' }], def: 'plain' };
    if (key === 'franchise') return m.heart >= 60 ? { v: 'stayed', title: '남은 이유', text: `${ago} 흔들리던 ${p.ko}이(가) 팀에 남았습니다(그때 잔류 마음 ${Math.round(m.heart)}${m.promise ? ', 보강 약속' : ''}).`, choices: [{ k: 'thank', label: '고마움을 전한다', hint: '컨디션 +1(40일) · 충성도 +2' }, { k: 'plain', label: '평소대로', hint: '변화 없음' }], def: 'plain' }
      : { v: 'cold', title: '식은 마음', text: `${ago} 마음이 멀어졌던 ${p.ko}(그때 잔류 마음 ${Math.round(m.heart)})이(가) 아직 팀에 있습니다.`, choices: [{ k: 'talk', label: '직접 이야기를 나눈다', hint: '50%: 충성도 +3 / 실패: 변화 없음' }, { k: 'plain', label: '시간에 맡긴다', hint: '변화 없음' }], def: 'plain' };
    return { v: 'mentor2', title: '사제의 두 번째 해', text: `${ago} 옛 동료 코치의 지도를 받았던 ${p.ko}. 올해도 같은 코치가 함께합니다.`, choices: [{ k: 'again', label: '다시 전담 지도를 맡긴다(0.2억)', hint: '컨디션 +2(30일)' }, { k: 'plain', label: '평소대로', hint: '변화 없음' }], def: 'plain' };
  };
  E.stages.echo2 = {
    enter(L, a) { const p = P(L, a.pid), key = a.mem.key, m = p.arcMem[key], v = scene(L, p, key, m); a.mem.v = v.v; L._arcLog(a, `${L.S.year - m.y}년 전 이야기 「${TITLE[key]}」가 되살아났습니다: ${p.ko}.`);
      L._arcEvent(a, { title: v.title, ttl: 10, def: v.def, rec: v.choices[0].k, text: v.text, choices: v.choices }); },
    resolve(L, a, k) {
      const S = L.S, p = P(L, a.pid), key = a.mem.key, m = p.arcMem[key], f = S.fin && S.fin.teams[S.userTeam], r = rngFor(S.seed, S.year, S.day, 9640).random(); let txt = '', tone = 'ok'; m.echoed = true;
      switch (a.mem.v + ':' + k) {
        case 'again:calm': mood(L, p, 1, 30); txt = `${p.ko}에게 기록 얘기를 꺼내지 않기로 했습니다(컨디션 +1, 30일).`; break;
        case 'again:goal': mood(L, p, 2, 20); p.loyAdj = clamp((p.loyAdj || 0) + 1, -15, 15); txt = `올해 목표로 못 박았습니다(컨디션 +2·20일, 충성도 +1).`; break;
        case 'soph:shield': mood(L, p, 1, 40); txt = `기대치를 낮춰 줬습니다(컨디션 +1, 40일).`; break;
        case 'soph:push': mood(L, p, 2, 20); addLoy(L, p, 'rookie', 2, '2년차에 큰 역할을 맡겨 준 기억'); txt = `더 큰 역할을 맡겼습니다(컨디션 +2·20일, 충성도 +2).`; break;
        case 'chip:trust': mood(L, p, 1, 40); addLoy(L, p, 'rookie', 2, '레이스에서 밀린 뒤 믿어 준 기억'); txt = `믿음을 전했습니다(컨디션 +1·40일, 충성도 +2).`; break;
        case 'settled:role': mood(L, p, 2, 30); addLoy(L, p, 'd2', 2, '자리 잡은 뒤 역할을 키워 준 기억'); txt = `역할을 키워 줬습니다(컨디션 +2·30일, 충성도 +2).`; break;
        case 'last:chance': mood(L, p, 1, 30); addLoy(L, p, 'd2', 3, '한 번 더 믿어 준 기억'); txt = `한 번 더 믿기로 했습니다(컨디션 +1·30일, 충성도 +3).`; break;
        case 'cap2:back': S.teamMood = { v: 1, until: S.day + 14 }; L.invalidate(); txt = `주장에게 힘을 실었습니다(팀 컨디션 +1, 14일).`; break;
        case 'stayed:thank': mood(L, p, 1, 40); addLoy(L, p, 'franchise', 2, '남아 준 데 대한 감사'); txt = `고마움을 전했습니다(컨디션 +1·40일, 충성도 +2).`; break;
        case 'cold:talk': if (r < 0.5) { addLoy(L, p, 'franchise', 3, '식은 마음을 다시 데워 준 대화'); txt = `${p.ko}의 마음이 조금 풀렸습니다(충성도 +3).`; } else { tone = 'mixed'; txt = `대화를 나눴지만 마음은 쉽게 돌아오지 않았습니다.`; } break;
        case 'mentor2:again': if (f) f.evCost = Math.round(((f.evCost || 0) + 0.2) * 10) / 10; mood(L, p, 2, 30); txt = `다시 전담 지도를 맡겼습니다(컨디션 +2, 30일).`; break;
        default: tone = 'mixed'; txt = '평소대로 시즌을 이어 갑니다.';
      }
      L.note(p, `이야기 「그때의 일」(${TITLE[key]} 후일담): ${txt}`); L._arcEnd(a, txt, tone); return txt;
    }
  };

  /* ---------- 2) 기억 요약(사실만) ---------- */
  proto.memOf = function (p) {
    const out = [], am = p.arcMem || {};
    for (const k of Object.keys(am)) if (TITLE[k] && am[k] && am[k].y) out.push({ kind: 'arc', k, y: am[k].y, t: TITLE[k] });
    const loy = (p.arcLoy || []).slice().sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0] || null;
    const ev = this.evMemOf ? this.evMemOf(p.id) : [], neg = ev.filter(x => ['ignore', 'leave', 'stand', 'refuse', 'deny', 'cold'].includes(x.k)).length;
    return { arcs: out.sort((a, b) => a.y - b.y), loy, evN: ev.length, neg };
  };
  const hasMem = (L, p) => { const m = L.memOf(p); return m.arcs.length || m.loy || m.evN; };

  /* ---------- 3) 작별 인사·재회 ---------- */
  { const o = proto.startOffseason; proto.startOffseason = function () { const r = o.apply(this, arguments); try { const S = this.S; S.memSnap = { y: S.year, ids: this.players(S.userTeam).filter(p => hasMem(this, p)).map(p => p.id) }; } catch (x) { /* 진행 우선 */ } return r; }; }
  proto._memFarewell = function () {
    const S = this.S, snap = S.memSnap; if (!snap || snap.done) return []; snap.done = true; const out = [];
    for (const id of snap.ids) { const p = P(this, id); if (!p || p.retired || p.team === S.userTeam || !KO0[p.team]) continue;
      const m = this.memOf(p), arcs = m.arcs.map(x => `「${x.t}」(${x.y})`).join(' · ');
      const line = m.loy ? (m.loy.v > 0 ? `"${m.loy.t}… 잊지 않겠습니다."` : `"${m.loy.t}… 솔직히 서운했습니다."`) : voice(this, p, { leader: '"함께해서 영광이었습니다."', shy: '"…감사했습니다."', def: '"그동안 감사했습니다."' });
      const txt = `${p.ko}, ${KO0[p.team]}로 떠나며: ${line}${arcs ? ` (함께한 이야기 ${arcs})` : ''}${m.neg >= 2 ? ` — 면담·요청을 ${m.neg}번 외면당한 기록이 남아 있습니다.` : ''}`;
      news(this, txt); if (this.story) this.story('memory', txt, 2); this.note(p, `작별: ${txt}`);
      const L2 = (S.memLeft = S.memLeft || []); L2.push({ pid: p.id, y: snap.y, to: p.team, v: m.loy ? m.loy.v : 0 }); if (L2.length > 30) L2.shift(); out.push(p.id); }
    return out;
  };
  { const o = proto.startNewSeason; proto.startNewSeason = function () { try { this._memFarewell(); } catch (x) { /* 진행 우선 */ } return o.apply(this, arguments); }; }
  proto._memReunion = function (d) {
    const S = this.S, t = S.userTeam, g = (S.schedule[d] || []).find(x => x[0] === t || x[1] === t); if (!g || !S.memLeft) return null; const opp = g[0] === t ? g[1] : g[0];
    const out = []; for (const x of S.memLeft) { const p = P(this, x.pid); if (!p || p.retired || p.team !== opp || x.met === S.year || S.year <= x.y) continue; x.met = S.year;
      out.push(`${x.y}년 오프시즌에 떠난 ${p.ko}${x.v > 0 ? '(떠날 때 좋은 기억을 남긴 선수)' : x.v < 0 ? '(떠날 때 서운함을 남긴 선수)' : ''}`); }
    if (!out.length) return null; const txt = `오늘 ${KO0[opp]}전 — ${out.join(', ')}이(가) 상대 팀으로 처음 우리를 만납니다.`; news(this, txt); return txt;
  };
  { const o = proto.playDay; proto.playDay = function () { try { const S = this.S; if (S.phase === 'regular' && !(S.memRe && S.memRe === S.year * 1000 + S.day)) { S.memRe = S.year * 1000 + S.day; this._memReunion(S.day); } } catch (x) { /* 진행 우선 */ } return o.apply(this, arguments); }; }

  /* ---------- 4) 은퇴 소감 ---------- */
  { const o = proto._evAdd; proto._evAdd = function (e) {
    if (e && e.type === 'retcer' && e.data && typeof e.text === 'string') { const p = P(this, e.data.pid); if (p) { const m = this.memOf(p); const parts = [];
      if (m.arcs.length) parts.push(`함께 겪은 이야기: ${m.arcs.map(x => `「${x.t}」(${x.y})`).join(' · ')}`);
      if (m.loy) parts.push(`가장 오래 남은 기억: ${m.loy.t}`);
      if (parts.length) e.text += `\n🎙 은퇴 소감 — ${parts.join(' / ')}`; } }
    return o.call(this, e);
  }; }
});
