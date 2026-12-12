# KBO 역대 통산 순위 데이터(장기 A)

산출물: `game/data/kbo_alltime_2026.csv`(게임이 읽음), `game/data/kbo_milestone_check_2024_2026.csv`(검증 지점).

## 출처(모두 KBO 공식 홈페이지, 2026-12-01 수집)
- 선수 통산기록(정규시즌): 은퇴 선수 `Record/Retire/(Hitter|Pitcher).aspx?playerId=…`, 현역 `Record/Player/(Hitter|Pitcher)Detail/Total.aspx?playerId=…`
  (현역 2026 명단 선수는 `game/data/kbo_career_*_2026.csv`와 합침 — 겹치는 50명 9개 항목 불일치 0)
- 주간 예상 달성 기록(`Record/Expectation/WeekList.aspx`) 2024~2026 첨부 84건 — 표의 '역대 N번째'

## 완전성 검증
후보 명단(이름 검색 → 동명이인 전부)만으로 순위를 만들면 빠진 선수가 있을 수 있다.
주간 예상 달성 기록의 'X 통산 M 달성 시 역대 N번째'는 그 날짜에 M 이상인 선수가 N−1명이라는 공식 숫자다.
후보 명단으로 같은 날짜 인원을 세어(현역은 전 시즌 말·이번 시즌 말 사이 범위, 같은 문서의 미달 선수 제외) 일치 여부를 본다.
항목별로 **가장 높은 불일치 기준보다 큰 검증 기준(기준선)** 이상만 수록 — 그 위로는 모든 검증 지점이 일치(빠진 선수 없음).
연도별 합 = 통산 행(KBO 제공) 확인. 표 해석이 어긋난 문서 묶음(302개)은 검증 지점에서 뺐다.

| 항목 | 기준선 | 인원(2026 종료) |
|---|---|---|
| 안타 | 1,700 | 41 |
| 홈런 | 250 | 23 |
| 타점 | 1,000 | 27 |
| 득점 | 900 | 39 (게임에서는 미사용: 엔진이 선수별 득점을 세지 않음) |
| 도루 | 300 | 14 |
| 승 | 110 | 23 |
| 세이브 | 110 | 18 |
| 홀드 | 120 | 12 |
| 탈삼진 | 1,100 | 31 |

## 재현
```
python3 -I weeklist.py weeklist.json            # 목록
python3 -I weekdl.py weeklist.json wk           # 2024~2026 첨부(.doc)
soffice --headless --convert-to "txt:Text (encoded):UTF8" wk/*.doc   (wk 안에서)
python3 -I weekparse.py wk ms.csv
python3 -I alltime_fetch.py cands.txt alltime.json
python3 -I merge_active.py alltime.json ../../data all2.json
python3 -I alltime_check.py all2.json ms.csv    # cut.json 생성
python3 -I export.py all2.json cut.json ms.csv ../../data
```
