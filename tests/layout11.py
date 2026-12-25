import browser as b
def run():
 p=b.opened(b.create(settings={'mode':'hardcore','hero':'A','seen':True},motion=True))
 p.locator("[data-mode=hardcore]").tap()
 results=[]
 for w,h in b.SIZES:
  p.set_viewport_size(dict(width=w,height=h))
  p.evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))')
  errors=p.evaluate(b.MENU_TEST)
  if (w,h) in [(320,480),(568,320),(844,390),(820,1180),(1440,900)] or errors:b.shot(p,'menu-%s-%s'%(w,h))
  p.locator('#worldMenu').tap()
  b.kind(p,'world')
  p.wait_for_timeout(70)
  details=p.evaluate("""()=>{const el=document.querySelector('#panel'),s=document.querySelector('.gallery');
   return [el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight,s.clientWidth,s.scrollWidth]}""")
  if details[0]>1 or details[1]>1:errors.append(str(details))
  if errors or (w,h) in [(568,320),(844,390),(1440,900)]:b.shot(p,'gal-%s-%s'%(w,h))
  results.append([w,h,errors])
  p.keyboard.press('Escape');p.wait_for_timeout(410)
 assert not any(e for _,_,e in results),[x for x in results if x[-1]]
 return results
b.run=lambda:b.case('A10',run)
b.main()
