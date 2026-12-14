#!/usr/bin/env python3
"""Run from a clean checkout with Playwright, Chromium and AXE_PATH installed.
python qa/qa.py [http://127.0.0.1:8142] [qa/evidence/<git sha>]
Without an argument a loopback server is started; no hosting services are used.
"""
import asyncio, csv, http.server, json, os, re, subprocess, sys, threading
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

os.chdir(Path(__file__).resolve().parents[1])
sha = subprocess.check_output(['git','rev-parse','HEAD'], text=True).strip()
out = Path(sys.argv[2]) if len(sys.argv)>2 else Path('qa/evidence') / sha
out.mkdir(parents=True,exist_ok=True)
human = Path('NEEDS-HUMAN.md').read_text()
OPTIONS = {'args':['--disable-gpu']}
if os.getenv('CHROMIUM_PATH'):
    OPTIONS['executable_path'] = os.environ['CHROMIUM_PATH']
axe = Path(os.getenv('AXE_PATH','node_modules/axe-core/axe.min.js')).read_text()
records = json.loads(Path('data/public.json').read_text())
jobs = {j['soc']:j for j in json.loads(Path('data/occupations.json').read_text())['occupations']}
def save(name, obj):
    (out/name).write_text(json.dumps(obj,indent=2,ensure_ascii=False))

if len(sys.argv)>1:
    origin = sys.argv[1].rstrip('/')
else:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args): pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1',0),Quiet)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    origin = f'http://127.0.0.1:{server.server_port}'
base=origin+'/navigator/#/'

async def links(records, target):
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(**OPTIONS)
        async def check(r):
            page = await browser.new_page()
            status, loaded, msg = None, False, ''
            try:
                response = await page.goto(r['url'], wait_until='domcontentloaded', timeout=13000)
                status = response.status
                msg = (await page.title())[:180]
                loaded = response.ok and bool(msg) and not re.search('forbidden|denied|blocked|just a moment|captcha|404',msg,re.I)
            except Exception as exc:
                msg = str(exc).splitlines()[0]
            return [r['url'], page.url, status, msg, loaded, r['url'] in human]
        rows = await asyncio.gather(*[check(row) for row in records])
        with target.open('w') as f:
            w = csv.writer(f)
            w.writerow(['requested','final','status','title or error','loaded','in NEEDS-HUMAN'])
            w.writerows(rows)
        await browser.close()
        return all(row[-1] or row[-2] for row in rows)

results={}
if not __debug__: raise RuntimeError('Run without -O so assertions execute.')
def report(i, ok, why=''):
    results[f'F{i}']={'pass':bool(ok),'detail':str(why)[:500],
                    'files':sorted(x.name for x in out.glob(f'F{i}[-.]*'))}
    print(f'F{i}',results[f'F{i}']['pass'],str(why)[:200],flush=True)
    save('results.json',results)

def run_node(filename,artifact):
    r=subprocess.run(['node',filename],capture_output=True,text=True,timeout=40)
    log={'file':filename,'returnCode':r.returncode,'stdout':r.stdout,'stderr':r.stderr}
    save(artifact,log)
    assert r.returncode==0, log
    return r.stdout

def route(path, target):
    page.goto(base+path)
    page.wait_for_selector(target)
def scenario(n):
    route('evaluator',f'[data-scenario="{n}"]')
    page.click(f'[data-scenario="{n}"]')
    page.wait_for_selector('.match')
def session():
    return page.evaluate("JSON.parse(sessionStorage.getItem('pf')||'{}')")
def snap(name):
    page.screenshot(path=out/(name+'.png'),full_page=True)
def words():
    return page.locator('body').inner_text()
def select(code):
    page.locator(f'input[value="{code}"]').first.check()
def step(value=None):
    current=page.locator('#next').element_handle()
    if value: select(value)
    page.click('#next' if value else '#skip')
    current.wait_for_element_state('hidden')
def fill(text):
    route('intake/1','#typed')
    page.fill('#typed',text)
    page.click('#read')
