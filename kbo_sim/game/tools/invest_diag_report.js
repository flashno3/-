/* 진단 결과 분석: 같은 시드 짝 비교(설정 − 미투자) 평균 ± 표준오차, 비용 대비 효용 */
const fs = require('fs'), D = '' + (process.argv[2] || __dirname + '/diag/') + '';
const load = c => { try { return JSON.parse(fs.readFileSync(D + c + '.json', 'utf8')).out; } catch (e) { return null; } };
const base = load('none'), b0 = load('scout0');
const ms = a => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n, sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, n - 1)); return [m, sd / Math.sqrt(n)]; };
const f = ([m, se], d = 1) => `${m >= 0 ? '+' : ''}${m.toFixed(d)} ± ${se.toFixed(d)}`;
// 억/WAR: 게임 FA 시장 요구 연봉 기준
const { League } = require(__dirname + '/../src/league.js'); require(__dirname + '/../src/offseason.js');
const L = League.create(JSON.parse(fs.readFileSync(__dirname + '/../src/gamedata.json')), 'Eagles', 1); const fa = Object.values(L.S.players).filter(p => p.team in L.S.teams && !p.foreign && L.war(p) >= 1 && p.age >= 27);   /* 리그 전체(자격 연령대) 시장 요구 연봉 기준 */
const perWar = fa.reduce((a, p) => a + L.askSalary(p), 0) / fa.reduce((a, p) => a + L.war(p), 0);
console.log(`시장 가격: FA 요구 연봉 합 / WAR 합 = ${perWar.toFixed(2)}억/WAR (국내 27세 이상 WAR≥1 선수 ${fa.length}명) · 1승 ≈ 1 WAR 가정`);
const COST = { train_t: 52, train: 52, med: 52, farm: 52, fan: 64, scout: 52 }, UP = 0.05;
for (const c of ['train', 'train_t', 'med', 'farm', 'fan', 'scout']) {
  const x = load(c), ref = c === 'scout' ? b0 : c === 'train_t' ? load('none_t') : base; if (!x || !ref) { console.log(c, '결과 없음'); continue; }
  const pair = k => x.map((r, i) => r[k] - ref[i][k]).filter(v => !isNaN(v));
  const w = ms(pair('w')), op = ms(pair('op')), inj = ms(pair('injDays')), gr = ms(pair('grow')), att = ms(pair('att'));
  const yearly = COST[c] / 10 + COST[c] * UP;   // 10년 상각 + 유지비
  const val = w[0] * perWar + op[0];
  console.log(`\n■ ${c} (3단계 누적 ${COST[c]}억, 연 환산 비용 ${yearly.toFixed(1)}억 = 10년 상각 ${(COST[c] / 10).toFixed(1)} + 유지비 ${(COST[c] * UP).toFixed(1)})`);
  console.log(`  승수 ${f(w)} · 영업이익 ${f(op)}억 · 주전급 부상 이탈 ${f(inj, 0)}일 · 젊은 선수 성장 합 ${f(gr)} OVR · 관중 ${f(att, 0)}명`);
  if (c === 'scout') { const e = ms(pair('err')), pk = ms(pair('pickPeak')); console.log(`  추정 오차 ${f(e, 2)} · 지명 선수 실제 정점 평균 ${f(pk, 2)} (스카우트 ${x[0].nScout}명 vs ${ref[0].nScout}명)`); }
  console.log(`  연간 가치(승수×시장가격 + 이익) ≈ ${val.toFixed(1)}억 vs 연 비용 ${yearly.toFixed(1)}억 → 비율 ${(val / yearly).toFixed(2)} (성장분·지명분은 다음 해 이후 가치라 미포함)`);
}
