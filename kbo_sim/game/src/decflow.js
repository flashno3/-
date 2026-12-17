/* KBO 감독 모드: 결정 흐름 정비(Stove Office 비교 차용 1)
 *  - 결정 마감: 열린 결정 소식은 원래 마감일(e.exp)이 지나면 기본 선택으로 자동 처리된다. 이제 '필수' 결정은 마감일에 진행을 멈춘다.
 *    마감일 = 그날을 진행하면 자동 처리되는 날(e.exp <= S.day). 멈추는 범위는 설정(S.decBlock): 'must'(필수만, 기본) · 'all'(모든 결정) · 'off'(멈추지 않음).
 *    '필수' = 선수단·이사회에 영향이 큰 종류(트레이드 요청·출전 불만·이사회 점검·선수 갈등·빈볼 시비·영구결번 심의 등) 또는 e.must.
 *    만료 없는(개막 전까지) 결정은 마감일에 멈추지 않는다(예전 그대로 시즌 전환 때 처리).
 *  - 멈춤은 UI 진행(진행 버튼·다음 중요 순간까지)에서만 건다(this.decUI). 자동 시뮬레이션·테스트·단장 위임 진행은 예전 그대로다.
 *  - 스태프에 위임: 결정 카드마다 '스태프에 위임'(추천 → 없으면 기본 선택으로 지금 처리)과
 *    '이 종류는 앞으로 위임'(S.evDeleg[type]) — 같은 종류의 새 결정은 생긴 날 바로 추천대로 처리되고 소식 한 줄만 남는다.
 *    위임 단위는 종류(type), 코치진 건의(dec)는 세부 종류별('dec:rest' 등). 감독 본인 거취·장기 계획·시즌 방향 선언·FA 보상 선택은 위임할 수 없다. 위임 결과는 직접 고른 것과 같은 규칙(resolveEvent)으로 처리된다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news } = LG.OFFC;
  const MUST = { 'dec:dir': 1, request: 1, grievance: 1, board: 1, conflict: 1, feud: 1, legend: 1, mgrk: 1, mgroffer: 1, mission: 1, posting: 1, military: 1, abroadret: 1 };
  const NODELEG = { 'dec:dir': 1, comp: 1, mgrk: 1, mgroffer: 1, mission: 1 };
  const POL = ['must', 'all', 'off'];
  proto.decPolicy = function () { const v = this.S.decBlock; return POL.includes(v) ? v : 'must'; };
  proto.setDecPolicy = function (v) { if (!POL.includes(v)) return false; this.S.decBlock = v; return true; };
  const keyOf = e => e.type === 'dec' && e.data && e.data.kind ? 'dec:' + e.data.kind : e.type;
  proto.decKey = function (e) { return e ? keyOf(e) : ''; };
  proto.decMust = function (e) { return !!(e && (e.must || MUST[keyOf(e)] || MUST[e.type])); };
  proto.decFinite = function (e) { return !!(e && e.exp < 1e8); };
  proto.decLeft = function (e) { return this.decFinite(e) ? Math.max(0, e.exp - this.S.day) : null; };
  /* 지금 마감이라 진행을 막는 결정들(정책 반영). comp는 별도 관문(compGate)이 있어 제외 */
  proto.decDue = function () {
    const S = this.S, pol = this.decPolicy(); if (pol === 'off' || (S.phase !== 'regular' && S.phase !== 'preseason')) return [];
    return this.eventsOpen().filter(e => e.type !== 'comp' && this.decFinite(e) && e.exp <= S.day && (pol === 'all' || this.decMust(e)));
  };
  proto.decCanDeleg = function (e) { return !!(e && !NODELEG[e.type] && !NODELEG[keyOf(e)]); };
  proto.decDelegTypes = function () { return Object.keys(this.S.evDeleg || {}).filter(k => this.S.evDeleg[k]); };
  /* 위임: 추천(없으면 기본) 선택으로 지금 처리. 복귀 콜업은 교체 대상이 없으면 2군 조절로 */
  proto.evDelegate = function (id, why) {
    const S = this.S, e = this.eventsOpen().find(x => x.id === id); if (!e) return { ok: false, msg: '처리할 수 없는 소식입니다.' };
    if (!this.decCanDeleg(e)) return { ok: false, msg: '이 결정은 감독이 직접 내려야 합니다.' };
    const k = this._evRecK(e), c = (e.choices || []).find(x => x.k === k), r = this.resolveEvent(e.id, k, true);
    if (r && r.ok !== false) { e.deleg = 1; const lab = c ? c.label.replace(/ \(.*\)$/, '') : k; e.delegLab = lab; if (why) news(this, `🤝 스태프 위임 — ${e.title}: '${lab}'로 처리했습니다.`); }
    return Object.assign({ k, label: c ? c.label : k }, r || {});
  };
  proto.evDelegType = function (type, on) { if (!type || NODELEG[type] || type === 'dec') return false; const S = this.S; S.evDeleg = Object.assign({}, S.evDeleg); if (on) S.evDeleg[type] = 1; else delete S.evDeleg[type]; return true; };
  /* 그날 생긴 결정 중 위임된 종류는 바로 처리(생긴 날 = 진행이 그날 멈추지 않게) */
  proto._decAutoDeleg = function () {
    const D = this.S.evDeleg; if (!D) return 0; let n = 0;
    for (const e of this.eventsOpen().slice()) if (D[keyOf(e)] && this.decCanDeleg(e)) { const r = this.evDelegate(e.id, true); if (r && r.ok !== false) n++; }
    return n;
  };
  /* evSeq 이후에 생긴 결정이 모두 위임으로 처리됐는가(진행 멈춤 판정용) */
  proto._evAllDeleg = function (evSeq) {
    const E = this.S.events; if (!E || !this.S.evDeleg) return false; const nw = E.list.filter(e => +String(e.id).slice(1) > evSeq);
    return nw.length > 0 && nw.every(e => e.status !== 'open' && e.deleg);
  };
  { const o = proto.playDay; proto.playDay = function () {
    if (this.decUI && this.decDue().length) return { status: 'decide', day: this.S.day, due: this.decDue().map(e => e.id) };
    const r = o.apply(this, arguments); try { this._decAutoDeleg(); } catch (x) { /* 진행 우선 */ } return r;
  }; }
  proto.decTerms = function () { return { must: Object.keys(MUST), nodeleg: Object.keys(NODELEG), policies: POL.slice() }; };
  /* 선택지 영향 범위(Stove Office 비교 차용 5): 선택지 이름·설명 문구에 적힌 효과를 분류해 표시용 태그로 만든다.
   *  문구에 적힌 것만 분류한다(규칙·확률을 새로 만들거나 숨은 효과를 드러내지 않음). 선수 수는 소식에 연결된 선수(data.pid·a·b·ids). */
  const SCOPE = [['money', '재정', /억|비용|수입|연봉|격려금|보너스|위약금|지원금/], ['team', '팀 전체', /팀 컨디션|분위기|선수단 전체|라커룸|팀 사기|선수단(?! 피로)/], ['board', '이사회·평판', /이사회|평판|지지도|여론/],
    ['fan', '팬', /팬|관중|인기/], ['train', '훈련·성장', /훈련|성장|육성|멘토|지도/], ['inj', '부상', /부상/], ['fat', '피로', /피로/], ['play', '경기력', /경기력|능력치|OVR|감각|컨디션 [+−-]/], ['loy', '충성도·불만', /(?<!팬 )충성도|불만|서운/]];
  proto.choiceScope = function (e, c) {
    if (!e || !c) return []; const txt = `${c.label || ''} ${c.hint || ''}`, out = [];
    if (/변화 없음/.test(txt) && !/[0-9]/.test((c.hint || '').replace(/변화 없음/g, ''))) return [{ k: 'none', lab: '변화 없음' }];
    const D = e.data || {}, pids = new Set([D.pid, D.a, D.b].concat(Array.isArray(D.ids) ? D.ids : []).filter(x => x && this.S.players[x]));
    for (const [k, lab, re] of SCOPE) if (re.test(txt)) out.push({ k, lab });
    if (e.type === 'dec' && this.wearDelta) { const dv = this.wearDelta(D.kind, c.k); if (dv && !out.some(x => x.k === 'fat')) out.push({ k: 'fat', lab: '피로' }); }
    if (pids.size && !out.some(x => x.k === 'team') && /선수|충성도|불만|면담|출전|기용|휴식|컨디션|훈련|지도|멘토|트레이드|이적|복귀/.test(txt)) out.unshift({ k: 'player', lab: `선수 ${pids.size}명` });
    const days = [...txt.matchAll(/([+−-]?)(\d+)일/g)].find(m => !m[1]); if (days) out.push({ k: 'dur', lab: `${days[2]}일` });   /* '+N일'(훈련 누적·회복 연장)은 기간이 아님 */ else if (/시즌|개막/.test(c.hint || '')) out.push({ k: 'dur', lab: '시즌' });
    return out;
  };
});
