# 통산 순위 후보 선수의 KBO 공식 통산기록(정규시즌) 수집: 이름 검색 → 동명이인 모두 → 연도별 행 + 통산 행
import re, html, sys, json, os, urllib.request, urllib.parse, time
names = [x.strip() for x in open(sys.argv[1], encoding='utf-8') if x.strip() and not x.startswith('#')]
OUT = sys.argv[2]; db = json.load(open(OUT)) if os.path.exists(OUT) else {}
UA = {'User-Agent': 'Mozilla/5.0'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read().decode('utf-8')
def tables(s):
    out = []
    for tb in re.findall(r'<table.*?</table>', s, flags=re.S):
        out.append([[html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', r, flags=re.S)] for r in re.findall(r'<tr.*?</tr>', tb, flags=re.S)])
    return out
done = set(v['name'] for v in db.values())
for nm in names:
    if nm in done: continue
    s = get('https://www.koreabaseball.com/Player/Search.aspx?searchWord=' + urllib.parse.quote(nm))
    links = set(re.findall(r"href=['\"](/Record/(?:Retire/(?:Hitter|Pitcher)|Player/(?:HitterDetail|PitcherDetail)/Basic)\.aspx\?playerId=(\d+))['\"][^>]*>([^<]+)<", s))
    for path, pid, n2 in links:
        if n2.strip() != nm: continue
        kind = 'P' if 'Pitcher' in path else 'B'; retired = 'Retire' in path
        u = 'https://www.koreabaseball.com' + (path if retired else path.replace('/Basic.aspx', '/Total.aspx'))
        tb = [t for t in tables(get(u)) if t and t[0][:2] == ['연도', '팀명']]
        if not tb: print('no table', nm, u); continue
        hd = tb[0][0]; rows = [dict(zip(hd, r)) for r in tb[0][1:] if r and r[0] != '통산']
        tot = next((r for r in tb[0][1:] if r and r[0] == '통산'), None)
        tot = dict(zip(['연도'] + hd[2:], tot)) if tot else None   # 통산 행은 연도·팀 칸이 합쳐져 한 칸 적다
        db[pid] = {'name': nm, 'kind': kind, 'retired': retired, 'url': u, 'hd': hd, 'rows': rows, 'tot': tot}
        time.sleep(0.25)
    json.dump(db, open(OUT, 'w'), ensure_ascii=False)
print(len(db))
