"""QA on a temporary static subfolder, with separate copies for controlled fixtures."""
from pathlib import Path
import hq
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import os,json,threading,shutil,tempfile,functools,traceback,platform,sys
from importlib.metadata import version
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('RC_OUT',ROOT/'test-results'))
OUT.mkdir(parents=True,exist_ok=True)
DIST=Path(os.environ.get('CATCH_DIST',ROOT/'dist')).resolve()
REV=next(DIST.glob('game-*')).name
VECTOR=json.loads((ROOT/'tests/VECTORS.json').read_text())['world_switch']
P='/games/family/catch/'
Q='/qa/nested/game/'
R='/other/one/catch/'
ThreadingHTTPServer.request_queue_size=96
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
    def end_headers(self):
        cache='public,max-age=3600' if '/game-' in self.path else 'no-store'
        self.send_header('Cache-Control',cache)
        super().end_headers()
    def handle(self):
        try: super().handle()
        except (ConnectionResetError,BrokenPipeError): pass
REPORT={'revision':REV,'system':platform.system()+' '+platform.machine(),
        'playwright':version('playwright'),'checks':{},'metrics':{},'external':[]}
def save():
    (OUT/'browser.json').write_text(json.dumps(REPORT,indent=2,ensure_ascii=False)+'\n')
def case(key,fn):
    if len(sys.argv)>1 and not any(k in key for k in sys.argv[1:]):return
    errors.clear()
    print('RUN',key,flush=True)
    try:
        result=fn()
        assert not errors,errors
        REPORT['checks'][key]={'status':'PASS','details':result}
        print('PASS',key,flush=True)
    except Exception:
        log=traceback.format_exc()
        print('FAIL',key,log,flush=True)
        REPORT['checks'][key]={'status':'FAIL','details':log}
        try: shot(browser.contexts[-1].pages[-1],key.split()[0]+'-error')
        except Exception:pass
    finally:
        for ctx in list(browser.contexts):ctx.close()
        save()

errors=[]
def create(w=390,h=844,touch=True,settings=None,path=P,init='',motion=False,dpr=1):
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=touch,is_mobile=touch,
                            reduced_motion='reduce' if motion else 'no-preference',device_scale_factor=dpr)
    page=ctx.new_page()
    page.set_default_timeout(5500)
    page.on('pageerror',lambda e: errors.append(str(e)))
    def request(r):
        if not r.url.startswith(base):
            REPORT['external'].append(r.url)
            errors.append(r.url)
    ctx.on('request',request)
    if settings:
        page.add_init_script('if(!sessionStorage.init){sessionStorage.init="1";localStorage.setItem("catch:'+path+':v1",'+json.dumps(json.dumps(settings))+')}')
    if init:page.add_init_script(init)
    return page
def opened(page,path=P):
    page.goto(base+path)
    page.locator('#play').wait_for()
    page.evaluate('document.fonts.ready')
    return page
def shot(pg,tag,delay=0):
    if delay:pg.wait_for_timeout(delay)
    pg.screenshot(path=OUT/(tag+'.jpg'),quality=92,scale='css')
def click(p,id):
    p.locator(id if id[0] in '#[.' else '[data-action="'+id+'"]').click()
def tap(p,lane):
    p.locator('[data-lane='+lane+']').tap()
def lane(p):
    el=p.locator('[data-lane][aria-pressed=true]')
    assert el.count()==1
    return el.get_attribute('data-lane')
def state(p):return p.evaluate('qa.snapshot()')
def kind(p,which):p.locator('#panel[open] [data-kind='+which+']').wait_for()
def switch(p,w):
    click(p,'world');click(p,'pick'+w);kind(p,'pause')
def boot():
    p=opened(create())
    assert p.locator('[data-mode=training]').get_attribute('aria-pressed')=='true'
    assert p.locator('#game').is_hidden()
    assert p.evaluate("document.fonts.check('700 18px Inter','Владимир')")
    shot(p,'home-G',240)
    p.locator('#play').tap()
    p.locator('#hint').wait_for()
    click(p,'#hint')
    tap(p,'LT')
    p.wait_for_function('document.querySelector("#score").innerText==="1"')
    assert p.locator('#life').inner_text()=='Обучение'
    click(p,'#pause');click(p,'finish')
    assert not p.locator('.record-info').count()
    click(p,'home');click(p,'[data-hero=A]');click(p,'[data-mode=classic]')
    click(p,'#worldMenu');click(p,'pickM')
    p.get_by_text('Блочная мастерская',exact=True).first.wait_for()
    p.locator('#panel').wait_for(state='hidden')
    p.reload();p.locator('#play').wait_for()
    assert p.locator('#worldMenu').inner_text()=='Блочная мастерская'
    assert p.locator('[data-hero=A][aria-pressed=true]').count() and p.locator('[data-mode=classic][aria-pressed=true]').count()
    click(p,'#helpMenu');kind(p,'help');click(p,'got')
    shot(p,'home-M',200)
    return 'Clean start, hint skipped, live catch +1, training finish, A/M/classic and help after reload'
