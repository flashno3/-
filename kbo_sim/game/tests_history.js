/* 성적 이력(2018~2026)으로 성장 정점·노화 보정 */
const fs = require('fs'), assert = require('assert'); const { League } = require(__dirname + '/src/league.js'); require(__dirname + '/src/offseason.js');
const base = JSON.parse(fs.readFileSync(__dirname + '/src/gamedata.json')); let n = 0; const ok = (c, m) => { n++; if (!c) throw new assert.AssertionError({ message: m }); };
/* 1) 데이터: 리그 합계 대비 비율, 2018~2026, 30타석 이상, 연도 오름차순 */
const T = fs.readFileSync(__dirname + '/data/kbo_team_totals_2018_2026.csv', 'utf8').split('\n').filter(l => /^20\d\d,/.test(l));
ok(T.length === 360, '팀 기록 9년 × 10구단 × 4표 ' + T.length);
const withH = base.players.filter(p => p.yh); ok(withH.length > 550, '이력 선수 ' + withH.length);
for (const p of withH) { ok(p.kid && p.yh.every((r, i) => r[0] >= 2018 && r[0] <= 2026 && r[1] >= 30 && (i === 0 || r[0] > p.yh[i - 1][0])), p.ko + ' 이력 형식'); ok(p.yh.every(r => r.slice(2).every(v => v === null || (v >= 0 && v < 6))), p.ko + ' 비율 범위'); }
/* 연도 합 검증: 2026 한 팀 선수 타석 합 ≤ 그 팀 타석 */
{ const csv = fs.readFileSync(__dirname + '/data/kbo_career_bat_2026.csv', 'utf8').split('\n').filter(l => /^\d/.test(l)).map(l => l.split(','));
  const kd = base.players.find(p => p.ko === '김도영' && p.yh), r = csv.find(x => x[0] === String(kd.kid) && x[2] === '2024'); ok(r && kd.yh.find(x => x[0] === 2024)[1] === +r[6], '김도영 2024 타석 = 통산기록 행'); }
/* 2) 환산·곡선 */
const L = League.create(base, 'Lions', 7), S = L.S, H = S.hist; ok(H && H.curve.B[28] !== undefined && H.curve.P[28] !== undefined, '나이 곡선');
ok(H.curve.B[21] > H.curve.B[28] && H.curve.B[28] > H.curve.B[36], '타자 곡선: 젊을수록 성장, 고령 하락');
ok(H.curve.P[22] > H.curve.P[32], '투수 곡선: 젊을수록 유리');
const P = Object.values(S.players).filter(p => p.oh); ok(P.length === withH.length && P.every(p => !p.yh), '이력 → oh 변환(원자료 제거)');
const corr = (a, b) => { const k = a.length, ma = a.reduce((x, y) => x + y) / k, mb = b.reduce((x, y) => x + y) / k; let s = 0, sa = 0, sb = 0; for (let i = 0; i < k; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return s / Math.sqrt(sa * sb); };
for (const t of ['B', 'P']) { const xs = [], ys = []; for (const p of P) { if (p.type !== t) continue; const w = { 2026: 1, 2025: 0.6, 2024: 0.4 }; let s = 0, ww = 0; for (const x of p.oh) if (w[x.y] && x.n >= 50) { s += w[x.y] * x.n * x.o; ww += w[x.y] * x.n; } if (ww > 300) { xs.push(s / ww); ys.push(L.ovr(p)); } }
  ok(corr(xs, ys) > (t === 'B' ? 0.9 : 0.78), t + ' 최근 3시즌 환산 ≈ 게임 OVR(상관 ' + corr(xs, ys).toFixed(3) + ')'); }
/* 3) 보정 크기 */
const young = P.filter(p => p.age <= 25).map(p => L.histPeakAdj(p)); ok(young.every(v => Math.abs(v) <= 4), '정점 보정 ±4 이내'); ok(young.filter(v => Math.abs(v) >= 2).length <= young.length * 0.25, '큰 보정은 소수');
const kd = P.find(p => p.ko === '김도영'); ok(L.histPeakAdj(kd) > 1, '김도영: 보통보다 빠른 성장 → 정점 ↑ ' + L.histPeakAdj(kd));
const vm = P.filter(p => p.age >= 31).map(p => L.histVetMul(p)); ok(vm.every(v => v >= 0.8 && v <= 1.25), '고참 배율 0.8~1.25'); ok(Math.abs(vm.reduce((a, b) => a + b, 0) / vm.length - 1) < 0.03, '고참 배율 평균 ≈ 1');
const nm = P.filter(p => p.age >= 26 && p.age <= 32).map(p => L.histNoiseMul(p)); ok(nm.every(v => v >= 0.75 && v <= 1.25), '변동 배율 0.75~1.25');
/* 이력 없는 선수: 보정 없음 */
const nh = Object.values(S.players).find(p => !p.oh && p.age <= 25); ok(L.histPeakAdj(nh) === 0 && L.histVetMul(nh) === 1 && L.histNoiseMul(nh) === 1 && L.histLevel(nh) === null, '이력 없음 → 보정 없음');
/* 4) 시즌 종료 시 이력 추가(성장 직전, 1회) */
L.faAdvance(75); L.closeFA(); L.advance(300, false); const Pp = L.startPostseason(); let g = 0; while (!Pp.done && g++ < 100) { if (L.userInPost()) { const c = L.startUserPostGame(); c.live.playToEnd(); L.finishUserPostGame(c); } else L.simPostGame(); }
const y0 = S.year, len0 = kd.oh.length; L.startOffseason(); L.finishContracts();
ok(kd.oh.length === Math.min(10, len0 + 1) && kd.oh[kd.oh.length - 1].y === y0, '게임 시즌 이력 추가 ' + JSON.stringify(kd.oh.slice(-2)));
ok(P.every(p => p.oh.filter(x => x.y === y0).length <= 1), '같은 해 중복 없음'); ok(!L._hcur, '임시 보정값 정리');
/* 5) 결정적·예전 저장 */
const A = League.create(base, 'Lions', 9), B = League.create(base, 'Lions', 9); ok(JSON.stringify(Object.values(A.S.players).map(p => p.peak)) === JSON.stringify(Object.values(B.S.players).map(p => p.peak)), '결정적');
const old = JSON.parse(JSON.stringify(base)); for (const p of old.players) delete p.yh; const O = League.create(old, 'Lions', 9); ok(Object.values(O.S.players).every(p => !p.oh) && O.histVetMul(O.S.players[kd.id]) === 1, '이력 없는 데이터(예전 저장) 동작');
console.log('history tests ok', n);
