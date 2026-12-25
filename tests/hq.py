"""Regression cases for the RC1 acceptance findings, on the unmodified public game."""
DENIED="""Object.defineProperty(window,"localStorage",{get(){throw new DOMException('denied','SecurityError')}})"""
FULL="""Storage.prototype.setItem=()=>{throw new DOMException("full","QuotaExceededError")}"""
ARROWS=['arrow_lt','arrow_rt','arrow_lb','arrow_rb']

def screen(p,out,name):
    p.wait_for_timeout(225)
    p.screenshot(path=out/('hq-'+name+'.jpg'),quality=92,scale='css')

def verify_box(p,selector,obstacles):
    result=p.evaluate("""([selector,obstacles])=>{
      const e=document.querySelector(selector);
      const a=e.getBoundingClientRect();
      const bounds=e.closest('dialog[open]')?.getBoundingClientRect()||
        {left:0,top:0,right:innerWidth,bottom:innerHeight};
      const targets=[...document.querySelectorAll(obstacles)];
      const intersect=(a,b)=>a.left<b.right-.25&&a.right>b.left+.25&&a.top<b.bottom-.25&&a.bottom>b.top+.25;
      const seen=[[.1,.5],[.5,.5],[.9,.5]].every(([x,y])=>
        e.contains(document.elementFromPoint(a.left+a.width*x,a.top+a.height*y)));
      return {text:e.textContent.trim(),host:e.parentElement.id,
        dialog:e.closest('[data-kind]')?.dataset.kind||null,
        rect:[a.x,a.y,a.width,a.height].map(Math.round),
        inside:a.width>1&&a.height>1&&a.left>=bounds.left-.5&&a.right<=bounds.right+.5&&
          a.top>=bounds.top-.5&&a.bottom<=bounds.bottom+.5&&a.top>=0&&a.bottom<=innerHeight+.5,
        seen,overlap:targets.filter(x=>x.offsetWidth&&intersect(a,x.getBoundingClientRect()))
          .map(x=>x.id||x.dataset.action||x.dataset.lane||x.className)};
    }""",[selector,obstacles])
    assert result['text'] and result['inside'] and result['seen'] and not result['overlap'],result
    return result

def check_warning(p,host,kind=None):
    p.locator('#warning').wait_for()
    p.wait_for_timeout(185)
    obstacles=('#panelContent button,#panelContent label,#panelContent h2,.pause-summary,.final-bio,.final-details'
               if kind else '#menu button,#brand,#preview,#game button,#scene,.hud,#score,#life,#hint,#feedback')
    data=verify_box(p,'#warning',obstacles)
    assert 'перезагрузки' in data['text'] and data['host']==host and data['dialog']==kind,data
    assert p.locator('#warning').count()==1
    return data

def summary(p,score,left=None):
    p.locator('#panel [data-kind=pause]').wait_for()
    p.wait_for_timeout(180)
    s=verify_box(p,'.pause-summary','#panelContent button,#warning,#panelTitle')
    assert p.locator('.pause-summary b').inner_text()==str(score)
    assert ('Обучение' if left is None else 'Осталось попыток: '+str(left)) in s['text'],s
    return s

def icon_fault(p,url,out,tag,files):
    failed=[]
    def intercept(route):
        failed.append(route.request.url.split('/')[-1])
        route.fulfill(status=404,content_type='text/plain',body='Missing icon')
    for key in files:p.route('**/assets/ui/'+key+'.svg',intercept)
    p.goto(url)
    assert p.evaluate("typeof window.qa==='undefined'")
    p.locator('[data-mode=classic]').tap()
    p.locator('#play').tap()
    p.wait_for_timeout(225)
    assert p.evaluate("[...document.querySelectorAll('kbd')].every(x=>!x.clientWidth)")
    def check(button,key):
        sel='svg[data-fallback='+key+']' if key in files else 'img[src*="/'+key+'.svg"]'
        x=p.locator(button+' '+sel)
        x.wait_for()
        assert x.evaluate("""e=>{
          const b=e.getBoundingClientRect();
          return b.width>=16&&b.height>=16&&getComputedStyle(e).visibility==='visible'&&
           (e instanceof SVGElement?e.querySelector('path').getTotalLength()>10&&
             getComputedStyle(e).stroke!=='none':e.complete&&e.naturalWidth>0);
        }"""),key
    for a in ARROWS:check('[data-lane='+a[-2:].upper()+']',a)
    check('#pause','pause')
    check('#mute','sound')
    if 'heart_full' in files:
        assert p.locator('#life').inner_text()=='Попытки 3/3'
    else:assert p.locator('#life img:visible').count()==3
    assert not p.locator('#game img:visible').evaluate_all("els=>els.some(e=>e.complete&&!e.naturalWidth)")
    screen(p,out,tag)
    for lane in ['LT','RT','LB','RB']:
        p.locator('[data-lane='+lane+']').tap()
        assert p.locator('[data-lane][aria-pressed=true]').get_attribute('data-lane')==lane
    p.locator('#mute').tap();check('#mute','mute')
    p.wait_for_timeout(410)  # two distinct gestures outside the UI double-tap window
    p.locator('#mute').tap();check('#mute','sound')
    trace=[]
    if tag=='hearts':
        # With this entropy the first three arrivals are RB, LB, RB. Select LT to miss all three.
        p.locator('[data-lane=LT]').tap()
        trace=[3]
        for n in (2,1,0):
            p.wait_for_function("n=>document.querySelector('#life').textContent==='Попытки '+n+'/3'",arg=n,timeout=9000)
            trace.append(n)
            if n==2:screen(p,out,'two-left')
        p.locator('[data-kind=result]').wait_for()
        assert 'Три промаха' in p.locator('.final-details').inner_text()
    else:
        p.locator('#pause').tap();summary(p,0,3)
        p.locator('[data-action=help]').click()
        if 'arrow_lt' in files:assert p.locator('.controls-guide [data-fallback=arrow_lt]').is_visible()
    assert sorted(set(failed))==sorted(k+'.svg' for k in files),(tag,failed)
    p.context.close()
    return {'case':tag,'http404':sorted(set(failed)),'attempts':trace,'arrows':4,'soundToggle':True,'publicCopy':True}

