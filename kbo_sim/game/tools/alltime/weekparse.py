# 주간 예상 달성 기록(텍스트) → 개인 통산 마일스톤 행: 날짜, 항목, 기준, 선수, 팀, 현재, N번째
import re, sys, json, glob, os, csv
D = sys.argv[1]; meta = json.load(open(D + '/meta.json')); out = []; bad = []
CAT = {'안타': 'H', '홈런': 'HR', '타점': 'RBI', '득점': 'R', '도루': 'SB', '승': 'W', '세이브': 'SV', '홀드': 'HLD', '탈삼진': 'SO'}
MAX = {'H': 3000, 'HR': 600, 'RBI': 2000, 'R': 1700, 'SB': 600, 'W': 250, 'SV': 500, 'HLD': 250, 'SO': 2500}
MIN = {'H': 1000, 'HR': 100, 'RBI': 500, 'R': 500, 'SB': 100, 'W': 50, 'SV': 50, 'HLD': 50, 'SO': 500}
for k, m in meta.items():
    fp = f'{D}/{k}.txt'
    if not os.path.exists(fp): continue
    T = [x.strip() for x in open(fp, encoding='utf-8-sig') if x.strip()]
    dt = next((re.sub(r'\s', '', x) for x in T[:5] if re.match(r'^\d{4}\.\s*\d+\.\s*\d+', x)), None)
    if not dt: print('no date', k, T[:3]); continue
    y, mo, d = [int(v) for v in re.findall(r'\d+', dt)[:3]]
    try: i = next(j for j, x in enumerate(T) if '개인 예상기록' in x and '연속' not in x)
    except StopIteration: continue
    isC = lambda x: re.match(r'^(★\s*)?(통산\s*)?[\d,]+\s*\S', x) is not None and not re.match(r'^[\d,]+(\s+\d/3)?$', x)
    note = lambda x: re.match(r'^(\d+\s*번째|첫\s*번째|최다.*|통산\s*최다.*|최초.*|-)$', x)
    j = i + 1
    while j < len(T) and '연속' not in T[j] and not re.match(r'^3\.', T[j]):
        x = T[j]
        if isC(x):
            mm = re.match(r'^(★\s*)?(?:통산\s*)?([\d,]+)\s*(.+)$', x); thr = int(mm.group(2).replace(',', '')); cat = mm.group(3).strip(); j += 1; grp = []
            while j + 3 < len(T) and not isC(T[j]) and T[j] not in ('내용',) and '연속' not in T[j]:
                nm, tm, cur, rem = T[j:j + 4]; j += 4; nt = None
                if j < len(T) and note(T[j]): nt = T[j]; j += 1
                grp.append((nm, tm, cur, rem, nt))
            isn = lambda v: re.match(r'^[\d,]+(\s+\d/3)?$', v) is not None
            if not grp or not all(isn(g[2]) and isn(g[3]) and not isn(g[0]) for g in grp): bad.append((k, thr, cat)); continue   # 표 해석이 어긋난 묶음은 버린다(검증 지점에서 제외)
            N = next((g[4] for g in grp if g[4]), None)
            c = CAT.get(cat)
            if c and MIN[c] <= thr <= MAX[c]:
                for g in grp: out.append({'bdSe': k, 'date': f'{y:04d}-{mo:02d}-{d:02d}', 'cat': c, 'thr': thr, 'name': g[0], 'team': g[1], 'cur': g[2].replace(',', ''), 'rem': g[3], 'nth': ('1번째' if N and re.match(r'^첫', N) else re.sub(r'\s', '', N) if N else N)})
        else: j += 1
w = csv.DictWriter(open(sys.argv[2], 'w', newline='', encoding='utf-8'), fieldnames=['bdSe', 'date', 'cat', 'thr', 'name', 'team', 'cur', 'rem', 'nth']); w.writeheader(); w.writerows(sorted(out, key=lambda r: (r['date'], r['cat'], r['thr'])))
print(len(out), '버린 묶음', len(bad)); from collections import Counter; print(Counter(r['cat'] for r in out))