def controls():
    p=opened(create(1180,820,True,{'seen':True,'mode':'classic'},Q),Q)
    click(p,'#play')
    for key,l in [('q','LT'),('s','RB'),('w','RT'),('a','LB')]:
        p.keyboard.press(key);assert lane(p)==l
    for code,k,l in [('Q','й','LT'),('S','ы','RB'),('W','ц','RT'),('A','ф','LB')]:
        p.evaluate("""([c,k])=>document.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+c,key:k}))""",[code,k])
        assert lane(p)==l
    p.evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS',repeat:true}))")
    assert lane(p)=='LB'
    def pt(l):
        b=p.locator('[data-lane='+l+']').bounding_box()
        return [b['x']+b['width']/2,b['y']+b['height']/2]
    for l in ['LT','RB','RT','LB']:
        old=lane(p);p.mouse.move(*pt(l));assert lane(p)==old
        p.mouse.down();assert lane(p)==l
        p.mouse.move(*pt('LT'));p.mouse.up();assert lane(p)==l
    for l in ['LT','RB','RT','LB','LB']:
        tap(p,l);assert lane(p)==l
    cdp=p.context.new_cdp_session(p)
    def multi(kind,ids):
        cdp.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[{'x':pt(l)[0],'y':pt(l)[1],'id':i} for i,l in enumerate(ids)]})
    multi('Start',['LT']);multi('Start',['LT','RB']);assert lane(p)=='RB'
    multi('Move',['LB','RT']);assert lane(p)=='RB'
    p.keyboard.press('w');multi('Cancel',[]);assert lane(p)=='RT'
    assert p.locator('.down').count()==0
    p.mouse.move(*pt('LB'));p.mouse.down();p.keyboard.press('q');p.mouse.up();assert lane(p)=='LT'
    p.keyboard.press('Escape');kind(p,'pause')
    p.keyboard.press('Escape');kind(p,'pause')
    assert p.evaluate("scrollY===0 && getSelection().toString()===''")
    return '4 mouse, 4 keys, 4 Cyrillic KeyboardEvents, 5 taps, 2 overlapping CDP touch points + move, cancel, mixed input, no stuck contacts'
def cycle():
    p=opened(create(1440,900,False,{'mode':'classic','seen':True},Q),Q)
    p.keyboard.press('Tab');assert p.evaluate('document.activeElement.id')=='worldMenu'
    p.keyboard.press('Enter');kind(p,'world')
    p.keyboard.press('Escape');assert p.evaluate('document.activeElement.id')=='worldMenu'
    p.keyboard.press('Tab');p.keyboard.press('Space');p.keyboard.press('Shift+Tab')
    assert p.evaluate('document.activeElement.id')=='worldMenu'
    shot(p,'desktop',220)
    p.locator('#play').dblclick()
    assert state(p)['state']=='ready' and state(p)['core']['position']=='LB'
    p.keyboard.press('s');p.keyboard.press('Escape');kind(p,'pause')
    click(p,'settings');kind(p,'settings');click(p,'done')
    assert p.evaluate('document.activeElement.dataset.action')=='settings'
    switch(p,'M')
    p.locator('[data-action=resume]').dblclick()
    assert state(p)['core']['position']=='RB'
    p.wait_for_function("qa.snapshot().state==='running'")
    click(p,'#pause');click(p,'finish');kind(p,'result')
    click(p,'again');snap=state(p)
    assert snap['core']['score']==snap['core']['time']==snap['core']['misses']==0 and snap['world']=='M'
    click(p,'#pause');click(p,'discard');click(p,'stay')
    assert state(p)['state']=='paused'
    click(p,'discard');click(p,'exit')
    assert state(p)['state']=='menu'
    click(p,'#play');p.reload();p.locator('#play').wait_for()
    assert state(p)['state']=='menu'
    return 'Keyboard focus, nested panels, double start/resume, warm world change, fresh replay, cancel and confirm reset, reload'
def vector():
    outcomes=[]
    for hero in 'AV':
        for path in VECTOR['paths']:
            p=opened(create(844,390,True,{'mode':'classic','hero':hero,'seen':True},Q),Q)
            click(p,'#play');p.evaluate('f=>qa.fixture(f)',VECTOR['core'])
            click(p,'#pause');before=state(p)['core']
            assert before['score']==128 and before['position']=='RB'
            hq.summary(p,128,2)
            for world in path[1:]:
                switch(p,world)
                hq.summary(p,128,2)
                snap=state(p)
                assert snap['core']==before and snap['state']=='paused' and snap['world']==world and snap['hero']==hero
            if hero=='A' and len(path)==3:
                p.set_viewport_size({'width':568,'height':320})
                hq.summary(p,128,2)
                shot(p,'hq-pause-short',150)
            p.wait_for_timeout(120)
            assert state(p)['core']==before
            click(p,'resume')
            assert state(p)['core']==before and state(p)['state']=='ready'
            out=p.evaluate('qa.replay()')
            assert out==VECTOR['after_explicit_resume']['expected'],out
            outcomes.append({'hero':hero,'path':path,'outcomes':out})
            p.context.close()
    return outcomes
