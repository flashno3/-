"""감독 모드용 선수 데이터 생성: ratings_game_pk.json(3시즌 블렌딩 + 저출전 타자 사전평균 보정 PT_ALPHA=0.25) + 수비·포지션 → game/src/gamedata.json
시작 시점은 2027 시즌 직전(나이 +1). 값은 원본 그대로 두고 필요한 필드만 추린다."""
import re, json,os,math
D=os.path.dirname(os.path.abspath(__file__))+'/'
J=lambda f:json.load(open(D+f,encoding='utf8'))
R=J('ratings_game_pk.json');F=J('fielding.json');DEF=J('defense_parsed.json')['D'];POS=J('positions.json');PK=J('parks.json')['blend']
POSMAP={'포수':'C','1루수':'1B','2루수':'2B','유격수':'SS','3루수':'3B','좌익수':'LF','중견수':'CF','우익수':'RF'}
LAST={'Matt Davidson 데이비슨':'Heroes','Ju-suk Ha 하주석':'Tigers','Ah-seop Son 손아섭':'Bears','Seung Min Ryu 류승민':'Bears','Jeong-bum Lee 이정범':'Wiz','Hyeong-beom Lee 이형범':'Eagles'}
TEAMS=['Bears','Dinos','Eagles','Giants','Heroes','Landers','Lions','Tigers','Twins','Wiz']
KOFIX={'Ariel Jurado':'후라도'}   # 영문 표기 → 한글 표기 보정
kor=lambda n:KOFIX.get(n,n.split()[-1])
NOAGE=[]
def age27(x):
    try: return int(x['age'])+1
    except ValueError:
        NOAGE.append(x['name']); return 28   # 원본 나이 공란: 2026 기준 27세로 가정 -> 2027 시즌 28세
players=[];bnames=set()
for x in R['batters']:
    if POS[x['key']]==['P']: continue
    d=DEF.get(x['key'],{});gs={POSMAP[k]:v['GS'] for k,v in d.items() if k in POSMAP}
    outs={POSMAP[k]:v['outs'] for k,v in d.items() if k in POSMAP}
    if outs: pos=max(outs,key=outs.get)
    else:
        pl=[q for q in POS[x['key']] if q not in('P','DH')]
        pos={'OF':'LF'}.get(pl[0],pl[0]) if pl else 'DH'
    starts=x['PA']/4.15
    if gs and sum(gs.values())<0.35*starts: pos='DH'        # 수비 출전이 거의 없는 지명타자형(예: 최형우 좌익수 6경기)
    fr={k:{'range':v['range'],'err_reg':v['err_reg']} for k,v in F['players'].get(x['key'],{}).items() if gs.get(k,0)>=15 or k==pos}   # 출전 0~소수 경기의 자리표시 값 제외
    cs=F['catchers'].get(x['key'],{}).get('cs_reg')
    team=LAST.get(x['name'],x['team']);assert team in TEAMS,(x['name'],team)
    bnames.add(x['name'])
    players.append({'id':'B%d'%(len(players)+1),'type':'B','name':x['name'],'ko':kor(x['name']),'team':team,'age':age27(x),'p':x['p'],'pos':pos,'gs':gs,'fr':fr,'cs':cs,'PA':x['PA'],'G':x['G']})
for x in R['pitchers']:
    if x['name'] in bnames and x['IP']<5: continue          # 투수로 잠깐 나온 야수
    team=LAST.get(x['name'],x['team']);assert team in TEAMS,(x['name'],team)
    players.append({'id':'P%d'%(len(players)+1),'type':'P','name':x['name'],'ko':kor(x['name']),'team':team,'age':age27(x),'p':x['p'],
        'GS':x['GS'],'G':x['G'],'IP':x['IP'],'ipgs':x['ip_per_start'],'role':x['role'],'stamina':x['r'].get('stamina',40)})

