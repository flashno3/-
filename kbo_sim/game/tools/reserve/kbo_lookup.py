# KBO 공식 선수 조회로 2027 신인·외국인의 등번호·생년월일·키·몸무게·선수ID 수집(이름 검색 → 구단·포지션·출생연도 일치만 채택)
import urllib.request, urllib.parse, re, html, time, json, sys
Q = json.load(open(sys.argv[1])); UA = {'User-Agent': 'Mozilla/5.0'}
TK = {'Eagles': '한화', 'Twins': 'LG', 'Landers': 'SSG', 'Bears': '두산', 'Heroes': '키움', 'Wiz': 'KT', 'Dinos': 'NC', 'Giants': '롯데', 'Lions': '삼성', 'Tigers': 'KIA'}
cache = {}; out = []
for q in Q:
    nm = q['name']
    if nm not in cache:
        s = urllib.request.urlopen(urllib.request.Request('https://www.koreabaseball.com/Player/Search.aspx?searchWord=' + urllib.parse.quote(nm), headers=UA), timeout=60).read().decode('utf-8'); rows = []
        for tr in re.findall(r'<tr>.*?</tr>', s, flags=re.S):
            cells = [html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, flags=re.S)]
            pid = re.search(r'playerId=(\d+)', tr); kind = 'Retire' if 'Retire' in tr else ('Futures' if 'Futures' in tr else 'Active')
            if len(cells) >= 6 and cells[1] == nm: rows.append({'no': cells[0], 'name': cells[1], 'team': cells[2], 'pos': cells[3], 'birth': cells[4], 'body': cells[5], 'school': cells[6] if len(cells) > 6 else '', 'pid': pid.group(1) if pid else None, 'kind': kind})
        cache[nm] = rows; time.sleep(0.25)
    rows = cache[nm]
    def posok(r):
        if q['kind'] == 'foreign': return (r['pos'] == '투수') == (q['pos'] == '투수')
        return r['pos'] == q['pos'] or (q['pos'] in ('투타겸업',) )
    c = [r for r in rows if r['kind'] != 'Retire' and r['team'] == TK[q['team']] and posok(r) and (not q.get('by') or r['birth'].startswith(str(q['by'])))]
    if q['kind'] == 'foreign' and not c: c = [r for r in rows if r['kind'] != 'Retire' and posok(r) and r['birth'][:4].isdigit() and int(r['birth'][:4]) >= 1985 and r['team'] not in TK.values()]   # 소속 칸이 전 소속(해외)으로 나오는 신규 외국인
    out.append({'q': q, 'match': c[0] if len(c) == 1 else None, 'n': len(c), 'cands': [r['team'] + ' ' + r['pos'] + ' ' + r['birth'] for r in rows][:5]})
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, indent=0)
ok = [x for x in out if x['match']]; print('조회', len(out), '일치', len(ok), '| 신인', sum(1 for x in ok if x['q']['kind'] == 'rookie'), '| 외국인', sum(1 for x in ok if x['q']['kind'] == 'foreign'))
for x in out:
    if not x['match']: print('  미일치', x['q']['kind'], x['q']['name'], x['q']['team'], x['q'].get('pos'), x['q'].get('by'), '후보', x['n'], x['cands'][:3])
