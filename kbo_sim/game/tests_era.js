/* 시대 변화: 가상 규정 효과는 엔진 리그 기준값에만(능력치·평가 불변) · 효과 크기 · 발표 주기·상한 · 끄면 실제 환경 · 연대기·시대 이름 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
// 1) 엔진 기준값만 바뀜
{ const L = League.create(base, 'Bears', 5), S = L.S, p = Object.values(S.players).find(q => q.type === 'B' && q.active), o0 = L.ovr(p), w0 = L.war(p);
  const d0 = L._engData(false).modes.g.league_bat; ok(d0 === S.calib.lb, '배율 1이면 원래 기준값 그대로');
  L.era().fx.hr = 1.1; const d1 = L._engData(false).modes.g.league_bat; ok(d1.hr < S.calib.lb.hr && d1.k === S.calib.lb.k && S.calib.lb === d0, '홈런 기준값만 조정·원본 불변');
  ok(L.ovr(p) === o0 && L.war(p) === w0, '능력치·WAR 평가 불변'); L.setEraOn(false); ok(L._engData(false).modes.g.league_bat === S.calib.lb, '끄면 실제 환경'); }
// 2) 효과 크기: 같은 시드, 홈런 ×1.15 vs 끔
{ const hrOf = on => { const L = League.create(base, 'Bears', 9), S = L.S; if (on) L.era().fx.hr = 1.15; else L.setEraOn(false); L.faAdvance(75); L.closeFA(); L.advance(300, false); let h = 0, pa = 0; for (const id in S.stats.bat) { h += S.stats.bat[id].HR || 0; pa += S.stats.bat[id].PA || 0; } return h / pa; };
  const a = hrOf(false), b = hrOf(true), r = b / a; console.log('  타석당 홈런', a.toFixed(4), '→', b.toFixed(4), '배율', r.toFixed(3)); ok(r > 1.07 && r < 1.25, '홈런 ×1.15 설정 → 실제 ' + r.toFixed(3)); }
// 3) 발표: 2029 오프시즌부터, 다음 시즌 적용, 상한
{ const L = League.create(base, 'Bears', 5), S = L.S; S.phase = 'offseason'; S.year = 2028; ok(L._eraAnnounce() === null, '2028엔 발표 없음');
  for (let y = 2029; y < 2080; y++) { S.year = y; L._eraAnnounce(); } const E = L.era();
  ok(E.rules.length >= 8 && E.rules[0].y === 2030, '첫 규정 2030 적용 · 개수 ' + E.rules.length);
  ok(E.rules.every((r, i) => i === 0 || (r.y - E.rules[i - 1].y >= 4 && r.y - E.rules[i - 1].y <= 6)), '4~6년 주기');
  ok(['hr', 'k', 'bb'].every(k => E.fx[k] >= 0.85 && E.fx[k] <= 1.15), '누적 배율 상한 ' + JSON.stringify(E.fx));
  ok((S.lgnews || []).some(x => x.cat === '규정' && /가상/.test(x.head)), '가상 표시 소식');
  const M = League.create(base, 'Bears', 5); M.setEraOn(false); M.S.year = 2030; ok(M._eraAnnounce() === null, '끄면 발표 없음'); }
// 4) 연대기·시대 이름
{ const L = League.create(base, 'Bears', 5), S = L.S; L.faAdvance(75); L.closeFA(); L.advance(300, false); const P = L.startPostseason(); let g = 0; while (!P.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
  L.startOffseason(); const r = S.chron[S.chron.length - 1]; ok(r.y === S.year && r.champ === P.champion && r.rg > 3 && r.rg < 7 && r.hrg > 0.3 && r.hrg < 2, '연대기 한 줄 ' + JSON.stringify(r).slice(0, 160));
  S.chron = [2027, 2028, 2029, 2030, 2031].map((y, i) => ({ y, champ: i < 3 ? 'Tigers' : 'Bears', rg: 4.5 + i * 0.3, hrg: 1 })); L._eraName(S.chron); ok(S.eras[0].name === 'KIA 왕조 · 타고투저 시대' || /KIA 왕조/.test(S.eras[0].name), '시대 이름 ' + S.eras[0].name); }
console.log('era tests ok', n);
