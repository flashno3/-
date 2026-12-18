/* 영구결번 통산 성적: 모든 실제 영구결번에 KBO 공식 통산이 있고, 이름이 같고, 통산 순위 데이터(kbo_alltime_2026)와 겹치는 값이 일치 */
const fs = require('fs'), assert = require('assert'); const LG = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js'); require(__dirname + '/src/club_history.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
const L = LG.League.create(base, 'Lions', 1), C = LG.CLUBS, AT = base.alltime, COL = { B: ['H', 'HR', 'RBI', 'SB'], P: ['W', 'SV', 'HLD', 'SO'] };
let tot = 0;
for (const t in C) for (const [no, nm] of C[t].ret) {
  const r = L.retCareer(t, no); ok(r, `${t} ${no} ${nm}: 통산 있음`); ok(r.name === nm, `${nm}: 이름 일치`); ok(r.first <= r.last && r.club >= 1 && r.G > 0, `${nm}: 기간·경기`); tot++;
  ok(/^https:\/\/www\.koreabaseball\.com\/Record\/Retire\/(Hitter|Pitcher)\.aspx\?playerId=\d+$/.test(r.url), `${nm}: 공식 기록 주소`);
  const line = L.retCareerLine(t, no); ok(line && !/undefined|NaN/.test(line.stat + line.span), `${nm}: 표시 문구`);
  for (const k of COL[r.kind]) { const c = AT[k === 'SO' ? 'SO' : k]; if (!c) continue; const x = c.list.find(y => y[1] === nm && +y[2] === +String(r[k]).replace(/,/g, '')); const any = c.list.find(y => y[1] === nm); if (any) ok(x, `${nm} ${k}: 통산 순위 데이터와 일치 (${r[k]} vs ${any[2]})`); }
}
ok(tot === 18, '실제 영구결번 18명 전원');
for (const t in C) for (const [no, nm, y] of C[t].ret) { const r = L.retCareer(t, no); ok(Number.isInteger(y) && y <= 2026 && y >= r.last - 1, `${nm}: 지정 연도 ${y} (마지막 시즌 ${r.last})`); }
console.log('retcareer tests ok', n);
