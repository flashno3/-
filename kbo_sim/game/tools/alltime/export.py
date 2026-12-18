# 검증된 통산 순위 → game/data/kbo_alltime_2026.csv, 검증 지점 → game/data/kbo_milestone_check_2024_2026.csv
import json, csv, sys, re
db = json.load(open(sys.argv[1])); cut = json.load(open(sys.argv[2])); ms = sys.argv[3]; OUT = sys.argv[4]
KIND = {'H': 'B', 'HR': 'B', 'RBI': 'B', 'R': 'B', 'SB': 'B', 'W': 'P', 'SV': 'P', 'HLD': 'P', 'SO': 'P'}
num = lambda v: int(v.replace(',', '')) if re.match(r'^-?[\d,]+$', v or '') else 0
rows = []
for c, k in KIND.items():
    L = []
    for pid, p in db.items():
        if p['kind'] != k: continue
        v = sum(num(r.get(c, '0')) for r in p['rows'])
        if v >= cut[c]:
            yrs = [r for r in p['rows'] if r['연도'].isdigit()]; last = max(yrs, key=lambda r: int(r['연도'])) if yrs else None
            L.append((v, p['name'], pid, 'Y' if p['retired'] else 'N', last['연도'] if last else '', last['팀명'] if last else ''))
    L.sort(key=lambda x: (-x[0], x[1]))
    for i, x in enumerate(L): rank = 1 + sum(1 for y in L if y[0] > x[0]); rows.append([c, cut[c], rank, x[2], x[1], x[0], x[3], x[4], x[5]])
with open(OUT + '/kbo_alltime_2026.csv', 'w', newline='', encoding='utf-8') as f:
    f.write('# 출처: KBO 공식 기록실 선수 통산기록(정규시즌) — 은퇴 선수 Record/Retire/(Hitter|Pitcher).aspx, 현역은 kbo_career_*_2026.csv와 같은 선수 상세 통산기록, 2026-12-01 수집.\n')
    f.write('# 완전성 검증: KBO 주간 예상 달성 기록(2024~2026, 84건)의 "역대 N번째"와 후보 명단 인원을 대조해 모든 검증 지점이 일치하는 기준(기준선) 이상 선수만 수록 — 기준선 이상은 빠진 선수가 없다. 은퇴=2026 시즌 종료 기준 KBO 은퇴선수 페이지 여부(현역 명단의 선수는 N)\n')
    w = csv.writer(f); w.writerow(['항목', '기준선', '순위', 'KBO_playerId', '선수명', '통산', '은퇴', '마지막연도', '마지막팀']); w.writerows(rows)
print(len(rows))
