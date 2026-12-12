/* KBO 감독 모드: 트레이드 협상 테이블
 * 기존 트레이드 평가(evaluateTrade: 시장 가치 묶음 · 12% 차액 · 핵심 선수 할증 · 로스터·외국인·연봉 상한 규칙)는 그대로 두고,
 * 사용자가 AI 구단 단장과 직접 협상할 때만 상대 구단 사정을 반영해 조정한다(AI끼리·AI가 먼저 거는 제안은 기존 평가 그대로).
 *  - 상대 구단 사정(모두 게임 데이터): 포지션별 최고 종합 능력이 리그 중앙값보다 낮은 자리 = 필요 포지션,
 *    운영 성향(aiStyle: 우승 도전·리빌딩·균형), 팀 내 종합 상위 2명 = 핵심 선수, 라이벌 여부.
 *  - 협상: 제안·역제안 요청·필요 포지션 묻기·관계 다지기·다른 구단 언급·현금 포함. 단장 호감도와 인내심이 있고, 헐값 제안은 인내심을 깎는다.
 *  - 현금: KBO는 현금이 포함된 트레이드가 가능하다. 금액 한도(10억)·가치 환산 비율(0.6)은 ⚠ 게임 설정.
 * 효과 크기는 모두 ⚠ 게임 설정(ASSUMPTIONS.md).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { League, KO, clamp } = LG;
  const proto = League.prototype;
  const K = { fit: 1.15, young: 1.15, old: 0.8, contendYoung: 0.92, contendVet: 1.05, cash: 0.6, cashMax: 10, rival: 0.05, margin: 1.12, span: 0.08, star: 1.25, core: 1.5, rounds: 6, lock: 7, bluff: 0.04 };
  const r1 = v => Math.round(v * 10) / 10;
  const POSK = { C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', SP: '선발 투수', RP: '불펜 투수' };
  const STYLEK = { contend: '우승 도전', rebuild: '리빌딩', balance: '균형' };
  const jo = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return w + ((c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28) ? a : b); };
  const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];
  const slot = p => p.type === 'B' ? p.pos : (p.role === 'SP' ? 'SP' : 'RP');

  /* 구단별 자리 수준: 타자는 포지션별 최고 종합, 투수는 선발 5번째·불펜 3번째 종합 */
  proto._ttDepth = function (t) {
    const ps = this.players(t).filter(p => !p.retired), o = {};
    for (const k of ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF']) { const v = ps.filter(p => p.type === 'B' && p.pos === k).map(p => this.ovr(p)).sort((a, b) => b - a); o[k] = v.length ? v[0] : 20; }
    const sp = ps.filter(p => p.type === 'P' && p.role === 'SP').map(p => this.ovr(p)).sort((a, b) => b - a), rp = ps.filter(p => p.type === 'P' && p.role !== 'SP').map(p => this.ovr(p)).sort((a, b) => b - a);
    o.SP = sp.length >= 5 ? sp[4] : 20; o.RP = rp.length >= 3 ? rp[2] : 20; return o;
  };
  /* 필요 포지션: 리그 중앙값보다 2 이상 낮은 자리 중 차이가 큰 순서로 최대 2개 */
  proto.ttNeeds = function (t) {
    const S = this.S, all = Object.keys(S.teams).map(x => this._ttDepth(x)), me = this._ttDepth(t), out = [];
    for (const k of Object.keys(me)) { const v = all.map(d => d[k]).sort((a, b) => a - b), med = v[Math.floor(v.length / 2)]; if (med - me[k] >= 2) out.push({ k, label: POSK[k], mine: me[k], med, gap: med - me[k] }); }
    return out.sort((a, b) => b.gap - a.gap || (a.k < b.k ? -1 : 1)).slice(0, 2);
  };
  proto.ttCore = function (t) { return this.players(t).filter(p => !p.retired).sort((a, b) => this.ovr(b) - this.ovr(a) || (a.id < b.id ? -1 : 1)).slice(0, 2).map(p => p.id); };
  proto.ttStyle = function (t) { return this.aiStyle ? this.aiStyle(t) : 'balance'; };
  /* 상대 구단이 우리 선수를 받을 때의 배율: 필요 포지션 · 운영 성향(나이) */
  proto._ttMult = function (p, ai, needs) {
    const st = this.ttStyle(ai); let m = 1; const why = [];
    if (needs.some(n => n.k === slot(p))) { m *= K.fit; why.push('필요 포지션'); }
    if (st === 'rebuild') { if (p.age <= 25) { m *= K.young; why.push('젊은 선수 선호'); } else if (p.age >= 31) { m *= K.old; why.push('베테랑 비선호'); } }
    else if (st === 'contend') { if (p.age <= 23 && this.ovr(p) < 55) { m *= K.contendYoung; why.push('당장 못 쓰는 유망주'); } else if (this.ovr(p) >= 58) { m *= K.contendVet; why.push('즉시 전력'); } }
    return { m, why };
  };
  const LOT_R = 0.5, LOT_W = [1, 0.55, 0.3, 0.15, 0.08];
  const lotOf = vs => vs.sort((a, b) => b - a).reduce((a, x, i) => a + x * (LOT_W[i] !== undefined ? LOT_W[i] : 0.04), 0);
  proto._ttLot = function (ps, ai, needs, extra) { return lotOf(ps.map(p => Math.max(0, this.tradeValue(p, ai) - LOT_R) * this._ttMult(p, ai, needs).m).concat((extra || []).map(v => Math.max(0, v - LOT_R)))); };
  proto.ttCashMax = function () { const room = this.faRoom ? this.faRoom(this.S.userTeam) : 1e9; return Math.max(0, Math.min(K.cashMax, Math.floor(room * 10) / 10)); };

  /* ---------------- 신인 지명권 ----------------
   * KBO는 2019년 8월부터 선수와 함께 다음 해 신인 지명권을 트레이드할 수 있다(KBO 공지). 지명권끼리만 맞바꾸는 거래는 안 되고, 한 구단이 한 번에 내주는 지명권은 2장까지(⚠ 2차 자료).
   * 게임에서는 '다음 드래프트' 지명권만 거래한다: 드래프트는 시즌 중(9월)에 열리므로 시즌 개막~9월 드래프트 전 = 올해 9월 드래프트(순서는 전년도 정규시즌 역순으로 이미 확정), 9월 드래프트 뒤·오프시즌 = 다음 해 드래프트(구 저장 파일의 오프시즌 드래프트 전 = 그 드래프트). 드래프트 진행 중에는 막는다.
   * 지명권 가치(⚠ 게임 설정) = 그 구단의 예상 순번(현재 순위 역순, 드래프트와 같은 계산)에 해당하는 실제 후보 풀의 시장 가치 × 불확실성(순번 확정 0.9 · 예상 0.75) × 상대 성향(리빌딩 1.2 · 우승 도전 0.7). 자기 지명권은 자기 선수처럼 1.18배. */
  const PK_MAX = 2, PK_UNC = { fixed: 0.9, proj: 0.75 }, PK_STYLE = { rebuild: 1.2, contend: 0.7, balance: 1 }, PK_OWN = 1.18;
  const isPk = x => typeof x === 'string' && x.slice(0, 3) === 'pk:';
  const pkParse = x => { const a = String(x).split(':'); return a.length === 4 && a[0] === 'pk' ? { D: +a[1], orig: a[2], rd: +a[3] } : null; };
  proto.isPickTok = isPk;
  proto.pickYear = function () {
    const S = this.S; if (S.phase === 'offseason' && !S.off) return null; const d = this.dr ? this.dr() : null; if (d && !d.joined && !d.done && d.pick < d.order.length && !(S.phase === 'offseason' && d.live)) return null;   // 드래프트 진행 중에는 거래 불가
    return this.draftYearNext ? this.draftYearNext() : S.year + 1;
  };
  proto.pickOwner = function (D, orig, rd) { const m = this.S.picks && this.S.picks[D] && this.S.picks[D][orig]; return (m && m[rd]) || orig; };
  proto._pkSet = function (tok, owner) { const S = this.S, q = pkParse(tok); S.picks = S.picks || {}; const y = S.picks[q.D] = S.picks[q.D] || {}, o = y[q.orig] = y[q.orig] || {}; if (owner === q.orig) delete o[q.rd]; else o[q.rd] = owner; if (!Object.keys(o).length) delete y[q.orig]; if (!Object.keys(y).length) delete S.picks[q.D]; };
  proto._pkOrder = function (order, D, n) {   // buildDraft에서 호출: 양도된 순번의 지명 구단을 바꾸고, 쓴 해의 기록은 정리
    const S = this.S; for (let k = 0; k < order.length; k++) order[k] = this.pickOwner(D, order[k], Math.floor(k / n) + 1);
    if (S.picks) for (const y of Object.keys(S.picks)) if (+y <= D) delete S.picks[y];
  };
  proto._pkSlot = function (orig, rd, D) { const { st, st1 } = this._draftBase(D), i = (rd === 1 ? st1 : st).indexOf(orig); return i < 0 ? null : (rd - 1) * st.length + i; };
  proto._pkPool = function (D) {
    const S = this.S, key = D + '|' + this._negClock(); if (this._pkCache && this._pkCache.key === key && this._pkCache.S === S) return this._pkCache.mv;
    const pr = [S.prospects, S.prospects2].find(x => x && x.y === D - 1 && x.ids), mv = pr ? pr.ids.map(id => S.players[id]).filter(p => p && p.team === 'DRAFT').map(p => this.marketValue(p)).sort((a, b) => b - a) : [];
    this._pkCache = { key, S, mv }; return mv;
  };
  proto.pickInfo = function (tok) {
    const S = this.S, q = pkParse(tok); if (!q || !(q.orig in S.teams)) return null; const slot = this._pkSlot(q.orig, q.rd, q.D), mv = this._pkPool(q.D);
    const fixed = this._draftBase(q.D).fixed, raw = slot === null ? 0 : (mv[slot] || 0) * (fixed ? PK_UNC.fixed : PK_UNC.proj);
    return { tok, D: q.D, orig: q.orig, rd: q.rd, owner: this.pickOwner(q.D, q.orig, q.rd), slot, fixed, pool: mv.length, raw: r1(raw), label: `${q.D} ${KO[q.orig]} ${q.rd}라운드 지명권` };
  };
  proto.picksOf = function (t) {
    const S = this.S, D = this.pickYear(); if (!D) return []; const out = [];
    for (const o of Object.keys(S.teams)) for (let rd = 1; rd <= 11; rd++) if (this.pickOwner(D, o, rd) === t) out.push(this.pickInfo(`pk:${D}:${o}:${rd}`));
    return out.sort((a, b) => (a.slot === null) - (b.slot === null) || a.slot - b.slot);
  };
  proto.pickValid = function (tok, t) { const D = this.pickYear(), q = pkParse(tok); return !!(D && q && q.D === D && q.orig in this.S.teams && q.rd >= 1 && q.rd <= 11 && q.rd === Math.floor(q.rd) && this.pickOwner(q.D, q.orig, q.rd) === t); };
  proto._tiName = function (id) { if (isPk(id)) { const i = this.pickInfo(id); return i ? i.label : id; } return this.S.players[id].ko; };
  proto._pkVal = function (tok, ai) { const i = this.pickInfo(tok); return i ? i.raw * (PK_STYLE[this.ttStyle(ai)] || 1) * (i.owner === ai ? PK_OWN : 1) : 0; };
  proto._tiVal = function (id, ai) { return isPk(id) ? this._pkVal(id, ai) : this.tradeValue(this.S.players[id], ai); };
  /* 지명권이 낀 거래의 규칙: 지명권 형식·연도·소유, 쪽당 2장, 선수 1명 이상 + 선수 규칙(기존 evaluateTrade와 같은 검사, 한쪽이 지명권만인 경우 포함) */
  proto._pkRules = function (ai, give, get) {
    const S = this.S, me = S.userTeam; if (!this.canTrade()) return '지금은 트레이드할 수 없습니다(트레이드 마감 또는 포스트시즌).';
    if (!give.length || !get.length) return '양쪽에서 최소 1개씩(선수 또는 지명권) 선택하세요.';
    const D = this.pickYear(); if (!D) return '드래프트가 진행 중이라 지금은 지명권을 거래할 수 없습니다.';
    const gk = give.filter(isPk), tk = get.filter(isPk);
    for (const x of gk) if (!this.pickValid(x, me)) return `${this._tiName(x)}은(는) 우리 구단이 가진 ${D} 드래프트 지명권이 아닙니다.`;
    for (const x of tk) if (!this.pickValid(x, ai)) return `${this._tiName(x)}은(는) ${KO[ai]}이(가) 가진 ${D} 드래프트 지명권이 아닙니다.`;
    if (gk.length > PK_MAX || tk.length > PK_MAX) return `한 구단이 한 번에 내줄 수 있는 지명권은 ${PK_MAX}장까지입니다.`;
    const gI = give.filter(x => !isPk(x)), tI = get.filter(x => !isPk(x)); if (!gI.length && !tI.length) return '지명권끼리만은 맞바꿀 수 없습니다(선수가 1명 이상 포함되어야 합니다).';
    const gp = gI.map(id => S.players[id]), tp = tI.map(id => S.players[id]);
    if (gp.some(p => !p || p.team !== me) || tp.some(p => !p || p.team !== ai)) return '선수 소속이 올바르지 않습니다.';
    { const fb = this._tradeForeignBlock(me, ai, gp, tp); if (fb) return fb; }
    const OF = LG.OFFC || {}, MX = OF.ROSTER_MAX || 130, MN = OF.ROSTER_MIN || 44, aiN = S.teams[ai].ids.length - tp.length + gp.length, myN = S.teams[me].ids.length + tp.length - gp.length;
    if (aiN > MX || myN > MX) return `보유 선수 ${MX}명 제한을 넘습니다.`; if (aiN < MN || myN < MN) return `보유 선수 최소 ${MN}명이 필요합니다.`;
    { const cb = this.capBlockTrade(me, tp, gp); if (cb) return cb; }
    if (this._capTrade(ai, gp, tp).over) return `${ai} 구단이 연봉 상한(${this.cbtCap()}억)을 넘게 되어 수락하지 않습니다.`;
    { const cu = this._capTrade(ai, gp, tp); if (cu.under) return `${ai} 구단이 연봉 하한(${cu.fl.toFixed(1)}억) 아래로 내려가게 되어 수락하지 않습니다.`; }
    return null;
  };

  /* 협상 평가: 규칙 검사는 기존 evaluateTrade, 가치 판단만 상대 사정·호감도로 조정 */
  proto._ttEval = function (ai, give, get, cash, tt) {
    const S = this.S; cash = r1(Math.max(0, +cash || 0));
    const gk = give.filter(isPk), tk = get.filter(isPk), gI = give.filter(x => !isPk(x)), tI = get.filter(x => !isPk(x));
    if (gk.length || tk.length) { const why = this._pkRules(ai, give, get); if (why) return { ok: false, why }; }
    else { this._ttIn = 1; let base; try { base = this.evaluateTrade(ai, give, get); } finally { this._ttIn = 0; }
      if (!base.ok && base.vGive === undefined) return base; }   // 규칙 위반(마감·인원·외국인·상한)은 협상으로 풀 수 없다
    if (cash > this.ttCashMax() + 1e-9) return { ok: false, why: `현금은 최대 ${this.ttCashMax()}억까지 얹을 수 있습니다(한도 ${K.cashMax}억·FA 여유자금 이내).` };
    const needs = this.ttNeeds(ai), gp = gI.map(id => S.players[id]), tp = tI.map(id => S.players[id]), core = this.ttCore(ai);
    const vGive = this._ttLot(gp, ai, needs, gk.map(x => this._pkVal(x, ai))) + cash * K.cash, vGet = lotOf(tp.map(p => Math.max(0, this.tradeValue(p, ai) - LOT_R)).concat(tk.map(x => Math.max(0, this._pkVal(x, ai) - LOT_R))));
    const coreHit = tp.filter(p => core.includes(p.id)), star = coreHit.length ? K.core : tp.some(p => this.ovr(p) >= 65) ? K.star : 1;
    const mood = tt ? tt.mood : 50, rival = this.isRival && this.isRival(S.userTeam, ai);
    const margin = K.margin - K.span * clamp((mood - 50) / 50, -1, 1) + (rival ? K.rival : 0) - (tt && tt.bluffOk ? K.bluff : 0);
    const need = vGet * margin * star + 0.1, ok = vGive >= need;
    return { ok, vGive: r1(vGive), vGet: r1(vGet), need: r1(need), ratio: need > 0 ? vGive / need : 9, margin, star, coreHit: coreHit.map(p => p.id), fit: gp.filter(p => this._ttMult(p, ai, needs).why.length).map(p => ({ id: p.id, why: this._ttMult(p, ai, needs).why })), needs, rival, cash, picks: { give: gk.map(x => ({ tok: x, v: r1(this._pkVal(x, ai)) })), get: tk.map(x => ({ tok: x, v: r1(this._pkVal(x, ai)) })) }, why: ok ? null : '상대 단장이 조건에 만족하지 않습니다.' };
  };

  /* ---------------- 협상 진행 ---------------- */
  const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  proto._ttSay = function (tt, who, text, k) { tt.log.push({ who, text, k: k || '' }); if (tt.log.length > 80) tt.log.shift(); };
  proto.ttBlock = function (ai) {
    const S = this.S; if (!this.canTrade()) return '지금은 트레이드할 수 없습니다(트레이드 마감 또는 포스트시즌).';
    if (!(ai in S.teams) || ai === S.userTeam) return '상대 구단이 올바르지 않습니다.';
    const lk = S.ttLock && S.ttLock[ai]; if (lk && lk > this._negClock()) return `${KO[ai]} 단장과의 협상이 최근 결렬되어 ${lk - this._negClock()}일 뒤에 다시 할 수 있습니다.`;
    return null;
  };
  proto.ttStart = function (ai) {
    const S = this.S, bl = this.ttBlock(ai); if (bl) return { ok: false, msg: bl };
    if (S.tt && S.tt.state === 'open' && S.tt.ai === ai) return { ok: true, tt: S.tt };
    const st = this.ttStyle(ai), rival = this.isRival && this.isRival(S.userTeam, ai), hist = (S.ttHist || {})[ai] || 0;
    const mood = clamp(50 + (rival ? -10 : 0) + Math.min(12, 4 * hist), 20, 80), seed = (S.year * 31 + (S.day || 0) * 7 + ai.length * 13) | 0;
    const tt = S.tt = { ai, state: 'open', mood, mood0: mood, pat: 100, round: 0, max: K.rounds, log: [], used: {}, stamp: this._negClock(), last: null, counter: null, deal: null, needsShown: false, seed };
    const open = { contend: ['올해는 승부를 봐야 하는 해입니다. 당장 쓸 수 있는 선수라면 얘기가 됩니다.', '우리는 지금 위를 보고 있습니다. 즉시 전력이 아니면 관심이 적어요.'], rebuild: ['솔직히 말씀드리면 판을 다시 짜는 중입니다. 젊은 선수 위주로 보고 있어요.', '지금은 몇 년 뒤를 보는 구단입니다. 나이 많은 선수는 부담스럽습니다.'], balance: ['좋은 조건이면 언제든 얘기합니다. 뭘 생각하고 오셨습니까?', '서로 필요한 게 맞으면 길게 끌 것 없죠.'] };
    this._ttSay(tt, 'gm', pick(open[st] || open.balance, seed));
    this._ttSay(tt, 'sys', `${KO[ai]} 운영 성향: ${STYLEK[st] || st}${rival ? ' · 라이벌 구단(요구 수준이 더 높음)' : ''}${hist ? ` · 최근 우리와 트레이드 ${hist}건(호감도 +${Math.min(12, 4 * hist)})` : ''}. 단장 호감도 ${mood}, 기회 ${K.rounds}번.`);
    return { ok: true, tt };
  };
  proto._ttLive = function () { const tt = this.S.tt; if (!tt || tt.state === 'closed') return null; if (tt.stamp !== this._negClock()) { tt.state = 'closed'; tt.deal = null; return null; } return tt; };
  proto._ttEnd = function (tt, why) {
    const S = this.S; tt.state = 'broke'; tt.deal = null; tt.counter = null; S.ttLock = S.ttLock || {}; S.ttLock[tt.ai] = this._negClock() + K.lock;
    this._ttSay(tt, 'gm', why === 'pat' ? '오늘은 여기까지 하죠. 이런 식이면 더 얘기할 게 없습니다.' : '시간을 꽤 썼는데 좁혀지질 않네요. 다음에 다시 보죠.');
    this._ttSay(tt, 'sys', `협상 결렬 — ${KO[tt.ai]}와는 ${K.lock}일 뒤에 다시 협상할 수 있습니다.`, 'bad');
  };
  proto._ttRound = function (tt) { tt.round++; if (tt.state === 'open' && tt.pat <= 0) { this._ttEnd(tt, 'pat'); return true; } if (tt.state === 'open' && tt.round >= tt.max) { this._ttEnd(tt, 'time'); return true; } return false; };
  proto.ttPropose = function (give, get, cash) {
    const S = this.S, tt = this._ttLive(); if (!tt || tt.state !== 'open') return { ok: false, msg: '진행 중인 트레이드 협상이 없습니다.' };
    give = give.slice(); get = get.slice(); cash = r1(Math.max(0, +cash || 0));
    if (tt.last && sameSet(tt.last.give, give) && sameSet(tt.last.get, get) && tt.last.cash === cash) return { ok: false, msg: '방금과 같은 제안입니다. 조건을 바꿔 보세요.' };
    const ev = this._ttEval(tt.ai, give, get, cash, tt); if (!ev.ok && ev.vGive === undefined) return { ok: false, msg: ev.why };
    const nm = ids => ids.map(id => this._tiName(id)).join('·');
    this._ttSay(tt, 'me', `${jo(nm(give) + (cash ? ` + 현금 ${cash}억` : ''), '을', '를')} 드리고 ${jo(nm(get), '을', '를')} 받고 싶습니다.`);
    tt.last = { give, get, cash }; tt.counter = null;
    if (ev.ok) { tt.state = 'agreed'; tt.deal = { give, get, cash, ev }; this._ttSay(tt, 'gm', pick(['좋습니다. 이 조건이면 하겠습니다.', '받아들이겠습니다. 서류 준비하죠.', '이 정도면 서로 나쁘지 않은 거래네요. 합의합시다.'], tt.seed + tt.round)); this._ttSay(tt, 'sys', '합의했습니다. 트레이드 실행을 누르면 확정됩니다(날짜가 바뀌면 합의는 무효).', 'good'); return { ok: true, agreed: true, ev }; }
    const r = ev.ratio, cat = r < 0.75 ? 'insult' : r < 0.9 ? 'far' : 'close';
    tt.pat -= cat === 'insult' ? 30 : cat === 'far' ? 12 : 4; tt.mood = clamp(tt.mood + (cat === 'insult' ? -8 : cat === 'far' ? -2 : 1), 0, 100);
    const line = { insult: ['이건 제안이라고 보기 어렵네요.', '농담으로 듣겠습니다. 다시 생각해 오시죠.'], far: ['아직 차이가 꽤 납니다.', '그 조건으로는 우리 쪽이 손해입니다.'], close: ['거의 다 왔습니다. 조금만 더 얹어 주시죠.', '나쁘지 않은데, 한 끗이 모자랍니다.'] }[cat];
    let why = '';
    if (ev.coreHit.length) why = `${jo(S.players[ev.coreHit[0]].ko, '은', '는')} 우리 팀 핵심입니다. 그 선수를 원하시면 대가가 훨씬 커야 합니다.`;
    else if (ev.needs.length && !ev.fit.some(f => f.why.includes('필요 포지션'))) why = tt.needsShown ? `우리가 필요한 건 ${ev.needs.map(n => n.label).join('·')} 쪽입니다.` : '솔직히 우리 팀에 꼭 필요한 선수가 안 보입니다.';
    else if (this.ttStyle(tt.ai) === 'rebuild' && give.some(id => S.players[id] && S.players[id].age >= 31)) why = '지금 우리에게 베테랑은 맞지 않습니다.';
    else if (this.ttStyle(tt.ai) === 'contend' && give.some(isPk)) why = '올해 승부를 보는 우리한테 내년 지명권은 큰 매력이 없습니다.';
    else if (get.some(isPk) && get.some(x => isPk(x) && (this.pickInfo(x) || {}).rd === 1)) why = '1라운드 지명권은 우리도 쉽게 못 내줍니다.';
    else if (ev.rival) why = '라이벌 구단끼리 거래라 우리도 윗선 눈치를 봐야 합니다.';
    this._ttSay(tt, 'gm', pick(line, tt.seed + tt.round * 3) + (why ? ' ' + why : ''));
    this._ttSay(tt, 'sys', `단장 반응: ${({ insult: '헐값 제안 — 인내심 −30·호감도 −8', far: '차이 큼 — 인내심 −12·호감도 −2', close: '근접 — 인내심 −4·호감도 +1' })[cat]}`, cat === 'close' ? 'info' : 'bad');
    const ended = this._ttRound(tt); return { ok: false, rejected: true, cat, ev, ended };
  };
  /* 역제안: 지금 제안(없으면 화면 선택)에서 모자란 만큼을 상대가 직접 고른다 — 우리 선수 1명 추가(필요 포지션 우선, 넘치는 가치가 가장 작은 선수) → 현금 → 받는 선수 줄이기 */
  proto._ttCounterFor = function (tt, give, get, cash) {
    const S = this.S, me = S.userTeam, cands = this.players(me).filter(p => !give.includes(p.id) && !p.retired).map(p => {
      const e = this._ttEval(tt.ai, give.concat([p.id]), get, cash, tt); return e.ok ? { p, e, over: e.vGive - e.need, fit: e.fit.some(f => f.id === p.id && f.why.includes('필요 포지션')) } : null; }).filter(Boolean)
      .sort((a, b) => (b.fit - a.fit) || (a.over - b.over) || (a.p.id < b.p.id ? -1 : 1));
    if (this.pickYear() && give.filter(isPk).length < PK_MAX) for (const pi of this.picksOf(me)) { if (give.includes(pi.tok)) continue; const e = this._ttEval(tt.ai, give.concat([pi.tok]), get, cash, tt); if (e.ok) cands.push({ p: { id: pi.tok }, e, over: e.vGive - e.need, fit: false }); }
    /* 필요 포지션 선수는 넘치는 가치가 최소안보다 크게 많지 않을 때만 우선(급하다고 핵심급을 요구하지 않음) */
    cands.sort((a, b) => (a.over - b.over) || (a.p.id < b.p.id ? -1 : 1));
    if (cands.length) { const lim = cands[0].over + Math.max(1, 0.3 * cands[0].e.need), f = cands.find(x => x.fit && x.over <= lim); if (f) cands.unshift(f); }
    if (cands.length) return { give: give.concat([cands[0].p.id]), get, cash, add: cands[0].p.id, fit: cands[0].fit };
    /* 한 명으로 모자라면 두 명: 가치 상위 14명 중 짝(필요 포지션 포함 우선, 넘치는 가치 최소) */
    { const pool = this.players(me).filter(p => !give.includes(p.id) && !p.retired).sort((a, b) => this.tradeValue(b, tt.ai) - this.tradeValue(a, tt.ai)).slice(0, 14); let best = null;
      for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) { const e = this._ttEval(tt.ai, give.concat([pool[i].id, pool[j].id]), get, cash, tt); if (!e.ok) continue; const fit = e.fit.some(f => (f.id === pool[i].id || f.id === pool[j].id) && f.why.includes('필요 포지션')), over = e.vGive - e.need; if (!best || (fit && !best.fit) || (fit === best.fit && over < best.over)) best = { a: pool[i].id, b: pool[j].id, fit, over }; }
      if (best) return { give: give.concat([best.a, best.b]), get, cash, add: best.a, add2: best.b, fit: best.fit }; }
    const e0 = this._ttEval(tt.ai, give, get, cash, tt), gap = e0.need - e0.vGive, c = r1(Math.ceil((cash + gap / K.cash) * 10) / 10 + 0.1);
    if (gap > 0 && c <= this.ttCashMax()) { const e = this._ttEval(tt.ai, give, get, c, tt); if (e.ok) return { give, get, cash: c, cashAsk: c - cash }; }
    if (get.length > 1) { const sorted = get.slice().sort((a, b) => this._tiVal(b, tt.ai) - this._tiVal(a, tt.ai)); for (const drop of sorted) { const g2 = get.filter(x => x !== drop), e = this._ttEval(tt.ai, give, g2, cash, tt); if (e.ok) return { give, get: g2, cash, drop }; } }
    return null;
  };
  proto.ttAction = function (k, sel) {
    const S = this.S, tt = this._ttLive(); if (!tt || tt.state !== 'open') return { ok: false, msg: '진행 중인 트레이드 협상이 없습니다.' };
    if (k !== 'counter' && tt.used[k]) return { ok: false, msg: '이미 사용했습니다.' };
    const st = this.ttStyle(tt.ai);
    if (k === 'needs') {
      tt.used.needs = 1; tt.needsShown = true; const nd = this.ttNeeds(tt.ai); this._ttSay(tt, 'me', '솔직하게 여쭙겠습니다. 지금 어느 자리가 제일 급하십니까?');
      if (nd.length) this._ttSay(tt, 'gm', `${nd.map(n => `${n.label}(우리 ${n.k === 'SP' ? '5선발' : n.k === 'RP' ? '불펜 3번째' : '주전'} 종합 ${n.mine}, 리그 중간 ${n.med})`).join(', ')} 쪽이 급합니다. 그 자리 선수라면 더 쳐 드리죠.`);
      else this._ttSay(tt, 'gm', '딱히 급한 자리는 없습니다. 그래서 조건을 더 꼼꼼히 볼 수밖에 없어요.');
      this._ttSay(tt, 'sys', `필요 포지션 선수는 상대 평가 +${Math.round((K.fit - 1) * 100)}%. ${({ rebuild: '리빌딩 구단: 25세 이하 +15%, 31세 이상 −20%', contend: '우승 도전 구단: 종합 58 이상 +5%, 23세 이하 미완성 유망주 −8%', balance: '균형 구단: 나이 보정 없음' })[st]}.`, 'info');
      tt.mood = clamp(tt.mood + 2, 0, 100); return { ok: true };
    }
    if (k === 'rapport') { tt.used.rapport = 1; const d = this.isRival && this.isRival(S.userTeam, tt.ai) ? 3 : 6; this._ttSay(tt, 'me', pick(['한 번 거래하고 끝날 사이는 아니잖습니까. 서로 도울 일이 많을 겁니다.', '이번 건이 아니어도 앞으로 자주 얘기했으면 합니다.'], tt.seed)); this._ttSay(tt, 'gm', d >= 6 ? '그렇게 말씀해 주시니 저도 편하게 보겠습니다.' : '말씀은 고맙지만, 우리 사이가 사이인지라.'); tt.mood = clamp(tt.mood + d, 0, 100); this._ttSay(tt, 'sys', `호감도 +${d} → ${tt.mood}`, 'good'); return { ok: true }; }
    if (k === 'bluff') {
      tt.used.bluff = 1; const give = (sel && sel.give) || (tt.last && tt.last.give) || [], nd = this.ttNeeds(tt.ai), real = give.some(id => S.players[id] && nd.some(n => n.k === slot(S.players[id])));
      this._ttSay(tt, 'me', '사실 다른 구단에서도 이 선수들에 관심을 보이고 있습니다.');
      if (real) { tt.bluffOk = true; tt.mood = clamp(tt.mood - 2, 0, 100); this._ttSay(tt, 'gm', '…그 자리가 급한 건 맞습니다. 다른 데 뺏기기 전에 정리하죠.'); this._ttSay(tt, 'sys', `필요 포지션 선수가 걸려 있어 통했습니다 — 요구 차액 −${Math.round(K.bluff * 100)}%p, 호감도 −2`, 'good'); }
      else { tt.mood = clamp(tt.mood - 8, 0, 100); tt.pat -= 15; this._ttSay(tt, 'gm', '그럼 그쪽이랑 하시죠. 우리가 아쉬운 건 아닙니다.'); this._ttSay(tt, 'sys', '상대가 아쉬운 자리가 아니라 역효과 — 호감도 −8·인내심 −15', 'bad'); }
      const ended = this._ttRound(tt); return { ok: true, ended };
    }
    if (k === 'counter') {
      const base = (sel && (sel.give.length || sel.get.length)) ? sel : tt.last; if (!base || !base.get.length) return { ok: false, msg: '받고 싶은 선수를 먼저 고르거나 제안하세요.' };
      this._ttSay(tt, 'me', '그럼 어떤 조건이면 되겠습니까? 원하시는 걸 말씀해 주시죠.');
      { const e0 = this._ttEval(tt.ai, base.give && base.give.length ? base.give : [], base.get, base.cash || 0, tt); if (base.give && base.give.length && !e0.ok && e0.vGive === undefined) { this._ttSay(tt, 'gm', `그 조건은 규정상 안 됩니다. ${e0.why}`); return { ok: true, counter: null }; } }
      const c = this._ttCounterFor(tt, base.give || [], base.get, base.cash || 0); tt.pat -= 6;
      if (!c) { this._ttSay(tt, 'gm', '지금 그 선수를 내줄 만한 조건이 그쪽 명단에 안 보입니다.'); this._ttSay(tt, 'sys', '역제안 없음 — 인내심 −6', 'bad'); }
      else { tt.counter = c; const nm = id => this._tiName(id); this._ttSay(tt, 'gm', c.add2 ? `${nm(c.add)}·${jo(nm(c.add2), '을', '를')} 함께 얹어 주시면 하겠습니다.${c.fit ? ' 그중에 우리가 급한 자리 선수가 있거든요.' : ''}` : c.add ? `${jo(nm(c.add), '을', '를')} 얹어 주시면 하겠습니다.${c.fit ? ' 우리가 급한 자리 선수거든요.' : ''}` : c.cashAsk ? `현금 ${r1(c.cashAsk)}억을 더 얹어 주시면 하겠습니다.` : `${jo(nm(c.drop), '은', '는')} 빼고 하시죠. 그럼 합의합니다.`); this._ttSay(tt, 'sys', '역제안이 왔습니다 — 수락하면 바로 합의됩니다. 인내심 −6', 'info'); }
      const ended = this._ttRound(tt); return { ok: true, counter: c, ended };
    }
    return { ok: false, msg: '알 수 없는 행동입니다.' };
  };
  proto.ttAcceptCounter = function () { const tt = this._ttLive(); if (!tt || tt.state !== 'open' || !tt.counter) return { ok: false, msg: '수락할 역제안이 없습니다.' }; const c = tt.counter; tt.last = null; tt.round = Math.max(0, tt.round - 1); return this.ttPropose(c.give, c.get, c.cash); };
  proto.ttLeave = function () { const tt = this._ttLive(); if (!tt) return; if (tt.state === 'open') { this._ttSay(tt, 'me', '오늘은 여기까지 하겠습니다.'); this._ttSay(tt, 'sys', '협상을 마쳤습니다(결렬 아님).', 'info'); } this.S.tt = null; };
  proto.ttDeal = function () { const tt = this._ttLive(); return tt && tt.state === 'agreed' ? tt.deal : null; };

  /* 합의한 조건이면 실행 단계의 평가도 협상 평가를 쓴다. 현금은 실행 때 이동 */
  { const o = proto.evaluateTrade; proto.evaluateTrade = function (ai, give, get) {
    const X = this._pkExec; if (X && X.ai === ai && sameSet(X.gP, give) && sameSet(X.tP, get)) return X.ev;   // 지명권 거래 실행 중 선수 부분 이동
    const hasPk = give.some(isPk) || get.some(isPk);
    if (!this._ttIn) { const d = this.ttDeal(); if (d && this.S.tt.ai === ai && sameSet(d.give, give) && sameSet(d.get, get)) { const e = this._ttEval(ai, give, get, d.cash, this.S.tt); if (e.ok || e.vGive !== undefined || hasPk) return e; } }
    if (hasPk) { const why = this._pkRules(ai, give, get); return { ok: false, why: why || '지명권이 포함된 트레이드는 단장과 협상해 합의해야 실행할 수 있습니다.' }; }
    return o.apply(this, arguments);
  }; }
  { const o = proto.executeTrade; proto.executeTrade = function (ai, give, get) {
    const S = this.S, d = this.ttDeal(), mine = d && S.tt.ai === ai && sameSet(d.give, give) && sameSet(d.get, get), cash = mine ? d.cash : 0;
    if (mine && cash > this.ttCashMax() + 1e-9) return { ok: false, why: `현금 ${cash}억을 낼 여유자금이 없습니다.` };
    const gk = give.filter(isPk), tk = get.filter(isPk); let r;
    if (gk.length || tk.length) {
      if (!mine) return { ok: false, why: '지명권이 포함된 트레이드는 단장과 협상해 합의해야 실행할 수 있습니다.' };
      const ev = this._ttEval(ai, give, get, cash, S.tt); if (!ev.ok) return ev;   // 실행 직전 다시 검사(소유·연도·규칙)
      this._pkExec = { ai, gP: give.filter(x => !isPk(x)), tP: get.filter(x => !isPk(x)), ev, give, get };
      try { r = o.call(this, ai, this._pkExec.gP, this._pkExec.tP); } finally { this._pkExec = null; }
      if (r && r.ok) { for (const x of gk) this._pkSet(x, ai); for (const x of tk) this._pkSet(x, S.userTeam);
        if (this._news) this._news(`지명권 이동: ${[...gk.map(x => `${this._tiName(x)} → ${KO[ai]}`), ...tk.map(x => `${this._tiName(x)} → ${KO[S.userTeam]}`)].join(', ')}`); }
    } else r = o.apply(this, arguments);
    if (r && r.ok && mine) {
      if (cash > 0 && S.fin && S.fin.teams) { const fu = S.fin.teams[S.userTeam], fa = S.fin.teams[ai]; if (fu) fu.evCost = r1((fu.evCost || 0) + cash); if (fa) fa.evRev = r1((fa.evRev || 0) + cash); }
      S.ttHist = S.ttHist || {}; S.ttHist[ai] = (S.ttHist[ai] || 0) + 1;
      if (cash > 0 && this._news) this._news(`트레이드 현금 ${cash}억 지급 (${KO[ai]})`);
      S.tt = null; r.cash = cash;
    }
    return r;
  }; }
});
