# kbo_lookup_2027.csv 의 선수 ID로 KBO 선수 상세(퓨처스/1군)에서 투타유형을 가져와 열 추가
import csv, re, html, sys, time, urllib.request
p = sys.argv[1]; lines = open(p, encoding='utf-8').read().split('\n'); head = [l for l in lines if l.startswith('#')]; rows = list(csv.reader([l for l in lines if l and not l.startswith('#')]))
UA = {'User-Agent': 'Mozilla/5.0'}; hd = rows[0]
if '투타' not in hd: hd.append('투타')
for r in rows[1:]:
    pid, kind, pos = r[7], r[9], r[0]
    pitch = None; out = ''
    for path in (['/Futures/Player/PitcherDetail.aspx', '/Futures/Player/HitterDetail.aspx'] if kind == 'Futures' else ['/Record/Player/PitcherDetail/Basic.aspx', '/Record/Player/HitterDetail/Basic.aspx']):
        s = urllib.request.urlopen(urllib.request.Request('https://www.koreabaseball.com' + path + '?playerId=' + pid, headers=UA), timeout=60).read().decode('utf-8'); t = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s)))
        m = re.search(r'포지션:\s*[^()]*\(([좌우양]투[좌우양]타)\)', t)
        if m: out = m.group(1); break
        time.sleep(0.2)
    if len(r) < len(hd): r.append(out)
    else: r[len(hd) - 1] = out
    print(r[1], out); time.sleep(0.2)
with open(p, 'w', newline='', encoding='utf-8') as f:
    for h in head: f.write(h + '\n')
    f.write('# 투타: KBO 선수 상세(퓨처스 /Futures/Player/*Detail.aspx, 1군 /Record/Player/*Detail/Basic.aspx)의 포지션 칸, 2026-12-03 조회\n')
    csv.writer(f).writerows(rows)
