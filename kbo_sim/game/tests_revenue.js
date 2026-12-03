/* 수익형 투자 분리(로드맵 B): 좌석·프리미엄석(객단가·좌석), MD·식음(1인당 사업 수입), 팬 경험·마케팅(관중) — 구단 상황별 회수 기간 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const mk = t => League.create(base, t, 1);
// 1) 투자 안 하면 이전과 같다
{ const L = mk('Eagles'), t = 'Eagles', v = L.finPreview(t); ok(!v.mdInv && L.investSeat().p === 0 && L.investMDRate() === 0, '기본 0'); ok(L.investProjects().seat && L.investProjects().md && L.investRows().length === 7, '프로젝트 7개'); }
// 2) 좌석: 객단가↑·좌석↓, MD: 사업 수입↑, AI 구단 영향 없음
{ const L = mk('Eagles'), t = 'Eagles', v0 = L.finPreview(t), o0 = L.finPreview('Lions'), cap0 = L.finCap(t); const I = L._inv(true); I.eff.seat = 3; const v1 = L.finPreview(t);
  ok(L.finCap(t) < cap0 && v1.gate > v0.gate, `좌석 3단계: 좌석 ${cap0}→${L.finCap(t)}, 입장 ${v0.gate.toFixed(1)}→${v1.gate.toFixed(1)}`); ok(L.finPreview('Lions').gate === o0.gate, 'AI 구단 영향 없음');
  I.eff.md = 2; const v2 = L.finPreview(t); ok(v2.mdInv > 0 && Math.abs(v2.other - v1.other - v2.mdInv) < 1e-6 && Math.abs(v2.op - v1.op - v2.mdInv) < 1e-6, 'MD 사업 수입이 기타 수입·손익에 같은 금액으로 반영 ' + v2.mdInv.toFixed(2)); }
// 3) 구단 상황별 최선: 꽉 찬 구장(한화)은 좌석·MD가 마케팅보다 빨리 회수, 빈 구장(NC)은 마케팅이 좌석보다 빨리 회수
{ const yrs = (t, k) => { const L = mk(t); return L.investPayback(k).years || 999; };
  ok(yrs('Eagles', 'seat') < yrs('Eagles', 'fan') && yrs('Eagles', 'md') < yrs('Eagles', 'fan'), `한화: 좌석 ${yrs('Eagles', 'seat')}·MD ${yrs('Eagles', 'md')} < 마케팅 ${yrs('Eagles', 'fan')}`);
  ok(yrs('Dinos', 'fan') < yrs('Dinos', 'seat'), `NC: 마케팅 ${yrs('Dinos', 'fan')} < 좌석 ${yrs('Dinos', 'seat')}`);
  for (const t of ['Eagles', 'Lions', 'Twins', 'Dinos', 'Heroes', 'Landers', 'Wiz', 'Giants', 'Tigers', 'Bears']) { const b = Math.min(yrs(t, 'fan'), yrs(t, 'seat'), yrs(t, 'md')); ok(b >= 2.5 && b <= 7, `${t} 1단계 최선 회수 ${b}시즌(목표 3~6 근처)`); } }
// 4) 체감: 상위 단계일수록 회수 기간이 길다
{ const L = mk('Eagles'), I = L._inv(true); let prev = 0; for (let lv = 0; lv < 5; lv++) { if (lv) I.eff.md = lv; const y = L.investPayback('md').years; ok(y > prev, `MD ${lv + 1}단계 회수 ${y}`); prev = y; } }
// 5) 시즌 정산: MD 추가 수입이 실제 경기마다 쌓이고 결산 매출에 들어간 뒤 0으로
{ const L = mk('Eagles'), S = L.S, I = L._inv(true); I.eff.md = 3; L.advance(30, false); const f = S.fin.teams.Eagles; ok(f.mdAcc > 0, '경기마다 누적 ' + f.mdAcc.toFixed(2));
  L.advance(200, false); const P = L.startPostseason(); let k = 0; while (!P.done && k++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  const pre = L.finPreview('Eagles'); L.startOffseason(); const row = S.fin.hist[S.fin.hist.length - 1].teams.Eagles; ok(f.mdAcc === 0 && row.other >= pre.other - 0.2, `결산 반영 후 초기화(기타 ${row.other})`); }
// 6) 표시: 다음 단계 회수 기간 문구, 읽기 전용(상태 불변)
{ const L = mk('Landers'), j = JSON.stringify(L.S.fin.teams.Landers), s = L.investEstimate('md', 1); ok(/회수 약 <b>[\d.]+시즌<\/b>/.test(s), s); ok(JSON.stringify(L.S.fin.teams.Landers) === j && !L.S.invest, '추정은 상태를 바꾸지 않음'); }
// 7) 저장·불러오기
{ const L = mk('Eagles'); L._inv(true).eff.seat = 2; const L2 = League.fromJSON(JSON.parse(JSON.stringify(L.S))); ok(L2.investSeat().p > 0 && L2.finCap('Eagles') === L.finCap('Eagles'), '저장 후 유지'); }
console.log('revenue tests ok', n);
