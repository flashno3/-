# 2024~2026 주간 예상 달성 기록 첨부 다운로드 → dl/<bdSe>.<ext>
import re, html, sys, json, os, urllib.request, time
L = json.load(open(sys.argv[1])); D = sys.argv[2]; os.makedirs(D, exist_ok=True)
sel = {k: t for k, t in L.items() if re.match(r'\s*(2024|2025|2026)', t)}
meta = {}
for k, t in sorted(sel.items(), key=lambda x: int(x[0])):
    s = urllib.request.urlopen(urllib.request.Request('https://www.koreabaseball.com/Record/Expectation/WeekView.aspx?bdSe=' + k, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read().decode('utf-8')
    f = re.findall(r"href='(/Common/FileDownload\.ashx\?file=[^']+)'", s)
    if not f: meta[k] = {'title': t, 'file': None}; continue
    ext = os.path.splitext(urllib.request.unquote(f[0]))[1].lower() or '.bin'
    b = urllib.request.urlopen(urllib.request.Request('https://www.koreabaseball.com' + f[0], headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()
    open(f'{D}/{k}{ext}', 'wb').write(b); meta[k] = {'title': t, 'file': f'{k}{ext}'}; time.sleep(0.3)
json.dump(meta, open(D + '/meta.json', 'w'), ensure_ascii=False, indent=0); print(len(meta), sum(1 for v in meta.values() if v['file']))