def main():
    global browser,base,folder
    with tempfile.TemporaryDirectory() as work,sync_playwright() as pw:
        folder=Path(work)
        for dest in [P,R,Q]:shutil.copytree(DIST,folder/dest.strip('/'))
        source=folder/Q.strip('/')/REV/'src/main.js'
        source.write_text(source.read_text()+'\n'+(ROOT/'tests/probe.js').read_text())
        (folder/'neighbour.html').write_text('<p>Neighbour</p>')
        server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=work))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        base=f'http://127.0.0.1:{server.server_port}'
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),args=['--disable-gpu','--disable-software-rasterizer'])
        REPORT['chromium']=browser.version
        run()
        browser.close();server.shutdown()
        assert not REPORT['external'] and all(x['status']=='PASS' for x in REPORT['checks'].values())
def run():
    case('B01 T01 live training + persistence',boot)
    case('B02 T02 T12 taps mouse QWAS RU cancel',controls)
    case('B03 T12 T13 T18 keyboard and replay',cycle)
    case('B04 T09 T20 HQ vector in both worlds',vector)

    case('B05 T06 T13 lives, records and modes',records)
    case('B06 T07 T08 pause, interruption and rotate',lifecycle)
    case('B07 T10 missing, corrupt and stale resources',faults)
    case('B08 T11 persistence errors',storage)
    case("B09 T14 T19 T21 responsive matrix",matrix)
    case("B10 T17 T19 poses and effects",poses)
    case("B11 T12 channels and fallback",audio)
    case("B12 T12 reduced and audio blocked",silent)
    case("B13 T16 T22 nested URLs and rollback",static)
    case("B14 T16 offline interruption",offline)
    case("B15 T15 cold and warm body bytes",network)
    case("B16 T15 fast and normal play, lens on JS memory",profile)
    case("B17 T14 T21 artificial safe insets",insets)
    case("B18 T06 full-length unassisted game over",natural)

    case("B19 T15 repeated world switches and JS heap",heap)
    case("B20 T18 mobile double tap at play",twice)

def twice():
    p=opened(create(settings={'seen':True},path=Q),Q)
    b=p.locator('#play').bounding_box()
    x,y=b['x']+b['width']*.75,b['y']+b['height']*.9
    p.touchscreen.tap(x,y)
    assert p.evaluate("([x,y])=>document.elementFromPoint(x,y).dataset.lane",[x,y])=='RB'
    p.touchscreen.tap(x,y)
    assert lane(p)=='LB'
    tap(p,'RT')
    assert lane(p)=='RT'
    return 'Second tap over the new RB zone ignored, immediate RT tap accepted'

def records():
    rows=[]
    p=opened(create(390,844,True,{'mode':'classic','seen':True,'records':{'A:classic:v0':300}},Q),Q)
    def finish(n):
        click(p,'#play')
        p.evaluate('n=>qa.setup({score:n})',n)
        hearts=[p.locator('#life img[src*="heart_full"]').count()]
        for i in range(3):
            values=p.evaluate('qa.resolve(false)')
            assert values[1]==i+1 and values[0]==n
            assert values[2]==('result' if i==2 else 'running')
            hearts.append(values[-1])
        assert hearts==[3,2,1,0]
        kind(p,'result')
        assert p.locator('.big-score').inner_text()==str(n)
        assert p.locator('#panel h2').count()==1
        rows.append([state(p)['hero'],state(p)['world'],hearts,n,state(p)['record']])
        return 'Новый рекорд!' in p.locator('.record-info').inner_text()
    assert finish(4)
    for n in [3,4,8]:
        click(p,'home')
        assert finish(n)==(n==8)
    shot(p,'record',220)
    click(p,'home');click(p,'[data-hero=A]');assert finish(2)
    click(p,'home');click(p,'#worldMenu');click(p,'pickM')
    p.locator('#panel').wait_for(state='hidden')
    assert not finish(1)
    click(p,'home');click(p,'#play');p.evaluate('qa.setup({score:44})')
    click(p,'#pause');click(p,'discard');click(p,'exit')
    assert p.locator('[data-hero=A] .record').inner_text()=='2'
    click(p,'[data-hero=V]');assert not finish(8)
    click(p,'home');click(p,'[data-mode=training]');click(p,'#play');p.evaluate('qa.setup({score:20})')
    for _ in range(4):assert p.evaluate('qa.resolve(false)')[2]=='running'
    assert p.evaluate('qa.resolve(true)')[:3]==[21,4,'running']
    click(p,'#pause');click(p,'finish')
    assert state(p)['record']==8 and p.locator('#life img').count()==0
    return rows
