/* KBO 감독 모드: 감독 배경 → 시작 조건(Stove Office 비교 차용 6)
 *  새 게임을 시작할 때 한 번 고른다(S.mgrBg = { k, y }). 장점·단점이 하나씩이며, 기존 값의 시작값만 조금 바꾼다(⚠ 크기는 게임 설정).
 *   - star(스타 선수 출신): 내 선수 전원 충성도 보정(loyAdj) +2 → 감독 지지도 +4, 골수 팬 +2 / 이사회 신뢰 −5
 *   - analyst(전력분석관 출신): 첫 시즌(시작 연도 오프시즌까지) 스카우트 1인당 관찰 한도 +1 / 내 선수 전원 loyAdj −1
 *   - farm(2군 감독 출신): 첫 시즌 팀 훈련 누적 타자·투수 각 +4일 / 골수 팬 −2
 *   - front(프런트 출신): 이사회 신뢰 +5 / 32세 이상 내 선수 loyAdj −2
 *   - coach(코치 경력): 보정 없음(기본)
 *  충성도 보정은 기존 규칙대로 새 시즌마다 옅어진다(_loyDecay). 배경은 시작 뒤 바꿀 수 없다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) factory(require('./league.js'));
  else factory(root.KBOLeague);
})(typeof self !== 'undefined' ? self : this, function (LG) {
  'use strict';
  const { proto, news, clamp } = LG.OFFC;
  const BG = {
    star: { ic: '⭐', n: '스타 선수 출신', sub: '현역 시절 스타로 이름을 날리고 은퇴', pro: ['선수단 충성도 +2', '골수 팬 +2'], con: ['이사회 신뢰 −5'], head: '스타 출신 감독 취임 — 팬들은 환영, 이사회는 \'경험 부족\' 우려' },
    analyst: { ic: '📊', n: '전력분석관 출신', sub: '구단 데이터팀장으로 10년', pro: ['첫 시즌 스카우트 관찰 +1'], con: ['선수단 충성도 −1'], head: '전력분석관 출신 감독 — "숫자로 이기는 야구" 선언, 선수단은 반신반의' },
    farm: { ic: '🌱', n: '2군 감독 출신', sub: '퓨처스에서 유망주를 길러 냄', pro: ['첫 시즌 팀 훈련 +4일'], con: ['골수 팬 −2'], head: '퓨처스 사령탑, 1군 지휘봉 — 육성 기대 속 "낯선 이름" 반응도' },
    front: { ic: '🏢', n: '프런트 출신', sub: '운영팀장·단장 보좌를 거침', pro: ['이사회 신뢰 +5'], con: ['베테랑(32세+) 충성도 −2'], head: '프런트 출신 감독 선임 — 이사회 신임 두텁지만 고참들은 거리 두기' },
    coach: { ic: '🧢', n: '코치 경력', sub: '여러 구단에서 코치 생활', pro: [], con: [], head: '코치 경력 감독 취임 — 무난한 선택이라는 평가' }
  };
  const ORDER = ['star', 'analyst', 'farm', 'front', 'coach'];
  const K = { starLoy: 2, starFan: 2, starTrust: -5, anaObs: 1, anaLoy: -1, farmDays: 4, farmFan: -2, frontTrust: 5, frontLoy: -2, vetAge: 32 };
  proto.mgrBgList = function () { return ORDER.map(k => Object.assign({ k }, BG[k])); };
  proto.mgrBgTerms = function () { return Object.assign({}, K); };
  proto.mgrBg = function () { const b = this.S.mgrBg; return b && BG[b.k] ? Object.assign({ k: b.k, y: b.y }, BG[b.k]) : null; };
  const loy = (p, d) => { p.loyAdj = clamp((p.loyAdj || 0) + d, -15, 15); };
  /* 효과 적용(새 게임에서 한 번). 이미 정했으면 거부 */
  proto.setMgrBg = function (k) {
    const S = this.S; if (!BG[k]) return false; if (S.mgrBg) return false; const t = S.userTeam, f = S.fin && S.fin.teams && S.fin.teams[t], ps = this.players(t);
    const fan = d => { if (this.fanBase) { const F = this.fanBase(t); F.c = Math.max(0, Math.round((F.c + d) * 10) / 10); } };
    const trust = d => { if (f && f.trust !== undefined) f.trust = clamp(Math.round((f.trust + d) * 10) / 10, 0, 100); };
    if (k === 'star') { for (const p of ps) loy(p, K.starLoy); fan(K.starFan); trust(K.starTrust); }
    else if (k === 'analyst') { for (const p of ps) loy(p, K.anaLoy); }
    else if (k === 'farm') { if (this._trainAcc) { const a = this._trainAcc(); a.total += K.farmDays; a.B.all = (a.B.all || 0) + K.farmDays; a.P.all = (a.P.all || 0) + K.farmDays; } fan(K.farmFan); }
    else if (k === 'front') { trust(K.frontTrust); for (const p of ps) if (p.age >= K.vetAge) loy(p, K.frontLoy); }
    S.mgrBg = { k, y: S.year };
    if (k !== 'coach') news(this, `감독 배경: ${BG[k].n} — ${BG[k].pro.concat(BG[k].con).join(' · ')}`);
    if (this.story) try { this.story('career', `취임 — ${BG[k].head}`, 2); } catch (e) { /* 이야기 기록 실패는 시작에 영향 없음 */ }
    return true;
  };
  /* 분석관 출신: 첫 시즌 스카우트 관찰 한도 +1 */
  const oCap = proto.scoutCap;
  if (oCap) proto.scoutCap = function (s) { const v = oCap.apply(this, arguments), b = this.S.mgrBg; return b && b.k === 'analyst' && this.S.year <= b.y ? v + K.anaObs : v; };
  /* 미리보기: 같은 리그 상태에서 적용 전후 값(적용 뒤 원래대로 되돌린다) */
  proto.mgrBgPreview = function (k) {
    const S = this.S, t = S.userTeam, f = S.fin && S.fin.teams && S.fin.teams[t], ps = this.players(t), fans0 = S.fans === undefined ? 0 : S.fans[t] === undefined ? 1 : 2, F = this.fanBase ? this.fanBase(t) : null;
    const read = () => { const h = this.hierarchy ? this.hierarchy(t) : null, a = this._trainAcc ? this._trainAcc() : null; return { trust: f ? f.trust : null, sup: h ? h.all : null, lead: h ? h.lead : null, fan: F ? F.c : null, train: a ? (a.B.all || 0) : 0 }; };
    const noTrait = ps.filter(p => p.trait === undefined).map(p => p.id), snap = JSON.stringify({ loy: ps.map(p => [p.id, p.loyAdj === undefined ? '__u' : p.loyAdj]), trust: f ? f.trust : null, fan: F ? F.c : null, acc: S.trainAcc || null, bg: S.mgrBg || null, news: S.news ? S.news.length : 0, story: S.story ? JSON.stringify(S.story).length : 0 });
    const before = read(), news0 = S.news ? S.news.slice() : null, story0 = S.story !== undefined ? JSON.parse(JSON.stringify(S.story)) : undefined; delete S.mgrBg; this.setMgrBg(k); const after = read();
    const o = JSON.parse(snap); for (const [id, v] of o.loy) { const p = S.players[id]; if (v === '__u') delete p.loyAdj; else p.loyAdj = v; } for (const id of noTrait) delete S.players[id].trait;   /* 읽기 중 처음 정해진 성격(traitOf 캐시)도 되돌린다 */
    if (f) f.trust = o.trust; if (F) F.c = o.fan; if (o.acc) S.trainAcc = o.acc; else delete S.trainAcc; if (o.bg) S.mgrBg = o.bg; else delete S.mgrBg; if (news0) S.news = news0; if (story0 === undefined) delete S.story; else S.story = story0;
    if (fans0 === 0) delete S.fans; else if (fans0 === 1) delete S.fans[t];   /* 읽기 중 처음 만들어진 팬 기본값도 되돌린다 */
    return { before, after };
  };
});
