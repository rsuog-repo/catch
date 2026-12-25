"""Интеграция четырёх комплектов. Публичный путь P и управляемая копия Q."""
import browser as b
import json
from hashlib import sha256
C=json.loads((b.ROOT/'docs/CATCH.json').read_text())
fixture=json.loads((b.ROOT/'tests/CHECKS.json').read_text())
worlds='GMFPSR'
def controlled(w=390,h=844,hero='A',world='G',quiet=True):
    return b.opened(b.create(w,h,w<1000,{'hero':hero,'mode':'classic','seen':True,'sfx':not quiet,'music':not quiet},b.Q,
      init="localStorage.setItem('catch:'+location.pathname+':v1.1',JSON.stringify({world:'%s',mode:'hardcore'}))"%world,motion=quiet),b.Q)
def stored(p):
    return p.evaluate("JSON.parse(localStorage['catch:'+location.pathname.replace(/index[.]html$/,'')+':v1.1:club'])")
def after(p):
    p.locator('#panel').wait_for(state='hidden')
def switches():
    p=controlled(world='F')
    c=lambda k:b.click(p,k)
    assert p.locator('#rare').get_attribute('aria-pressed')=='true'
    c('#play')
    p.evaluate("""qa.setup({step:8,progress:72,position:'RT',time:825,items:[{id:1,spawn:0,hit:1500,lane:'RT',points:25}],next:2000,id:1})""")
    c('#pause');before=b.state(p)['core']
    b.switch(p,'S')
    assert before==b.state(p)['core']
    c('resume');p.evaluate("()=>{qa.freeze();qa.rareHit()}")
    got=b.state(p)['core']
    assert got['score']==25 and got['level']==1 and got['progress']==0 and got['caught']==1
    assert list(stored(p)['players']['A']['items'])==['S.25']
    assert p.locator('#feedback').inner_text()=='+25 · Темп 1'
    c('#pause')
    seq='GRMPFSRFMPGS'
    for w in seq:
        b.switch(p,w);assert b.state(p)['core']==got
    assert stored(p)['players']['A']['items']['S.25']['count']==1
    c('finish');assert 'Спиральная галактика' in p.locator('.cc-body').inner_text()
    assert p.evaluate("document.activeElement.dataset.action")=='again'
    c('home');c('[data-view=album]');assert p.locator('.cc-tile:not(.cc-locked)').count()==1
    c('back');c('[data-view=awards]');assert p.locator('.cc-won').count()==1;c('back')
    c('#play');p.evaluate('qa.one(10)');c('#pause');c('discard');c('exit')
    assert 'S.10' in stored(p)['players']['A']['items']
    assert p.locator('[data-hero=A] .record').inner_text()=='25'
    p.goto(b.base+b.Q+'index.html');p.locator('#play').wait_for();c('[data-view=album]')
    assert p.locator('.cc-tile:not(.cc-locked)').count()==2
    return {'switch':'F.25 → S.25','fraction':.55,'worlds':seq,'score':got['score'],'level':got['level'],'afterDiscard':['S.25','S.10']}
