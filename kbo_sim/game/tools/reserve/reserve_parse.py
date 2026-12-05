# KBO 2027년 보류선수 명단(xlsx) → CSV(구단, 위치, 성명, 비고). 구단 블록의 '인원 : N명'과 파싱 인원을 대조한다.
import openpyxl, sys, re, csv
wb = openpyxl.load_workbook(sys.argv[1], data_only=True); out = []; chk = []
TEAMS = {'삼성 라이온즈': 'Lions', 'KT 위즈': 'Wiz', 'KIA 타이거즈': 'Tigers', 'LG 트윈스': 'Twins', '두산 베어스': 'Bears', 'SSG 랜더스': 'Landers', '롯데 자이언츠': 'Giants', 'NC 다이노스': 'Dinos', '한화 이글스': 'Eagles', '키움 히어로즈': 'Heroes'}
for ws in wb.worksheets:
    rows = [list(r) for r in ws.iter_rows(values_only=True)]; ncol = max(len(r) for r in rows)
    # 블록 시작: 구단명 셀. 같은 행에 구단이 둘(좌우)일 수 있다
    team_at = {}  # (row, group) -> team
    cur = {}; pos = {}
    for i, r in enumerate(rows):
        r = r + [None] * (ncol - len(r)); cells = [str(c).strip() if c is not None else '' for c in r]
        hits = [(j, TEAMS[c]) for j, c in enumerate(cells) if c in TEAMS]
        if hits:
            for j, t in hits:
                n = next((int(re.search(r'(\d+)', x).group(1)) for x in cells[j:j + 6] if x.startswith('인원')), None)
                g0 = (j // 3) * 3 if ncol > 6 else 0   # 열 묶음 시작
                # 9열 시트: 한 구단이 0~5열(투수·야수) 또는 다른 배치 — 구단명 위치로 묶음 범위를 정한다
                cur[(g0)] = t; chk.append([t, n]); 
            for g in list(pos.keys()): pos[g] = None
            continue
        if cells[0] == '위치' or not any(cells): continue
        for g in range(0, ncol, 3):
            p, nm, note = cells[g:g + 3]
            if not nm: continue
            if p: pos[g] = p
            # 이 묶음이 속한 구단: 가장 가까운 왼쪽 구단 블록
            owner = None
            for k in sorted(cur):
                if k <= g: owner = cur[k]
            out.append([owner, pos.get(g), nm, note])
    # 다음 시트를 위해 초기화
w = csv.writer(open(sys.argv[2], 'w', newline='', encoding='utf-8')); w.writerow(['구단', '위치', '성명', '비고']); w.writerows(out)
from collections import Counter; c = Counter(x[0] for x in out)
for t, n in chk: print(t, '공시', n, '파싱', c.get(t), '일치' if c.get(t) == n else '불일치')
print('합계', sum(c.values()), Counter(x[1] for x in out))
