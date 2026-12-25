"""Полный интерфейс 01+02, окно, прокрутка, передача. Сценарии только на стенде."""
import browser as b
from pathlib import Path
import json
sizes=[(320,480),(320,568),(390,844),(568,320),(844,390),(820,1180),(1180,820),(1440,900)]
def screen(w,h):
    p=b.opened(b.create(w,h,w<1000,{'mode':'classic','seen':True,'hero':'A'},b.Q,motion=True),b.Q)
    if w==844:p.add_style_tag(content=':root{--safe-l:47px;--safe-r:47px;--safe-b:21px;}')
    if w==390:p.add_style_tag(content=':root{--safe-t:47px;--safe-b:34px;}')
    c=lambda k:b.click(p,k)
    def snap(key):
        if w in [320,568,390,1440,844]:b.shot(p,key+str(w),100)
    details=[]
    def check(view):
        b.kind(p,view)
        p.wait_for_timeout(50)
        x=p.evaluate("""()=>{
          const d=document.querySelector('#panel'),r=d.getBoundingClientRect(),body=d.querySelector('.cc-body');
          const cells=[...d.querySelectorAll('.finish-actions button,.cc-actions button,#panelContent>button')];
          const bounds=cells.every(el=>{
            const x=el.getBoundingClientRect(),point=document.elementFromPoint(x.x+x.width/2,x.y+x.height/2);
            return x.top>=r.top-1&&x.bottom<=r.bottom+1&&x.height>=43.99&&el.contains(point)&&el.scrollWidth-el.clientWidth<=1
          });
          return {bounds,hgap:d.scrollHeight-d.clientHeight,wgap:d.scrollWidth-d.clientWidth,
          content:body?.clientHeight,bodyOverflow:body?body.scrollWidth-body.clientWidth:0}
        }""")
        details.append([view,x])
        snap(view)
        assert x['bounds'] and max(x['hgap'],x['wgap'],x['bodyOverflow'])<=1 and (view=='world' or x.get('content',0)>=44),(w,h,view,x)
    c('[data-mode=hardcore]');c('#rare')
    assert p.locator('#rare').get_attribute('aria-pressed')=='false'
    c('[data-mode=classic]');c('#rare')
    c('[data-mode=hardcore]');assert p.locator('#rare').get_attribute('aria-pressed')=='false'
    c('[data-mode=classic]');assert p.locator('#rare').get_attribute('aria-pressed')=='true'
    for k in ['album','awards']:
        c('[data-view='+k+']');check(k)
        if k=='album':
            for world in 'GMFPSR':
                p.locator('.cc-body select').select_option(world)
                p.wait_for_function("document.querySelectorAll('.cc-tile img').length===5")
                assert p.locator('.cc-locked').count()==5
        else:assert p.locator('.cc-award').count()==12
        c('back')
    c('#worldMenu')
    p.wait_for_function("[...document.querySelectorAll('.gallery img')].every(x=>x.complete&&x.naturalWidth)")
    check('world')
    if w==390:
        nextButton=p.locator('.gallery-nav button').last
        nextButton.tap()
        p.wait_for_function("document.querySelector('.gallery').scrollLeft>=document.querySelector('.gallery').clientWidth-1")
    c('pickS');p.locator('#panel').wait_for(state='hidden')
    assert not p.evaluate(b.MENU_TEST)
    c('#play');p.evaluate('qa.setup({score:12345678,misses:1,items:[]})')
    assert not p.evaluate(b.GAME_TEST)['mistakes']
    assert p.locator('#level').is_visible()
    p.evaluate('qa.setup({score:0,misses:0})')
    p.evaluate('qa.longSummary()');check('result')
    assert p.locator('.cc-row').count()==30 and p.locator('.big-score').inner_text()=='264'
    assert p.evaluate("document.activeElement.dataset.action")=='again'
    p.locator('.cc-body').evaluate('el=>el.scrollTop=el.scrollHeight')
    assert p.locator('.cc-row').last.evaluate('el=>el.getBoundingClientRect().bottom<=el.closest(".cc-body").getBoundingClientRect().bottom+1')
    c('home')
    c('[data-view=album]');check('album')
    if w==390:
        p.locator('.cc-grid').screenshot(path=b.OUT/'album-trophies.png')
        p.locator('select').select_option('F')
        p.wait_for_function("document.querySelectorAll('.cc-tile img').length===5")
        p.locator('.cc-grid').screenshot(path=b.OUT/'album-fishing.png')
    c('back')
    c('[data-view=duelSetup]');check('duelSetup');c('duelStart')
    p.evaluate('qa.duelRound(true)');check('duelPass');c('duelNext')
    p.evaluate('qa.duelRound(true)');check('duelResult')
    c('home');assert p.locator('#play').is_visible()
    return details
def run():
    for w,h in sizes:b.case(f'S{w}x{h} A10',lambda:screen(w,h))
b.run=run
b.main()