def icons(create,url,out):
    tests=[('one',ARROWS[:1]),('all',ARROWS),('hearts',['heart_full','heart_empty']),
           ('all-hud',ARROWS+['pause','sound','mute','heart_full','settings','help'])]
    return [icon_fault(create(init='Math.random=()=>.5101'),url,out,tag,keys) for tag,keys in tests]

def warnings(create,url,out):
    results={}
    p=create(init=DENIED)
    p.goto(url);p.locator('#play').wait_for()
    assert p.evaluate("typeof window.qa==='undefined'")
    results['menu']=check_warning(p,'heroPreview')
    screen(p,out,'menu')
    p.locator('#play').tap()
    results['fastStart']=check_warning(p,'matchHead')
    screen(p,out,'start')
    p.locator('[data-lane=RT]').tap()
    p.locator('#hint').wait_for()
    results['live']=check_warning(p,'matchHead')
    screen(p,out,'live')
    p.locator('#pause').tap()
    results['pause']=check_warning(p,'panelContent','pause')
    summary(p,0)
    p.context.close()
    p=create(init=FULL)
    p.goto(url);p.locator('#settingsMenu').tap()
    assert not p.locator('#warning').is_visible()
    p.locator('[data-option=music]').click()
    results['quotaSettings']=check_warning(p,'panelContent','settings')
    screen(p,out,'settings')
    p.locator('#warning').wait_for(state='hidden',timeout=8800)
    p.locator('[data-option=sfx]').click()
    p.wait_for_timeout(120)
    assert not p.locator('#warning').is_visible()
    results['expiresOnce']=True
    p.context.close()
    p=create(settings={'mode':'classic','seen':True},init='Math.random=()=>.5101')
    p.goto(url);p.locator('#play').tap();p.locator('[data-lane=RB]').tap()
    p.wait_for_function('document.querySelector("#score").innerText==="1"',timeout=9500)
    assert not p.locator('#warning').is_visible()
    p.evaluate("()=>{"+FULL+"}")
    p.locator('#pause').tap();p.locator('[data-action=finish]').click()
    results['quotaRecord']=check_warning(p,'panelContent','result')
    assert 'Новый рекорд!' in p.locator('.record-info').inner_text()
    screen(p,out,'record')
    p.locator('[data-action=home]').click()
    assert p.locator('[data-hero=V] .record').inner_text()=='1'
    p.locator('[data-hero=A]').tap()
    p.locator('[data-hero=V]').tap()
    assert p.locator('[data-hero=V] .record').inner_text()=='1'
    p.reload();p.locator('#play').wait_for()
    assert p.locator('[data-hero=V] .record').inner_text()=='0'
    results['memoryRecord']=[1,1,0]
    p.context.close()
    return results

def offline(p,out):
    p.locator('#mute').tap()
    assert p.locator('#mute [data-fallback=mute],#mute img[src*="mute.svg"]').first.is_visible()
    p.wait_for_timeout(410)
    p.locator('#mute').tap()
    assert p.locator('#mute [data-fallback=sound],#mute img[src*="sound.svg"]').first.is_visible()
    for lane in ('RT','RB','LB','LT'):
        p.locator('[data-lane='+lane+']').tap()
        assert p.locator('[data-lane][aria-pressed=true]').get_attribute('data-lane')==lane
    assert p.locator('#pause .symbol').is_visible()

def compact(create,url,out):
    log=[]
    for w,h in [(320,480),(320,568),(568,320),(844,320)]:
        p=create(w,h,init=DENIED,motion=True)
        p.goto(url);p.locator('#play').wait_for()
        if w==844:
            p.add_style_tag(content=':root{--safe-l:47px;--safe-r:47px;--safe-b:21px;}')
        check_warning(p,'heroPreview')
        p.locator('[data-mode=classic]').tap()
        p.locator('#play').tap()
        check_warning(p,'matchHead')
        p.locator('#pause').tap()
        check_warning(p,'panelContent','pause')
        summary(p,0,3)
        if w==320 and h==480:screen(p,out,'pause-tiny')
        for action in ['pause','settings','result']:
            if action=='settings':p.locator('[data-action=settings]').click()
            if action=='result':
                p.locator('[data-action=done]').click()
                p.locator('[data-action=finish]').click()
            check_warning(p,'panelContent',action)
            gap=p.locator('#panel').evaluate('d=>d.scrollHeight-d.clientHeight')
            assert gap<=1,(w,h,action,gap)
        log.append([w,h])
        p.context.close()
    return log
