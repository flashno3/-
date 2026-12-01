# 후보 명단 완전성 검증: 주간 예상 달성 기록의 '역대 N번째'(그 날짜 기준 이미 달성한 선수 N−1명)와 후보 명단으로 센 인원을 비교
import json, csv, sys, re
from collections import defaultdict
db = json.load(open(sys.argv[1])); ms = list(csv.DictReader(open(sys.argv[2], encoding='utf-8')))
COL = {'H': 'H', 'HR': 'HR', 'RBI': 'RBI', 'R': 'R', 'SB': 'SB', 'W': 'W', 'SV': 'SV', 'HLD': 'HLD', 'SO': 'SO'}
KIND = {'H': 'B', 'HR': 'B', 'RBI': 'B', 'R': 'B', 'SB': 'B', 'W': 'P', 'SV': 'P', 'HLD': 'P', 'SO': 'P'}
num = lambda v: int(v.replace(',', '')) if re.match(r'^-?[\d,]+$', v or '') else 0
bad = []
for pid, p in db.items():   # 연도별 합 = 통산
    if not p['tot']: continue
    for c in COL:
        if KIND[c] != p['kind'] or c not in p['hd']: continue
        s = sum(num(r.get(c, '0')) for r in p['rows']); t = num(p['tot'].get(c, '0'))
        if s != t: bad.append((p['name'], pid, c, s, t))
print('연도 합≠통산', bad[:10], len(bad))
def endtot(p, c, y):   # y년 시즌 종료 시점 통산
    return sum(num(r.get(c, '0')) for r in p['rows'] if r['연도'].isdigit() and int(r['연도']) <= y)
# 같은 날짜 문서에서 '아직 미달'로 나온 선수(이름)
below = defaultdict(set)
for r in ms: below[(r['date'], r['cat'], int(r['thr']))].add(r['name'])
res = []; seen = set()
for r in ms:
    if not r['nth'] or not re.match(r'^\d+번째$', r['nth']): continue
    key = (r['date'], r['cat'], int(r['thr']))
    if key in seen: continue
    seen.add(key); d, c, M = key; Y = int(d[:4]); N = int(r['nth'][:-2]) - 1
    lo = hi = 0; amb = []
    for pid, p in db.items():
        if p['kind'] != KIND[c]: continue
        a, b = endtot(p, c, Y - 1), endtot(p, c, Y)
        if a >= M: lo += 1; hi += 1
        elif b >= M and p['name'] not in below[key]: hi += 1; amb.append(p['name'])
    res.append((c, M, d, N, lo, hi, amb))
ok = [x for x in res if x[4] <= x[3] <= x[5]]; ng = [x for x in res if not (x[4] <= x[3] <= x[5])]
print('검증 지점', len(res), '일치(범위 안)', len(ok), '불일치', len(ng))
for x in sorted(ng, key=lambda x: (x[0], -x[1]))[:60]: print('  ', x[0], x[1], x[2], '공식', x[3], '후보', x[4], '~', x[5], x[6][:4])
print('--- 상위권(공식 N−1 ≤ 30) 불일치: 항목별 기준 최댓값 1건씩')
best = {}
for x in res:
    if x[3] <= 30 and not (x[4] <= x[3] <= x[5]): best.setdefault((x[0], x[1]), x)
for k in sorted(best, key=lambda k: (k[0], -k[1])): x = best[k]; print('  ', x[0], x[1], x[2], '공식', x[3], '후보', x[4], '~', x[5], x[6][:4])
print('--- 상위권 일치 최저 기준(항목별)')
low = {}
for x in res:
    if x[4] <= x[3] <= x[5]: low[x[0]] = min(low.get(x[0], 10**9), x[1])
print(low)
print('--- 항목별 검증 깊이: 이 기준 이상에서는 모든 검증 지점이 일치')
for c in KIND:
    xs = sorted([x for x in res if x[0] == c], key=lambda x: -x[1]); depth = None; n = 0
    for x in xs:
        if not (x[4] <= x[3] <= x[5]): break
        depth = x[1]; n += 1
    first_bad = next((x for x in xs if not (x[4] <= x[3] <= x[5])), None)
    print(' ', c, '검증 통과 최저 기준', depth, f'({n}개 지점)', '첫 불일치', first_bad[:6] if first_bad else None)
print('--- 검증된 기준선(가장 높은 불일치 기준보다 큰, 검증 지점이 있는 가장 낮은 기준) · 2026 종료 기준 인원')
cut = {}
for c in KIND:
    xs = [x for x in res if x[0] == c]; badmax = max([x[1] for x in xs if not (x[4] <= x[3] <= x[5])], default=0)
    okth = sorted(set(x[1] for x in xs if x[1] > badmax)); cut[c] = okth[0] if okth else None
    n = sum(1 for p in db.values() if p['kind'] == KIND[c] and cut[c] and endtot(p, c, 2026) >= cut[c])
    print(' ', c, '불일치 최고', badmax, '→ 기준선', cut[c], '인원', n, '검증 지점', sum(1 for x in xs if cut[c] and x[1] >= cut[c]))
json.dump(cut, open('cut.json', 'w'))