def lifecycle():
    p=opened(create(settings={'mode':'classic','seen':True},path=Q),Q)
    click(p,'#play')
    p.evaluate("window.dispatchEvent(new Event('blur'))")
    kind(p,'pause');assert state(p)['core']['time']==0
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    click(p,'resume')
    p.wait_for_function("qa.snapshot().core.time>490")
    p.evaluate("window.dispatchEvent(new Event('pagehide'))")
    kind(p,'pause');s=state(p)
    p.wait_for_timeout(400);p.evaluate("window.dispatchEvent(new Event('pageshow'))")
    assert s['core']==state(p)['core'] and state(p)['state']=='paused'
    click(p,'resume');p.evaluate('x=>qa.fixture(x)',VECTOR['core']);snapshot=state(p)['core']
    p.set_viewport_size({'width':844,'height':390})
    kind(p,'pause');assert snapshot==state(p)['core']
    p.set_viewport_size({'width':390,'height':844});p.wait_for_timeout(100)
    assert snapshot==state(p)['core']
    click(p,'resume');assert state(p)['state']=='ready'
    p.set_viewport_size({'width':390,'height':787});p.wait_for_timeout(130)
    assert state(p)['state']=='ready' and state(p)['core']==snapshot
    p.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))")
    kind(p,'pause');p.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))")
    assert snapshot==state(p)['core']
    click(p,'resume');assert state(p)['state']=='ready'
    p.evaluate("()=>{const t=performance.now();while(performance.now()-t<370){}}")
    kind(p,'pause')
    assert snapshot==state(p)['core']
    return 'blur in ready, pagehide while active, pageshow, simulated document.hidden, 390x844 ↔ 844x390 in drop, -57px bar, main thread gap >370ms. All frozen snapshots match'
def faults():
    p=create(settings={'mode':'classic'},path=Q)
    pat='**/G/background.webp'
    p.route(pat,lambda r:r.fulfill(status=404,body='missing'))
    p.goto(base+Q);kind(p,'error')
    p.unroute(pat);click(p,'retry');p.locator('#play').wait_for()
    click(p,'#play');p.evaluate('f=>qa.fixture(f)',VECTOR['core'])
    click(p,'#pause');original=state(p)['core']
    pat='**/M/hero/A/RB.webp'
    for status in (404,200):
        p.route(pat,lambda r:r.fulfill(status=status,content_type='image/webp',body='invalid'))
        click(p,'world');click(p,'pickM');kind(p,'error')
        assert state(p)['core']==original and state(p)['world']=='G'
        if status==200:shot(p,'failed-load',200)
        click(p,'return');p.unroute(pat)
    # Delay the completion of just one real decode, then let that old operation
    # finish after two newer transitions. No pending Playwright route is needed.
    p.evaluate("""()=>{
        const decode=HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode=async function(...args){
            const hold=this.src.endsWith('/M/hero/A/RB.webp');
            const value=await decode.call(this,...args);
            if(hold){
              HTMLImageElement.prototype.decode=decode;
              await new Promise(resolve=>window.releaseOldDecode=resolve);
            }
            return value;
        };
    }""")
    click(p,'world');click(p,'pickM');kind(p,'loading')
    p.wait_for_function('!!window.releaseOldDecode')
    p.evaluate("window.dispatchEvent(new Event('blur'))")
    click(p,'cancel');kind(p,'world');click(p,'back')
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    assert state(p)['core']==original and state(p)['world']=='G'
    switch(p,'M');switch(p,'G')
    p.evaluate("window.releaseOldDecode()")
    p.wait_for_timeout(220)
    assert state(p)['world']=='G' and state(p)['core']==original
    p.context.close()
    p=create()
    p.route('**/G/lanes.webp',lambda r:r.abort())
    p.goto(base+P);kind(p,'error');p.unroute('**/G/lanes.webp');click(p,'other');p.locator('#play').wait_for()
    assert p.locator('#worldMenu').inner_text()=='Блочная мастерская'
    p.context.close()
    return {'world':'Cold 404 + retry, alternative M, 404/invalid WebP, delayed decode + blur/cancel + late completion. Original snapshot preserved',
            'ui':hq.icons(create,base+P,OUT)}
def storage():
    for js in ['Object.defineProperty(window,"localStorage",{get(){throw new Error("denied")}})',
               'Storage.prototype.setItem=()=>{throw new DOMException("full","QuotaExceededError")}']:
        p=opened(create(init=js,path=Q),Q)
        click(p,'[data-mode=classic]');p.locator('#warning').wait_for()
        p.evaluate('document.querySelector("#warning").hidden=true')
        click(p,'#play');p.evaluate('qa.setup({score:9})')
        click(p,'#pause');click(p,'finish');click(p,'home')
        assert state(p)['record']==9 and p.locator('#warning').is_hidden()
        p.context.close()
    p=opened(create(init='localStorage.setItem("catch:'+P+':v1","{bad json")'))
    assert p.locator('[data-hero=V][aria-pressed=true]').count() and p.locator('[data-mode=training][aria-pressed=true]').count()
    p.context.close()
    return {'faults':'Denied/quota fallback to memory, broken JSON uses defaults',
            'public':hq.warnings(create,base+P,OUT),'compact':hq.compact(create,base+P,OUT)}
SIZES=[(320,480),(320,568),(360,780),(375,667),(390,844),(430,932),(480,720),(568,320),
       (667,375),(844,340),(844,390),(932,430),(820,1180),(1180,820),(600,600),(670,620),
       (780,650),(1024,768),(1440,900),(1920,1080)]
