// Catch 02 · v1.1-hq-r1. Сохранение и доставка событий принадлежат 01.
const solo = m => m === 'classic' || m === 'hardcore'
const nat = n => Number.isSafeInteger(n) && n >= 0
const id = x => nat(x) || (typeof x === 'string' && x.length > 0 && x.length <= 256)
const heroOK = h => h === 'V' || h === 'A'
const dateOK = n => Number.isFinite(n) && n >= 0 && n <= 8640000000000000
const keys = Object.keys
const catalog = c => Object.entries(c.worlds).flatMap(([world,w]) =>
  c.pointsByTier.map((points,i) => ({...w.items[points],world,points,tier:c.tiers[i]})))
const goals = [
  ['Первая сотня','Набери 100 очков за партию',100],
  ['Без промаха','Поймай 25 подряд',25],
  ['Молния','Набери 100 очков в хардкоре',100],
  ['Легенда','Поймай предмет за 10 очков',1],
  ['Мастер рыбалки','Собери всех рыб',5],
  ['Путешественник','Поймай по предмету в каждом мире',6],
  ['Чемпион','Набери 500 очков за партию',500],
  ['Коллекционер','Открой весь альбом',30],
  ['Космонавт','Поймай 100 предметов в космосе',100],
  ['Сверхулов','Поймай предмет за 25 очков',1],
  ['Игра вдвоём','Завершите семейный вызов',1],
  ['Абсолютный мастер','Получи все остальные награды',11]
].map(([name,hint,target],i)=>({id:'A'+String(i+1).padStart(2,'0'),name,hint,target}))

function progress(p,items) {
  const found = items.filter(t=>p.items[t.id])
  const has = n => Number(found.some(t=>t.points===n))
  const values = [p.best,p.streak,p.hard,has(10),found.filter(t=>t.world==='F').length,
    new Set(found.map(t=>t.world)).size,p.best,found.length,
    found.reduce((n,t)=>n+(t.world==='S'?p.items[t.id].count:0),0),has(25),Number(p.duel)]
  values.push(values.filter((v,i)=>v>=goals[i].target).length)
  return goals.map((g,i)=>({...g,value:Math.min(values[i],g.target),done:values[i]>=g.target}))
}
const earned = (p,items) => progress(p,items).filter(g=>g.done).map(g=>g.id)

function profile(raw,items) {
  const hard = nat(raw?.hard)?raw.hard:0
  const p = {items:{},best:Math.max(hard,nat(raw?.best)?raw.best:0),hard,
    streak:nat(raw?.streak)?raw.streak:0,duel:raw?.duel===true}
  for(const t of items) {
    const x = raw?.items?.[t.id]
    if(nat(x?.count) && x.count && dateOK(x.firstAtMs))
      p.items[t.id]={count:x.count,firstAtMs:x.firstAtMs}
  }
  p.awards=earned(p,items)
  return p
}
const list = a => Array.isArray(a)?a:[]
function readRun(r,c,items,players) {
  if(!id(r?.runId)||!heroOK(r.hero)||!c.modes.includes(r.mode)||
     !['active','finished','discarded'].includes(r.status)) return null
  const counts={}
  let score=0,caught=0
  for(const t of items) {
    const n=r.counts?.[t.id]
    if(nat(n)&&n){counts[t.id]=n;score+=n*t.points;caught+=n}
  }
  if(!nat(score)||!nat(r.misses)||!nat(r.streak)||!nat(r.maxStreak)||
     r.streak>r.maxStreak||r.maxStreak>caught||!nat(caught+r.misses)) return null
  if(r.mode==='duel' && (caught+r.misses>c.duel.lengthPerHero ||
    (r.status==='finished' && caught+r.misses!==c.duel.lengthPerHero))) return null
  return {...(r.completed===true?{completed:true}:{}),runId:r.runId,hero:r.hero,mode:r.mode,status:r.status,counts,score,caught,
    misses:r.misses,streak:r.streak,maxStreak:r.maxStreak,lastItem:nat(r.lastItem)?r.lastItem:null,
    discoveries:keys(counts).filter(k=>players[r.hero].items[k] && list(r.discoveries).includes(k)),
    awards:players[r.hero].awards.filter(k=>list(r.awards).includes(k))}
}

