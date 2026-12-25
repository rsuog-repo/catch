"""Проверка обновления v1.1 → v1.1.1 на том же пути и возврата к v1.1."""
import browser as b
from pathlib import Path
import sys,shutil,json
baseline=Path(sys.argv[1]).resolve()
sys.argv=sys.argv[:1]
old=next(baseline.glob('game-*')).name
b.P='/catch/'
def run():
    # Только в папке временного стенда Q засеваем реальные данные двух игроков.
    folder=b.folder/b.Q.strip('/')
    shutil.copytree(baseline/old,folder/old)
    shutil.copyfile(baseline/'index.html',folder/'index.html')
    probe=folder/old/'src/main.js'
    probe.write_text(probe.read_text()+'\n'+(b.ROOT/'tests/probe.js').read_text())
    seed=b.opened(b.create(settings={'hero':'V','seen':True,'music':False,'sfx':False},path=b.Q,motion=True),b.Q)
    c=lambda k:b.click(seed,k)
    c('#worldMenu');c('pickF')
    seed.locator('#panel').wait_for(state='hidden')
    c('[data-mode=hardcore]')
    for hero,items in [('V',[25,10,5]),('A',[3,1])]:
        c('[data-hero='+hero+']');c('#play')
        seed.evaluate('qa.setup({})')
        for n in items:seed.evaluate('n=>qa.one(n)',n)
        c('#pause');c('finish');c('home')
    data=seed.evaluate("Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('catch:'+location.pathname+':')).map(([k,v])=>[k.replace(location.pathname,'/catch/'),v]))")
    seed.context.close()
    given=json.loads(data['catch:/catch/:v1.1:club'])
    assert [given['players'][k]['hard'] for k in 'VA']==[40,4]
    # Размещаем обе обычные сборки параллельно. Меняется только индекс.
    site=b.folder/b.P.strip('/')
    shutil.copytree(baseline/old,site/old)
    p=b.create(390,844,True,motion=True)
    p.goto(b.base+'/neighbour.html')
    p.evaluate('obj=>{for(const [k,v] of Object.entries(obj))localStorage.setItem(k,v)}',data)
    expected={k:v for k,v in data.items() if k.endswith((':club',':records',':hardcore'))}
    sequence=[]
    for base,rev in [(baseline,old),(b.DIST,b.REV),(baseline,old),(b.DIST,b.REV)]:
        shutil.copyfile(base/'index.html',site/'index.html')
        b.opened(p,b.P)
        assert p.evaluate("typeof window.qa==='undefined'")
        actual=p.evaluate('Object.fromEntries(Object.entries(localStorage))')
        assert all(actual[k]==v for k,v in expected.items())
        assert p.locator('[data-hero=A]').get_attribute('aria-pressed')=='true'
        assert p.locator('[data-mode=hardcore]').get_attribute('aria-pressed')=='true'
        assert p.locator('#worldMenu span').inner_text()=='Рыбацкое озеро'
        for h,v in [('V',40),('A',4)]:
            assert int(p.locator('[data-hero='+h+'] .record').inner_text())==v
            im=p.locator('[data-hero='+h+'] img').first
            assert im.evaluate('e=>e.src').endswith(rev+'/assets/F/hero/'+h+'/portrait.webp')
            im.evaluate('e=>e.decode()')
        b.click(p,'[data-view=album]');b.kind(p,'album')
        assert p.locator('.cc-tile:not(.cc-locked)').count()==2
        b.click(p,'back')
        sequence.append(rev)
    return dict(sequence=sequence,records=[40,4],inventory=[3,2],samePath=b.P,unchangedStorageKeys=len(expected),publicTestAPI=False)
b.run=lambda:b.case('V01 change portraits and restore v1.1',run)
b.main()
