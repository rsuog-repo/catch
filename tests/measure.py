"""Замеры выпуска под HTTP. P без модификаций. Q с управляемой очередью."""
import browser as b
import json
worlds='GMFPSR'
net=b.NET_DATA.replace('[GM]','[GMFPSR]')
def boot(w,fx,path):
    init=b.AUDIT_NETWORK+b.AUDIT_AUDIO+"localStorage.setItem('catch:'+location.pathname+':v1.1','"+json.dumps({'world':w,'mode':'hardcore'})+"');"
    return b.create(390,844,True,{'hero':'V','seen':True,'effects':fx,'manualMotion':True,'reduced':not fx},path,init,dpr=2)
def network():
    stats={}
    for w in worlds:
        p=boot(w,True,b.P)
        stats[w]={}
        for phase in ('cold','warm'):
            b.opened(p);p.wait_for_timeout(185)
            assert p.evaluate("typeof window.qa==='undefined'")
            menu=p.evaluate(net)
            assert not menu['audio'] and menu['worlds']==[w],menu
            b.click(p,'#play')
            p.locator('#countdown').wait_for(state='hidden')
            p.wait_for_function('musicLog.some(x=>x.loop)')
            p.wait_for_timeout(120)
            data=p.evaluate(net)
            data.update(menuBodies=menu['responseBodies'],menuRequests=menu['requestsWithBody'])
            assert data['worlds']==[w] and len([n for n in data['audio'] if '/music.' in n])==1,data
            assert data['responseBodies']<=5000000,data
            stats[w][phase]=data
        print(w,stats[w]['cold']['responseBodies'],stats[w]['warm']['responseBodies'],flush=True)
        p.context.close()
    b.REPORT['metrics']['worlds']=stats
    return {w:x['cold']['responseBodies'] for w,x in stats.items()}
def frames():
    profiles=[]
    for w in worlds:
        for fx in [True,False]:
            p=b.opened(boot(w,fx,b.Q),b.Q)
            b.click(p,'#play')
            p.evaluate('qa.speed()')
            p.wait_for_function("qa.snapshot().state==='running'")
            report=p.evaluate(b.PROFILE,4850)
            report.update(world=w,effects=fx)
            profiles.append(report)
            print(w,fx,report['fps'],report['frameMs'],report['score'],flush=True)
            assert report['dispatchMs']['n']>=3 and report['state']=='running' and report['score']>=25,report
            assert p.evaluate('qa.snapshot().playing')
            p.context.close()
    b.REPORT['metrics']['profiles']=profiles
    return [{'world':x['world'],'effects':x['effects'],'fps':x['fps'],'p95':x['frameMs']['p95']} for x in profiles]
def memory():
    p=b.opened(boot('G',True,b.Q),b.Q)
    cdp=p.context.new_cdp_session(p)
    def sample():
        cdp.send('HeapProfiler.collectGarbage')
        s=b.state(p)
        return {'world':s['world'],'images':s['assets'],'decodedPixels':s['pixels'],'jsHeap':cdp.send('Runtime.getHeapUsage')['usedSize'],'domNodes':cdp.send('Memory.getDOMCounters')['nodes']}
    b.click(p,'#play');p.evaluate('qa.setup({})');b.click(p,'#pause')
    rows=[sample()]
    for w in 'MFPSRGMFPSRG':
        b.switch(p,w)
        assert b.state(p)['world']==w
        assert p.evaluate("qa.sources().every(f=>f.startsWith('shared/')||f[0]===qa.snapshot().world)")
        rows.append(sample())
    p.wait_for_timeout(500);rows.append(sample())
    return rows
def run():
    b.case('M01 A11 network',network)
    b.case('M02 A11 profiles',frames)
    b.case('M03 A11 cached',memory)
b.run=run
b.main()