MENU_TEST="""()=>{
 const r=id=>document.querySelector(id).getBoundingClientRect();
 const controls=[...document.querySelectorAll('#menu button,#menu strong,#brand')].filter(el=>!el.hidden);
 const fail=controls.filter(el=>{
    const f=el.getBoundingClientRect();
    return f.left<-.5||f.top<-1||f.bottom>innerHeight+1||f.right>innerWidth+.5||
      el.clientWidth+1<el.scrollWidth||el.clientHeight+1<el.scrollHeight||el.tagName==='BUTTON'&&f.height<43.95
 }).map(el=>el.id||el.textContent.trim());
 const pr=r('#heroPreview'),panel=r('.choices');
 if(pr.right>panel.left&&pr.left<panel.right-1&&pr.bottom>panel.top+1&&pr.top<panel.bottom)fail.push('hero preview overlap');
 if(pr.height<40)fail.push('preview <40');
 return fail;
}"""
GAME_TEST="""()=>{
 const r=e=>e.getBoundingClientRect();
 const intersect=(a,b)=>a.left<b.right-.7&&a.right>b.left+.7&&a.top<b.bottom-.7&&a.bottom>b.top+.7;
 const scene=r(document.querySelector('#scene'));
 const keys=[...document.querySelectorAll('[data-lane]')].map(r);
 const hud=r(document.querySelector('.hud'));
 const mistakes=[];
 if(intersect(scene,hud))mistakes.push('hud');
 for(const a of keys){
   if(intersect(scene,a)||intersect(hud,a)||keys.some(b=>a!==b&&intersect(a,b)))mistakes.push('overlap');
   if(a.top<0||a.left<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)mistakes.push('clipped');
 }
 for(const e of document.querySelectorAll('#life,#score,#level,.stats,#mute,#pause')){
   const a=r(e);
   if(a.left<-.5||a.right>innerWidth+.5||e.scrollWidth-e.clientWidth>1)mistakes.push('overflow '+(e.id||e.className));
 }
 if(intersect(r(document.querySelector('#score')),r(document.querySelector('#life'))))mistakes.push('long score');
 return {key:Math.round(Math.min(keys[0].width,keys[0].height)),scene:[Math.round(scene.width),Math.round(scene.height)],mistakes};
}"""
def matrix():
    observations=[]
    for wld in 'GM':
        p=opened(create(390,844,True,{'world':wld,'mode':'classic','seen':True,'hero':'A'},Q,motion=True),Q)
        for w,h in SIZES:
            p.set_viewport_size({'width':w,'height':h})
            p.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
            failures=p.evaluate(MENU_TEST)
            if failures:shot(p,f'layout-home-{w}-{h}-{wld}')
            if (w,h) in [(820,1180),(844,390)] and wld=='G':shot(p,f'home-{w}x{h}')
            p.evaluate('''()=>{document.querySelector("#play").click();qa.setup({score:12345678,misses:1,items:[]});}''')
            obs=p.evaluate(GAME_TEST)
            obs['mistakes'].extend(failures)
            if obs['key']<64:obs['mistakes'].append('touch <64')
            if obs['mistakes']:shot(p,f'layout-play-{w}-{h}-{wld}')
            observations.append({'size':[w,h],'world':wld,**obs})
            p.evaluate('''()=>{qa.setup({score:128});qa.pose("RT")}''')
            if (w,h) in [(320,568),(390,844),(844,390),(820,1180),(1180,820)]:
                shot(p,f'game-{w}x{h}-{wld}')
            p.evaluate("qa.closeGame()")
        p.context.close()
    REPORT['metrics']['layout']=observations
    bad=[x for x in observations if x['mistakes']]
    assert not bad,bad
    return f'{len(observations)} layouts, no intersecting controls, long score 12345678; minimum button short side '+str(min(x['key'] for x in observations))
def poses():
    entries=[]
    for wld in 'GM':
        for hero in 'VA':
            p=opened(create(390,844,True,{'mode':'classic','world':wld,'hero':hero,'seen':True},Q,dpr=2),Q)
            click(p,'#play');p.evaluate('qa.setup({score:70})')
            for pos in ['LT','RT','LB','RB']:
                p.evaluate('l=>qa.pose(l)',pos)
                assert lane(p)==pos
                shot(p,'pose-'+wld+'-'+hero+'-'+pos)
                for fx in ('select','hit','miss'):
                    assert p.evaluate('a=>qa.drawFx(...a)',[fx,pos])==fx
                entries.append(wld+'-'+hero+'-'+pos)
            p.evaluate("qa.pose('LB');document.querySelector('html').style.filter='grayscale(1)'")
            shot(p,'gray-'+wld+'-'+hero)
            p.context.close()
    return {'scenes':entries,'FX_calls':len(entries)*3}