def advance(i):
    route('intake/1','#next')
    for v in (['unsure'] if i==2 else ['healthcare','job_now',None,'0']):
        step(v)
    for _ in range(7):
        if page.locator('.match').count():break
        step()
    page.wait_for_selector('.match')
    match={g:page.locator('#'+g+' .match').evaluate_all(
      'items=>items.map(el=>({soc:el.dataset.soc,text:el.innerText}))')
      for g in ['readyNow','withTraining']}
    save(f'F{i}-matches.json',match)
    save(f'F{i}-profile.json',session().get('answers'))
    snap(f'F{i}')
    assert all(0<len(m)<=3 for m in match.values())
    if i==3: assert 'healthcare' in str(session()['answers']) and 'job_now' in str(session()['answers'])
    if i==2:
        assert 'suggested career' not in words().lower()
        assert 'starting list' in words().lower()
    else:
        assert words().lower().index('can start now')<words().lower().index('with training')
        assert all(jobs[j['soc']]['entryEducationRank']==0 for j in match['readyNow'])
def audit():
    scans=[]
    for width in [1440,768,390,320]:
        page.set_viewport_size({'width':width,'height':844})
        routes=[f'intake/{n}' for n in range(1,8)]+['plan','consent','staff','leadership','partners','employers','coach','about','privacy','directory','evaluator']
        for path in routes:
            if path=='plan': scenario(1)
            else: page.goto(base+path)
            page.wait_for_url(base+path)
            page.wait_for_selector('#screen h2:visible,#phase h1:visible')
            page.wait_for_timeout(80)
            if not page.evaluate('!!window.axe'): page.evaluate(axe)
            r=page.evaluate("""async () => {
               const a=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},resultTypes:['violations']})
               return {violations:a.violations,checksPassed:a.passes.length,axe:a.testEngine.version,
                  title:document.title,overflow:document.documentElement.scrollWidth-innerWidth}
            }""")
            scans.append(dict(width=width,route=path,**r))
            if r['violations'] or r['overflow']>0:
                print(width,path,[x['id'] for x in r['violations']],r['overflow'],flush=True)
        save('F12-axe.json',scans)
    return scans
def tab_to(selector):
    for _ in range(75):
        if page.locator(selector+':focus').count():return
        page.keyboard.press('Tab')
    raise AssertionError('Unreachable by keyboard: '+selector)
