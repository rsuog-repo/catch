from playwright.sync_api import sync_playwright
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import os,sys
os.chdir(Path(__file__).resolve().parents[2])
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/tests/club/demo.html?view='
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or os.environ.get('CHROMIUM'),args=['--no-sandbox'])
    print('Chromium',browser.version)
    p=browser.new_page(has_touch=True,reduced_motion='reduce')
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    def show(view):
        p.goto(url+view)
        p.wait_for_selector('.catch-club',timeout=3000)
    for w,h in [(320,480),(390,844),(568,320),(844,390),(768,1024),(1024,768),(1440,900)]:
        p.set_viewport_size(dict(width=w,height=h))
        for view in ['album','awards','summary','duelSetup','duelPass','duelResult']:
            show(view+'&long&warning')
            if view=='album':
                p.select_option('select','R')
                assert p.locator('.cc-tile').count()==5
                assert '30 / 30' in p.inner_text('.cc-total')
            if view=='summary':
                assert p.locator('.cc-row').count()==30
                assert sum(int(x.split('=')[-1]) for x in p.locator('.cc-row strong').all_inner_texts())==500
                assert p.evaluate("document.activeElement.textContent")=='Ещё раз'
                assert p.evaluate("document.querySelector('.cc-body').getAnimations({subtree:true}).length")==0
            if view=='awards':assert p.locator('.cc-won').count()==12
            if view=='duelResult':
                assert p.locator('tr:nth-child(2) td').all_inner_texts()==['115','0']
                assert p.locator('tr:last-child td').all_inner_texts()==['50','0']
            assert p.evaluate("""()=>[...document.querySelectorAll('dialog,.cc-body,#slot,.catch-club')].every(x=>x.scrollWidth<=x.clientWidth+1)&&
                [...document.querySelectorAll('#bar button,.cc-actions button')].every(x=>x.getBoundingClientRect().bottom<=innerHeight)&&
                document.querySelector('.cc-body').clientHeight>=44"""),(w,h,view)
            if '--shots' in sys.argv and w in [320,390,568]:
                p.screenshot(animations='disabled',path=f'/tmp/{w}-{view}.png')
        print(w,h,'PASS')
    show('album')
    p.locator('[data-value=A]').tap()
    assert p.locator('.cc-locked').count()==5
    # В общей сборке доступны все пять предметов G, включая четыре редкости.
    p.wait_for_function("document.querySelectorAll('.cc-locked img').length===5")
    assert p.locator('.cc-locked img').count()==5
    p.keyboard.press('Shift+Tab')
    assert p.evaluate("document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle==='solid'")
    p.keyboard.press('Enter')
    assert p.locator('.cc-locked').count()==0
    p.click('#bar button:last-child')
    p.tap('[data-value=A]')
    p.click('[data-action=duelStart]')
    assert p.evaluate('lastCommand.firstHero')=='A'
    p.wait_for_timeout(350)
    assert p.locator('[data-view=duelPass]').count()==1
    p.keyboard.press('Tab')
    p.keyboard.press('Enter')
    assert 'Победил Александр' in p.inner_text('.cc-title')
    p.click('[data-action=duelRematch]')
    p.tap('[data-action=duelNext]')
    assert 'Ничья' in p.inner_text('.cc-title')
    p.click('[data-action=home]')
    p.evaluate('dispose()')
    assert p.locator('#slot>*').count()==0
    p.emulate_media(reduced_motion='no-preference')
    show('summary')
    p.wait_for_function("document.querySelector('.cc-roll')?.textContent==='266'")
    show('summary&still')
    assert p.locator('.cc-roll').count()==0
    show('duelSetup')
    p.click('[data-action=back]')
    assert p.evaluate('lastCommand.type')=='back'
    print('PASS — завершение подсчёта, отключение через модель, возврат')
    assert not errors,errors
    print('PASS — касание, клавиатура, фокус, мышь, передача, реванш, ничья, очистка')
    browser.close()
server.shutdown()