AUDIT_AUDIO="""
window.musicLog=[];
const startNode=AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start=function(...args){
  window.musicLog.push({loop:this.loop,offset:args[1]||0,end:this.loopEnd,duration:this.buffer?.duration});
  return startNode.apply(this,args);
};
"""
def audio():
    init=AUDIT_AUDIO+"""
    HTMLMediaElement.prototype.canPlayType=()=> 'probably';
    const decode=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=function(b,...args){
      if(new TextDecoder().decode(b.slice(4,8))==='ftyp')return Promise.reject(new Error("Fixture: no AAC"));
      return decode.call(this,b,...args);
    };
    """
    p=create(844,390,True,{'seen':True},Q,init)
    urls=[]
    p.on('request',lambda r:urls.append(r.url.split('assets/')[-1]))
    opened(p,Q)
    assert not p.evaluate('musicLog.length') and not any('audio/' in u for u in urls)
    click(p,'#play')
    p.wait_for_function('qa.snapshot().playing')
    assert all(f'audio/G/music.{x}' in urls for x in ['m4a','mp3'])
    p.wait_for_timeout(240)
    click(p,'#mute')
    assert state(p)['muted'] and not state(p)['playing']
    click(p,'#mute')
    p.wait_for_function('qa.snapshot().playing')
    timeline=p.evaluate('musicLog.filter(n=>n.loop)')
    assert len(timeline)==2 and timeline[-1]['offset']>0 and timeline[0]['end']<=timeline[0]['duration']
    p.evaluate('window.dispatchEvent(new Event("blur"))')
    p.wait_for_function("qa.snapshot().audio==='suspended'");kind(p,'pause')
    p.evaluate('window.dispatchEvent(new Event("focus"))')
    assert not state(p)['playing']
    click(p,'settings');click(p,'[data-option=music]');click(p,'done');switch(p,'M')
    click(p,'resume');p.wait_for_function("qa.snapshot().state==='running'")
    assert not state(p)['playing']
    n=p.evaluate('musicLog.length')
    tap(p,'RB');p.wait_for_timeout(100)
    assert p.evaluate('musicLog.length')>n and not any('/M/music.' in u for u in urls)
    click(p,'#pause');click(p,'settings')
    click(p,'[data-option=music]');click(p,'[data-option=sfx]');click(p,'done')
    click(p,'resume');p.wait_for_function('qa.snapshot().playing')
    assert all(f'audio/M/music.{x}' in urls for x in ['m4a','mp3'])
    n=p.evaluate('musicLog.length')
    tap(p,'LT');p.wait_for_timeout(100)
    assert p.evaluate('musicLog.length')==n
    info=p.evaluate('musicLog.filter(n=>n.loop)')
    assert len(info)==3 and round(info[-1]['end'])==40
    p.reload();p.locator('#play').wait_for()
    click(p,'#settingsMenu')
    assert p.locator('[data-option=music]').is_checked() and not p.locator('[data-option=sfx]').is_checked()
    return {'forcedAACDecodeError':True,'music':info,'effectsStarted':n-3}
def silent():
    p=opened(create(settings={'seen':True},path=Q,motion=True,init="""
        Object.defineProperty(window,'AudioContext',{value:class {constructor(){throw Error('blocked')}}})
        """),Q)
    assert p.evaluate('document.body.classList.contains("reduced")')
    p.emulate_media(reduced_motion='no-preference')
    p.wait_for_function('!document.body.classList.contains("reduced")')
    click(p,'#settingsMenu')
    for k in ['music','sfx','effects','reduced']:click(p,'[data-option='+k+']')
    shot(p,'settings',200)
    click(p,'done');p.reload();p.locator('#play').wait_for()
    assert p.evaluate('document.body.matches(".reduced.no-effects")')
    click(p,'#play');tap(p,'RT')
    assert not state(p)['fx']
    p.evaluate('qa.setup({})')
    assert p.evaluate('qa.resolve(false)')[:2]==[0,1] and p.locator('#feedback').inner_text()=='Мимо'
    assert p.evaluate('qa.resolve(true)')[:2]==[1,1] and p.locator('#feedback').inner_text()=='+1'
    click(p,'#mute');kind(p,'settings');click(p,'[data-option=music]');click(p,'done')
    switch(p,'M');click(p,'resume');p.wait_for_function("qa.snapshot().state==='running'")
    assert state(p)['core']['score']==1 and not state(p)['playing']
    return 'Live system change, override survives reload, no-motion state and static +1/miss, disabled music/SFX, blocked AudioContext, different world'
def static():
    p=create(1280,720,False)
    failed=[]
    p.context.on('response',lambda r:failed.append([r.url,r.status]) if r.status>=400 else None)
    opened(p)
    click(p,'[data-hero=A]');click(p,'[data-mode=classic]');click(p,'#play');click(p,'#pause')
    page2=p.context.new_page()
    opened(page2,R+'index.html')
    assert page2.locator('[data-hero=V][aria-pressed=true]').count()
    page2.goto(base+'/neighbour.html');assert page2.locator('p').inner_text()=='Neighbour'
    dest=folder/P.strip('/')
    idx=dest/'index.html';old=idx.read_text()
    shutil.copytree(dest/REV,dest/'game-next')
    try:
        # A simulated next deployment has a separate asset folder and title.
        idx.write_text(old.replace(REV,'game-next').replace('<title>','<title>N+1 '))
        opened(page2,P+'index.html')
        assert page2.title().startswith('N+1') and page2.locator('[data-hero=A][aria-pressed=true]').count()
        page2.get_by_text('Обучение',exact=True).first.wait_for()
        assert 'game-next' in page2.locator('#brand').get_attribute('src')
        switch(p,'M');click(p,'resume');click(p,'#pause');click(p,'finish');click(p,'home')
        assert p.locator('#worldMenu').inner_text()=='Блочная мастерская'
        assert p.evaluate("performance.getEntriesByType('resource').every(e=>!e.name.includes('game-next'))")
        assert page2.evaluate("performance.getEntriesByType('resource').every(e=>!e.name.includes('"+REV+"'))")
    finally:idx.write_text(old)
    opened(page2,P);assert not page2.title().startswith('N+1')
    assert REV in page2.locator('#brand').get_attribute('src')
    assert not failed,failed
    assert (folder/'neighbour.html').read_text()=='<p>Neighbour</p>'
    return {'httpErrors':failed,'folders':[P,R],'simulation':[REV,'game-next',REV],'olderTabCanLoadM':True}