# 실제 투타 정보: 퓨처스 선수등록 명단(사용자 제공)에서 이름+포지션군(투수/타자)+나이(±1)로 매칭. 소속이 다르면 건너뛴다.
def load_hands():
    f=D+'game/data/futures_roster_2026.txt'
    if not os.path.exists(f): return 0,[],[]
    TM={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','히어로즈':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    hit=0;skip=[];miss=[]
    for l in open(f,encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        t,g,n,h,b,_,_=l.strip().split('|');ty='P' if g=='P' else 'B';y=int(b[:4])
        c=[p for p in players if p['ko']==n and p['type']==ty and abs((2026-y)-p['age'])<=1]
        if len(c)>1 and t in TM: c=[p for p in c if p['team']==TM[t]] or c
        if not c: miss.append((t,n));continue
        if len(c)>1 or (t in TM and c[0]['team']!=TM[t]): skip.append((t,n,[p['team'] for p in c]));continue
        p=c[0];p['throws']={'우':'R','좌':'L'}[h[0]];p['bats']={'우':'R','좌':'L','양':'S'}[h[2]];hit+=1
    return hit,skip,miss
HITS,SKIP,MISS=load_hands()

# ---------------------------------------------------------------------------
# 퓨처스 타자: 2026 퓨처스 기록(사용자 제공)을 1군 능력치 척도로 환산해 2군 선수로 추가.
# 환산: 1군 레이팅이 있는 겹치는 선수(PA>=40)로 'rating ~ 퓨처스 수축 비율' 회귀(PA 가중)를 구해 적용한다.
#  - 퓨처스 비율은 1군과 같은 사전 표본(ratings.py의 N)으로 퓨처스 리그 평균 쪽으로 수축
#  - 상무·울산 소속 선수는 원소속 구단을 몰라 게임에 넣지 않고 별도 파일에 보관
#  - 포지션 세부(1B/2B/3B/SS, LF/CF/RF)·수비 능력·나이(명단에 없는 경우)는 데이터가 없어 추정값(posEst/ageEst)
MILORG={}   # 이름 -> (원소속 한글, 입대 yyyy-mm, 전역 예정 연월 인덱스)
def load_mil():
    f=D+'game/data/military_2026.txt'
    if not os.path.exists(f): return
    for l in open(f,encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        n,t,enl,_,_=l.strip().split('|');y,m=map(int,enl.split('.'));ym=y*12+(m-1)+18   # 18개월 복무
        MILORG[n]=({'히어로즈':'고양','키움':'고양'}.get(t,t),enl,ym)   # ym = 연*12+(월-1): 전역 월
DISCH={}   # 2026.11 전역해 원소속에 복귀한 선수: 이름 -> 원소속(한글)
for l in (open(D+'game/data/military_discharged_2026.txt',encoding='utf8') if os.path.exists(D+'game/data/military_discharged_2026.txt') else []):
    if l.strip() and not l.startswith('#'):
        n,t,_=l.strip().split('|');DISCH[n]={'히어로즈':'고양','키움':'고양'}.get(t,t)
load_mil()
FUT_TM={'울산':'Whales','한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','고양':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
FNs={'k':60,'bb':120,'hbp':240,'hr':170,'babip':820,'xbh':400,'sba':150}
def eff_team(r):   # 상무 선수는 원소속(알려진 경우)으로 매칭
    if r['team']=='상무':
        if r['name'] in MILORG: return MILORG[r['name']][0]
        if r['name'] in DISCH: return DISCH[r['name']]
    return r['team']
def mark_mil(p,r):
    t,enl,ym=MILORG[r['name']];p['milTeam']=FUT_TM[t];p['milReturn']=ym;p['milFrom']=enl;p['team']='MIL'
# 퓨처스 → 1군 레이팅 보강: 24~26 1군 합계 표본이 작은 선수(타자 150타석·투수 100이닝 미만)에 한해 퓨처스 환산값을 정보량 가중으로 섞는다.
#  - 합계는 2026·2025·2024 1군 기록(이름·나이로 연결, 모호하면 제외). 레이팅의 1군 정보량 = 시즌 가중(1·0.6·0.4) 표본 + 사전 표본(N)
#  - 퓨처스 정보량 = 0.5 × 퓨처스 표본(리그 수준 차이 할인), 환산값은 겹치는 선수 회귀(기울기 감쇠)로 1군 척도에 맞춘 값
#  - 기준선에서 비중이 0이 되도록 (1 − 합계/기준) 테이퍼. 최소 퓨처스 표본: 타자 50타석·투수 60타자(≈15이닝). 투수는 삼진·볼넷만(나머지는 퓨처스 예측력 없음)
BLEND={'B':[],'P':[]}
FUT_EFF=0.5
def _career_idx(pit):
    d={}
    for y in (2026,2025,2024):
        ix={}
        for r in J(('pitching_' if pit else 'batting_')+str(y)+'.json'): ix.setdefault(r['name'],[]).append(r)
        d[y]=ix
    return d
def _career(m,pit,idx):
    try: a26=int(m['age'])-1
    except (ValueError,TypeError): return None
    tot=0.0;wn=0.0
    for y,w in ((2026,1.0),(2025,0.6),(2024,0.4)):
        c=[r for r in idx[y].get(m['name'],[]) if str(r['age'])==str(a26-(2026-y))]
        if len(c)>1: return None
        if c:
            v=(c[0]['outs']/3.0,c[0]['TBF']) if pit else (c[0]['PA'],c[0]['PA'])
            tot+=v[0];wn+=w*v[1]
    return tot,wn
def blend_fut(ov,fit,shr,pit):
    idx=_career_idx(pit);th=100 if pit else 150;mn=60 if pit else 50;Ns=FPNs if pit else FNs
    for r in ov:
        m=r['m'];cr=_career(m,pit,idx);fs=r['BF'] if pit else r['PA']
        if not cr or cr[0]>=th or fs<mn: continue
        taper=1-cr[0]/th;ch={}
        for s in (['k','bb'] if pit else list(fit)):
            pf=fit[s]['my']+fit[s]['b']*(shr(r,s)-fit[s]['mx']);lam=taper*FUT_EFF*fs/(FUT_EFF*fs+cr[1]+Ns[s])
            new=(1-lam)*m['p'][s]+lam*pf;ch[s]=(m['p'][s],new);m['p'][s]=new
        BLEND['P' if pit else 'B'].append((m['ko'],m['team'],round(cr[0],1),fs,{s:(round(a,4),round(c,4)) for s,(a,c) in ch.items()}))
def load_alias():
    """드래프트 명단의 '현재이름 (이전이름)' 표기에서 개명 선수를 읽는다 → {현재이름: [(이전이름, 지명 당시 추정 출생연도)]}. 2024 기록(이전 이름)과 2026 명단·퓨처스(현재 이름)가 한 사람으로 이어지도록 쓴다."""
    import csv,re
    f=D+'game/data/draft_2002_2027.csv';al={}
    if not os.path.exists(f): return al
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        m=re.match(r'^([가-힣]{2,4})\s*\(([가-힣]{2,4})\)$',r['선수'].strip())
        if not m or m.group(1)==m.group(2): continue
        toks=r['이력'].split('-');univ=any(re.search(r'대$',t) for t in toks[1:]) and not any('중퇴' in t for t in toks)
        al.setdefault(m.group(1),[]).append((m.group(2),int(r['연도'])-(23 if univ else 19)))
    return al
ALIAS=load_alias()
RENAMED=[]   # 개명 병합 기록(검증·보고용)
def alias_cands(by,name,team):
    """이름 그대로 못 찾았을 때 개명 전 이름으로 같은 팀 선수를 찾는다. 흔한 이름이 겹쳐 다른 사람을 합치지 않도록 지명 당시 나이와 현재 나이가 맞는 선수만 인정(±3세)."""
    out=[]
    for old,by_ in ALIAS.get(name,[]):
        out+=[p for p in by.get(old,[]) if p['team']==team and abs((2027-p['age'])-by_)<=3]
    return out
def apply_rename(p,new):
    old=p['ko']
    if old==new: return
    p['aka']=(p.get('aka') or [])+[old];p['name']=p['name'].replace(old,new) if old in p['name'] else new;p['ko']=new;RENAMED.append((old,new,p['team']))

def futures_hitters(players):
    f=D+'game/data/futures_bat_2026.txt'
    if not os.path.exists(f): return None
    rows=[]
    for l in open(f,encoding='utf8'):
        if l.startswith('#') or not l.strip(): continue
        t=l.split();team,g,pid,name=t[:4];v=[float(x) if '.' in x else int(x) for x in t[4:]]
        _,G,PA,AB,_r,H,B2,B3,HR,RBI,SB,BB,HBP,SO,_,_=v
        rows.append(dict(team=team,g=g,pid=pid,name=name,G=G,PA=PA,AB=AB,H=H,B2=B2,B3=B3,HR=HR,SB=SB,BB=BB,HBP=HBP,SO=SO))
    # 명단(생년·투타)
    ros={}
    rf=D+'game/data/futures_roster_2026.txt'
    for l in open(rf,encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        t,g,n,h,b,_,_=l.strip().split('|');ros[(('고양' if t=='히어로즈' else t),n,'P' if g=='P' else g)]=(b,h)
    def obs(r):
        bip=r['AB']-r['SO']-r['HR'];hnh=r['H']-r['HR'];b1=r['H']-r['B2']-r['B3']-r['HR']
        return {'k':(r['SO'],r['PA']),'bb':(r['BB'],r['PA']),'hbp':(r['HBP'],r['PA']),'hr':(r['HR'],r['PA']),'babip':(hnh,bip),'xbh':(r['B2']+r['B3'],hnh),'sba':(r['SB']/0.745,b1+r['BB']+r['HBP'])}
    lg={s:sum(obs(r)[s][0] for r in rows)/sum(obs(r)[s][1] for r in rows) for s in FNs}
    shr=lambda r,s:(obs(r)[s][0]+lg[s]*FNs[s])/(obs(r)[s][1]+FNs[s])
    # 1군 선수와 매칭(이름+같은 소속팀). 겹치는 선수는 1군 레이팅을 그대로 쓴다.
    byname={}
    for p in players:
        if p['type']=='B': byname.setdefault(p['ko'],[]).append(p)
    used=set();ov=[];new=[];unassigned=[]
    for r in rows:
        c=[p for p in byname.get(r['name'],[]) if p['team']==FUT_TM.get(eff_team(r)) and p['id'] not in used]
        if not c: c=[p for p in alias_cands(byname,r['name'],FUT_TM.get(eff_team(r))) if p['id'] not in used]   # 개명 선수
        if c:
            apply_rename(c[0],r['name']) if c[0]['ko']!=r['name'] else None
            used.add(c[0]['id']);r['m']=c[0];ov.append(r)
            if r['team']=='상무' and r['name'] in MILORG: mark_mil(c[0],r)
        elif eff_team(r) in FUT_TM: new.append(r)
        else: unassigned.append(r)
    fit={}
    for s in ['k','bb','hr','babip','xbh','sba']:
        pts=[(shr(r,s),r['m']['p'][s],r['PA']) for r in ov if r['PA']>=40]
        W=sum(w for _,_,w in pts);mx=sum(w*x for x,_,w in pts)/W;my=sum(w*y for _,y,w in pts)/W
        sxx=sum(w*(x-mx)**2 for x,_,w in pts);sxy=sum(w*(x-mx)*(y-my) for x,y,w in pts)
        fit[s]=dict(mx=mx,my=my,b=sxy/sxx,n=len(pts))
    blend_fut(ov,fit,shr,False)
    lgB=R['league_bat']
    out=[]
    import hashlib
    def h01(key):
        return int(hashlib.md5(key.encode()).hexdigest()[:8],16)/0xffffffff
    for r in new:
        p={s:fit[s]['my']+fit[s]['b']*(shr(r,s)-fit[s]['mx']) for s in fit}
        p['hbp']=shr(r,'hbp')*lgB['hbp']/lg['hbp'];p['tri']=lgB['tri'];p['sbp']=lgB['sbp']
        p['k']=min(max(p['k'],0.06),0.45);p['bb']=min(max(p['bb'],0.015),0.20);p['hr']=min(max(p['hr'],0.002),0.07);p['babip']=min(max(p['babip'],0.24),0.39);p['xbh']=min(max(p['xbh'],0.10),0.32);p['sba']=min(max(p['sba'],0.005),0.25)
        info=ros.get((r['team'],r['name'],r['g']))
        age=2026-int(info[0][:4])+1 if info else None   # 2027 시즌 기준(기존 데이터와 같은 기준)
        u=h01(r['pid'])
        if r['g']=='C': pos='C'
        elif r['g']=='IF': pos='1B' if u<0.15 else '2B' if u<0.40 else '3B' if u<0.65 else 'SS'
        else: pos='LF' if u<0.33 else 'CF' if u<0.67 else 'RF'
        grp={'C':['C'],'IF':['1B','2B','3B','SS'],'OF':['LF','CF','RF']}[r['g']]
        gs={pos:50};[gs.__setitem__(q,8) for q in grp if q!=pos]
        fr={pos:{'range':50,'err_reg':F['lg']['err'][pos]}}
        q=dict(id='B%d'%(len(players)+len(out)+1),type='B',name=r['name'],ko=r['name'],team=FUT_TM[eff_team(r)],age=age or 24,p=p,pos=pos,gs=gs,fr=fr,cs=None,PA=0,G=0,src='F',fpid=r['pid'],posEst=True)
        if not age: q['ageEst']=True
        if r['team']=='상무' and r['name'] in MILORG: mark_mil(q,r)
        if info:
            h=info[1];q['throws']={'우':'R','좌':'L'}[h[0]];q['bats']={'우':'R','좌':'L','양':'S'}[h[2]]
        out.append(q)
    return out,fit,[(r['team'],r['name'],r['pid']) for r in unassigned],len(ov)

# 퓨처스 투수: 타자와 같은 방식(수축 → 겹치는 1군 투수로 회귀 환산). 투구수·선발 여부(GS)가 없어 타자 상대 수(BF)=아웃+피안타+볼넷+사구로 추정,
# 선발/구원은 경기당 이닝(≥3.5 & 25이닝 이상이면 선발)로 추정하고 체력은 ratings.py의 공식(선발: 경기당 이닝, 구원: 이닝/경기)을 그대로 적용.
FPNs={'k':70,'bb':170,'hbp':300,'hr':1300,'babip':2000}
def futures_pitchers(players,nb):
    f=D+'game/data/futures_pit_2026.txt'
    if not os.path.exists(f): return None
    rows=[]
    for l in open(f,encoding='utf8'):
        if l.startswith('#') or not l.strip(): continue
        t=l.split();team,pid,name=t[:3];v=t[3:]
        w,fr=v[6].split('.');outs=int(w)*3+int(fr)
        H,HR,BB,HBP,SO,Rr,ER=map(int,v[7:])
        rows.append(dict(team=team,pid=pid,name=name,G=int(v[1]),outs=outs,H=H,HR=HR,BB=BB,HBP=HBP,SO=SO,R=Rr,ER=ER))
    for r in rows:
        r['BF']=r['outs']+r['H']+r['BB']+r['HBP']
    def obs(r):
        bip=r['BF']-r['SO']-r['BB']-r['HBP']-r['HR']
        return {'k':(r['SO'],r['BF']),'bb':(r['BB'],r['BF']),'hbp':(r['HBP'],r['BF']),'hr':(r['HR'],r['BF']),'babip':(r['H']-r['HR'],max(bip,1))}
    lg={s:sum(obs(r)[s][0] for r in rows)/sum(obs(r)[s][1] for r in rows) for s in FPNs}
    shr=lambda r,s:(obs(r)[s][0]+lg[s]*FPNs[s])/(obs(r)[s][1]+FPNs[s])
    by={}
    for p in players:
        if p['type']=='P': by.setdefault(p['ko'],[]).append(p)
    used=set();ov=[];new=[];unassigned=[]
    for r in rows:
        c=[p for p in by.get(r['name'],[]) if p['team']==FUT_TM.get(eff_team(r)) and p['id'] not in used]
        if not c: c=[p for p in alias_cands(by,r['name'],FUT_TM.get(eff_team(r))) if p['id'] not in used]   # 개명 선수
        if c:
            apply_rename(c[0],r['name']) if c[0]['ko']!=r['name'] else None
            used.add(c[0]['id']);r['m']=c[0];ov.append(r)
            if r['team']=='상무' and r['name'] in MILORG: mark_mil(c[0],r)
        elif eff_team(r) in FUT_TM: new.append(r)
        else: unassigned.append(r)
    fit={}
    for s in ['k','bb','hr','babip']:
        pts=[(shr(r,s),r['m']['p'][s],r['BF']) for r in ov if r['BF']>=40]
        W=sum(w for _,_,w in pts);mx=sum(w*x for x,_,w in pts)/W;my=sum(w*y for _,y,w in pts)/W
        sxx=sum(w*(x-mx)**2 for x,_,w in pts);sxy=sum(w*(x-mx)*(y-my) for x,y,w in pts);syy=sum(w*(y-my)**2 for _,y,w in pts)
        fit[s]=dict(mx=mx,my=my,b=max(0.0,sxy/sxx),n=len(pts),corr=sxy/(sxx*syy)**.5)   # 음의 기울기는 0(예측력 없음)으로
    blend_fut(ov,fit,shr,True)
    lgB=R['league_bat'];ros={}
    for l in open(D+'game/data/futures_roster_2026.txt',encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        t,g,n,h,b,_,_=l.strip().split('|')
        if g=='P': ros[(('고양' if t=='히어로즈' else t),n)]=(b,h)
    out=[]
    for r in new:
        p={s:fit[s]['my']+fit[s]['b']*(shr(r,s)-fit[s]['mx']) for s in fit}
        p['hbp']=shr(r,'hbp')*lgB['hbp']/lg['hbp']
        p['k']=min(max(p['k'],0.08),0.40);p['bb']=min(max(p['bb'],0.02),0.18);p['hr']=min(max(p['hr'],0.004),0.06);p['babip']=min(max(p['babip'],0.25),0.37)
        ipg=(r['outs']/3)/max(r['G'],1);sp=ipg>=3.5 and r['outs']>=75
        if sp: ipgs=ipg;stam=max(20,min(80,round(50+10*(ipgs-5.3)/0.6)))
        else: ipgs=None;stam=max(20,min(80,round(30+10*(ipg-1.0)/0.3)))
        info=ros.get((r['team'],r['name']))
        age=2026-int(info[0][:4])+1 if info else None
        q=dict(id='P%d'%(len(players)+nb+len(out)+1),type='P',name=r['name'],ko=r['name'],team=FUT_TM[eff_team(r)],age=age or 24,p=p,GS=0,G=0,IP=0,ipgs=ipgs,role='SP' if sp else 'RP',stamina=stam,src='F',fpid=r['pid'],roleEst=True)
        if not age: q['ageEst']=True
        if r['team']=='상무' and r['name'] in MILORG: mark_mil(q,r)
        if info: q['throws']={'우':'R','좌':'L'}[info[1][0]]
        out.append(q)
    return out,fit,[(r['team'],r['name'],r['pid']) for r in unassigned],len(ov)
FUT=futures_hitters(players)
if FUT:
    players.extend(FUT[0])
FUTP=futures_pitchers(players,0)
if FUTP:
    players.extend(FUTP[0])

# 2026 연봉·외국인 구분(사용자 제공 CSV): 이름+소속팀(군 복무 선수는 원소속)으로 유일하게 매칭되는 선수에만 반영.
# 팀 내 동명이인(Y)이거나 같은 이름·팀 선수가 2명 이상이면 구분할 수 없어 건너뛴다(추정 연봉 유지).
# 2026 기록이 없는 선수(장기 부상으로 전 시즌 결장 등): 2026 연봉표에는 있고 위 명단에는 없으며 2025·2024 기록이 있으면 그 기록(ratings_prev25.json)으로 추가
def add_prev_season():
    import csv
    f=D+'game/data/salary_2026.csv'
    if not os.path.exists(f) or not os.path.exists(D+'ratings_prev25.json'): return []
    TM4={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    have={(p['ko'],p['team']) for p in players}
    sal={}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        if r['구단'] in TM4: sal[(r['선수명'],TM4[r['구단']])]=r
    inj=set()
    fi=D+'game/data/injuries_2026.csv'
    if os.path.exists(fi):
        for r in csv.DictReader(open(fi,encoding='utf-8-sig')):
            if r['반영']!='미반영': inj.add((r['선수명'],TM4[r['팀']]))
    PR=J('ratings_prev25.json');out=[]
    for x in PR['pitchers']:
        ko=kor(x['name'])
        for (n,t),r in sal.items():
            if n!=ko or (ko,t) in have or (ko,t) not in inj or x['team']!=t or x['IP']<20 or r.get('외국인구분'): continue
            try: age=int(x['age'])+2
            except ValueError: continue
            players.append({'id':'P%d'%(len(players)+1),'type':'P','name':x['name'],'ko':ko,'team':t,'age':age,'p':x['p'],'GS':x['GS'],'G':x['G'],'IP':x['IP'],'ipgs':x['ip_per_start'],'role':x['role'],'stamina':x['r'].get('stamina',40),'prev':2025})
            out.append((ko,t,x['IP']));have.add((ko,t))
    return out
PREVADD=add_prev_season()
print('2026 기록 없음 → 2025·2024 기록으로 추가',PREVADD)
def load_injuries(players):
    import csv
    f=D+'game/data/injuries_2026.csv'
    if not os.path.exists(f): return {'ok':0,'skip':[]}
    TM4={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    st={'ok':0,'skip':[]}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        if r['반영']=='미반영': st['skip'].append(r['선수명']);continue
        ty='P' if r['포지션']=='투수' else 'B'
        c=[p for p in players if p['ko']==r['선수명'] and p['team']==TM4[r['팀']] and p['type']==ty]
        if r.get('나이(2027)'): c=[p for p in c if p['age']==int(r['나이(2027)'])]
        if len(c)!=1: st['skip'].append((r['선수명'],len(c)));continue
        c[0]['inj']={'dx':r['진단'],'since':r['발생·수술일'],'ret':r['복귀예상일'],'basis':r['근거(보도/추정)'],'apply':r['반영']=='적용'};st['ok']+=1
    return st
INJ=load_injuries(players)
def load_evals(players):
    import csv
    f=D+'game/data/player_evals.csv'
    if not os.path.exists(f): return 0
    TM4={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    n=0
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        c=[p for p in players if p['ko']==r['선수명'] and p['team']==TM4[r['팀']] and p['type']=='P' and p['age']==int(r['나이(2027)'])]
        assert len(c)==1,(r['선수명'],len(c))
        c[0]['eval']={'text':r['평가'],'role':r['보직'],'floor':r['잠재력하한'],'plan':r['육성방향'],'src':r['근거']};n+=1
    return n
EVN=load_evals(players)
print('선수 평가 반영',EVN)
print('부상 반영',INJ)

def load_salary(players):
    import csv
    f=D+'game/data/salary_2026.csv'
    if not os.path.exists(f): return 0,[],[]
    TM2={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    by={}
    for p in players: by.setdefault((p['ko'],p.get('milTeam') or p['team']),[]).append(p)
    ok=0;skip=[];miss=[]
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        c=by.get((r['선수명'],TM2[r['구단']]),[])
        if not c: miss.append((r['구단'],r['선수명'],int(r['연봉_만원'])));continue
        if r['동명이인_팀내']=='Y':
            for q in c: q['ns']=True   # 연봉표가 같은 팀 동명이인(서로 다른 사람)으로 표시한 선수 — 무결성 점검에서 중복으로 보지 않는다
        if len(c)>1 or r['동명이인_팀내']=='Y': skip.append((r['구단'],r['선수명']));continue
        c[0]['sal']=int(r['연봉_만원'])/10000;c[0]['foreign']=bool(r['외국인구분']);c[0]['aq']='(AQ)' in r['비고']   # 아시아쿼터 여부(별첨 성명의 (AQ) 표기);ok+=1
    return ok,skip,miss
SALOK,SALSKIP,SALMISS=load_salary(players)

# 2026.10 1군 등록 명단(사용자 제공 CSV): 생년월일·투타·언더핸드 → 나이(2027 시즌 기준 = 2027-출생연도), 투타, 1군 등록 여부(reg1)
def load_roster1(players):
    import csv
    f=D+'game/data/roster_1군_2026.csv'
    if not os.path.exists(f): return {}
    TM3={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    by={}
    for p in players: by.setdefault((p['ko'],p['team'],p['type']),[]).append(p)
    st={'ok':0,'amb':[],'miss':[],'agefix':0,'reg1':0}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        ty='P' if r['포지션']=='투수' else 'B';y=int(r['생년월일'][:4])
        c=by.get((r['선수명'],TM3[r['구단']],ty),[])
        if len(c)>1: c=[p for p in c if abs(p['age']-(2027-y))<=1]
        if len(c)!=1: (st['amb'] if len(c)>1 else st['miss']).append((r['구단'],r['선수명']));continue
        p=c[0];st['ok']+=1
        if p['age']!=2027-y: st['agefix']+=1
        p['age']=2027-y;p['birth']=r['생년월일'];p.pop('ageEst',None)
        p['throws']={'우':'R','좌':'L'}[r['투구손']];p['bats']={'우':'R','좌':'L','양':'S'}[r['타석']]
        if r['언더핸드']=='Y': p['under']=True
        if '등록명단 외' not in r['비고']: p['reg1']=True;st['reg1']+=1
    return st
R1=load_roster1(players)

# KBO 공식 선수 등록 현황(1군·퓨처스, 2026 시즌 15개 날짜 수집): 등번호·투타·생년월일·키·몸무게
def load_register(players):
    import csv
    f=D+'game/data/kbo_register_2026.csv'
    if not os.path.exists(f): return {}
    TMR={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','고양':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers','울산':'Whales','상무':'MIL'}
    by={}
    for p in players: by.setdefault((p['ko'],p['type']),[]).append(p)
    st={'ok':0,'amb':[],'miss':0,'agefix':0,'newbirth':0,'hand':0,'no':0,'moved':0}
    rows=[r for r in csv.DictReader(l for l in open(f,encoding='utf-8-sig') if not l.startswith('#')) if r['구분'] in ('투수','포수','내야수','외야수')]   # 등록·말소 표의 코치 행 제외
    used=set(); pend=rows; done=[]
    def cands(r):
        ty='P' if r['구분']=='투수' else 'B'; y=int(r['생년월일'][:4])
        c=[p for p in by.get((r['선수명'],ty),[]) if id(p) not in used and (not p.get('birth') or p['birth']==r['생년월일'])]   # 생년월일이 이미 다른 선수 제외
        if len(c)>1: c=[p for p in c if p.get('birth')==r['생년월일']] or c
        if len(c)>1: c=[p for p in c if p['team']==TMR.get(r['최종구단'])] or c
        if len(c)>1: c=[p for p in c if p['age']==2027-y] or c
        return c
    for _ in range(4):   # 후보가 하나로 정해지는 행부터 짝짓고, 모호한 행은 다음 회차로(동명이인 처리 순서 문제)
        nxt=[]
        for r in pend:
            c=cands(r)
            if len(c)==1: used.add(id(c[0])); done.append((r,c[0]))
            elif len(c)>1: nxt.append(r)
            else: st['miss']+=1
        if len(nxt)==len(pend): break
        pend=nxt
    st['amb']=[(r['최종구단'],r['선수명']) for r in pend]
    for r,p in done:
        y=int(r['생년월일'][:4]); c=[p]
        p=c[0]; used.add(id(p)); st['ok']+=1
        p['kid']=r['KBO_playerId']
        if p['team']!=TMR.get(r['최종구단']): st['moved']+=1; st.setdefault('movedL',[]).append((r['최종구단'],r['선수명'],p['team']))
        if r['등번호'] and not (r['최종구단']=='상무' and p['team']!='MIL'): p['no']=r['등번호']; st['no']+=1   # 문자열 그대로('02'·'00'은 '2'·'0'과 다른 번호). 상무 등번호는 원 소속 구단 번호가 아님
        if not p.get('birth'):
            st['newbirth']+=1
            if p['age']!=2027-y: st['agefix']+=1
            p['age']=2027-y; p['birth']=r['생년월일']; p.pop('ageEst',None)
        tb=r['투타유형']
        if len(tb)>=4 and tb[0] in '우좌':
            p['throws']='R' if tb[0]=='우' else 'L'; p['bats']={'우':'R','좌':'L','양':'S'}.get(tb[2],p.get('bats')); st['hand']+=1
            if tb[1]=='언': p['under']=True
        if r['키_cm']: p['ht']=int(r['키_cm'])
        if r['몸무게_kg']: p['wt']=int(r['몸무게_kg'])
    return st
RG=load_register(players)

# 선수 조회(KBO 공식): 등록 현황에서 등번호를 얻지 못한 선수 보충 — 구단·투수/타자·생년월일(또는 나이 ±1)이 모두 맞을 때만
def load_search(players):
    import csv,re
    f=D+'game/data/kbo_search_2026.csv'
    if not os.path.exists(f): return {}
    KT={'Eagles':'한화','Twins':'LG','Landers':'SSG','Bears':'두산','Heroes':'키움','Wiz':'KT','Dinos':'NC','Giants':'롯데','Lions':'삼성','Tigers':'KIA','Whales':'울산'}
    rows=[r for r in csv.DictReader(l for l in open(f,encoding='utf-8-sig') if not l.startswith('#'))]
    st={'ok':0,'no':0,'nonum':0,'amb':[],'hand':0,'birth':0}
    ALIAS={('Giants','나종덕'):'나균안'}   # 개명: 나종덕 → 나균안(KBO 상세 67539 확인). 게임 표기 이름은 그대로 두고 조회만 현재 이름으로
    used={p['kid'] for p in players if p.get('kid')}   # 이미 다른 게임 선수에게 연결된 KBO ID는 후보에서 제외(동명이인 오매칭 방지)
    for p in players:
        if p.get('no') not in (None,''): continue
        def ok(r):
            if r['팀']!=KT.get(p['team']) and p['team']!='MIL' and not (p['team']=='Heroes' and r['팀']=='고양'): return False   # 키움 퓨처스 소속은 '고양'으로 표기
            if (r['포지션']=='투수')!=(p['type']=='P'): return False
            if not re.match(r'\d{4}-\d\d-\d\d',r['생년월일']): return False
            if r['KBO_playerId'] in used: return False
            if p.get('ageEst'): return True   # 나이가 추정값이면 나이로 거르지 않는다(이름·구단·투타구분이 유일할 때만 채택)
            return p['birth']==r['생년월일'] if p.get('birth') else abs(p['age']-(2027-int(r['생년월일'][:4])))<=1
        nm=ALIAS.get((p['team'],p['ko']),p['ko'])
        c=[r for r in rows if r['이름']==nm and ok(r)]
        if len(c)!=1:
            if len(c)>1: st['amb'].append((p['team'],p['ko']))
            continue
        r=c[0]; st['ok']+=1
        p['kid']=r['KBO_playerId']; used.add(r['KBO_playerId'])
        if re.match(r'^\d+$',r['등번호']): p['no']=r['등번호']; st['no']+=1
        else: st['nonum']+=1
        if not p.get('birth'): p['birth']=r['생년월일']; p['age']=2027-int(r['생년월일'][:4]); p.pop('ageEst',None); st['birth']+=1
        m=re.match(r'(\d+)cm,\s*(\d+)kg',r['체격'])
        if m and not p.get('ht'): p['ht']=int(m.group(1)); p['wt']=int(m.group(2))
        tb=r.get('투타','')
        if len(tb)>=4 and tb[0] in '우좌' and not (p.get('bats') and p.get('throws')):
            p['throws']='R' if tb[0]=='우' else 'L'; p['bats']={'우':'R','좌':'L','양':'S'}.get(tb[2],p.get('bats')); st['hand']+=1
            if tb[1]=='언': p['under']=True
    return st
RS=load_search(players)

# KBO 1군 수비 기록(2020~2026 정규시즌, Record/Player/Defense — 선수 ID·포지션별 경기 수): 퓨처스 전용 선수의 세부 포지션 추정값(posEst)을 실제 1군 출장 포지션으로 바꾼다.
#  주 포지션 = 퓨처스 등록 구분(포수/내야/외야) 안에서 최근 가중(0.8^경과 연수) 출장 경기가 가장 많은 위치. 1군에서 뛴 다른 위치에도 출장 경기 수만큼 경험치(gs) 부여.
#  1군 수비 기록이 없는 선수는 기존 추정값 유지(퓨처스 수비 기록은 KBO 홈페이지에 공개되지 않음)
DEFPOS={'포수':'C','1루수':'1B','2루수':'2B','3루수':'3B','유격수':'SS','좌익수':'LF','중견수':'CF','우익수':'RF'}
def load_defense(players):
    import csv
    f=D+'game/data/kbo_defense_2020_2026.csv'
    if not os.path.exists(f): return {}
    by={}
    for r in csv.DictReader(l for l in open(f,encoding='utf-8-sig') if not l.startswith('#')):
        q=DEFPOS.get(r['포지션'])
        if q: by.setdefault(r['KBO_playerId'],[]).append((int(r['연도']),q,int(r['G'])))
    GRP={'C':['C'],'1B':['1B','2B','3B','SS'],'2B':['1B','2B','3B','SS'],'3B':['1B','2B','3B','SS'],'SS':['1B','2B','3B','SS'],'LF':['LF','CF','RF'],'CF':['LF','CF','RF'],'RF':['LF','CF','RF']}
    st={'ok':0,'changed':0,'none':0,'outgrp':[]}
    for p in players:
        if not p.get('posEst') or p['type']!='B': continue
        rec=by.get(p.get('kid'))
        if not rec: st['none']+=1; continue
        grp=GRP[p['pos']]; w={}; g={}
        for y,q,n in rec: w[q]=w.get(q,0)+n*0.8**(2026-y); g[q]=g.get(q,0)+n
        cand={q:v for q,v in w.items() if q in grp}
        if not cand: st['outgrp'].append((p['team'],p['ko'],p['pos'],sorted(g.items(),key=lambda x:-x[1]))); continue   # 1군에서는 다른 구분 위치만 뛰었으면 퓨처스 등록 구분을 따른다(추정값 유지)
        main=max(cand,key=lambda q:(cand[q],g[q]))
        if main!=p['pos']: st['changed']+=1
        old=p['pos']; p['pos']=main
        gs={q:8 for q in grp}   # 같은 구분의 다른 위치 기본 경험치 8(기존 가정 유지 ⚠)
        for q,n in g.items(): gs[q]=max(gs.get(q,0),min(50,n))
        gs[main]=50; p['gs']=gs
        if main!=old or main not in p['fr']: p['fr']={main:{'range':50,'err_reg':F['lg']['err'][main]}}
        p.pop('posEst',None); p['posSrc']='KBO 1군 수비 기록'; st['ok']+=1
    return st
RD=load_defense(players)

# 1군 선수의 과거 수비 경험(2020~2025 KBO 1군 수비 기록): 시작 데이터의 gs는 2026 한 시즌 선발 경기 수뿐이라 예전에 뛰던 포지션(예: 김지찬 2·유격)이 빠져 있다.
#  주 포지션이 아닌 위치에 한해 gs = max(2026 선발, 2026 선발 + Σ 연도별 선발 × 0.8^(2026−연도))로 올린다(오래된 경험일수록 덜 반영 ⚠ 0.8은 퓨처스 주 포지션 추정과 같은 가정).
#  주 포지션·2026 기록은 그대로. 이 경험으로 15경기 이상이 된 위치에 수비 범위 기록이 없으면 실전 적응과 같은 값(범위 44·실책률 리그×1.25)을 준다.
def load_def_history(players):
    import csv
    f=D+'game/data/kbo_defense_2020_2026.csv'
    if not os.path.exists(f): return {}
    by={}
    for r in csv.DictReader(l for l in open(f,encoding='utf-8-sig') if not l.startswith('#')):
        q=DEFPOS.get(r['포지션']); y=int(r['연도'])
        if q and y<2026: by.setdefault(r['KBO_playerId'],{}).setdefault(q,0.0); by[r['KBO_playerId']][q]+=int(r['GS'])*0.8**(2026-y)
    st={'players':0,'raised':0,'newfit':0}
    for p in players:
        if p['type']!='B' or p.get('posSrc') or p.get('src')=='F': continue
        h=by.get(str(p.get('kid')))
        if not h: continue
        hit=False
        for q,v in h.items():
            if q==p['pos']: continue
            cur=p['gs'].get(q,0); nv=cur+int(round(v))
            if nv<=cur: continue
            p['gs'][q]=nv; st['raised']+=1; hit=True
            if cur<15<=nv: st['newfit']+=1
            if nv>=15 and q not in p['fr']: p['fr'][q]={'range':44,'err_reg':F['lg']['err'][q]*1.25}
        if hit: st['players']+=1
    return st
RH=load_def_history(players)
print('과거 수비 경험 반영:',RH)

# 시즌별 성적 이력(2018~2026 KBO 1군 정규시즌, 선수 상세 통산기록의 연도별 행): p.yh = [연도, 타석(투수는 상대 타자), 리그 대비 비율 k·bb·hr·babip(·xbh)].
#  비율은 그해 리그 합계(KBO 팀 기록 10개 구단 합, game/data/kbo_team_totals_2018_2026.csv)로 나눈 값 — 연도별 타고투저 차이를 없앤다. 30타석(타자수) 미만 시즌 제외, 한 해 두 팀이면 합산.
#  ⚠ 볼넷은 고의4구 포함(통산 기록에 IBB 칸 없음 — 리그 합계도 포함으로 맞춤), BABIP 분모에 희생플라이 없음(리그도 같은 정의). 구장 효과는 보정하지 않음. 게임에서 성장 정점·노화 보정에 쓴다(history.js).
def load_season_hist(players,D):
    import csv
    def rd(f): return [r for r in csv.DictReader(l for l in open(D+'game/data/'+f,encoding='utf-8-sig') if not l.startswith('#'))]
    T=rd('kbo_team_totals_2018_2026.csv'); lg={}
    def num(v):
        v=(v or '').strip()
        if v in('','-'): return 0.0
        if '/' in v:   # 이닝 '12 1/3' 또는 '2/3'
            a=v.split(); w=float(a[0]) if len(a)==2 else 0.0; fr=a[-1].split('/'); return w+float(fr[0])/float(fr[1])
        return float(v)
    for r in T:
        a=lg.setdefault((r['페이지'].split('/')[0],int(r['연도'])),{})
        for k,v in r.items():
            if k in('연도','페이지','순위','팀명','AVG','ERA','WPCT','WHIP','SLG','OBP','OPS','RISP','PH-BA'): continue
            if v: a[k]=a.get(k,0)+num(v)
    def brate(x):
        pa=x['PA']; nh=x['H']-x['HR']; bip=x['AB']-x['SO']-x['HR']
        return {'k':x['SO']/pa,'bb':x['BB']/pa,'hr':x['HR']/pa,'babip':nh/bip if bip>0 else None,'xbh':(x['2B']+x['3B'])/nh if nh>0 else None}
    def prate(x):
        t=x['TBF']; bip=t-x['SO']-x['BB']-x['HBP']-x['HR']
        return {'k':x['SO']/t,'bb':x['BB']/t,'hr':x['HR']/t,'babip':(x['H']-x['HR'])/bip if bip>0 else None}
    LB={y:brate(lg[('Hitter',y)]) for y in range(2018,2027)}; LP={y:prate(lg[('Pitcher',y)]) for y in range(2018,2027)}
    st={'B':0,'P':0,'rows':0}
    for kind,f,LR,rate,need in (('B','kbo_career_bat_2026.csv',LB,brate,'PA'),('P','kbo_career_pit_2026.csv',LP,prate,'TBF')):
        by={}
        for r in rd(f):
            if r['연도'] in('통산',''): continue
            y=int(r['연도'])
            if y<2018 or y>2026: continue
            x={k:num(v) for k,v in r.items() if k not in('KBO_playerId','선수명','연도','팀명')}
            if x.get(need,0)<30: continue
            a=by.setdefault(r['KBO_playerId'],{}).setdefault(y,{})   # 한 해에 두 팀(트레이드)이면 합산
            for k,v in x.items(): a[k]=a.get(k,0)+v
        for p in players:
            if p['type']!=kind or not p.get('kid'): continue
            h=by.get(str(p['kid']))
            if not h: continue
            out=[]
            for y in sorted(h):
                rr=rate(h[y]); row=[y,int(h[y][need])]
                for k in (['k','bb','hr','babip','xbh'] if kind=='B' else ['k','bb','hr','babip']):
                    v=rr[k]; row.append(round(v/LR[y][k],4) if v is not None else None)
                out.append(row)
            if out: p['yh']=out; st[kind]+=1; st['rows']+=len(out)
    return st
RY=load_season_hist(players,D)
print('시즌 성적 이력:',RY)

# KBO 선수 상세 '상황별' 좌우 기록(2024~2026 정규시즌): 선수별 좌우 상성 크기(pls, 리그 평균 1)와 표시용 기록(spl)
#  타자: 좌투수 vs 우투수(언더 포함), 투수: 좌타자 vs 우타자. 지표 = 선형 가중 출루(wOBA 근사: 0.69BB+0.72HBP+0.89·1루타+1.27·2루타+1.62·3루타+2.10·홈런, 타석 = 타수+볼넷+사구)
#  상성 차 = (반대 손 상대 wOBA − 같은 손 상대 wOBA), 리그 평균 차(손별)로 축소 추정: ĝ = ḡ + (g − ḡ)·n/(n+K), n = 1/(1/타석_좌 + 1/타석_우)
#  ⚠ K는 MLB 연구값을 조화평균 타석으로 환산한 가정(우타 1650·좌타 750·투수 1500). pls = ĝ/ḡ, 0.4~1.8로 제한. 양타·기록 없음은 1(기존과 같음)
def load_splits(players):
    import csv
    f=D+'game/data/kbo_split_2024_2026.csv'
    if not os.path.exists(f): return {}
    agg={}
    for r in csv.DictReader(l for l in open(f,encoding='utf-8-sig') if not l.startswith('#')):
        k=(r['KBO_playerId'],r['구분']); side='L' if r['상대'] in ('좌투수','좌타자') else 'R'
        a=agg.setdefault(k,{}).setdefault(side,{x:0 for x in ['AB','H','2B','3B','HR','BB','HBP','SO','noab']})
        H=int(r['H']); ab=int(r['AB']) if r.get('AB') else (round(H/float(r['AVG'])) if r['AVG'] not in ('','-','0.000') and float(r['AVG'])>0 else (0 if H==0 else None))
        if ab is None: a['noab']+=1; continue
        if r['구분']=='P' and H==0 and int(r['BB'])+int(r['HBP'])+int(r['SO'])>0 and ab==0: a['noab']+=1; continue   # 피안타 0이면 타수를 알 수 없다(삼진만으로는 부족) → 그 쪽 표본 제외
        a['AB']+=ab
        for x in ['H','2B','3B','HR','BB','HBP','SO']: a[x]+=int(r[x])
    def stat(a):
        pa=a['AB']+a['BB']+a['HBP']
        if pa<=0: return None
        b1=a['H']-a['2B']-a['3B']-a['HR']; w=(0.69*a['BB']+0.72*a['HBP']+0.89*b1+1.27*a['2B']+1.62*a['3B']+2.10*a['HR'])/pa
        avg=a['H']/a['AB'] if a['AB'] else 0; obp=(a['H']+a['BB']+a['HBP'])/pa; slg=(b1+2*a['2B']+3*a['3B']+4*a['HR'])/a['AB'] if a['AB'] else 0
        return dict(pa=pa,w=w,avg=avg,obp=obp,slg=slg)
    byk={p['kid']:p for p in players if p.get('kid')}
    items=[]
    for (kid,ty),sd in agg.items():
        p=byk.get(kid)
        if not p or (p['type']=='P')!=(ty=='P'): continue
        hand=p.get('bats') if ty=='B' else p.get('throws')
        L=stat(sd['L']) if 'L' in sd else None; R=stat(sd['R']) if 'R' in sd else None
        items.append((p,ty,hand,L,R))
    def gap(ty,hand,L,R):   # 반대 손 상대 − 같은 손 상대
        if ty=='B': return (R['w']-L['w']) if hand=='L' else (L['w']-R['w'])
        return (L['w']-R['w']) if hand=='R' else (R['w']-L['w'])   # 투수: 반대 손 타자에게 더 맞는다
    lg={}
    for p,ty,hand,L,R in items:
        if not (L and R) or hand not in ('L','R'): continue
        g=lg.setdefault((ty,hand),[0,0]); n=1/(1/L['pa']+1/R['pa']); g[0]+=gap(ty,hand,L,R)*n; g[1]+=n
    mean={k:v[0]/v[1] for k,v in lg.items() if v[1]>0}
    KK={('B','R'):1650,('B','L'):750,('P','R'):1500,('P','L'):1500}
    st={'pls':0,'spl':0,'mean':{f'{k[0]}{k[1]}':round(v,4) for k,v in mean.items()}}
    for p,ty,hand,L,R in items:
        fmt=lambda x,lab:[lab,x['pa'],round(x['avg'],3),round(x['obp'],3),round(x['slg'],3)] if x else [lab,0,None,None,None]
        p['spl']={'y':'2024~2026','v':[fmt(L,'좌투수' if ty=='B' else '좌타자'),fmt(R,'우투수' if ty=='B' else '우타자')]}; st['spl']+=1
        if L and R and hand in ('L','R') and mean.get((ty,hand),0)>0:
            n=1/(1/L['pa']+1/R['pa']); m=mean[(ty,hand)]; g=m+(gap(ty,hand,L,R)-m)*n/(n+KK[(ty,hand)])
            p['pls']=round(min(1.8,max(0.4,g/m)),2); p['spl']['pls']=p['pls']; st['pls']+=1
    return st
RSP=load_splits(players)

# KBO 1군 정규시즌 연도별 기록(2026까지, 선수 상세 '통산기록' — 정규시즌 선택): p.real = {k, y:[[연도, 팀, ...]]}
CB_REAL=['G','PA','AB','R','H','2B','3B','HR','RBI','SB','BB','HBP','SO']; CP_REAL=['G','W','L','SV','HLD','IP','H','HR','BB','SO','R','ER']; CB_RATE=['AVG','OBP','SLG']; CP_RATE=['ERA']   # 비율은 KBO 공식 값 그대로(희생플라이 등이 없어 직접 계산하면 어긋남)
def load_career(players):
    import csv
    st={'ok':0,'seasons':0,'mismatch':[]}
    byk={p['kid']:p for p in players if p.get('kid')}
    def outs(ip):
        ip=ip.strip(); m=re.match(r'^(\d+)(?:\s+(\d)/3)?$',ip) or re.match(r'^(\d)/3$',ip)
        if not m: return 0
        if '/' in ip and ' ' not in ip: return int(m.group(1))
        return int(m.group(1))*3+(int(m.group(2)) if m.group(2) else 0)
    for k,f,cols in (('B','kbo_career_bat_2026.csv',CB_REAL),('P','kbo_career_pit_2026.csv',CP_REAL)):
        fp=D+'game/data/'+f
        if not os.path.exists(fp): continue
        rows=[r for r in csv.DictReader(l for l in open(fp,encoding='utf-8-sig') if not l.startswith('#'))]
        by={}
        for r in rows: by.setdefault(r['KBO_playerId'],[]).append(r)
        for kid,rs in by.items():
            p=byk.get(kid)
            if not p: continue
            val=lambda r,c: outs(r['IP']) if c=='IP' else int(r[c]) if r[c].strip().lstrip('-').isdigit() else 0
            rate=CB_RATE if k=='B' else CP_RATE; fl=lambda r,c: float(r[c]) if re.match(r'^-?\d+(\.\d+)?$',r[c].strip()) else None
            ys=[[int(r['연도']),r['팀명']]+[val(r,c) for c in cols]+[fl(r,c) for c in rate] for r in rs if r['연도']!='통산']
            tot=[r for r in rs if r['연도']=='통산']
            if tot:
                sums=[sum(y[2+i] for y in ys) for i in range(len(cols))]; tv=[val(tot[0],c) for c in cols]
                if sums!=tv: st['mismatch'].append((p['ko'],[c for c,a,b in zip(cols,sums,tv) if a!=b]))
            if ys: p['real']={'k':k,'y':sorted(ys,key=lambda y:(y[0],y[1])),'t':([val(tot[0],c) for c in cols]+[fl(tot[0],c) for c in rate]) if tot else None}; st['ok']+=1; st['seasons']+=len(ys)
    return st
RC=load_career(players)

# 외국인 연차(현 구단 연속 시즌, 2027 기준): KBO 실제 기록의 연도별 팀으로 계산 — 합산 상한 장수 증액(재계약 1회당 10만$)의 근거
def init_foreign_tenure(players):
    TKR={'Eagles':{'한화'},'Twins':{'LG'},'Landers':{'SSG','SK'},'Bears':{'두산'},'Heroes':{'키움','넥센','히어로즈'},'Wiz':{'KT'},'Dinos':{'NC'},'Giants':{'롯데'},'Lions':{'삼성'},'Tigers':{'KIA'}}
    st={'n':0,'long':[]}
    for p in players:
        if not p.get('foreign') or p['team'] not in TKR: continue
        yrs={y[0]:y[1] for y in (p.get('real') or {}).get('y',[])}; n=0; y=2026
        while yrs.get(y) in TKR[p['team']]: n+=1; y-=1
        p['ften']=n+1; p['ftenT']=p['team']; p['ftenY']=2027; st['n']+=1
        if n: st['long'].append((p['ko'],p['team'],n+1))
    return st
RF=init_foreign_tenure(players)

# 2027 신인 드래프트 지명 결과(사용자 제공)
def load_draft():
    f=D+'game/data/draft_2027.txt';out=[]
    if not os.path.exists(f): return out
    TMD={'키움':'Heroes','두산':'Bears','KIA':'Tigers','롯데':'Giants','KT':'Wiz','NC':'Dinos','삼성':'Lions','SSG':'Landers','한화':'Eagles','LG':'Twins'}
    for l in open(f,encoding='utf8'):
        if not l.strip() or l.startswith('#'): continue
        r,t,n,sch,pos,by,bonus=l.strip().split('|')
        out.append(dict(round=int(r),team=TMD[t],name=n,school=sch,pos=pos,birthYear=None if by=='-' else int(by),bonus=None if bonus=='-' else float(bonus)))
    return out
DRAFT=load_draft()

# FA 계약 정보(사용자 제공 CSV): 잔여 계약 연수·총액·계약금·옵션 → p['ct']. 상태가 '유효'이거나 연수를 확정할 수 있는 행만 적용.
SAL27={'노시환':10,'양현종':10,'나성범':10}   # 2026 공시 연봉 유지(2027 연봉 미확정)
def load_fa(players):
    import csv,re
    f=D+'game/data/fa_contracts_2026.csv'
    if not os.path.exists(f): return {'ok':0,'skip':[],'fa':[]}
    TM4={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    st={'ok':0,'skip':[],'fa':[]}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        status=r['상태'];name=re.sub(r'\(.*\)','',r['선수명']);hint=(re.findall(r'\((.*)\)',r['선수명']) or [''])[0]
        ty='P' if r['포지션']=='투수' else 'B'
        if status in ('대체됨','공식불일치'): continue   # 공식불일치: KBO 공식 공시(보류선수 명단 등)와 맞지 않는 뉴스 기반 계약
        c=[p for p in players if p['ko']==name and p['team']==TM4[r['2026소속']] and p['type']==ty]
        if len(c)>1 and name=='김태훈': c=[p for p in c if p.get('birth','').startswith('1992')]
        if len(c)>1 and hint=='우완': c=[p for p in c if p.get('throws')!='L' and p['age']>=33]
        if len(c)!=1: st['skip'].append((r['선수명'],r['2026소속'],len(c)));continue
        p=c[0]
        if r['계약구단'] and TM4.get(r['계약구단'])!=TM4[r['2026소속']] and r['계약구단'] in TM4:
            if r['시작시즌']!='2027': st['skip'].append((r['선수명'],r['2026소속'],'계약구단 '+r['계약구단']+' ≠ 2026 소속(이후 이적·방출, 계약 승계 미확인)'));continue   # 안치홍(한화 계약→2025 방출 후 키움)·임기영: 현 소속 유지, 옛 계약 미적용
            p['faTo']=TM4[r['계약구단']]   # 2027 이적 계약(구자욱 삼성→SSG): 구단 이동은 이름+구단 기준 자료 매칭(드래프트 이력·구단별 WAR·병역 등)이 끝난 뒤 적용
        if status=='종료':   # 옵트아웃으로 시장에 나온 선수(함덕주)
            p['faStart']=True;st['fa'].append(name);continue
        rem=r['2026말_잔여시즌']
        if rem=='' and r['종료시즌_보장']: rem=str(int(r['종료시즌_보장'])-2026)
        years=int(rem) if rem!='' else None
        if status=='확인필요': years=1 if years is None else years
        g=int(re.match(r'(\d+)',r['계약구조']).group(1))
        total=float(r['총액_억']) if r['총액_억'] else None
        optseg=re.search(r'(\d+(?:\.\d+)?)억',r['옵션구간'] or '')
        guaranteed=(total-float(optseg.group(1))) if (total and optseg) else total
        ct={'years':years,'total':total,'bonus':float(r['계약금_억']) if r['계약금_억'] else None,'from':int(r['시작시즌']),'end':int(r['종료시즌_보장']) if r['종료시즌_보장'] else None,'opt':r['옵션구간'] or None,'est':status=='확인필요','nonfa':r['FA연도'].startswith('비FA')}
        if r['시작시즌']=='2027' and r['연봉합계_억']: ct['salary']=round(float(r['연봉합계_억'])/g,2)   # 2027 시즌부터 시작하는 새 계약(양의지·오태곤)은 새 연봉 적용
        if r['시작시즌']=='2027' and r['연봉합계_억'] and '[연봉전체기간]' in (r['비고'] or ''): ct['salary']=round(float(r['연봉합계_억'])/sum(int(x) for x in re.findall(r'\d+',r['계약구조'].split('년')[0])),2)   # 연봉 합계가 비보장 구간까지 포함(박상원 2+2년 연봉 13억 = 4년 합계, 보장 10.5억으로 확인)
        if guaranteed and status!='확인필요': ct['cbt']=round(guaranteed/g,2)   # 경쟁균형세 반영 연평균 보수(보장 총액/보장 연수)
        if '[AAV]' in (r['비고'] or '') and total: ct['cbt']=round(total/sum(int(x) for x in re.findall(r'\d+',r['계약구조'].split('년')[0])),2)   # 연평균 보수(AAV) = 옵션 포함 총액/전체 연수(박민우 5+3년 140억)
        if name in SAL27: ct['salary']=SAL27[name]   # 2027 연봉은 계약 전이므로 2026 공시 연봉 유지
        p['ct']=ct;st['ok']+=1
    return st
FAC=load_fa(players)
# KBO 2027년 보류선수 명단(2026-11-30 공시): ① 제외 명단 선수 → resv27='out'(게임 시작 때 자유계약, 2027 오프시즌 원소속 복귀 불가)
#  ② 보류 명단의 구단과 게임 구단이 다르고 게임에 그 이름이 한 명뿐이면 공시 구단으로 이동(동명이인이 있으면 이동하지 않고 보고)
#  ③ 보류 명단에 있으나 게임에 없는 선수 → 2025 능력치(ratings_prev25, 20이닝·60타석 이상)가 있으면 추가, 없으면 보고
def load_reserve27(players):
    import csv,re
    fr=D+'game/data/kbo_reserve_2027.csv'; fx=D+'game/data/kbo_reserve_excluded_2027.csv'; st={'out':[],'out_miss':[],'move':[],'move_amb':[],'add':[],'add_miss':[],'resv':0}
    if not os.path.exists(fr) or not os.path.exists(fx): return st
    R=list(csv.DictReader(l for l in open(fr,encoding='utf-8') if not l.startswith('#'))); X=list(csv.DictReader(l for l in open(fx,encoding='utf-8') if not l.startswith('#')))
    dom={}
    for p in players: dom.setdefault(p['ko'],[]).append(p)
    TY=lambda pos:'P' if pos=='투수' else 'B'
    for x in X:
        c=[p for p in dom.get(x['성명'],[]) if p['team']==x['구단'] and p['type']==TY(x['위치'])]
        if len(c)==1: c[0]['resv27']='out'; st['out'].append((x['성명'],x['구단']))
        else: st['out_miss'].append((x['성명'],x['구단'],len(c)))
    # 외국인: 2027 보류선수 명단에 없는 선수(시즌 중 방출·교체로 이미 떠난 선수 포함)는 원소속 구단이 보류권을 갖지 않는다 → 보류 제외와 같게 처리(원소속 복귀 가정 금지)
    st['fgone']=[]; st['aqfix']=[]
    for r in R:   # 보류선수 명단 비고 '아시아쿼터'가 공식 구분 → 연봉 자료 표기((AQ))가 빠진 선수도 아시아쿼터로
        if (r['비고'] or '').strip()!='아시아쿼터': continue
        for p in players:
            if p.get('foreign') and p['team']==r['구단'] and p['ko']==r['성명'] and not p.get('aq'): p['aq']=True; st['aqfix'].append((p['ko'],p['team']))
    for p in players:
        if not p.get('foreign') or p.get('resv27')=='out' or p['team'] not in ('Eagles','Twins','Landers','Bears','Heroes','Wiz','Dinos','Giants','Lions','Tigers'): continue
        if not any(r['구단']==p['team'] and r['성명']==p['ko'] for r in R): p['resv27']='out'; st['fgone'].append((p['ko'],p['team']))
    PR=J('ratings_prev25.json') if os.path.exists(D+'ratings_prev25.json') else {'pitchers':[],'batters':[]}
    for r in R:
        t,nm,ty=r['구단'],r['성명'],TY(r['위치']); m=re.match(r'(\d{4})\.\s*(\d+)\.\s*(\d+)',r['비고'] or ''); bd='%s-%02d-%02d'%(m.group(1),int(m.group(2)),int(m.group(3))) if m else None
        c=[p for p in dom.get(nm,[]) if p['team']==t]
        if bd: c=[p for p in c if (p.get('birth') or '').startswith(bd)] or c
        if c: st['resv']+=1; continue
        allc=[p for p in dom.get(nm,[]) if p['type']==ty and not p.get('foreign')]
        if len(allc)==1 and sum(1 for y in R if y['성명']==nm)==1 and not any(y['성명']==nm and y['구단']==allc[0]['team'] for y in R) and allc[0]['team'] in ('Eagles','Twins','Landers','Bears','Heroes','Wiz','Dinos','Giants','Lions','Tigers'):
            p=allc[0]; st['move'].append((nm,p['team'],t)); p['resvMove']=p['team']; p['team']=t; p['noPrev']=p.get('no'); p['no']=None; st['resv']+=1; continue   # 새 구단 등번호는 공식 자료 없음 → 미정
        if allc: st['move_amb'].append((nm,t,len(allc))); continue
        k='pitchers' if ty=='P' else 'batters'; cand=[x for x in PR.get(k,[]) if kor(x['name'])==nm and x['team']==t and (x.get('IP',0)>=20 if ty=='P' else x.get('PA',0)>=60)]
        if len(cand)==1 and ty=='P':
            x=cand[0]; age=int(x['age'])+2
            nid=1+max(int(re.sub(r'\D','',q['id']) or 0) for q in players)   # 기존 ID와 겹치지 않게(선수 수+1은 겹칠 수 있음)
            players.append({'id':'P%d'%nid,'type':'P','name':x['name'],'ko':nm,'team':t,'age':age,'p':x['p'],'GS':x['GS'],'G':x['G'],'IP':x['IP'],'ipgs':x['ip_per_start'],'role':x['role'],'stamina':x['r'].get('stamina',40),'prev':2025,'resvAdd':True})
            st['add'].append((nm,t,round(x['IP'],1)))
        else: st['add_miss'].append((nm,t,r['위치']))
    return st
# KBO 2027 FA 자격 유보선수 9명(2026-11 공시): 비FA 다년·옵션 등으로 자격은 충족했으나 계약 기간이 남아 FA 신청 불가(계약 만료 시점까지 자격 유지)
HOLD=[('고영표','Wiz'),('나성범','Tigers'),('김광현','Landers'),('김재환','Landers'),('박세웅','Giants'),('박건우','Dinos'),('박민우','Dinos'),('노시환','Eagles'),('김재현','Heroes')]
for ko,tm in HOLD:
    c=[p for p in players if p['ko']==ko and p['team']==tm and (ko!='김재현' or p['type']=='B' and p.get('pos')=='C')]
    assert len(c)==1,(ko,tm,len(c));c[0]['hold']=True
RETIRED=[('황재균','Wiz')]   # 2026 시즌 후 은퇴(사용자 확인) → 게임에서 제외
players[:]=[p for p in players if (p['ko'],p['team']) not in RETIRED]

# 2002~2027 신인 드래프트 정리 파일(사용자 제공): 입단 연도·고졸/대졸·지명 순번·1군 데뷔·통산 출전 → p['dh']
MANUAL_DH={('박준영','Eagles',24):'1라운드',('박준영','Eagles',25):'육성선수'}
def load_drafthist(players):
    import csv,re
    f=D+'game/data/draft_2002_2027.csv'
    if not os.path.exists(f): return {'ok':0,'amb':[],'miss':0}
    ALI={'SK':'Landers','SSG':'Landers','넥센':'Heroes','키움':'Heroes','히어로즈':'Heroes','우리':'Heroes','두산':'Bears','LG':'Twins','KT':'Wiz','kt':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers','해태':'Tigers','한화':'Eagles','현대':'Heroes'}
    TWO=re.compile(r'과학|전문|영동|산업|관광|디지털|사이버|국제대')
    by={}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        toks=r['이력'].split('-');r['_teams']=[ALI[t] for t in toks if t in ALI];r['_toks']=toks
        nm=r['선수'];names={re.sub(r'\s*\(.*\)','',nm)}|set(re.findall(r'\((.*?)\)',nm))
        for n in names: by.setdefault(n.strip(),[]).append(r)
    st={'ok':0,'amb':[],'miss':0,'dup':[]}
    NAMESAKE={}
    for q in players: NAMESAKE[(q['ko'],q['type'])]=NAMESAKE.get((q['ko'],q['type']),0)+1
    claimed={}   # 같은 드래프트 행은 한 선수만 가질 수 있다(동명이인에게 같은 지명 이력이 중복 부여되는 것을 막음): 근거가 확실한 선수(1군 기록·생년월일)부터 배정
    for p in sorted(players,key=lambda q:(q.get('src')=='F',not q.get('birth'))):
        if p.get('foreign') or p['ko'] not in by: st['miss']+=1;continue
        team=p.get('milTeam') or (p['team'] if p['team'] in ('Bears','Twins','Wiz','Dinos','Giants','Lions','Tigers','Eagles','Landers','Heroes') else None)
        isP=p['type']=='P'
        allc=by[p['ko']]
        if team: allc=[r for r in allc if team in r['_teams']]
        c=[r for r in allc if ((('투수' in r['포지션'] or r['포지션']=='투타겸업') if isP else (r['포지션']!='투수' )))]
        if not c: c=allc   # 자료의 포지션 표기가 다른 경우(예: 최정이 투수로 표기)는 이름·팀·나이로만 매칭
        if p.get('src')=='F' and not isP:   # 퓨처스 선수는 포수/내야/외야 구분을 알고 있다 → 지명 당시 포지션이 다른 후보는 제외(동명이인 구분)
            gp={'C':'포수','1B':'내야수','2B':'내야수','3B':'내야수','SS':'내야수','LF':'외야수','CF':'외야수','RF':'외야수'}.get(p.get('pos'))
            if gp:
                c2=[r for r in c if r['포지션']==gp or r['포지션']=='투타겸업']
                if c2 or NAMESAKE.get((p['ko'],'B'),0)>1: c=c2   # 동명이인이 있으면 포지션 구분이 안 맞는 지명 이력은 부여하지 않는다
        def birth(r):
            y=int(r['연도']);univ=any(re.search(r'대$',t) and t not in ALI for t in r['_toks'])
            return y-(21 if any(TWO.search(t) for t in r['_toks']) else 23) if univ else y-19
        cur=2027-p['age']
        tol=2 if p.get('birth') else 5
        c0=[r for r in c if int(r['연도'])<=2027 and id(r) not in claimed]
        c=[r for r in c if abs(birth(r)-cur)<=tol and int(r['연도'])<=2027]
        if not c and p.get('ageEst') and team and len(c0)==1:   # 나이가 추정값(기본 24세)이라 ±5세 안에 없는 베테랑(예: 2026년 퓨처스에만 나온 박종훈·한현희): 같은 구단 이력·포지션군 후보가 단 1명일 때만 나이 조건 없이 연결
            c=c0;st.setdefault('wide',[]).append((p['ko'],p['team'],c0[0]['연도']))
        c2=[r for r in c if id(r) not in claimed]
        if c2: c=c2   # 먼저 배정된 지명 행은 후보에서 뺀다(남은 후보가 있을 때)
        if len(c)>1:
            c.sort(key=lambda r:abs(birth(r)-cur))
            if abs(birth(c[0])-cur)==abs(birth(c[1])-cur):
                man=MANUAL_DH.get((p['ko'],p.get('team'),p['age']))   # 동명이인 수동 확정(사용자 지정): 한화 박준영 — 어린 쪽(24세)=2022 1라운드 전체 1순위, 다른 쪽=2026 육성선수
                cm=[r for r in c if man and r['갈래']==man]
                if len(cm)==1: c=cm
                else: st['amb'].append(p['ko']);continue
        if len(c)!=1: st['miss']+=1;continue
        r=c[0];toks=r['_toks']
        if id(r) in claimed:   # 이미 다른 선수가 가진 지명 이력 → 같은 사람일 수 없으므로 부여하지 않는다
            st['dup'].append((p['id'],p['ko'],claimed[id(r)]));continue
        claimed[id(r)]=p['id']
        univ=any(re.search(r'대$',t) and t not in ALI for t in toks) and not any('중퇴' in t for t in toks)
        rnd=re.match(r'(\d+)라운드',r['갈래']);pick=re.search(r'(\d+)',r['자리'] or '')
        p['dh']={'y':int(r['연도']),'univ':univ,'two':any(TWO.search(t) for t in toks),'deb':int(r['데뷔']) if r['데뷔'] else None,'ss':int(r['시즌']) if r['시즌'] else 0,
                 'g':int(r['통산 경기']) if r['통산 경기'] else 0,'pa':int(r['타석']) if r['타석'] else 0,'ip':float(r['이닝'].split('.')[0]) if r['이닝'] else 0,
                 'one':bool(team) and bool(r['_teams']) and set(r['_teams'])=={team},
                 'dt':ALI.get(r['지명 구단']),'first':r['갈래']=='1차','kind':r['갈래'],'round':int(rnd.group(1)) if rnd else None,'pick':int(pick.group(1)) if pick else None,'school':toks[0]}
        if p.get('ageEst'):   # 생년월일을 모르는 선수는 입단 연도·학력으로 나이를 다시 추정
            p['age']=2027-birth(r);p['ageEstDraft']=True
        st['ok']+=1
    return st
DHS=load_drafthist(players)

# 영구결번 기준 보정용: 2004~ 구단별 통산 WAR(사용자 제공 CSV, 팀·이름·구단 입단연도·WAR) → p['lg'] = {구단코드: WAR}. 구단 소속분 WAR이라 영구결번 판정(한 구단 기준)에 쓴다.
def load_warref(players):
    import csv
    f=D+'game/refdata/war_2004_by_team.csv'
    st={'ok':0,'players':0,'miss':[]}
    if not os.path.exists(f): return st
    TMC={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    ALIAS={'손광민':'손아섭'}   # 개명 전 이름
    by={}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        n=ALIAS.get(r['이름'],r['이름']);y=2000+int(r['연도']);by.setdefault(n,[]).append((TMC[r['팀']],y,float(r['WAR']),r['포지션']))
    for n,rows in by.items():
        miny=min(y for _,y,_,_ in rows)
        c=[p for p in players if p['ko']==n and not p.get('foreign') and p.get('dh') and p['dh'].get('y') and p['dh']['y']<=miny+1 and miny-p['dh']['y']<=4 and p.get('age',0)>=24]   # 신인 동명이인 배제(입단이 CSV 첫 연도보다 늦으면 다른 선수)
        if len(c)!=1:
            if len(c)>1: st['miss'].append((n,'모호 %d'%len(c)))
            continue
        c[0]['lg']={t:round(w,2) for t,_,w,_ in rows};st['ok']+=len(rows);st['players']+=1
    return st
WREF=load_warref(players)

# 병역 상태(사용자 제공 2026년 11월 말 기준 목록) → p['mil'] = {'st': done|ag|serving|pending|sangmu27, 'enlist': 'YYYY-MM'|None, 'src': 'list'}.
#  매칭: 이름 + 구단(상무 복무자는 원소속 milTeam) → 동명이인은 원문 단서(좌완/우완·투타) → 구단이 다르면 리그 전체에서 이름이 유일할 때만. 모호·없음·상충은 보고서로 남긴다.
#  게임 데이터에 이미 상무 복무(입대 연월 포함)로 있는 선수는 그대로 둔다(목록과 다르면 상충으로 기록).
def load_military(players):
    f=D+'game/refdata/military_2026.json'; rep={'ok':0,'miss':[],'amb':[],'conflict':[]}
    if not os.path.exists(f): return rep
    M=json.load(open(f,encoding='utf8')); by={}
    for p in players:
        if not p.get('foreign'): by.setdefault(p['ko'],[]).append(p)
    def find(n,t,typ=None,hint=''):
        c=by.get(n,[]); ct=[p for p in c if p['team']==t or (p['team']=='MIL' and p.get('milTeam')==t)]
        if typ: ct=[p for p in ct if p['type']==typ] or ct
        if hint=='좌완': ct=[p for p in ct if p.get('throws')=='L']
        if hint=='우완': ct=[p for p in ct if p.get('throws')!='L' and p['type']=='P']
        if len(ct)==1: return ct[0],None
        if len(ct)>1: return None,'모호 %d명'%len(ct)
        if len(c)==1: return c[0],None
        return None,('없음' if not c else '다른 구단 동명이인 %d명'%len(c))
    for t,T in M.items():
        if t.startswith('_'): continue
        items=[(n,k,None,None,'') for k in ('ag','done','pending','sangmu27') for n in T.get(k,[])]
        items+=[(x[0],'serving',x[1],None,x[2] if len(x)>2 else '') for x in T.get('serving',[])]
        items+=[(x[0],'done',None,x[1],x[2]) for x in T.get('done_amb',[])]
        for n,k,en,typ,hint in items:
            HINT={('Eagles','이태양'):('P',30),('Tigers','최원준'):('B',28),('Twins','김현수'):('B',35),('Heroes','이주형'):('B',26)}   # 원문의 포지션·연차로 동명이인 구분(투수 이태양 37세, 외야수 최원준 30세·김현수 39세·이주형 26세)
            if (t,n) in HINT:
                ty,ma=HINT[(t,n)]; c=[q for q in by.get(n,[]) if q['type']==ty and q.get('age',0)>=ma]; p,why=(c[0],None) if len(c)==1 else (None,'모호 %d명'%len(c))
            elif t=='Eagles' and n=='이승현' and k=='serving':   # 원문: 포수 이승현(2026년 4월 상무 입대) — 게임 데이터의 상무 복무 이승현(원소속 한화)
                c=[q for q in by.get(n,[]) if q['team']=='MIL' and q.get('milTeam')=='Eagles']; p,why=(c[0],None) if len(c)==1 else (None,'모호')
            else: p,why=find(n,t,typ,hint)
            if not p: (rep['miss'] if why=='없음' else rep['amb']).append('%s:%s(%s) %s'%(t,n,k,why)); continue
            if p.get('mil'): rep['conflict'].append('%s:%s 중복 지정(%s→%s)'%(t,n,p['mil']['st'],k)); continue
            if p['team']=='MIL' and k=='serving' and en and p.get('milFrom') and p['milFrom'].replace('.','-')!=en: rep['conflict'].append('%s:%s 입대 연월 목록 %s, 게임 데이터 %s'%(t,n,en,p.get('milFrom')))
            if p['team']=='MIL' and k!='serving':
                rep['conflict'].append('%s:%s 목록 %s, 게임 데이터는 상무 복무 중(%s 입대) → 복무 유지'%(t,n,k,p.get('milFrom'))); p['mil']={'st':'serving','enlist':None,'src':'data','after':'done'}; continue
            p['mil']={'st':k,'enlist':en,'src':'list'}; rep['ok']+=1
    # 검색으로 확인한 목록 정정(game/data/military_fix_2026.csv): 목록 상태가 일치할 때만 바꾼다(목록이 바뀌었으면 정정을 적용하지 않고 보고)
    import csv
    TMF={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    ff=D+'game/data/military_fix_2026.csv'; rep['fix']=[]
    for r in (csv.DictReader(open(ff,encoding='utf-8-sig')) if os.path.exists(ff) else []):
        t=TMF[r['팀']]; c=[q for q in by.get(r['선수명'],[]) if (q['team']==t or q.get('milTeam')==t) and q.get('mil',{}).get('src')=='list']
        if len(c)!=1 or c[0]['mil']['st']!=r['목록상태']: rep['conflict'].append('정정 미적용 %s:%s(후보 %d명)'%(t,r['선수명'],len(c))); continue
        c[0]['mil']={'st':r['정정상태'],'enlist':None,'src':'fix','was':r['목록상태'],'why':r['근거']}; rep['fix'].append(r['선수명'])
    return rep
MILREP=load_military(players)

# FA 이력(사용자 제공 CSV): FA 행사 여부·등급·행사 횟수 → p['fah'](목록). 후보는 나이 27세 이상(FA 자격 연수 때문에), 동명이인은 FA 계약 CSV 매칭(p['ct'])·출전량으로 선택.
def load_fahist(players):
    import csv,re
    f=D+'game/data/fa_history.csv'
    if not os.path.exists(f): return {'ok':0,'miss':[]}
    by={}
    for p in players:
        if not p.get('foreign') and p.get('team')!='RET': by.setdefault(p['ko'],[]).append(p)
    st={'ok':0,'miss':[]}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        name=re.sub(r'\s*\(.*\)','',r['선수명']);hint=(re.findall(r'\((.*)\)',r['선수명']) or [''])[0]
        c=[p for p in by.get(name,[]) if p['age']>=27]
        if hint=='투수': c=[p for p in c if p['type']=='P']
        elif hint=='외야수': c=[p for p in c if p['type']=='B']
        c.sort(key=lambda p:(-(1 if p.get('ct') else 0),-((p.get('PA') or 0)+1.5*(p.get('IP') or 0))))
        if not c: st['miss'].append((r['선수명'],r['자격시즌']));continue
        p=c[0]
        g=r['등급'].split()[0] if r['등급'] and r['등급'].split()[0] in ('A','B','C') else None
        cnt=re.match(r'(\d+)',r['FA행사횟수_확인분'] or '');used=int(cnt.group(1)) if cnt else (1 if '두 번째 FA 자격' in (r['FA행사횟수_확인분'] or '') else None)
        pg=re.search(r'(\d{4}) ([ABC])',r['직전FA등급'] or '')
        p.setdefault('fah',[]).append({'y':int(r['자격시즌']),'g':g,'st':r['자격상태'].split()[0],'used':used,'prev':pg.group(2) if pg else None})
        st['ok']+=1
    return st
FAH=load_fahist(players)

# 2027 시즌 외국인 선수 계약(뉴스 검색으로 확정이 확인된 것만, game/data/foreign_2027.csv)
def load_foreign27():
    import csv
    f=D+'game/data/foreign_2027.csv'
    if not os.path.exists(f): return []
    TMF={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    out=[]
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        out.append(dict(team=TMF[r['팀']],name=r['선수명'],aq=r['구분']=='AQ',type='P' if r['포지션']=='투수' else 'B',status=r['상태'],total=int(r['총액_달러']) if r['총액_달러'] else None,
                        bonus=int(r['계약금_달러']) if r['계약금_달러'] else None,opt=int(r['옵션_달러']) if r['옵션_달러'] else None,term=r['기간'],date=r['확정일'],
                        age=int(r['나이_보도']) if r.get('나이_보도') else None,throws={'좌':'L','우':'R'}.get(r.get('투_보도') or '')))   # 나이·투(보도 기준): KBO 조회 값이 없는 신규 외국인에게만 씀
    return out
FOREIGN27=load_foreign27()
# 2027 신인·외국인의 등번호·생년월일·체격(KBO 공식 선수 조회, game/data/kbo_lookup_2027.csv): 구단·포지션·출생연도까지 맞은 선수만. 없는 값은 비워 둔다(게임은 '미정' 표시)
def load_lookup27():
    import csv
    f=D+'game/data/kbo_lookup_2027.csv'; st={'rookie':0,'foreign':0,'miss':[]}
    if not os.path.exists(f): return st
    for r in csv.DictReader(l for l in open(f,encoding='utf-8') if not l.startswith('#')):
        lst=DRAFT if r['구분']=='신인' else FOREIGN27; c=[d for d in lst if d['name']==r['선수명'] and d['team']==r['구단']]
        if len(c)!=1: st['miss'].append(r['선수명']); continue
        d=c[0]; sameT={'Eagles':'한화','Twins':'LG','Landers':'SSG','Bears':'두산','Heroes':'키움','Wiz':'KT','Dinos':'NC','Giants':'롯데','Lions':'삼성','Tigers':'KIA'}[r['구단']]==r['조회소속']; d['kbo']={'no':(r['등번호'] or None) if sameT else None,'noNote':None if sameT else '조회 소속('+r['조회소속']+')이 계약 구단과 달라 등번호 미반영','birth':r['생년월일'] or None,'ht':int(r['키_cm']) if r['키_cm'] else None,'wt':int(r['몸무게_kg']) if r['몸무게_kg'] else None,'kid':r['KBO_playerId'] or None,'hand':r.get('투타') or None}
        if r['구분']=='신인' and r['생년월일'] and not d.get('birthYear'): d['birthYear']=int(r['생년월일'][:4]); d['byKbo']=True   # 드래프트 자료에 출생연도가 없던 신인
        st['rookie' if r['구분']=='신인' else 'foreign']+=1
    return st
LK27=load_lookup27()

# 2027 FA 승인 선수 22명(KBO 2026-11-16 공시). 상태 '계약'(양의지·오태곤)은 FA 계약 CSV로 이미 반영, '미계약'은 시장에서 시작
def load_faclass():
    import csv
    f=D+'game/data/fa_class_2027.csv'
    if not os.path.exists(f): return []
    TMC={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    def _fadate(r):   # 계약 체결일(이적 FA 1년 양도 금지 기산일): '계약' 칸의 날짜, 없으면 '근거' 칸의 마지막 날짜(구단 공식 발표일), 둘 다 없으면 None
        a=re.findall(r'\d{4}-\d{2}-\d{2}',r['계약'] or ''); b=re.findall(r'\d{4}-\d{2}-\d{2}',r.get('근거') or '')
        return a[0] if a else (b[-1] if b else None)
    out=[]
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        to=TMC.get((r['계약'] or '').split(' ')[0])   # 계약 칸이 '구단 …'으로 시작하면 이적 계약(예: 'SSG 8년 308억(이적)')
        out.append(dict(team=TMC[r['팀']],name=r['선수명'],type='P' if r['포지션']=='투수' else 'B',pos=r['포지션'],signed=r['상태']=='계약',note=r['계약'],to=to if to and to!=TMC[r['팀']] else None,date=_fadate(r)))
    return out
FACLASS=load_faclass()
# 2027 FA 이적의 실제 보상 결정(fa_comp_2027.csv): 원소속 구단이 지명한 보상선수·보상금 → 게임 시작 때 게임 규칙 대신 실제 결정을 적용
def load_facomp():
    import csv
    f=D+'game/data/fa_comp_2027.csv'
    if not os.path.exists(f): return []
    TMC={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    TY=lambda pos:'P' if pos=='투수' else 'B'
    return [dict(fa=r['FA선수'],faType=TY(r['FA포지션']),frm=TMC[r['원소속']],to=TMC[r['영입구단']],pick=r['보상선수'] or None,pickType=TY(r['보상선수_포지션']) if r['보상선수'] else None,amt=float(r['보상금_억']),date=r['발표일'],src=r['근거']) for r in csv.DictReader(open(f,encoding='utf-8-sig'))]
FACOMP=load_facomp()
# 2025 구단 재무(감사보고서·언론 보도 종합, finance_2025.csv) + 2026 평균 관중·구장 수용인원 → 입장 수입 모델의 입력
def load_finance():
    import csv
    f=D+'game/data/finance_2025.csv'
    if not os.path.exists(f): return {}
    TMC={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    fl=lambda v: float(v) if v not in ('',None) else None
    aud={}
    fa=D+'game/data/finance_audit_2025.csv'
    if os.path.exists(fa):
        for r in csv.DictReader(open(fa,encoding='utf-8-sig')): aud.setdefault(TMC[r['팀']],[]).append([r['구분'],r['항목'],fl(r['금액_억']),r['비고']])
    cst={}
    fc=D+'game/data/finance_cost_2025.csv'
    if os.path.exists(fc):
        for r in csv.DictReader(open(fc,encoding='utf-8-sig')): cst[TMC[r['팀']]]=dict(team=fl(r['선수단운영비_억']),staff=fl(r['직원급여_억']),game=fl(r['경기진행_억']),biz=fl(r['사업·구장원가_억']),unsplit=fl(r['선수단+사업 미분리_억']),other=fl(r['기타(감가·수수료·협회비 등)_억']),total=fl(r['영업비용_억']),note=r['분류 근거'])
    return {TMC[r['팀']]:dict(costs=cst.get(TMC[r['팀']]),audit=aud.get(TMC[r['팀']],[]),rev=fl(r['매출_억']),cost=fl(r['영업비용_억']),op=fl(r['영업이익_억']),gate=fl(r['입장수입_억']),md=fl(r['사업(MD)수입_억']),att=int(r['2026평균관중']),att25=int(r['2025평균관중']),g26=int(r['2026홈경기수']),tot26=int(r['2026총관중']),gate26=fl(r['2026입장수입_억']),tot25=int(r['2025총관중']),park=r['구장'],cap=int(r['수용인원']),capsrc=r['수용인원_근거'],par=fl(r['모기업의존도_%']),parsrc=r['의존도_근거'],capchg=[[int(x.split(':')[0]),int(x.split(':')[1])] for x in r['수용인원_변경'].split(';') if x],chgsrc=r['변경_근거'],note=r['비고']) for r in csv.DictReader(open(f,encoding='utf-8-sig'))}
FINANCE=load_finance()
# 코칭스태프: ① 사용자 제공 1군 감독·코치(coaches_managers_2026.csv, 2026-10 기준) + 퓨처스 감독·코치(coaches_futures_2026.csv, 2026 기준) ② 2027 보도 변동(coaches_2027.csv: 감독 교체·코치 이동·신규)
# 코치 보직은 명단에 없어 선수 시절 포지션(드래프트 자료)으로 추정, 자료 없음은 게임에서 부족한 보직으로 배정. 능력치는 모두 가상.
def load_coaches():
    import csv,re
    TMC={'한화':'Eagles','LG':'Twins','SSG':'Landers','두산':'Bears','키움':'Heroes','KT':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers'}
    out=[];f=D+'game/data/coaches_2027.csv'
    news=list(csv.DictReader(open(f,encoding='utf-8-sig'))) if os.path.exists(f) else []
    # 1군 감독: 사용자 제공(2026-10) → 2027 보도 감독 교체(한화 류지현·롯데 이동욱)로 덮어씀
    mg={}
    fm=D+'game/data/coaches_managers_2026.csv'
    cm=list(csv.DictReader(open(fm,encoding='utf-8-sig'))) if os.path.exists(fm) else []
    for r in cm:
        if r['구분']=='감독': mg[TMC[r['구단']]]=dict(team=TMC[r['구단']],name=r['이름'],role='감독',level='1군',src='사용자 제공 1군 감독·코치 명단(2026-10 기준)',birth=r['생년월일'])
    for r in news:
        if r['보직']=='감독' and r['이름']!='(미확인)':
            t=TMC[r['팀']]
            if t not in mg or mg[t]['name']!=r['이름']: mg[t]=dict(team=t,name=r['이름'],role='감독',level='1군',src=r['근거'],birth=None)
    out+=list(mg.values())
    ALI={'SK':'Landers','SSG':'Landers','넥센':'Heroes','키움':'Heroes','히어로즈':'Heroes','우리':'Heroes','두산':'Bears','OB':'Bears','LG':'Twins','MBC':'Twins','KT':'Wiz','kt':'Wiz','NC':'Dinos','롯데':'Giants','삼성':'Lions','KIA':'Tigers','해태':'Tigers','한화':'Eagles','빙그레':'Eagles','현대':'Heroes','쌍방울':'Landers'}
    TWO=re.compile(r'과학|전문|영동|산업|관광|디지털|사이버|국제대')
    dr=[]
    for r in csv.DictReader(open(D+'game/data/draft_2002_2027.csv',encoding='utf-8-sig')):
        toks=r['이력'].split('-');univ=any(re.search(r'대$',t) and t not in ALI for t in toks)
        by=int(r['연도'])-(21 if any(TWO.search(t) for t in toks) else 23) if univ else int(r['연도'])-19
        dr.append((re.sub(r'\s*\(.*\)','',r['선수']),by,r['포지션'],[ALI[t] for t in toks if t in ALI]))
    staff=[]   # (팀,이름,생년월일,구분,src)
    for r in cm:
        if r['구분']=='코치': staff.append((TMC[r['구단']],r['이름'],r['생년월일'],'1군','사용자 제공 1군 코치 명단(2026-10 기준)'))
    ff=D+'game/data/coaches_futures_2026.csv'
    if os.path.exists(ff):
        for r in csv.DictReader(open(ff,encoding='utf-8-sig')):
            if r['팀'] not in TMC: continue
            staff.append((TMC[r['팀']],r['이름'],r['생년월일'],'퓨처스 감독' if r['구분']=='감독' else '퓨처스','사용자 제공 퓨처스 선수등록 명단(2026 기준)'))
    # 2027 변동(보도): 한화 재계약 불발 코치 제외, 롯데 퓨처스 감독 박승민(전 한화 코치로 추정)·SSG 퓨처스 감독 박재상, 신규 영입
    GONE={('Eagles','양승관'),('Eagles','김재걸'),('Eagles','김민호'),('Eagles','박승민'),('Landers','박정권'),('Giants','김용희')}
    staff=[x for x in staff if (x[0],x[1]) not in GONE]
    for r in news:
        if r['보직']=='감독': continue
        role=r['보직'];t=TMC[r['팀']]
        if r['이름'] in ('박재상','박승민') or role=='퓨처스 감독': lv='퓨처스 감독'
        else: lv=r['구분']
        if any(x[0]==t and (x[1]==r['이름'] or x[1].startswith(r['이름']) or r['이름'].startswith(x[1])) for x in staff): continue
        staff.append((t,r['이름'],None,lv,'2027 보도: '+r['근거']))
    seen=set();inf={};alt={}
    for t,nm,bd,lv,src in staff:
        if (t,nm,bd) in seen: continue
        seen.add((t,nm,bd))
    for t,nm,bd,lv,src in staff:
        if lv=='퓨처스 감독' or not bd: continue
        b=int(bd[:4]);c=[x for x in dr if x[0]==nm and abs(x[1]-b)<=3];c.sort(key=lambda x:(t not in x[3],abs(x[1]-b)))
        pos=c[0][2] if c else None;role=None
        if pos:
            if '투수' in pos and pos!='투수,내야수': role='투수코치'
            elif pos=='포수': role='수비코치'
            else: alt[t]=alt.get(t,0)+1;role=['타격코치','수비코치'][alt[t]%2]
        inf[(t,nm,bd)]=role
    done=set()
    for t,nm,bd,lv,src in staff:
        if (t,nm,bd) in done: continue
        done.add((t,nm,bd))
        if lv=='퓨처스 감독': role='퓨처스 감독'
        else:
            # 2027 보도에 보직이 있으면 우선(전 투수코치 등)
            nr=[r['보직'] for r in news if TMC[r['팀']]==t and r['이름']==nm and r['보직'] not in('감독','퓨처스 감독')]
            role=nr[0] if nr else (inf.get((t,nm,bd)) or '보직 미상')
        out.append(dict(team=t,name=nm,role=role,level=lv,src=src,birth=bd))
    return out
COACHES=load_coaches()
# 능력치 척도(20-80): ratings.py 와 같은 방식(규정 타자 PA≥300 / 규정 투수 TBF≥200 가중 평균·표준편차)
def scale(rows,fields,w):
    out={}
    for f in fields:
        v=[r['p'][f] for r in rows];t=[w(r) for r in rows];mu=sum(a*b for a,b in zip(v,t))/sum(t);sd=math.sqrt(sum(b*(a-mu)**2 for a,b in zip(v,t))/sum(t));out[f]=[mu,sd]
    return out
regB=[b for b in R['batters'] if b['PA']>=300];regP=[p for p in R['pitchers'] if p['TBF']>=200]
# 고교 → 연고 구단(사용자 제공 지역 연고 학교 표): 선수 DB의 약칭(유신고·선린인고 등)과 맞추기 위해 도시 접두어를 뗀 별칭도 등록
def load_school_home():
    import csv
    f=D+'game/data/school_home.csv'
    if not os.path.exists(f): return {}
    TMC={'두산':'Bears','LG':'Twins','키움':'Heroes','SSG':'Landers','KT':'Wiz','한화':'Eagles','KIA':'Tigers','삼성':'Lions','롯데':'Giants','NC':'Dinos'}
    CITY=['수원','안양','안산','시흥','의정부','평택','천안','순천','정읍','나주','대구','포항','속초','구미','부산','마산','양산','파주','동두천','부천','구리','경기','광주','서울','인천','청주']
    EXTRA={'광주일고':'광주제일고','포철고':'포항제철고','선린인고':'선린인터넷고','동산고':'인천동산고'}
    sh={}
    for r in csv.DictReader(open(f,encoding='utf-8-sig')):
        tm=[TMC[x] for x in r['구단'].split('|')];n=r['학교']
        names={n}
        for c in sorted(CITY,key=len,reverse=True):
            if n.startswith(c) and len(n)-len(c)>=3 and n not in ('서울동산고',): names.add(n[len(c):])
        for a in sorted(names): sh.setdefault(a,[]).append((tm,n))
    out={}
    for a,v in sh.items():
        full={n for _,n in v}
        if len(full)>1 and a not in EXTRA: continue   # 모호한 약칭은 제외
        out[a]=v[0][0]
    for a,full in EXTRA.items():
        for _,vv in sh.items():
            for tm,n in vv:
                if n==full: out[a]=tm
    return out
SCHOOLHOME=load_school_home()
def load_awards():   # 실제 KBO MVP·신인왕·골든글러브 2020~2025(사용자 제공) + 2026 MVP·신인왕(2026-11-26 시상식 보도 검색) + 2026 골든글러브(2026-12-08 시상식 보도 검색)
    import csv
    f=D+'game/data/awards_2020_2026.csv'
    return [dict(y=int(r['연도']),k=r['구분'],pos=r['포지션'],name=r['선수'],team=r['팀'],note=r['비고']) for r in csv.DictReader(open(f,encoding='utf-8-sig'))] if os.path.exists(f) else []
AWARDS=load_awards()
# 개명 선수 표기: 원천 기록(영문 기록 사이트)이 개명 전 이름을 쓰는 경우, 모든 이름 매칭이 끝난 뒤 현재 KBO 등록명으로 바꾼다(KBO ID로 본인 확인)
# KBO 역대 통산 순위(검증된 기준선 이상 전원, 2026 종료 기준): game/data/kbo_alltime_2026.csv — 수집·검증은 game/tools/alltime/
def load_alltime():
    import csv
    fp=D+'game/data/kbo_alltime_2026.csv'
    if not os.path.exists(fp): return None
    out={}
    for r in csv.DictReader(l for l in open(fp,encoding='utf-8') if not l.startswith('#')):
        c=out.setdefault(r['항목'],{'cut':int(r['기준선']),'list':[]})
        c['list'].append([r['KBO_playerId'],r['선수명'],int(r['통산']),r['은퇴']=='Y',r['마지막팀'],int(r['마지막연도']) if r['마지막연도'].isdigit() else None])
    for k,c in out.items():
        assert all(x[2]>=c['cut'] for x in c['list']), k
        assert [x[2] for x in c['list']]==sorted([x[2] for x in c['list']],reverse=True), k
    return out
ALLTIME=load_alltime()
# 영구결번 선수 KBO 정규시즌 통산(공식 기록실): game/data/kbo_retired_numbers_2026.csv — game/tools/alltime/retired_export.py
def load_retired():
    import csv
    fp=D+'game/data/kbo_retired_numbers_2026.csv'
    if not os.path.exists(fp): return {}
    out={}
    for r in csv.DictReader(l for l in open(fp,encoding='utf-8') if not l.startswith('#')):
        k=r['kind']; keep=['AVG','H','HR','RBI','SB'] if k=='B' else ['ERA','W','L','SV','HLD','IP','SO']
        out.setdefault(r['team'],{})[r['no']]=dict(name=r['name'],kind=k,first=int(r['first']),last=int(r['last']),club=int(r['clubSeasons']),G=int(r['G']),url=r['url'],**{x:r[x] for x in keep})
    return out
RETCAREER=load_retired()
RENAMED={('Giants','나종덕','67539'):('나균안','Gyun-an Na 나균안')}
for p in players:
    k=(p['team'],p['ko'],p.get('kid'))
    if k in RENAMED: p['ko'],p['name']=RENAMED[k]
for p in players:
    if p.get('no') not in (None,''): p['noT']=p['team']   # 등번호는 그 번호를 받은 구단에서만 유효(이적하면 새 번호 발표 전까지 미정)
for p in players:   # 2027 FA 이적 적용(자료 매칭 뒤): 새 구단 등번호는 공식 발표 전 → 미정(노출 번호는 원소속 번호였음)
    if p.get('faTo'): p['team']=p.pop('faTo'); p['moved']=True; p['noPrev']=p.get('no'); p['no']=None; p.pop('noT',None)
# 사용자 확인 등번호(공식 발표 자료 미보관): 구자욱 SSG No.5(2026-12-03 사용자 지시). 같은 구단에서 그 번호를 쓰던 선수는 번호를 비우고 게임이 빈 번호를 배정(가상, 실제 변경 번호 아님 ⚠)
USER_NO=[('구자욱','Landers','B','5')]
for ko,tm,ty,no in USER_NO:
    c=[p for p in players if p['ko']==ko and p['team']==tm and p['type']==ty]; assert len(c)==1,(ko,tm,len(c)); q=c[0]
    for o in players:
        if o is not q and o['team']==tm and str(o.get('no'))==no: o['noPrev']=o['no']; o['no']=None; o.pop('noT',None); o['noGame']=True; o['noBump']=ko
    q['no']=no; q['noT']=tm; q['noUser']=True; q.pop('noPrev',None)
RSV=load_reserve27(players)   # 모든 자료 매칭(등록·통산·수비 등은 이름+구단 기준)과 개명 반영이 끝난 뒤에 구단 이동·추가를 적용
def load_stadium():   # 구장 소유·사용권·분담·대관 수익권·일정(보도 기준, 미확인 칸은 빈 값 → 게임 규칙에 쓰지 않음)
    import csv
    f=D+'game/data/stadium_rights_2026.csv'
    if not os.path.exists(f): return {}
    TM={'삼성':'Lions','NC':'Dinos','한화':'Eagles','KIA':'Tigers','LG':'Twins','두산':'Bears','키움':'Heroes','롯데':'Giants','SSG':'Landers','KT':'Wiz'}
    iv=lambda x: int(x) if x.strip() else None
    out={}
    for r in csv.DictReader(l for l in open(f,encoding='utf-8') if not l.startswith('#')):
        assert r['구단'] in TM,(r['구단'])
        out[TM[r['구단']]]=dict(park=r['구장'],owner=r['소유'],op=r['운영형태'],from_=iv(r['사용권_시작']),to=iv(r['사용권_종료']),burden=iv(r['구단부담_억']),total=iv(r['총사업비_억']),event=r['대관수익권'],name=r['명칭'],plan=r['일정'],status=r['확인상태'],src=r['근거'])
    assert len(out)==10
    return out
STADIUM26=load_stadium()
out={'stadium2026':STADIUM26,'alltime':ALLTIME,'retCareer':RETCAREER,'awards':AWARDS,'schoolHome':SCHOOLHOME,'coaches':COACHES,'finance':FINANCE,'faclass2027':FACLASS,'facomp2027':FACOMP,'foreign2027':FOREIGN27,'draft2027':DRAFT,'teams':TEAMS,'players':players,'league_bat':R['league_bat'],'team_def':R['team_def'],'pf':PK['pf_by_team'],
 'fielding':{'lg':F['lg'],'team_avg_range':F['team_avg_range']},
 'scale':{'B':scale(regB,['k','bb','hr','babip','xbh','sba'],lambda r:r['PA']),'P':scale(regP,['k','bb','hr','babip'],lambda r:r['TBF'])}}
os.makedirs(D+'game/src',exist_ok=True)
json.dump(out,open(D+'game/src/gamedata.json','w',encoding='utf8'),ensure_ascii=False,separators=(',',':'))
from collections import Counter
print('선수',len(players),Counter(p['type'] for p in players),'팀별',Counter(p['team'] for p in players).most_common(3),'| KB',os.path.getsize(D+'game/src/gamedata.json')//1024)
print('나이 공란(28세 가정):',NOAGE)
print('주 포지션 분포',Counter(p['pos'] for p in players if p['type']=='B'))

print('투타 매칭',HITS,'| 건너뜀(소속 불일치/모호)',SKIP,'| 1군 데이터에 없는 2군 선수',len(MISS))

if FUT:
    print('퓨처스 타자: 1군 선수와 매칭',FUT[3],'| 신규 2군 타자',len(FUT[0]),'| 소속 미정(상무·울산)',len(FUT[2]))
    print('환산식',{k:{a:round(b,4) for a,b in v.items()} for k,v in FUT[1].items()})

if FUTP:
    print('퓨처스 투수: 1군 선수와 매칭',FUTP[3],'| 신규 2군 투수',len(FUTP[0]),'(선발 추정 %d)'%sum(1 for p in FUTP[0] if p['role']=='SP'),'| 소속 미정(상무·울산)',len(FUTP[2]))
    print('투수 환산식',{k:{a:round(b,4) for a,b in v.items()} for k,v in FUTP[1].items()})

print('군 복무(상무) 반영:',sum(1 for p in players if p.get('team')=='MIL'),'명 (기존 1군 데이터 %d, 신규 %d)'%(sum(1 for p in players if p.get('team')=='MIL' and p.get('src')!='F'),sum(1 for p in players if p.get('team')=='MIL' and p.get('src')=='F')))

print('연봉 반영',SALOK,'명 | 동명이인 등으로 건너뜀',len(SALSKIP),'| 선수 데이터에 없음',len(SALMISS),'| 외국인',sum(1 for p in players if p.get('foreign')))

print('1군 명단(생년월일·투타): 매칭',R1['ok'],'| 나이 정정',R1['agefix'],'| 1군 등록',R1['reg1'],'| 모호',R1['amb'],'| 미매칭',R1['miss'])
print('KBO 등록 현황(등번호·투타·생년월일·체격): 매칭',RG.get('ok'),'| 등번호',RG.get('no'),'| 투타',RG.get('hand'),'| 생년월일 새로',RG.get('newbirth'),'(나이 정정',RG.get('agefix'),') | 구단 다름',RG.get('moved'),'| 모호',RG.get('amb'),'| 미매칭 행',RG.get('miss'),'| 구단 다름 목록',RG.get('movedL'),'| 의심 제외',RG.get('suspect'))
print('KBO 선수 조회 보충: 매칭',RS.get('ok'),'| 등번호',RS.get('no'),'| 번호 없음(#)',RS.get('nonum'),'| 생년월일',RS.get('birth'),'| 투타',RS.get('hand'),'| 모호',RS.get('amb'))
print('KBO 1군 수비 기록(세부 포지션): 반영',RD.get('ok'),'| 포지션 변경',RD.get('changed'),'| 1군 기록 없음(추정 유지)',RD.get('none'),'| 다른 구분만 출장(추정 유지)',RD.get('outgrp'))
print('KBO 좌우 기록(상성 배수): 배수',RSP.get('pls'),'| 표시 기록',RSP.get('spl'),'| 리그 평균 차(wOBA)',RSP.get('mean'))
print('KBO 통산 기록(정규시즌, ~2026): 선수',RC.get('ok'),'| 시즌 행',RC.get('seasons'),'| 통산 합계 불일치',RC.get('mismatch')[:8] if RC.get('mismatch') else 0)
print('외국인 연차 초기화:',RF['n'],'명 | 2년차 이상',len(RF['long']),sorted(RF['long'],key=lambda x:-x[2])[:8])

print('2027 드래프트 지명',len(DRAFT),'명')

print('2027 신인·외국인 KBO 조회 반영: 신인',LK27['rookie'],'외국인',LK27['foreign'],'| 미매칭',LK27['miss'])
print('2027 보류선수 명단: 보류 매칭',RSV['resv'],'| 제외(자유계약)',len(RSV['out']),'| 제외 중 게임에 없음',RSV['out_miss'],'| 구단 이동',RSV['move'],'| 동명이인 미이동',RSV['move_amb'],'| 추가',RSV['add'],'| 능력치 근거 없어 미추가',RSV['add_miss'])
print('2027 보류 명단에 없는 외국인(원소속 복귀 금지)',len(RSV.get('fgone',[])),RSV.get('fgone',[]),'| 아시아쿼터 구분 보정',RSV.get('aqfix'))
print('FA 계약 반영',FAC['ok'],'| 시장 진출',FAC['fa'],'| 매칭 실패',FAC['skip'])

print('개명 병합(이전이름→현재이름·팀)',len(RENAMED),RENAMED)
print('드래프트 이력 중복 방지 제외',DHS['dup'])
print('드래프트 이력 매칭',DHS['ok'],'| 나이 추정 선수 넓은 매칭',DHS.get('wide'),'| 모호',DHS['amb'],'| 미매칭',DHS['miss'],'| 나이 재추정',sum(1 for p in players if p.get('ageEstDraft')))

print('영구결번 WAR 참고(구단별)',WREF['players'],'명 매칭',WREF['ok'],'행 | 모호',WREF['miss'])
print('병역 상태 매칭',MILREP['ok'],'명 | 게임 데이터에 없음',len(MILREP['miss']),'| 모호',len(MILREP['amb']),'| 상충',len(MILREP['conflict']),'| 검색 정정',MILREP.get('fix'))
open(D+'game/refdata/military_match_report.txt','w',encoding='utf8').write('병역 목록 매칭 보고(빌드 시 생성)\n\n[게임 데이터에 없음]\n'+'\n'.join(MILREP['miss'])+'\n\n[모호해서 반영하지 않음]\n'+'\n'.join(MILREP['amb'])+'\n\n[상충]\n'+'\n'.join(MILREP['conflict'])+'\n\n[검색 정정 적용(military_fix_2026.csv)]\n'+'\n'.join(MILREP.get('fix',[]))+'\n')
print('FA 이력 반영',FAH['ok'],'행 | 미매칭(은퇴·자료 없음)',FAH['miss'])

print('2027 외국인 확정 계약',len(FOREIGN27),'건')

print('2027 FA 실제 보상 결정',[(x['fa'],x['pick'],x['amt']) for x in FACOMP])
print('2027 FA 승인 선수',len(FACLASS),'명 (계약 확정 %d)'%sum(1 for x in FACLASS if x['signed']))
