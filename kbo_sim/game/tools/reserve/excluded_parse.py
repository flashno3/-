# KBO 2027년 보류선수 명단 제외 선수(docx 표) → CSV(구단, 위치, 성명). 구단별 인원 칸과 대조.
import zipfile, re, sys, csv, html
x = zipfile.ZipFile(sys.argv[1]).read('word/document.xml').decode('utf-8'); rows = []
for tr in re.findall(r'<w:tr[ >].*?</w:tr>', x, flags=re.S):
    cells = []
    for tc in re.findall(r'<w:tc>.*?</w:tc>', tr, flags=re.S):
        paras = [''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', p)) for p in re.findall(r'<w:p[ >].*?</w:p>', tc, flags=re.S)]
        cells.append(' '.join(html.unescape(p).strip() for p in paras if p.strip()))
    rows.append(cells)
KT = {'삼성': 'Lions', 'KT': 'Wiz', 'KIA': 'Tigers', 'LG': 'Twins', '두산': 'Bears', 'SSG': 'Landers', '롯데': 'Giants', 'NC': 'Dinos', '한화': 'Eagles', '키움': 'Heroes'}
out = []
for r in rows:
    if r and r[0] in KT:
        t = KT[r[0]]; n = int(re.search(r'\d+', r[5]).group()); got = 0
        for k, c in zip(['투수', '포수', '내야수', '외야수'], r[1:5]):
            for nm in c.split():
                if nm != '-': out.append([t, k, nm]); got += 1
        print(t, n, got, '일치' if n == got else '불일치')
csv.writer(open(sys.argv[2], 'w', newline='', encoding='utf-8')).writerows([['구단', '위치', '성명']] + out); print('합계', len(out))