def offline():
    p=opened(create(settings={'seen':True}))
    click(p,'#play')
    p.locator('#countdown').wait_for(state='hidden')
    p.context.set_offline(True)
    hq.offline(p,OUT)
    p.wait_for_function('document.querySelector("#score").innerText==="1"')
    click(p,'#pause');hq.summary(p,1);click(p,'world');click(p,'pickM');kind(p,'error')
    click(p,'return');hq.summary(p,1);click(p,'resume')
    assert p.locator('#score').inner_text()=='1'
    click(p,'#pause');click(p,'finish')
    assert p.locator('.big-score').inner_text()=='1'
    p.context.set_offline(False)
    return 'Offline: 4 directions, muted + sound, +1, pause summary before and after unavailable M, resume, result.'


AUDIT_NETWORK="""
new MutationObserver((_,watch)=>{
 const btn=document.querySelector('#play');
 if(btn&&btn.getBoundingClientRect().width){
   window.startable=performance.now();watch.disconnect();
 }
}).observe(document,{subtree:true,attributes:true,childList:true});
"""
NET_DATA=r"""()=>{
 const all=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')];
 const received=all.filter(x=>x.transferSize>0);
 return {menuMs:Math.round(startable),responseBodies:received.reduce((v,x)=>v+x.encodedBodySize,0),
   transferWithBrowserOverhead:received.reduce((v,x)=>v+x.transferSize,0),requestsWithBody:received.length,
   cached:all.length-received.length,audio:all.filter(x=>x.name.includes('/audio/')).map(x=>x.name.split('/audio/')[1]),
   worlds:[...new Set(all.map(x=>x.name.match(/assets\/([GM])\//)?.[1]).filter(x=>x))]};
}"""
def network():
    stats={}
    for w in 'GM':
        p=create(390,844,True,{'world':w,'mode':'classic','seen':True},P,AUDIT_NETWORK+AUDIT_AUDIO,dpr=2)
        stats[w]={}
        for phase in ['cold','warm']:
            opened(p)
            p.wait_for_timeout(240)
            menuBytes=p.evaluate(NET_DATA)
            click(p,'#play')
            p.locator('#countdown').wait_for(state='hidden')
            p.wait_for_timeout(230)
            data=p.evaluate(NET_DATA)
            assert data['worlds']==[w] and not menuBytes['audio'],data
            assert len(p.evaluate('musicLog.filter(n=>n.loop)'))==1
            data['menuBodies']=menuBytes['responseBodies']
            stats[w][phase]=data
        p.context.close()
    REPORT['metrics']['network']=stats
    return {w:x['cold']['responseBodies'] for w,x in stats.items()}

PROFILE="""ms=>new Promise((resolve,reject)=>{
  const deadline=setTimeout(()=>reject(Error("timeout during profiling")),ms+5000);
  const frames=[],sync=[],next=[],start=performance.now();
  let prev=0,peak=0,n=0,command=null;
  function stat(vals){
    const s=[...vals].sort((a,b)=>a-b);
    const q=n=>+s[Math.ceil((s.length-1)*n)].toFixed(2);
    return {n:s.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
  }
  function tick(){
    const now=performance.now(),snap=qa.snapshot();
    if(prev)frames.push(now-prev);
    prev=now;peak=Math.max(peak,snap.core.items.length);
    if(command!==null){next.push(now-command);command=null;}
    if(now-start>=ms||snap.state!=='running'){
      clearTimeout(deadline);const dt=now-start;
      resolve({durationMs:Math.round(dt),fps:+(frames.length*1000/dt).toFixed(2),
        frameMs:stat(frames),over25:frames.filter(t=>t>25).length,
        dispatchMs:stat(sync),untilNextRafMs:stat(next),peak,score:snap.core.score,misses:snap.core.misses,
        state:snap.state,bitmapPixels:snap.pixels,
        canvasPixels:[...document.querySelectorAll('canvas')].reduce((v,x)=>v+x.width*x.height,0)});
      return;
    }
    if(n%7===0){
      const item=snap.core.items[0]; const lane=item&&item.hit-snap.core.time<120?item.lane:['LT','RB','RT','LB'][(n/7)%4];
      const event=new KeyboardEvent('keydown',{code:({LT:'KeyQ',RB:'KeyS',RT:'KeyW',LB:'KeyA'})[lane]});
      command=performance.now();
      document.dispatchEvent(event);sync.push(performance.now()-command);
      if(qa.snapshot().core.position!==lane){reject(Error('key selection mismatch'));return;}
    }
    n++;requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})"""
