"""Два настоящих каталога game-… за одним индексом, только на loopback."""
import browser as b
from pathlib import Path
import shutil,sys,os,threading,functools,tempfile,json
baseline=Path(sys.argv[1])
sys.argv=sys.argv[:1]
def run():
 p=b.opened(b.create(motion=True))
 def put(version):
  shutil.copyfile(version/'index.html',site/'index.html')
 def restart():
  p.reload();p.locator('#play').wait_for()
 def best():
  return int(p.locator('[data-hero=V] .record').inner_text())
 p.locator('[data-mode=classic]').tap()
 p.evaluate("""()=>{const k='catch:'+location.pathname+':v1',d=JSON.parse(localStorage[k]);
 d.records['V:classic:v1-engine-b1']=29;localStorage[k]=JSON.stringify(d)}""")
 restart();assert best()==29
 p.locator('#play').tap();p.locator('#pause').tap()
 put(b.DIST)
 # Вторая вкладка того же профиля.
 q=p.context.new_page();b.opened(q)
 assert q.locator('[data-hero=V] .record').inner_text()=='29'
 b.switch(p,'M')
 q.locator('[data-mode=hardcore]').click();q.locator('#play').click()
 q.locator('#pause').click();b.switch(q,'P')
 put(baseline)
 restart();assert best()==29
 p.locator('[data-hero=A]').click()
 b.switch(q,'R')
 b.click(q,'discard');b.click(q,'exit')
 put(b.DIST)
 q.reload();q.locator('#play').wait_for()
 assert q.locator('#worldMenu span').inner_text()=='Ретро-аркада'
 assert q.locator('[data-mode=hardcore]').get_attribute('aria-pressed')=='true'
 q.locator('[data-mode=classic]').click()
 assert q.locator('[data-hero=V] .record').inner_text()=='29'
 return {'versions':[old,b.REV,old,b.REV],'classicBest':29,'oldTab':'M','newTab':'R'}
with tempfile.TemporaryDirectory() as work,b.sync_playwright() as pw:
 site=Path(work)/b.P.strip('/')
 old=next(baseline.glob('game-*')).name
 shutil.copytree(baseline,site);shutil.copytree(b.DIST/b.REV,site/b.REV)
 server=b.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(b.Handler,directory=work))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 b.base='http://127.0.0.1:'+str(server.server_port)
 b.browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),args=['--disable-gpu','--disable-software-rasterizer'])
 b.REPORT['chromium']=b.browser.version
 b.case('A12 rollback',run);b.browser.close();server.shutdown()
 assert all(x['status']=='PASS' for x in b.REPORT['checks'].values())
