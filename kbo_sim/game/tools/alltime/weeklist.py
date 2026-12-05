# 주간 예상 달성 기록 목록(제목·bdSe) 전 페이지 수집: postback 페이저
import re, html, sys, json, urllib.request, urllib.parse, http.cookiejar
U = 'https://www.koreabaseball.com/Record/Expectation/WeekList.aspx'
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def get(data=None):
    req = urllib.request.Request(U, data=urllib.parse.urlencode(data).encode() if data else None, headers={'User-Agent': 'Mozilla/5.0'})
    return op.open(req, timeout=60).read().decode('utf-8')
def hidden(s): return {m.group(1): html.unescape(m.group(2)) for m in re.finditer(r'<input type="hidden" name="([^"]+)" id="[^"]*" value="([^"]*)"', s)}
def items(s): return re.findall(r'href="WeekView\.aspx\?bdSe=(\d+)"[^>]*>([^<]+)<', s)
s = get(); out = {}; pfx = 'ctl00$ctl00$ctl00$cphContents$cphContents$cphContents$ucPager$'
for k, t in items(s): out[k] = t.strip()
for page in range(2, 40):
    h = hidden(s); btn = None
    m = re.findall(r"ucPager\$(btnNo\d+)&#39;,&#39;&#39;\)\"[^>]*>\s*%d\s*<" % page, s)
    btn = m[0] if m else ('btnNext' if 'btnNext' in s else None)
    if not btn: break
    h['__EVENTTARGET'] = pfx + btn; h['__EVENTARGUMENT'] = ''
    s2 = get(h); it = items(s2)
    if not it or all(k in out for k, _ in it): break
    for k, t in it: out[k] = t.strip()
    s = s2
json.dump(out, open(sys.argv[1], 'w'), ensure_ascii=False, indent=0); print(len(out), min(out.values()), max(out.values()))