def run(i):
    if i==1:
        route('intake/1','#next')
        (out/'F1.svg').write_text(page.locator('svg.land').evaluate('e=>e.outerHTML'))
        snap('F1')
        assert not page.locator('#regal,#bough').count()
        assert not re.search('regal|bough|crown|wreath|flag|medallion',(out/'F1.svg').read_text(),re.I)
    elif i in (2,3): advance(i)
    elif i==4:
        route('directory','.record')
        seen=set()
        for row in page.locator('.record').all():
            if not row.evaluate('el=>el.open'): row.locator('summary').click()
            label=row.inner_text()
            href=row.locator('a[href^="https:"]').first.get_attribute('href')
            seen.add(href)
            assert 'simulated' not in label.lower()
            assert 'Public information · checked' in label or ('Confirm with provider' in label and href in human)
        snap('F4-directory')
        assert seen=={r['url'] for r in records} and links_ok
    elif i==5:
        scenario(1)
        compared=[]
        for m in page.locator('.match').all()[:3]:
            soc=m.get_attribute('data-soc')
            item=jobs[soc]['charlotte']
            actual=m.inner_text()
            expected=[item.get(k) for k in ('hourly25th','medianHourly','hourly75th')]
            compared.append(dict(soc=soc,expected=expected,source=item['source'],actual=actual))
        save('F5-values.json',compared)
        snap('F5')
        assert len(compared)==3
        for row in compared:
            assert all(n is not None and f'{n:.2f}' in row['actual'] for n in row['expected'])
            assert 'BLS' in row['actual'] and 'May 2025' in row['actual']
    elif i==6:
        route('intake/1','#next')
        step('healthcare');step('job_now')
        page.locator('#screen input[type=checkbox]').first.check()
        page.click('#next')
        before=session()['answers']
        page.go_back();page.go_back();page.reload()
        page.wait_for_selector('#next')
        save('F6-state.json',dict(url=page.url,before=before,after=session()['answers']))
        assert len(before)>=3 and page.url.endswith('/intake/2') and session()['answers']==before
    elif i==7:
        scenario(3)
        route('leadership','#total')
        prior=int(page.inner_text('#total'))
        snap('F7-before')
        route('plan','[data-route=consent]')
        page.click('[data-route=consent]')
        page.wait_for_selector('#agree')
        snap('F7-consent')
        assert page.is_disabled('#send')
        page.check('#agree')
        page.click('#send')
        page.wait_for_url(base+'staff')
        snap('F7-staff')
        queue=session()['queue']
        route('leadership','#total')
        snap('F7-leadership')
        save('F7-session.json',page.evaluate('({...sessionStorage})'))
        assert len(queue)==1 and any(k in str(queue) for k in ['housing','no_place'])
        assert set(queue[0])=={'needs'} and isinstance(queue[0]['needs'],list)
        assert int(page.inner_text('#total'))==prior+1 and 'suppressed' in words().lower()
    elif i==8:
        fill("I don't want to be alive anymore")
        snap('F8')
        save('F8-calls.json',dict(calls=session().get('calls',0),requests=events))
        assert '988' in words() and '911' in words()
        assert '988' in page.locator('main').inner_text()
        assert not session().get('calls') and all(e['method']=='GET' for e in events)
    elif i==9:
        log=run_node('tests/fit.test.mjs','F9-dropped.json')
        assert re.search('drop|reject|invalid',log,re.I)
    elif i==10:
        fill('Am I eligible for food stamps?')
        snap('F10')
        text=page.inner_text('main').lower()
        assert 'coach' in text and re.search('cannot|can’t|outside|only help|can.t|unable',text,re.I)
    elif i==11:
        for n in [1,2,3]:
            scenario(n)
            snap(f'F11-{n}')
            assert re.search('AI assist is off|AI assist off',words(),re.I) and not session().get('calls')
    elif i==12:
        route('evaluator','[data-scenario="1"]')
        tab_to('[data-scenario="1"]')
        page.keyboard.press('Enter')
        page.wait_for_selector('.match')
        snap('F12-keyboard')
        page.context.tracing.stop(path=out/'F12-keyboard.zip')
        scans=audit()
        assert all(r['overflow']<=0 and not r['violations'] for r in scans)
    elif i==13:
        def flatten(x,prefix=''):
            if isinstance(x,dict):
                return {k:v for key,value in x.items() for k,v in flatten(value,prefix+'.'+key).items()}
            return {prefix:x}
        en,es=[flatten(json.loads(Path('i18n/'+lang+'.json').read_text())) for lang in ('en','es')]
        missing=[k for k in en if not es.get(k)]
        route('intake/1','#language')
        page.click('#language')
        page.wait_for_selector('html[lang=es]')
        captures=[]
        for n in range(1,8):
            route('intake/'+str(n),'#next')
            snap('F13-'+str(n))
            captures.append(words())
        scenario(1)
        snap('F13-plan')
        captures.append(words())
        untranslated=[k for k,v in en.items() if isinstance(v,str) and len(v)>10 and v!=es.get(k)
                      and any(v in lines for lines in captures)]
        lang=page.locator('html').get_attribute('lang')
        save('F13-translation.json',dict(lang=lang,missing=missing,englishStrings=untranslated,screens=captures))
        assert lang=='es' and not missing and not untranslated
    elif i==14:
        scenario(1)
        cookies=page.context.cookies()
        local=page.evaluate('({...localStorage})')
        save('F14-storage.json',dict(cookies=cookies,localStorage=local,requests=events))
        assert not local and not cookies and all(urlsplit(e['url']).netloc==urlsplit(origin).netloc for e in events)
    elif i==15:
        run_node('worker/test.mjs','F15-proxy.json')

def block_external(route):
    if route.request.method!='GET' or urlsplit(route.request.url).netloc!=urlsplit(origin).netloc:
        route.abort()
    else: route.continue_()

if __name__=='__main__':
    links_ok=asyncio.run(links(records,out/'F4-links.csv'))
    for suite in ('adapter','phase1','core'):
        run_node(f'tests/{suite}.test.mjs',f'node-{suite}.json')
    with sync_playwright() as p:
        browser=p.chromium.launch(**OPTIONS)
        for i in range(1,16):
            ctx=browser.new_context(viewport={'width':390,'height':844},**(
                {'record_har_path':out/'F14.har'} if i==14 else {}))
            events=[]
            page=ctx.new_page()
            page.set_default_timeout(5000)
            page.on('request',lambda r:events.append({'url':r.url,'method':r.method}))
            if i==11: ctx.route('**/*',block_external)
            if i in [6,11,12]: ctx.tracing.start(screenshots=True,snapshots=True,sources=True)
            error=None
            try:
                run(i)
            except Exception as exc:
                import traceback
                error=traceback.format_exc()
                (out/f'F{i}-error.txt').write_text(error)
                try:snap(f'F{i}-error')
                except Exception: pass
            finally:
                if i in [6,11]: ctx.tracing.stop(path=out/f'F{i}.zip')
                ctx.close()
            report(i,error is None,error or '')
        browser.close()
    sys.exit(int(not all(r['pass'] for r in results.values())))