export function createClub(saved,config) {
  const raw=saved?.version===1?saved:null
  const items=catalog(config)
  const players=Object.fromEntries(['V','A'].map(h=>[h,profile(raw?.players?.[h],items)]))
  const runs=list(raw?.runs).slice(-2).map(r=>readRun(r,config,items,players)).filter(Boolean)
  return {version:1,players,runs,events:list(raw?.events).slice(-64).filter(id),
    recent:list(raw?.recent).slice(-16).filter(id),challengeId:id(raw?.challengeId)?raw.challengeId:null}
}

// У одной вкладки может быть активный раунд, а у другой — более свежий профиль.
// Счётчики накопительные. При возврате вкладки сохраняем наибольшее подтверждённое
// значение, а для открытия — первую дату. Оба журнала раундов остаются раздельными.
export function refreshPlayers(local,saved,c) {
  if(saved?.version!==1)return local
  const items=catalog(c),players={}
  for(const hero of ['V','A']){
    const a=local.players[hero],b=profile(saved.players?.[hero],items)
    const merged={...a.items,...b.items}
    for(const key of keys(a.items)){
      const x=a.items[key],y=b.items[key]
      if(y)merged[key]={count:Math.max(x.count,y.count),firstAtMs:Math.min(x.firstAtMs,y.firstAtMs)}
    }
    players[hero]=profile({items:merged,best:Math.max(a.best,b.best),hard:Math.max(a.hard,b.hard),
      streak:Math.max(a.streak,b.streak),duel:a.duel||b.duel},items)
  }
  return {...local,players}
}

export function reduceClub(state,e,c) {
  if(!id(e?.eventId)||state.events.includes(e.eventId)) return state
  const items=catalog(c)
  const next={...state,players:{...state.players},runs:state.runs.slice(),
    events:[...state.events.slice(-63),e.eventId]}
  function update(r,changes) {
    const p={...state.players[r.hero],...changes}
    p.awards=earned(p,items)
    r.awards=r.awards.concat(p.awards.filter(a=>!state.players[r.hero].awards.includes(a)))
    next.players[r.hero]=p
  }
  if(e.type==='duelComplete') {
    if(!id(e.challengeId)||state.challengeId===e.challengeId||state.runs[0]?.completed||state.runs.length!==2||
       list(e.runs).length!==2||state.runs[0].hero===state.runs[1].hero||
       state.runs.some((r,i)=>r.runId!==e.runs[i]||r.mode!=='duel'||r.status!=='finished')) return state
    next.challengeId=e.challengeId
    next.runs=state.runs.map(old=>{
      const r={...old,completed:true}
      update(r,{duel:true})
      return r
    })
    return next
  }
  if(!heroOK(e.hero)||!id(e.runId)||!c.modes.includes(e.mode)) return state
  if(e.type==='start') {
    if(state.recent.includes(e.runId)||state.runs.some(r=>r.runId===e.runId)) return state
    next.recent=[...state.recent.slice(-15),e.runId]
    const prev=state.runs.at(-1)
    next.runs=e.mode==='duel' && prev?.mode==='duel' && !prev.completed && prev.status==='finished' &&
      prev.hero!==e.hero ? [prev]:[]
    next.runs.push({runId:e.runId,hero:e.hero,mode:e.mode,status:'active',counts:{},
      score:0,caught:0,misses:0,streak:0,maxStreak:0,lastItem:null,discoveries:[],awards:[]})
    return next
  }
  const old=state.runs.at(-1)
  if(old?.status!=='active'||old.runId!==e.runId||old.hero!==e.hero||old.mode!==e.mode) return state
  const r={...old},p=state.players[r.hero]
  next.runs[next.runs.length-1]=r
  if(e.type==='discard'){r.status='discarded';return next}
  if(e.type==='finish') {
    if(r.mode==='duel' && r.caught+r.misses!==c.duel.lengthPerHero) return state
    r.status='finished'
    if(solo(r.mode)) update(r,{best:Math.max(p.best,r.score),
      hard:r.mode==='hardcore'?Math.max(p.hard,r.score):p.hard})
    return next
  }
  const hit=e.type==='hit'
  const t=items.find(x=>x.world===e.world && x.points===e.points)
  // Итоговые счётчики защищают и от запоздалой копии вне окна eventId.
  if((!hit&&e.type!=='miss')||!t||!id(e.itemId)||
     (nat(e.itemId)&&r.lastItem!==null&&e.itemId<=r.lastItem)||
     (r.mode==='duel'&&r.caught+r.misses>=c.duel.lengthPerHero)||
     e.caught!==r.caught+Number(hit)||e.misses!==r.misses+Number(!hit)||
     e.score!==r.score+(hit?t.points:0)||!nat(e.score)) return state
  if(nat(e.itemId)) r.lastItem=e.itemId
  if(!hit){r.misses++;r.streak=0;return next}
  r.score=e.score
  r.caught++
  r.maxStreak=Math.max(r.maxStreak,++r.streak)
  r.counts={...r.counts,[t.id]:(r.counts[t.id]||0)+1}
  if(solo(r.mode)) {
    const x=p.items[t.id]
    if(!x) r.discoveries=[...r.discoveries,t.id]
    update(r,{streak:Math.max(p.streak,r.streak),items:{...p.items,
      [t.id]:{count:Math.min(Number.MAX_SAFE_INTEGER,(x?.count||0)+1),
        firstAtMs:x?.firstAtMs??(dateOK(e.atMs)?e.atMs:0)}}})
  }
  return next
}