def profile():
    out=REPORT['metrics']['profiles']=[]
    for w in 'GM':
        for fast,fx in [(False,True),(True,True),(True,False)]:
            p=opened(create(390,844,True,{'hero':'V' if w=='G' else 'A','world':w,'seen':True,
               'mode':'classic','effects':fx,'manualMotion':True,'reduced':not fx},Q,dpr=2),Q)
            click(p,'#play')
            if fast:p.evaluate('qa.dense()')
            p.wait_for_function("qa.snapshot().state==='running'")
            p.wait_for_timeout(1000)
            report=p.evaluate(PROFILE,4400)
            out.append({'world':w,'fast':fast,'effects':fx,**report})
            assert report['state']=='running' and report['dispatchMs']['n']>=3,report
            if fast and fx:shot(p,'fast-'+w)
            p.context.close()
    return [{'world':x['world'],'fps':x['fps'],'p95':x['frameMs']['p95']} for x in out]
def insets():
    rows=[]
    for w,h,t,r,b,l in [(390,844,47,0,34,0),(844,390,0,47,21,47),(360,700,25,0,16,0),(820,1180,20,0,20,0),(844,320,0,47,21,47)]:
        p=opened(create(w,h,True,{'world':'M','mode':'classic','seen':True},Q,motion=True),Q)
        p.add_style_tag(content=':root{--safe-t:%dpx;--safe-r:%dpx;--safe-b:%dpx;--safe-l:%dpx;}'%(t,r,b,l))
        p.wait_for_timeout(100)
        bad=p.evaluate(MENU_TEST)
        click(p,'#play')
        p.evaluate('qa.setup({score:12345678})')
        obs=p.evaluate(GAME_TEST)
        bad+=obs['mistakes']
        for box in p.locator('.hud,[data-lane]').all():
            a=box.bounding_box()
            if a['x']<l-.5 or a['y']<t-.5 or a['x']+a['width']>w-r+.5 or a['y']+a['height']>h-b+.5:bad.append('inset violation')
        rows.append([w,h,[t,r,b,l],obs['key'],bad])
        if bad:shot(p,f'insets-{w}-{h}')
        p.context.close()
    assert not any(e[-1] for e in rows),rows
    return rows
def natural():
    # Fixed entropy only. No imports or access to the internals of the distributed game.
    p=opened(create(1280,720,False,{'mode':'classic','seen':True},P,init="Math.random=()=>.5101"))
    click(p,'#play')
    observed=[3]
    for hearts in [2,1,0]:
        p.wait_for_function('n=>document.querySelectorAll("#life img[src*=heart_full]").length===n',arg=hearts,timeout=17000)
        observed.append(hearts)
    kind(p,'result');shot(p,'three-misses',240)
    assert 'Три промаха' in p.locator('.final-details').inner_text()
    click(p,'again')
    assert p.locator('#score').inner_text()=='0' and p.locator('#life img[src*=heart_full]').count()==3
    return {'hearts':observed,'realClock':True,'initialPosition':'LB','entropy':0.5101}

def heap():
    p=opened(create(1180,820,True,{'mode':'classic','hero':'A','seen':True},Q,dpr=2),Q)
    cdp=p.context.new_cdp_session(p)
    click(p,'#play');p.evaluate('f=>qa.fixture(f)',VECTOR['core']);click(p,'#pause')
    initial=state(p)['core']
    p.evaluate("""()=>{
        const original=HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode=async function(...args){
          const result=await original.apply(this,args);window.lastImage=performance.now();return result;
        };
        document.addEventListener('click',e=>{
          if(e.target.closest('[data-action^=pick]')){
             window.worldRequest=performance.now();
             const content=document.querySelector('#panelContent');
             new MutationObserver((_,observer)=>{
               if(content.dataset.kind==='pause'){
                 const attempt=window.worldRequest;
                 window.commit=performance.now()-attempt;
                 window.decode=window.lastImage-attempt;
                 observer.disconnect();requestAnimationFrame(()=>window.shown=performance.now()-attempt);
               }
             }).observe(content,{attributes:true});
          }
        },true);
    }""")
    def sample():
        return {**cdp.send('Runtime.getHeapUsage'),**cdp.send('Memory.getDOMCounters')}
    sizes={'G':state(p)['pixels']*4}
    times=[]
    cdp.send('HeapProfiler.collectGarbage')
    baseline=sample()
    for i in range(10):
        w='MG'[i%2]
        p.evaluate('window.shown=0')
        switch(p,w);p.wait_for_function('window.shown>0')
        s=state(p)
        assert s['core']==initial and s['world']==w
        assert not any(key.startswith('G.' if w=='M' else 'M.') for key in s['cached'])
        sizes[w]=s['pixels']*4
        stats=p.evaluate('()=>({decodeMs:+window.decode.toFixed(2),commitMs:+window.commit.toFixed(2),rafMs:+window.shown.toFixed(2)})')
        times.append({'to':w,**stats,**sample()})
    p.wait_for_timeout(700)
    cdp.send('HeapProfiler.collectGarbage')
    end=sample()
    REPORT['metrics']['resident']={'jsGcBaseline':baseline,'afterGc':end,'estimatedRGBA':sizes,
      'bothImageSetsRGBA':sum(sizes.values()),'samples':times}
    return {'switches':len(times),'frozen':True,'prePostGCJSBytes':[baseline['usedSize'],end['usedSize']],
            'twoSetsRGBA':sum(sizes.values())}

if __name__=='__main__':main()