def challenge():
    p=controlled(390,844,'V','F')
    c=lambda k:b.click(p,k)
    c('[data-view=duelSetup]');c('duelStart')
    plan=fixture['duel']['plan']
    p.evaluate('rows=>qa.loadPlan(rows)',plan)
    def log(ok):
        return p.evaluate('ok=>qa.duelRound(ok)',ok)
    c('#pause');b.switch(p,'P');c('resume')
    logs=[log(True)]
    b.kind(p,'duelPass')
    assert p.locator('#game').is_hidden() and '115' not in p.locator('#panel').inner_text()
    c('back');b.kind(p,'confirm');c('stay');b.kind(p,'duelPass')
    p.keyboard.press('Escape');b.kind(p,'confirm');p.keyboard.press('Escape');b.kind(p,'duelPass')
    c('duelNext');after(p)
    assert b.state(p)['hero']=='A' and b.state(p)['world']=='F'
    logs.append(log(False));b.kind(p,'duelResult')
    expected=[dict(id=e['id'],lane=e['lane'],points=e['points'],spawn=e['spawnMs'],hit=e['hitMs'],levelAtSpawn=e['levelAtSpawn']) for e in plan]
    assert len(logs[0])==50 and logs[0]==logs[1]==expected
    encoded=[json.dumps(x,sort_keys=True,separators=(',',':')).encode() for x in logs]
    assert encoded[0]==encoded[1]
    result=stored(p);runs=result['runs']
    assert [(r['score'],r['caught'],r['misses']) for r in runs]==[(115,50,0),(0,0,50)]
    assert len({r['runId'] for r in runs})==2
    assert all(not x['items'] and x['awards']==['A11'] for x in result['players'].values())
    assert 'Победил Владимир' in p.locator('#panel').inner_text()
    b.shot(p,'duel-result')
    c('duelRematch');after(p)
    assert p.evaluate('qa.plan()')!=plan and b.state(p)['hero']=='A'
    tie=log(False);c('duelNext');after(p)
    assert log(False)==tie
    assert 'Ничья' in p.locator('#panel').inner_text()
    c('duelRematch');after(p);log(True);c('back');c('exit')
    assert p.locator('#play').is_visible() and len(stored(p)['runs'])==1
    assert p.locator('[data-hero=A] .record').inner_text()=='0'
    return {'rounds':logs,'sha256':[sha256(x).hexdigest() for x in encoded],'score':[115,0],'tie':[0,0],'cancel':True,'transfer':True,'rematch':True}
def shots():
    results=[]
    for w in worlds:
        for h in 'VA':
            p=controlled(390,844,h,w,False)
            b.click(p,'#play')
            r=p.evaluate('qa.poses()')
            assert len(r['log'])==20 and r['count']==192 and not r['bad'] and not r['missing'],r
            paths=r['art']
            for n in C['pointsByTier']:
                assert C['worlds'][w]['items'][str(n)]['file'] in paths
                if n>1:assert f'shared/fx/hit{n}.svg' in paths
            for lane in ['LT','RT','LB','RB']:
                for k in ['pose_'+h+'_'+lane,'receiver_'+lane+'_back','receiver_'+lane+'_front']:
                    path=json.loads((b.ROOT/'assets/manifest.json').read_text())['worlds'][w]['layers'][k]['file']
                    assert path in paths,path
            r['paths']=len(paths)
            results.append(r)
            p.evaluate('qa.show()')
            b.shot(p,w+h,120)
            p.context.close()
    return results
def denied():
    p=b.create(320,480,init=b.hq.DENIED)
    p.route('**/*.svg',lambda r:r.fulfill(status=404,body='missing'))
    b.opened(p);b.hq.check_warning(p,'heroPreview')
    p.locator('[data-mode=hardcore]').tap();p.locator('#play').tap()
    b.hq.check_warning(p,'matchHead')
    assert p.locator('#life').inner_text()=='Попытки 3/3'
    assert p.locator('#controls svg:visible').count()==4
    for lane in ['LT','RT','LB','RB']:
        b.tap(p,lane);assert b.lane(p)==lane
    p.locator('#pause').tap();b.hq.check_warning(p,'panelContent','pause')
    return {'allSVG':404,'localStorage':'denied','attempts':3,'controls':4}
def multi():
    p=controlled(820,1180,'V','F')
    q=p.context.new_page();q.on('pageerror',lambda e:b.errors.append(str(e)))
    b.opened(q,b.Q+'index.html');b.click(q,'[data-hero=A]')
    for t in (p,q):
        b.click(t,'#play');t.evaluate('qa.setup({})')
    for t,points in [(p,3),(q,10),(p,3),(q,25)]:
        t.evaluate('n=>qa.one(n)',points)
    for t in (q,p):
        b.click(t,'#pause');b.click(t,'finish');b.click(t,'home')
    ps=stored(p)['players']
    assert ps['A']['items']['F.25']['count']==1 and ps['A']['items']['F.10']['count']==1
    assert ps['V']['items']['F.3']['count']==2
    assert ps['A']['hard']==35 and ps['V']['hard']==6
    assert p.locator('[data-hero=A] .record').inner_text()=='35'
    return {k:[v['hard'],sorted(v['items'])] for k,v in ps.items()}
def run():
    b.case('H01 A06 A08 switch',switches)
    b.case('H02 A09 challenge',challenge)
    b.case('H03 A07 poses',shots)
    b.case('H04 A11 fault',denied)
    b.case('H05 A08 two tabs',multi)
b.run=run
b.main()
