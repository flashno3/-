# 영구결번 선수 KBO 정규시즌 통산 성적 → game/data/kbo_retired_numbers_2026.csv
# 입력: alltime_fetch.py 로 모은 KBO 공식 통산기록 JSON(여러 개 가능). 동명이인은 해당 구단(옛 이름 포함) 소속 시즌이 가장 많은 선수로 고른다.
# 사용: python3 -I retired_export.py out.csv db1.json [db2.json ...]
import json, sys, csv
RET = [('Bears', 54, '김영신'), ('Bears', 21, '박철순'), ('Twins', 41, '김용수'), ('Twins', 9, '이병규'), ('Twins', 33, '박용택'), ('Landers', 26, '박경완'),
       ('Eagles', 35, '장종훈'), ('Eagles', 21, '송진우'), ('Eagles', 23, '정민철'), ('Eagles', 52, '김태균'), ('Tigers', 18, '선동열'), ('Tigers', 7, '이종범'),
       ('Giants', 11, '최동원'), ('Giants', 10, '이대호'), ('Lions', 22, '이만수'), ('Lions', 10, '양준혁'), ('Lions', 36, '이승엽'), ('Lions', 21, '오승환')]
CLUB = {'Bears': {'OB', '두산'}, 'Twins': {'MBC', 'LG'}, 'Landers': {'SK', 'SSG'}, 'Eagles': {'빙그레', '한화'}, 'Tigers': {'해태', 'KIA'}, 'Giants': {'롯데'}, 'Lions': {'삼성'}}
db = {}
for f in sys.argv[2:]: db.update(json.load(open(f)))
out = []
for t, no, nm in RET:
    cs = [(sum(1 for r in v['rows'] if r.get('팀명') in CLUB[t]), k, v) for k, v in db.items() if v['name'] == nm and v['tot'] and v['rows']]
    cs.sort(key=lambda x: -x[0]); assert cs and cs[0][0] > 0, nm
    if len(cs) > 1: assert cs[0][0] > cs[1][0], ('동명이인 구분 불가', nm)
    n, pid, v = cs[0]; T = v['tot']; ys = [int(r['연도']) for r in v['rows'] if r.get('연도', '').isdigit()]
    clubYs = [int(r['연도']) for r in v['rows'] if r.get('팀명') in CLUB[t]]
    row = dict(team=t, no=no, name=nm, playerId=pid, kind=v['kind'], first=min(ys), last=max(ys), clubSeasons=len(set(clubYs)), G=T['G'], url=v['url'])
    if v['kind'] == 'B': row.update(AVG=T['AVG'], H=T['H'], HR=T['HR'], RBI=T['RBI'], SB=T['SB'])
    else: row.update(ERA=T['ERA'], W=T['W'], L=T['L'], SV=T['SV'], HLD=T['HLD'], IP=T['IP'], SO=T['SO'])
    out.append(row)
cols = ['team', 'no', 'name', 'playerId', 'kind', 'first', 'last', 'clubSeasons', 'G', 'AVG', 'H', 'HR', 'RBI', 'SB', 'ERA', 'W', 'L', 'SV', 'HLD', 'IP', 'SO', 'url']
with open(sys.argv[1], 'w', encoding='utf-8', newline='') as fo:
    fo.write('# 출처: KBO 공식 기록실 은퇴 선수 통산기록(정규시즌, Record/Retire/(Hitter|Pitcher).aspx). 2026-12-01 수집(김영신은 2026-12-16). KBO 밖(MLB·NPB) 기록은 포함하지 않음.\n')
    w = csv.DictWriter(fo, fieldnames=cols); w.writeheader(); [w.writerow(r) for r in out]
print(len(out))
