import C from './config.js';
import {createClub,reduceClub,mountClub,refreshPlayers} from './club.js';
import {Game,makePlan,LANES,SessionClock} from './core.js';
import {catalog,HEROES,WORLDS,url,loadWorld} from './resources.js';
import {Sound} from './audio.js';
import {Renderer} from './render.js';
import {storage} from './storage.js';
import {attachInput} from './input.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const dialog=$('#panel'), content=$('#panelContent'), menu=$('#menu'), gameEl=$('#game'), boot=$('#boot');
const controls=Object.fromEntries($$('[data-lane]').map(x=>[x.dataset.lane,x]));
const scene=new Renderer($('#backdrop'),$('#scene'),$('#field'),$('#preview'));
const clock=new SessionClock();
// A single live region follows the visible screen. Its lifetime starts after boot.
// Storage can report synchronously during initialisation or a panel transition.
const warning=$('#warning');
let noticePending=false,noticeTimer=0;
const store=storage(()=>{
  noticePending=true;
  queueMicrotask(placeWarning);
});
function placeWarning(){
  if(!noticePending)return;
  const host=dialog.open?content:!menu.hidden?$('#heroPreview'):!gameEl.hidden?$('#matchHead'):null;
  if(!host||warning.parentElement===host)return;
  if(host===content){
    content.querySelector('h2').after(warning);
    dialog.scrollTop=0;
  }else host.append(warning);
  if(!noticeTimer){
    warning.hidden=false;
    warning.textContent='Сохранение недоступно. Изменения действуют до перезагрузки.';
    noticeTimer=setTimeout(()=>{
      noticePending=false;
      warning.hidden=true;
      warning.remove();
    },7000);
  }
}
const s=store.data,sound=new Sound(s);
const counts=$('#countdown'),feedback=$('#feedback'),hint=$('#hint'),life=$('#life');
const uiCache=new Map();
const reducedPref=matchMedia('(prefers-reduced-motion: reduce)');
let game=null,state='boot',world=null,data=null,hero=s.hero,loading=null;
let actionFrame=0,feedbackEnd=0,lastHUD='',lastScreen=null,returnFocus=null,escapeAction=null;
let bypassUntil=0, showTip=false, transitionTap=null;
const active=()=>!dialog.open&&(state==='ready'||state==='running');
const effects=()=>s.effects&&!s.reduced;
// A second tap in the exact place of Play/Resume must not select a newly exposed zone.
function doubleTap(e) {
  return transitionTap&&performance.now()-transitionTap.t<300&&
    Math.hypot(e.clientX-transitionTap.x,e.clientY-transitionTap.y)<14;
}
const resetContacts=attachInput(controls,{active,select:position,pause:()=>pause(true),doubleTap});

function applyMotion() {
  document.body.classList.toggle('reduced',s.reduced);
  document.body.classList.toggle('no-effects',!s.effects);
  scene.effects=effects();
  if(!effects()){scene.clearFX();if(game)scene.draw(game);}
  if(world&&state==='menu')scene.home();
}
reducedPref.addEventListener?.('change',()=>{
  if(!s.manualMotion){s.reduced=reducedPref.matches;applyMotion();}
});
function node(tag,cls='',text='') {
  const n=document.createElement(tag);if(cls)n.className=cls;
  if(text)n.textContent=text;return n;
}
function picture(file,cls='') {
  const img=node('img',cls);img.src=url(file);img.alt='';return img;
}
// The local outlines do not require a font, URL or a working image decoder.
// Only replace them after the matching artwork has loaded successfully.
const outlines={
  arrow_lt:'M19 19L6 6M6 17V6H17',arrow_rt:'M5 19L18 6M7 6H18V17',
  arrow_lb:'M19 5L6 18M6 7V18H17',arrow_rb:'M5 5L18 18M7 18H18V7',
  pause:'M8 5V19M16 5V19',
  sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',
  mute:'M3 9H7L12 5V19L7 15H3ZM16 9L21 15M21 9L16 15',
  help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17v.1',
  settings:'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 4V8M15 10V14M7 16V20'
};
function icon(name) {
  const img=picture(data?.ui.files[name]||'ui/'+name+'.svg','symbol');
  if(!outlines[name]){img.onerror=()=>{img.hidden=true;};return img;}
  const ns='http://www.w3.org/2000/svg';
  const fallback=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  fallback.setAttribute('class','symbol');
  fallback.setAttribute('viewBox','0 0 24 24');
  fallback.setAttribute('aria-hidden','true');
  fallback.dataset.fallback=name;
  path.setAttribute('d',outlines[name]);
  fallback.append(path);
  img.onload=()=>fallback.replaceWith(img);
  return fallback;
}
for(const place of $$('[data-icon]'))place.replaceWith(icon(place.dataset.icon));
for(const img of $$('#menu img[src$=".svg"],#boot img')){
  const fallback=()=>{
    if(img.alt)img.replaceWith(node('span','brand-text',img.alt));
    else img.hidden=true;
  };
  img.onerror=fallback;
  if(img.complete&&!img.naturalWidth)fallback();
}

