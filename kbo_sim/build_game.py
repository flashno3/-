"""감독 모드 빌드: python3 build_game_data.py && python3 build_game.py -> game/index.html (단일 파일), game/artifact.html (게시용 본문)"""
import os
D=os.path.dirname(os.path.abspath(__file__))+'/';S=D+'game/src/'
rd=lambda p:open(p,encoding='utf8').read()
t=rd(S+'template.html')
parts={'/*__STYLE__*/':rd(S+'style.css'),'/*__DATA__*/':'const KBO_BASE='+rd(S+'gamedata.json')+';','/*__LOGOS__*/':'const KBO_LOGOS='+rd(S+'logos.json')+';','/*__ENGINE__*/':rd(D+'web/src/engine.js'),'/*__LEAGUE__*/':rd(S+'league.js'),'/*__OFFSEASON__*/':'\n'.join(rd(S+f+'.js') for f in ['off_common','off_growth','off_rookies','off_contract','off_draft','off_fa','off_rules','off_events','off_goals','off_advance','off_rival','off_season','off_finance','off_injury','off_salary','club_history','arcs','arcs2','legends','ceremony','allstar','aiworld','unrest','drama','military','moments','intl','decide','mgrseat','lgnews', 'clutch', 'wear', 'gameday', 'stakes', 'pbp']),'/*__NEGOTIATE__*/':rd(S+'negotiate.js'),'/*__WORLD__*/':rd(S+'world.js'),'/*__TRAINING__*/':rd(S+'training.js'),'/*__SCOUT__*/':rd(S+'scout.js'),'/*__INVEST__*/':rd(S+'invest.js')+'\n'+rd(S+'career.js')+'\n'+rd(S+'feud.js')+'\n'+rd(S+'foreigncap.js')+'\n'+rd(S+'gm.js')+'\n'+rd(S+'records.js')+'\n'+rd(S+'saber.js')+'\n'+rd(S+'postrain.js')+'\n'+rd(S+'history.js')+'\n'+rd(S+'identity.js')+'\n'+rd(S+'rebuild.js')+'\n'+rd(S+'era.js')+'\n'+rd(S+'profile.js')+'\n'+rd(S+'budget.js')+'\n'+rd(S+'ops.js')+'\n'+rd(S+'stadium.js')+'\n'+rd(S+'funding.js')+'\n'+rd(S+'aiinvest.js')+'\n'+rd(S+'fans.js')+'\n'+rd(S+'annals.js')+'\n'+rd(S+'color.js')+'\n'+rd(S+'abroad.js')+'\n'+rd(S+'lineage.js')+'\n'+rd(S+'press.js')+'\n'+rd(S+'duel.js')+'\n'+rd(S+'trade_talk.js')+'\n'+rd(S+'depth.js')+'\n'+rd(S+'region.js')+'\n'+rd(S+'calendar.js')+'\n'+rd(S+'restpol.js')+'\n'+rd(S+'retirees.js')+'\n'+rd(S+'mreport.js')+'\n'+rd(S+'hierarchy.js')+'\n'+rd(S+'draft2.js')+'\n'+rd(S+'mgrcontract.js')+'\n'+rd(S+'rumors.js')+'\n'+rd(S+'staffmtg.js')+'\n'+rd(S+'oppscout.js')+'\n'+rd(S+'fieldview.js')+'\n'+rd(S+'body3d.js')+'\n'+rd(S+'cast.js')+'\n'+rd(S+'pitchseq.js'),'/*__APP__*/':rd(S+'app.js')}
for k,v in parts.items():
    assert k in t,k
    t=t.replace(k,v)
shell=('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
       '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px system-ui}[hidden]{display:none!important}</style>\n</head>\n<body>\n')
open(D+'game/index.html','w',encoding='utf8').write(shell+t+'\n</body>\n</html>\n')
open(D+'game/artifact.html','w',encoding='utf8').write(t)
print('game/index.html',os.path.getsize(D+'game/index.html')//1024,'KB')
