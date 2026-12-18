# KBO 기록실 팀 기록(타격 Basic1·2, 투수 Basic1·2) 정규시즌 연도별 구단 행 수집 → kbo_team_totals_2018_2026.csv
import re, html, sys, urllib.request, urllib.parse, http.cookiejar, time, csv
OUT = sys.argv[1]; YRS = range(2018, 2027)
PAGES = ['Hitter/Basic1', 'Hitter/Basic2', 'Pitcher/Basic1', 'Pitcher/Basic2']
CJ = http.cookiejar.CookieJar(); OP = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(CJ)); UA = {'User-Agent': 'Mozilla/5.0'}
def get(u, data=None):
    r = urllib.request.Request(u, data=urllib.parse.urlencode(data).encode() if data else None, headers=UA); return OP.open(r, timeout=60).read().decode('utf8')
def form(s):
    d = {m[0]: html.unescape(m[1]) for m in re.findall(r'<input[^>]*type="hidden"[^>]*name="([^"]+)"[^>]*value="([^"]*)"', s)}
    for n in re.findall(r'<input[^>]*type="hidden"[^>]*name="([^"]+)"', s): d.setdefault(n, '')
    return d
def table(s):
    t = re.findall(r'<table.*?</table>', s, re.S)[0]
    th = [re.sub(r'<[^>]+>', '', x).strip() for x in re.findall(r'<th[^>]*>(.*?)</th>', t, re.S)]
    rows = [[html.unescape(re.sub(r'<[^>]+>', '', x)).strip() for x in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)] for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S)]
    return th, [r for r in rows if len(r) == len(th)]
def sel_opts(s, nm):
    m = re.search(r'<select[^>]*name="' + re.escape(nm) + r'"[^>]*>(.*?)</select>', s, re.S); return re.findall(r'<option[^>]*value="([^"]*)"[^>]*>([^<]*)<', m.group(1))
out = []
for pg in PAGES:
    u = 'https://www.koreabaseball.com/Record/Team/' + pg + '.aspx'
    for y in YRS:
        s = get(u); SN = [n for n in re.findall(r'<select[^>]*name="([^"]+)"', s) if n.endswith('ddlSeason')][0]; SR = [n for n in re.findall(r'<select[^>]*name="([^"]+)"', s) if n.endswith('ddlSeries')][0]
        ser = [v for v, t in sel_opts(s, SR) if 'KBO 정규시즌' in t][0]
        d = form(s); d[SN] = str(y); d[SR] = ser; d['__EVENTTARGET'] = SN; s2 = get(u, d)
        sel = re.search(r'<select[^>]*name="' + re.escape(SN) + r'".*?<option[^>]*selected="selected"[^>]*value="(\d+)"', s2, re.S)
        sel = sel or re.search(r'<select[^>]*name="' + re.escape(SN) + r'".*?<option selected="selected" value="(\d+)"', s2, re.S)
        th, rows = table(s2); assert sel and sel.group(1) == str(y), (pg, y, sel and sel.group(1)); assert len(rows) == 10, (pg, y, len(rows))
        for r in rows: out.append({'연도': y, '페이지': pg, **dict(zip(th, r))})
        print(pg, y, len(rows), file=sys.stderr); time.sleep(0.4)
keys = []
for r in out:
    for k in r:
        if k not in keys: keys.append(k)
with open(OUT, 'w', encoding='utf-8-sig', newline='') as f:
    f.write('# 출처: KBO 공식 기록실 팀 기록(https://www.koreabaseball.com/Record/Team/Hitter/Basic1.aspx 등 타격 Basic1·2, 투수 Basic1·2), KBO 정규시즌 2018~2026, 2026-12-15 수집. 검증: 조회 연도 선택값 일치·연도별 10개 구단\n')
    w = csv.DictWriter(f, keys); w.writeheader(); w.writerows(out)
print('rows', len(out))