function pressed(el,value) {el.setAttribute('aria-pressed',String(value));}
function focus(el){if(el?.isConnected)el.focus({preventScroll:true});}
let club=createClub(store.club(),C),unmount=null,duel=null,runId,serial=0;
const unique=()=>Date.now().toString(36)+'-'+(++serial)+'-'+crypto.getRandomValues(new Uint32Array(2)).join('-');
const titles={album:'Альбом',awards:'Награды',duelSetup:'Семейный вызов',duelPass:'Передай устройство',duelResult:'Итоги вызова'};
const modeName={classic:'Классика',hardcore:'Хардкор',training:'Обучение'};
function emitEvent(type,extra={}){
  if(game.mode==='training')return;
  const event={type,runId,hero,mode:game.mode,rare:game.rare,world:world.id,atMs:Date.now(),
    eventId:[runId,type,extra.itemId??''].join(':'),...extra};
  if(duel)event.challengeId=duel.challengeId;
  // Каждая вкладка ведёт собственные раунды, профили общие для этой папки.
  // Внешний start не должен вытеснить текущий runId или первую попытку вызова.
  club=refreshPlayers(club,store.club(),C);
  if(type==='start'&&(!duel||!duel.runs.length))club={...club,runs:[]};
  club=reduceClub(club,event,C);
  store.saveClub(club);
}
function releaseClub(){
  const dispose=unmount;unmount=null;dispose?.();
}
function insertClub(view){
  const root=node('div','club-host');
  content.append(root);
  const model={state:club,config:C,hero,world:view==='duelPass'?duel.initial:world.id,
    runId,reduced:!effects(),assetUrl:url};
  if(duel){
    const {firstHero,secondHero,runs,challengeId}=duel;
    model.duel={firstHero,secondHero,runs:[...runs],challengeId};
  }
  unmount=mountClub(root,view,model,cmd=>{
    if(!root.isConnected||!dialog.open||!cmd)return;
    const type=cmd.type;
    if(type==='home'||type==='back'){closeClub(view);return;}
    if(view==='summary'&&type==='playAgain')start();
    if(view==='duelSetup'&&type==='duelStart'&&Object.hasOwn(HEROES,cmd.firstHero))challenge(cmd.firstHero);
    if(view==='duelPass'&&type==='duelNext')round();
    if(view==='duelResult'&&type==='duelRematch')challenge(duel.secondHero);
  });
}
function closeClub(view){
  if(view==='duelPass'){confirmExit(true);return;}
  if(state==='menu'){duel=null;closePanel();return;}
  home();
}
function clubPanel(view){
  if(view==='duelSetup')duel={firstHero:s.hero,secondHero:s.hero==='V'?'A':'V',runs:[],challengeId:unique()};
  panel(view,titles[view],()=>{
    insertClub(view);
    if(view==='album'||view==='awards')button('back','Назад',()=>closeClub(view),'back');
  },()=>closeClub(view),({duelPass:'duelNext',duelResult:'duelRematch'})[view]);
}
function challenge(firstHero){
  duel={firstHero,secondHero:firstHero==='V'?'A':'V',runs:[],challengeId:unique(),initial:s.world,plan:makePlan()};
  round();
}
function round(){
  if(duel.initial!==world.id){changeWorld(duel.initial,false,round);return;}
  hero=duel.runs.length?duel.secondHero:duel.firstHero;
  begin(new Game('duel',1,{plan:duel.plan}));
}
function duelEnd(){
  scene.clearFX();
  // Спрятать счёт и поле первого игрока вплоть до явного старта следующего.
  gameEl.hidden=true;
  emitEvent('finish',{reason:game.reason,best:0});
  duel.runs.push(runId);
  if(duel.runs.length===2){
    emitEvent('duelComplete',{runs:[...duel.runs]});
    clubPanel('duelResult');
  }else clubPanel('duelPass');
}
function selectedBest(h){
  const mode=s.mode==='training'?'classic':s.mode;
  return store.best(h,mode,s.mode!=='training'&&s.rare[mode]);
}
function syncMenu() {
  hero=s.hero;
  $('#worldMenu span').textContent=WORLDS[s.world];
  $('#worldMenu .collectible').src=world.get('item').src;
  for(const el of $$('[data-hero]')){
    const h=el.dataset.hero;
    pressed(el,h===hero);
    el.querySelector('.portrait img').src=world.get('portrait_'+h).src;
    el.querySelector('.record').textContent=selectedBest(h);
    el.setAttribute('aria-description','Личный рекорд — '+selectedBest(h));
    el.title=HEROES[h]+' · '+(s.mode==='hardcore'?'Хардкор':'Классика')+
      (s.rare[s.mode]?' с трофеями':'')+' · Рекорд '+selectedBest(h);
  }
  for(const button of $$('[data-mode]'))pressed(button,button.dataset.mode===s.mode);
  const rare=$('#rare');
  rare.hidden=s.mode==='training';
  pressed(rare,!!s.rare[s.mode]);
  rare.textContent=s.rare[s.mode]?'Трофеи ✓':'Трофеи выкл.';
  rare.title='Редкие предметы за 3, 5, 10 и 25 очков';
  $('#modeHint').textContent=s.mode==='training'?'Лови в своём темпе':s.mode==='classic'?'3 жизни':'Скорость ×2 · 3 жизни';
  scene.attach(world,hero);
  scene.resize(false);
}
function home(autofocus=true) {
  const previous=state;
  duel=null;runId=undefined;state='menu';game=null;lastScreen=null;
  resetContacts();sound.pause();closePanel(false);
  boot.hidden=gameEl.hidden=true;
  menu.hidden=false;
  placeWarning();
  if(previous!=='menu')menu.classList.add('appear');
  store.refresh();syncMenu();
  if(autofocus)focus($('#play'));
}
function closePanel(restore=true) {
  releaseClub();
  escapeAction=null;
  if(dialog.open)dialog.close();
  if(restore)placeWarning();
  if(restore)focus(returnFocus);
  returnFocus=null;
}
function panel(kind,title,build,onBack,preferred='') {
  if(!dialog.open)returnFocus=document.activeElement;
  escapeAction=onBack;
  releaseClub();
  content.dataset.kind=kind;
  const heading=node('h2','',title);
  heading.id='panelTitle';
  content.replaceChildren(heading);
  build();
  if(!dialog.open)dialog.showModal();
  placeWarning();
  const first=(preferred&&content.querySelector('[data-action="'+preferred+'"]'))||
    content.querySelector('button:not(:disabled),input');
  if(first)focus(first);
  dialog.scrollTop=0;
}
function text(t){const p=node('p','',t);content.append(p);return p;}
function button(id,title,fn,img,cls='slab') {
  const el=node('button',cls);
  el.dataset.action=id;
  if(img)el.append(icon(img));
  el.append(document.createTextNode(title));
  el.onclick=()=>{if(el.isConnected&&dialog.open)fn();};
  content.append(el);
  return el;
}
dialog.addEventListener('cancel',e=>{e.preventDefault();escapeAction?.();});

