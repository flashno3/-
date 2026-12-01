# 게임 데이터의 현역(2026) 통산기록(KBO 공식, kbo_career_*_2026.csv)을 후보 DB에 합친다(같은 playerId는 덮지 않음)
import csv, json, sys
db = json.load(open(sys.argv[1])); n = 0
for k, f in (('B', 'kbo_career_bat_2026.csv'), ('P', 'kbo_career_pit_2026.csv')):
    rows = list(csv.DictReader(l for l in open(sys.argv[2] + '/' + f, encoding='utf-8-sig') if not l.startswith('#')))
    by = {}
    for r in rows: by.setdefault(r['KBO_playerId'], []).append(r)
    for pid, rs in by.items():
        if pid in db: continue
        hd = ['연도', '팀명'] + [c for c in rs[0].keys() if c not in ('KBO_playerId', '선수명', '연도', '팀명')]
        db[pid] = {'name': rs[0]['선수명'], 'kind': k, 'retired': False, 'url': 'game/data/' + f, 'hd': hd, 'rows': [r for r in rs if r['연도'] != '통산'], 'tot': next((r for r in rs if r['연도'] == '통산'), None)}; n += 1
json.dump(db, open(sys.argv[3], 'w'), ensure_ascii=False); print('added', n, 'total', len(db))
