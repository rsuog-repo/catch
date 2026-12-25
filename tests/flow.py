"""Смена на трёх дорожках, неподвижная пауза, отказы и управление. Копия Q."""
import browser as b
def game():
    p=b.opened(b.create(settings={'mode':'classic','seen':True},path=b.Q),b.Q)
    b.click(p,'[data-mode=hardcore]');b.click(p,'#play')
    return p
def three():
    p=game();c=lambda x:b.click(p,x)
    p.evaluate("""qa.setup({time:1400,step:7,progress:71,position:'LB',id:3,next:1920,
      items:[{id:1,spawn:0,hit:1480,points:1,lane:'RT'},
             {id:2,spawn:730,hit:2150,points:10,lane:'LT'},
             {id:3,spawn:1340,hit:2740,points:25,lane:'RB'}]})""")
    c('#pause');before=b.state(p)['core']
    bad='**/F/fx/tail5b.webp'
    p.route(bad,lambda r:r.fulfill(status=404,body='missing'))
    c('world');c('pickF');b.kind(p,'error')
    assert b.state(p)['world']=='G' and b.state(p)['core']==before
    p.unroute(bad);c('retry');b.kind(p,'pause')
    for w in 'FPSRMG':
        if w!='F':b.switch(p,w)
        assert b.state(p)['world']==w and b.state(p)['core']==before
    return {'rejected':bad,'retry':True,'worlds':'GFPSRMG','frozen':before}
def movement():
    p=game();c=lambda x:b.click(p,x)
    p.evaluate('qa.setup({})');c('#pause');b.switch(p,'P');c('resume')
    p.evaluate('qa.show()')
    assert p.locator('.ambient').is_visible()
    assert p.locator('#bursts img:visible').count()==4
    capture="""()=>[...document.querySelectorAll('.ambient,#bursts img')].map(e=>e.style.transform)"""
    before=p.evaluate(capture)
    c('#pause');p.wait_for_timeout(360);assert p.evaluate(capture)==before
    c('settings');c('[data-option=effects]');c('done')
    assert p.locator('#bursts img').count()==0 and not p.locator('.ambient').is_visible()
    b.switch(p,'S')
    assert p.locator('.ambient').is_visible()
    c('settings');c('[data-option=effects]');c('done');c('resume')
    p.evaluate('qa.show()')
    assert '0.00px,0.00px' not in p.locator('.ambient').get_attribute('style')
    c('#pause');b.switch(p,'R')
    assert p.locator('#bursts img,.ambient').count()==0
    return {'particles':4,'idle':'S','ambient':'P','paused':True,'off':True,'noStaleOnSwitch':True}
def exitflow():
    p=game();c=lambda x:b.click(p,x)
    p.evaluate('qa.setup({})');c('#pause');c('discard');c('exit')
    c('[data-view=duelSetup]');c('duelStart')
    p.evaluate('qa.freeze()');c('#pause');c('discard');c('stay');c('discard');c('exit')
    assert p.locator('#play').is_visible()
    d=p.evaluate('qa.club()')
    assert d['runs'][-1]['status']=='discarded' and all(not x['duel'] for x in d['players'].values())
    c('[data-view=duelSetup]');c('duelStart');p.evaluate('qa.duelRound(true)')
    c('duelNext');p.evaluate('qa.freeze()');c('#pause');c('discard');c('exit')
    d=p.evaluate('qa.club()')
    assert all(not x['duel'] for x in d['players'].values()) and p.locator('#play').is_visible()
    return {'abandonedFirst':True,'abandonedSecond':True,'duelAwards':0}
def run():
    b.case('F1 A06 three',three)
    b.case('F2 A07 motion',movement)
    b.case('F3 A09 abandon',exitflow)
b.run=run
b.main()