function pausePanel(preferred='resume') {
  panel('pause','Пауза',()=>{
    const summary=node('div','pause-summary');
    const points=node('span','','Счёт ');
    points.append(node('b','',String(game.score)));
    summary.append(points,node('span','',game.mode==='duel'?game.resolved+' / 50':game.mode==='training'?'Обучение':'Осталось попыток: '+(3-game.misses)));
    content.append(summary);
    button('resume','Продолжить',resume,'play','primary');
    button('world','Сменить мир',worldPanel,'swap');
    button('settings','Настройки',settings,'settings');
    button('help','Как играть',()=>help(false),'help');
    if(!duel)button('finish','Завершить с результатом',()=>{game.finish();result();},'finish');
    button('discard','В меню',()=>confirmExit(),'home','quiet');
  },null,preferred);
}
function confirmExit(passing=false) {
  const back=passing===true?()=>clubPanel('duelPass'):()=>pausePanel('discard');
  panel('confirm','Выйти из партии?',()=>{
    text(duel?'Вызов завершится без победителя.':'Очки этой партии не попадут в рекорды.');
    button('stay','Остаться',back,null,'primary');
    button('exit','Выйти в меню',()=>{
      if(!passing)emitEvent('discard');
      home();
    },'home','slab danger');
  },back);
}
function backToOwner(id) {
  if(state==='paused')pausePanel(id);else closePanel();
}
function settings(preferred='') {
  const back=()=>backToOwner('settings');
  panel('settings','Настройки',()=>{
    for(const [key,name,img] of [['music','Музыка','music'],['sfx','Звуковые эффекты','sound'],
      ['effects','Визуальные эффекты','effects'],['reduced','Меньше движения','reduce_motion']]){
      const label=node('label','option'),input=node('input');
      input.type='checkbox';input.checked=s[key];input.dataset.option=key;
      input.onchange=()=>{
        s[key]=input.checked;
        if(key==='reduced')s.manualMotion=true;
        store.save();applyMotion();
        if(key==='sfx'||key==='music'){
          sound.pause();
          if(input.checked){sound.unlock();if(key==='sfx')sound.fx('click');}
        }
      };
      label.append(icon(img),document.createTextNode(name),input);
      content.append(label);
    }
    button('help','Как играть',()=>help(true),'help');
    button('done','Готово',back,'check','primary');
  },back,typeof preferred==='string'?preferred:'');
}
function help(fromSettings) {
  const back=()=>fromSettings?settings('help'):backToOwner('help');
  panel('help','Как играть',()=>{
    text('Следи за предметом. Нажми стрелку с его стороны, чтобы поймать его. Здесь у тебя '+C.worlds[s.world].receiver+'. Удерживать кнопку не нужно.');
    const guide=node('div','controls-guide');
    for(const lane of LANES){
      const cell=node('span');
      cell.append(icon('arrow_'+lane.toLowerCase()),controls[lane].querySelector('kbd').textContent);
      guide.append(cell);
    }
    content.append(guide);
    text('Обучение без поражения. В классике и хардкоре три жизни. Хардкор начинается вдвое быстрее.');
    text(duel?'У каждого 50 предметов. Темп одинаков для обоих, даже при промахах.':
      'Обычный предмет даёт +1. Трофеи +3, +5 и +10 снижают темп на 1, 2 и 4 ступени. +25 возвращает на первую.');
    const items=node('div','guide-items');
    for(const n of C.pointsByTier){
      const info=C.worlds[s.world].items[n], tile=node('span'), img=picture(info.file);
      img.alt=info.name;
      tile.append(img,node('b','','+'+n));
      items.append(tile);
    }
    content.append(items);
    button('got','Понятно',()=>{s.seen=true;store.save();showTip=false;back();},'check','primary');
    button('back','Назад',back,'back','quiet');
  },back);
}
function worldPanel(){
  const back=()=>backToOwner('world');
  panel('world','Выбери мир',()=>{
    const gallery=node('div','gallery');
    content.append(gallery);
    for(const [id,title] of Object.entries(WORLDS)){
      const el=button('pick'+id,'',()=>id===s.world?back():changeWorld(id),null,'world-card');
      const cover=picture(id+'/cover.webp','cover'),card=picture(data.motion.worlds[id][hero].card.file,'face');
      const strip=node('span','strip');
      if(['G','M'].includes(id))card.classList.add('framed');
      for(const value of C.pointsByTier){
        const info=C.worlds[id].items[value],img=picture(info.file);
        img.alt=info.name+' +'+value;img.title=img.alt;strip.append(img);
      }
      const art=node('span','world-art');art.append(cover,card);
      el.append(art,node('strong','',title),strip);
      pressed(el,id===s.world);gallery.append(el);
    }
    const nav=node('div','gallery-nav');
    for(const delta of [-1,1]){
      const move=node('button','slab',delta<0?'←':'→');
      move.setAttribute('aria-label',delta<0?'Предыдущий мир':'Следующий мир');
      move.onclick=()=>gallery.scrollBy({left:delta*gallery.clientWidth,behavior:effects()?'smooth':'instant'});
      nav.append(move);
    }
    content.append(nav);
    gallery.onfocusin=e=>e.target.scrollIntoView({block:'nearest',inline:'center'});
    requestAnimationFrame(()=>{if(gallery.isConnected)gallery.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest',inline:'center'});});
    if(state==='paused')text('Счёт и позиция сохранятся.');
    button('back','Назад',back,'back','quiet');
  },back,'pick'+s.world);
}

// A pending load has its own abort signal. No scene or selection changes before all layers decode.
async function changeWorld(id,first=false,after=null) {
  loading?.abort();
  const job=loading=new AbortController();
  const timeout=setTimeout(()=>job.abort(),15000);
  const title='Загружаем «'+WORLDS[id]+'»…';
  const restore=after?()=>clubPanel('duelPass'):worldPanel;
  const cancel=()=>{
    loading=null;job.abort();restore();
  };
  if(first){
    closePanel(false);boot.hidden=false;$('#boot p').textContent=title;
  } else panel('loading','Загрузка мира',()=>{
    content.append(icon('loading'));content.lastChild.className='busy';text(title);
    button('cancel','Отмена',cancel,'back');
  },cancel);
  let candidate,model;
  try {
    model=data||await catalog(job.signal);
    candidate=await loadWorld(model,id,job.signal);
    if(job.signal.aborted)throw Error('Timeout');
  } catch {
    if(loading!==job)return;
    job.abort();loading=null;boot.hidden=true;
    const back=first?null:restore;
    panel('error',first?'Не удалось загрузить игру':'Мир не загрузился',()=>{
      content.append(icon('alert'));content.lastChild.className='error-sign';
      text('Не удалось открыть «'+WORLDS[id]+'». '+(first?'Проверь подключение.':'Прежний мир сохранён.'));
      button('retry','Повторить',()=>changeWorld(id,first,after),'repeat','primary');
      if(first)button('other','Открыть другой мир',()=>changeWorld(Object.keys(WORLDS)[(Object.keys(WORLDS).indexOf(id)+1)%Object.keys(WORLDS).length],true),'swap');
      else if(after)button('return','Назад',restore,'back');
      else{
        button('back','Назад',worldPanel,'back');
        button('return',state==='paused'?'К паузе':'В меню',()=>backToOwner('world'),null,'quiet');
      }
    },back);
    return;
  } finally {clearTimeout(timeout);}
  if(loading!==job)return;
  loading=null;
  data=model;world=candidate;
  if(!uiCache.size){
    for(const el of $$('#extras button')){
      const key=el.dataset.view==='duelSetup'?'duel':el.dataset.view;
      const image=world.images.get(data.art.shared.icons[key]);
      if(image){const mark=image.cloneNode();mark.alt='';el.prepend(mark);}
    }
    const files=['home','finish','heart_full','heart_empty','sound','mute','effects','settings',
      'music','reduce_motion','switch_on','switch_off','check','alert','loading','repeat','back','close'];
    for(const key of files)uiCache.set(key,picture(data.ui.files[key]));
  }
  sound.bind(data.audio.events,id);
  const changed=id!==s.world;
  s.world=id;
  if(changed)store.save();
  scene.attach(world,hero);
  if(after){after();return;}
  if(state==='paused'){
    resize();scene.draw(game);
    pausePanel();
  } else {
    home(false);
    if(!first)focus($('#worldMenu'));
  }
}

function updateMute() {
  const control=$('#mute');
  const disabled=!s.music&&!s.sfx;
  const quiet=sound.muted||disabled;
  pressed(control,quiet);
  if(control.dataset.quiet!==String(quiet)){
    control.dataset.quiet=String(quiet);
    control.replaceChildren(icon(quiet?'mute':'sound'));
  }
  control.setAttribute('aria-label',disabled?'Настройки звука':quiet?'Восстановить звук':'Приглушить звук');
}
// Keep a readable count until all three icons are available. Never expose a
// broken image. A failed request affects presentation only, not lives or score.
function showAttempts(remaining) {
  if(life.dataset.remaining===String(remaining))return;
  life.dataset.remaining=String(remaining);
  life.setAttribute('aria-label','Осталось попыток: '+remaining);
  const number=node('span','attempts','Попытки '+remaining+'/3');
  const hearts=[0,1,2].map(n=>icon(n<remaining?'heart_full':'heart_empty'));
  const ready=()=>{
    if(number.parentElement===life&&hearts.every(img=>img.complete&&img.naturalWidth)){
      for(const img of hearts){img.onload=null;img.hidden=false;}
      number.remove();
    }
  };
  for(const img of hearts){
    img.hidden=true;
    img.onload=ready;
    img.onerror=()=>{if(number.parentElement===life)life.replaceChildren(number);};
  }
  life.replaceChildren(number,...hearts);
  ready();
}
function hud(force=false) {
  const first=game.items[0]?.lane;
  const key=[game.score,game.misses,game.position,first,game.mode,game.level].join('/');
  if(!force&&lastHUD===key)return;
  lastHUD=key;
  $('#score').textContent=game.score;
  $('#score').classList.toggle('long',game.score>9999);
  $('#level').textContent=game.mode!=='training'?'Темп '+game.level:'';
  $('#score').setAttribute('aria-label','Счёт '+game.score);
  if(['classic','hardcore'].includes(game.mode))showAttempts(3-game.misses);
  else {
    delete life.dataset.remaining;
    life.textContent=duel?game.resolved+' / 50':'Обучение';
    life.setAttribute('aria-label',life.textContent);
  }
  for(const lane of LANES) {
    pressed(controls[lane],game.position===lane);
    controls[lane].classList.toggle('hint',game.mode==='training'&&game.score+game.misses===0&&lane===first);
  }
}
function result() {
  if(state==='result')return;
  state='result';resetContacts();sound.pause();counts.hidden=feedback.hidden=hint.hidden=true;
  if(duel){hud(true);duelEnd();return;}
  const classic=game.mode!=='training';
  const improved=classic&&store.record(hero,game.score,game.mode,game.rare);
  const best=store.best(hero,game.mode,game.rare);
  emitEvent('finish',{reason:game.reason,best});
  sound.fx(improved?'record':'finish');
  hud(true);scene.clearFX();scene.draw(game);
  panel('result','Результат',()=>{
    const bio=node('div','final-bio'),end=world.motion[hero].end;
    const portrait=picture(end.file,'final-portrait');
    portrait.style.setProperty('--portrait-ms',(effects()?end.duration_ms:0)+'ms');
    bio.append(portrait,node('strong','',HEROES[hero]+' · '+modeName[game.mode]));
    const details=node('div','final-details');
    const score=node('strong','big-score',String(game.score));
    score.setAttribute('aria-label','Счёт: '+game.score);
    const totals=node('p','totals');
    totals.append(node('span','','Поймано '+game.caught),node('span','','Промахов '+game.misses));
    details.append(score,node('p','',game.reason==='Три промаха'?'Три промаха':'Партия завершена вручную'),totals);
    if(classic){
      const info=node('p','record-info',(improved?'Новый рекорд! ':'Рекорд героя: ')+best);
      info.prepend(icon('trophy'));details.append(info);
    }
    const overview=node('div','finish-overview');
    overview.append(bio,details);content.append(overview);
    if(classic)insertClub('summary');
    const actions=node('div','finish-actions');
    actions.append(button('again','Ещё раз',start,'repeat','primary'),
      button('home','В меню',()=>home(),'home','slab'));
    content.append(actions);
  },()=>home(),'again');
}
function showReady(fresh) {
  state='ready';resetContacts();closePanel(false);placeWarning();
  counts.hidden=false;counts.textContent='2';
  sound.prepare(fresh);sound.fx('start');
  lastScreen=null;if(fresh)scene.clearFX();feedback.hidden=hint.hidden=true;
  updateMute();hud(true);resize();
  scene.draw(game);
  focus($('#scene'));
  clock.begin(performance.now());
  queueFrame();
}
function start() {
  if(!['menu','result'].includes(state))return;
  hero=s.hero;
  const rare=!!s.rare[s.mode];
  begin(new Game(s.mode,(Math.random()*0xffffffff)>>>0,{rare,...(rare?store.pack(hero,s.mode):{})}));
}
function begin(session){
  game=session;runId=unique();emitEvent('start');
  showTip=!duel&&!s.seen;
  menu.hidden=true;gameEl.hidden=false;
  scene.attach(world,hero);
  showReady(true);
}
function resume() {
  if(state==='paused')showReady(false);
}
function pause(manual=false) {
  if(!active())return;
  state='paused';resetContacts();sound.pause();
  // A new pause owns a new Resume action, even after rapid orientation changes.
  transitionTap=null;bypassUntil=0;
  if(manual)sound.fx('pause');
  counts.hidden=feedback.hidden=hint.hidden=true;
  scene.draw(game);
  pausePanel();
}
function outcomes(now) {
  if(!game.events.length)return;
  for(const event of game.drain()) {
    const hit=event.result==='hit';
    const age=game.time-event.t;
    const {points,score,caught,misses,step,lane}=event;
    emitEvent(event.result,{itemId:event.id,lane,points,score,caught,misses,step});
    scene.react(event.result,lane,event.t,effects(),points);
    if(hit&&effects())$('#score').classList.add('bump');
    sound.fx(event.result,points);
    const tempo=points===25||event.prior===step?'Темп '+step:'Темп '+event.prior+' → '+step;
    feedback.textContent=hit?'+'+points+(!duel&&points>1?' · '+tempo:''):'Мимо';
    feedback.dataset.points=hit?points:0;
    feedback.dataset.hit=String(hit);
    feedbackEnd=game.time+650-age;feedback.hidden=false;
    dismissHint();
  }
  if(game.state==='result')result();
}
function dismissHint(){
  hint.hidden=true;showTip=false;
  if(!s.seen){s.seen=true;store.save();}
}
function advance(now,lane) {
  const sample=clock.read(now,game.time);
  if(!sample){pause();return;}
  if(sample.count) {
    if(counts.textContent!==String(sample.count))counts.textContent=sample.count;
    if(lane)game.position=lane;
  } else {
    if(state==='ready'){
      state='running';counts.hidden=true;
      sound.start();
      if(showTip) {
        $('#hint span').textContent='Выбери стрелку со стороны предмета';
        hint.hidden=false;
      }
    }
    // Keep an exact timestamp open until the clock advances so its last input wins.
    game.advance(sample.time,lane||null,false);
    outcomes(now);
    if(state==='result')return;
    if(game.time>=feedbackEnd)feedback.hidden=true;
  }
  hud();
}
function position(lane) {
  if(!active())return;
  const before=game.position,now=performance.now();
  advance(now,lane);
  if(!active())return;
  if(before!==game.position){
    sound.fx('select');
    scene.react('select',lane,game.time,effects());
  }
  scene.draw(game);
}
function queueFrame() {
  if(!actionFrame)actionFrame=requestAnimationFrame(frame);
}
function frame() {
  actionFrame=0;
  if(!active())return;
  const now=performance.now();
  advance(now);
  if(!active())return;
  scene.draw(game);queueFrame();
}

function resize() {
  if(!world)return;
  const size={w:innerWidth,h:innerHeight,wide:innerWidth>innerHeight};
  if(game&&lastScreen&&(lastScreen.w!==size.w||lastScreen.wide!==size.wide||
      Math.abs(size.h-lastScreen.h)/lastScreen.h>(matchMedia('(pointer: fine)').matches?.08:.25)))pause();
  lastScreen=game?size:null;
  scene.resize(!!game);
  if(game)scene.draw(game);
}
function interrupt() {
  sound.sleep();pause();
}
function wake() {if(!document.hidden)sound.background=false;}
window.addEventListener('blur',interrupt);
window.addEventListener('pagehide',interrupt);
window.addEventListener('focus',wake);
window.addEventListener('pageshow',wake);
document.addEventListener('visibilitychange',()=>document.hidden?interrupt():wake());
window.addEventListener('orientationchange',()=>pause());
const layout=new ResizeObserver(resize);
layout.observe($('#app'));
layout.observe($('#field'));
window.addEventListener('storage',e=>{
  if(state==='menu'&&!dialog.open&&store.isRecordKey(e.key)){store.refresh();syncMenu();}
});

$('#score').addEventListener('animationend',()=>$('#score').classList.remove('bump'));
$('#scene').tabIndex=-1;
$('#hint').onclick=dismissHint;
$('#pause').onclick=()=>pause(true);
$('#mute').onclick=()=>{
  if(!s.music&&!s.sfx){pause();settings();return;}
  sound.toggle();updateMute();
};
$('#worldMenu').onclick=worldPanel;
$('#settingsMenu').onclick=()=>settings();
$('#helpMenu').onclick=()=>help(false);
$('#play').onclick=start;
$('#rare').onclick=()=>{
  if(state!=='menu'||s.mode==='training')return;
  s.rare[s.mode]=!s.rare[s.mode];store.save();syncMenu();
};
for(const el of $$('[data-view]'))el.onclick=()=>{
  if(state==='menu'){club=createClub(store.club()??club,C);clubPanel(el.dataset.view);}
};
for(const el of $$('[data-hero]'))el.onclick=()=>{
  if(state!=='menu'||el.dataset.hero===s.hero)return;
  s.hero=el.dataset.hero;store.save();syncMenu();
};
for(const el of $$('[data-mode]'))el.onclick=()=>{
  if(state!=='menu')return;
  s.mode=el.dataset.mode;store.save();syncMenu();
};
document.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button||button.hasAttribute('data-lane'))return;
  if(e.detail>0&&((e.detail>1&&performance.now()<bypassUntil)||doubleTap(e))){
    e.stopImmediatePropagation();e.preventDefault();return;
  }
  transitionTap=e.detail>0&&(button.id==='play'||['resume','again','finish','discard','duelNext','duelStart','duelRematch'].includes(button.dataset.action))?
    {x:e.clientX,y:e.clientY,t:performance.now()}:null;
  bypassUntil=performance.now()+350;
  sound.unlock();
  if(!['mute','play','pause'].includes(button.id)&&!['resume','again','finish'].includes(button.dataset.action))sound.fx('click');
},true);
applyMotion();
changeWorld(s.world,true);