function el(tag,cls,...children) {
  const node=document.createElement(tag)
  if(cls) node.className=cls
  node.append(...children)
  return node
}
const box=(cls,...parts)=>el('div',cls,...parts)
const label=text=>el('span','',text)
const bold=text=>el('strong','',text)
function meter(value,max) {
  const bar=el('progress','')
  bar.max=max
  bar.value=value
  bar.setAttribute('aria-label','Прогресс')
  return box('cc-meter',bar,bold(value+' / '+max))
}

export function mountClub(root,view,model,emit) {
  const {config:c,state:s,duel:d={},assetUrl}=model
  const items=catalog(c),names=c.heroes
  let hero=heroOK(model.hero)?model.hero:'V'
  let world=Object.hasOwn(c.worlds,model.world)?model.world:'G'
  let first=heroOK(d.firstHero)?d.firstHero:hero
  const other=h=>h==='V'?'A':'V'
  const wrap=box('catch-club'),body=box('cc-body'),actions=box('cc-actions')
  const life=new AbortController()
  const reduced=model.reduced||window.matchMedia('(prefers-reduced-motion: reduce)').matches
  wrap.dataset.view=view
  if(reduced) wrap.classList.add('cc-still')
  body.tabIndex=0
  body.setAttribute('role','region')
  body.setAttribute('aria-label',({album:'Предметы',awards:'Достижения',summary:'Улов',
    duelSetup:'Правила',duelPass:'Смена игрока',duelResult:'Сравнение'})[view])
  wrap.append(body)
  root.replaceChildren(wrap)
  function picture(path,fallback) {
    const frame=box('cc-art',fallback)
    frame.setAttribute('aria-hidden','true')
    if(assetUrl) {
      const img=el('img','')
      img.alt=''
      img.draggable=false
      img.onload=()=>frame.replaceChildren(img)
      try {
        const url=assetUrl(path)
        if(url) img.src=url
      } catch { /* Сохраняем текстовую замену. */ }
    }
    return frame
  }
  function button(text,action,value,selected) {
    const b=el('button','',text)
    b.type='button'
    b.dataset.action=action
    if(value!==undefined) b.dataset.value=value
    if(selected!==undefined) b.setAttribute('aria-pressed',String(selected))
    return b
  }
  function choices(selected,action) {
    return box('cc-pair',...['V','A'].map(h=>{
      const b=button(names[h],action,h,h===selected)
      b.prepend(picture(world+'/hero/'+h+'/portrait.webp',names[h][0]))
      return b
    }))
  }
  function album(p) {
    const select=el('select','')
    select.setAttribute('aria-label','Выбери мир')
    const count=w=>items.filter(t=>t.world===w&&p.items[t.id]).length
    for(const [w,v] of Object.entries(c.worlds))
      select.add(new Option(v.title+' · '+count(w)+'/5',w,false,w===world))
    body.append(box('cc-total',bold('Весь альбом'),meter(keys(p.items).length,items.length)),select)
    const grid=box('cc-grid')
    for(const t of items.filter(t=>t.world===world)) {
      const x=p.items[t.id]
      const tile=box('cc-tile'+(x?'':' cc-locked'),picture(t.file,x?'★':'?'),
        box('cc-line',bold('+'+t.points),label(t.tier)),bold(x?t.name:'Не открыто'))
      tile.dataset.tier=t.points
      if(x) tile.append(box('cc-meta',label('Поймано × '+x.count),
        label('Впервые '+new Date(x.firstAtMs).toLocaleDateString('ru-RU'))))
      grid.append(tile)
    }
    body.append(grid)
    if(count(world)<5) body.append(box('cc-note','Лови в классике или хардкоре. Чтобы поймать редкие предметы, включи «Трофеи».'))
  }
  function awards(p) {
    body.append(box('cc-total',bold('Награды'),meter(p.awards.length,12)))
    for(const a of progress(p,items)) {
      const card=box('cc-award'+(a.done?' cc-won':''),
        box('cc-medal',a.done?'★':a.id.slice(1)),
        box('cc-info',bold(a.name),box('cc-note',a.done?'Получено · '+a.hint:a.hint),meter(a.value,a.target)))
      body.append(card)
    }
  }
  function announce(r) {
    if(!r.awards.length) return
    const msg=box('cc-news')
    msg.setAttribute('role','status')
    body.append(msg)
    queueMicrotask(()=>{
      if(!life.signal.aborted) msg.textContent=names[r.hero]+' · Новые награды — '+
        goals.filter(a=>r.awards.includes(a.id)).map(a=>a.name).join(', ')
    })
  }
  function summary() {
    const r=s.runs.find(x=>x.runId===model.runId)
    if(!r||r.status==='discarded') return body.append('Нет результата')
    const best=bold(r.maxStreak)
    body.append(box('cc-total',bold('Лучшая серия'),best))
    // Короткий счётчик без таймера. Итог доступен сразу для чтения с экрана.
    if(!reduced && best.animate && r.maxStreak>1) {
      const n=Math.min(r.maxStreak,10)
      const strip=box('cc-strip',...Array.from({length:n+1},(_,i)=>label(Math.floor(i*r.maxStreak/n))))
      best.className='cc-roll'
      best.setAttribute('aria-label',String(r.maxStreak))
      strip.setAttribute('aria-hidden','true')
      best.replaceChildren(strip)
      const roll=strip.animate([{transform:'translateY(0)'},{transform:'translateY(-'+(n*1.35)+'em)'}],
        {duration:360,easing:'steps('+n+',end)',fill:'forwards'})
      roll.onfinish=()=>best.replaceChildren(String(r.maxStreak))
      life.signal.addEventListener('abort',()=>roll.cancel(),{once:true})
    }
    announce(r)
    if(r.discoveries.length) body.append(box('cc-note','В альбоме новых предметов — '+r.discoveries.length))
    if(!r.caught) body.append('В этот раз улова нет')
    for(const [w,v] of Object.entries(c.worlds)) {
      const rows=items.filter(t=>t.world===w&&r.counts[t.id])
      if(!rows.length) continue
      body.append(box('cc-world',v.title))
      for(const t of rows) {
        const n=r.counts[t.id]
        const row=box('cc-row',picture(t.file,'+'+t.points),
          label(t.name+(r.discoveries.includes(t.id)?' · Новинка':'')),
          bold(n+' × '+t.points+' = '+n*t.points))
        body.append(row)
        if(!reduced && row.animate) row.lastChild.animate(
          [{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:280})
      }
    }
  }
  function footer(title,action,back='back') {
    actions.replaceChildren(button(back==='home'?'В меню':'Назад',back),button(title,action))
    wrap.append(actions)
  }
  function setup() {
    body.append(box('cc-title','Кто первый?'),choices(first,'first'),
      box('cc-total',names[first]+' → '+names[other(first)]),
      bold(c.worlds[world].title),
      box('cc-note','Каждому по '+c.duel.lengthPerHero+' предметов. Направления, цены и темп одинаковы. Замедления уже в плане. Промахи не меняют темп и не заканчивают игру. Побеждает тот, у кого больше очков.'))
    footer('Начать','duelStart')
  }
  function pass() {
    const h=heroOK(d.secondHero)?d.secondHero:other(first)
    body.append(box('cc-face',picture(world+'/hero/'+h+'/portrait.webp',names[h][0])),
      bold('Сейчас играет '+names[h]),box('cc-note','Готов? Нажми «Начать».'))
    footer('Начать','duelNext')
  }
  function result() {
    const [a,b]=s.runs
    if(!b||!a.completed||!b.completed||a.hero===b.hero||!id(s.challengeId)||s.challengeId!==d.challengeId||
       s.runs.some((r,i)=>r.mode!=='duel'||r.status!=='finished'||r.runId!==(d.runs?.[i]?.runId??d.runs?.[i]))) {
      body.append('Вызов ещё не завершён')
      actions.replaceChildren(button('Назад','back'))
      wrap.append(actions)
      return
    }
    body.append(box('cc-title',a.score===b.score?'Ничья!':'Победил '+names[a.score>b.score?a.hero:b.hero]+'!'))
    const table=el('table','')
    const row=(title,get,head=false)=>{
      const tr=el('tr','',el('th','',title))
      for(const r of [a,b]) tr.append(el(head?'th':'td','',get(r)))
      table.append(tr)
    }
    row('Игрок',r=>names[r.hero],true)
    row('Очки',r=>r.score)
    row('Поймано',r=>r.caught)
    row('Промахи',r=>r.misses)
    for(const n of [10,25]) row('За +'+n,r=>items.reduce((sum,t)=>sum+(t.points===n?r.counts[t.id]||0:0),0))
    row('Лучшая серия',r=>r.maxStreak)
    body.append(table)
    ;[a,b].forEach(announce)
    body.append(box('cc-note','В реванше новый план. Начинает '+names[b.hero]+'.'))
    footer('Реванш','duelRematch','home')
  }
  function draw() {
    const y=body.scrollTop
    body.replaceChildren()
    if(view==='album'||view==='awards') {
      body.append(choices(hero,'hero'))
      ;(view==='album'?album:awards)(s.players[hero])
    } else ({summary,duelSetup:setup,duelPass:pass,duelResult:result})[view]()
    body.scrollTop=y
  }
  wrap.addEventListener('change',e=>{
    if(e.target.tagName!=='SELECT') return
    world=e.target.value
    draw()
    body.querySelector('select').focus({preventScroll:true})
  },{signal:life.signal})
  wrap.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b||!wrap.contains(b)) return
    const {action,value}=b.dataset
    if(action==='hero'||action==='first') {
      if(action==='hero') hero=value
      else first=value
      draw()
      body.querySelector('[data-value="'+value+'"]').focus({preventScroll:true})
    } else emit(action==='duelStart'?{type:action,firstHero:first}:{type:action})
  },{signal:life.signal})
  draw()
  return ()=>{
    life.abort()
    wrap.remove()
  }
}
