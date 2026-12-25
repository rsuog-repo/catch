import C from './config.js';
import {tempo,shufflePair,values,duration,validCards} from './tiers.js';
export const LANES = ['LT','RT','LB','RB'];
export const GEOMETRY=C.geometry;
// Keep the existing classic record namespace. The training primer has no leaderboard.
export const BALANCE='v1-engine-b1';
export const GAP=C.clockGapMs, READY=C.readyMs;
export function profile(mode,score,step,points=1) {
  if(mode==='training') return {level:1,notice:C.training.travelMs,switch:850,same:850,max:C.training.maxConcurrent,travel:C.training.travelMs,interval:C.training.intervalMs};
  const level=step??Math.min(C.levelCap,1+Math.floor(score/C.levelStepCatches));
  return {level,notice:C.minVisibleMs,switch:C.minDifferentLaneMs,same:C.minSameLaneMs,max:C.maxConcurrent,
    travel:duration(mode,level,points),interval:C.intervalMs[level-1]};
}
export function valid(plan,c,p) {
  if(c.hit-c.spawn<p.notice||plan.some(x=>x.hit>=c.hit||c.hit-x.hit<(x.lane===c.lane?p.same:p.switch))) return false;
  const a=[...plan,c];
  return a.every(x=>a.filter(y=>y.spawn<=x.spawn&&x.spawn<y.hit).length<=p.max);
}
export function progress(item,t) {
  return Math.max(0,Math.min(1,(t-item.spawn)/(item.hit-item.spawn)));
}
export function point(lane,u) {
  const [a,b,c]=GEOMETRY.paths[lane], exit=1-GEOMETRY.drop;
  const [x,y,v]=u<=exit?[a,b,u/exit]:[b,c,(u-exit)/(1-exit)];
  return [x[0]+(y[0]-x[0])*v,x[1]+(y[1]-x[1])*v];
}
export class Game {
  constructor(mode='training',seed=12345,options={}) {
    if(!C.modes.includes(mode))throw Error('Неизвестный режим');
    this.rare=mode==='duel'||(mode!=='training'&&(options.rare??mode==='hardcore'));
    this.deck=options.deck||[];
    this.commit=options.commit;
    this.readDeck=options.readDeck;
    this.plan=mode==='duel'?checkPlan(options.plan):null;
    this.progress=this.caught=this.streak=this.maxStreak=0;
    this.step=1;
    this.pending=null;
    this.mode=mode;
    this.rng=seed>>>0||1;
    this.time=0;
    this.score=this.misses=0;
    this.position='LB';
    this.state='running';
    this.items=[];
    this.next=C.firstSpawnMs;
    this.id=this.resolved=0;
    this.last=null;
    this.reason='';
    this.events=[];
    this.importedIds=new Set();
  }
  random() {
    let x=this.rng;
    x^=x<<13; x^=x>>>17; x^=x<<5;
    this.rng=x>>>0;
    return this.rng/4294967296;
  }
  get level() {return this.rare?this.step:profile(this.mode,this.score).level;}
  schedule(t) {
    if(this.plan){
      const e=this.plan[this.id++];
      this.last={id:e.id,lane:e.lane,points:e.points,spawn:e.spawnMs,hit:e.hitMs,levelAtSpawn:e.levelAtSpawn};
      this.items.push(this.last);
      this.step=e.levelAtSpawn;
      this.next=this.plan[this.id]?.spawnMs??Infinity;
      return;
    }
    if(this.rare&&this.readDeck&&!this.pending)this.deck=this.readDeck();
    if(this.rare&&!this.deck.length)this.deck.push(...shufflePair());
    const points=this.rare?this.deck[0]:1;
    const p=profile(this.mode,this.score,this.level,points);
    // Each of the four directions appears once in the first practice cycle.
    const lane=this.pending??(this.mode==='training' && this.id<4?
      C.training.primer[this.id]:LANES[Math.floor(this.random()*4)]);
    if(this.rare||this.mode==='hardcore')this.pending=lane;
    let hit=t+p.travel;
    const plan=this.items.slice();
    const prev=this.last;
    if(prev&&!plan.includes(prev)&&prev.hit>t-p.same) plan.push(prev);
    if(prev) hit=Math.max(hit,prev.hit+(lane===prev.lane?p.same:p.switch));
    const spawn=hit-p.travel;
    const c={id:this.id+1,lane,spawn,hit};
    const busy=plan.find(x=>x.lane===lane&&x.hit>spawn);
    if(busy) {this.next=Math.max(t+100,busy.hit);return;}
    if(spawn>t||!valid(plan,c,p)) {this.next=Math.max(t+100,spawn);return;}
    this.pending=null;
    c.points=points;
    c.levelAtSpawn=p.level;
    if(this.rare){this.deck.shift();this.commit?.(this.deck);}
    this.id++;
    this.items.push(c);
    this.last=c;
    this.next=t+p.interval;
  }
  resolve(item) {
    if(this.state!=='running'||!this.items.includes(item))return;
    this.items.splice(this.items.indexOf(item),1);
    // Live IDs are strictly increasing in resolution order. Imported test events may be strings.
    if(typeof item.id==='number') {
      if(item.id<=this.resolved)return;
      this.resolved=item.id;
    } else {
      if(this.importedIds.has(item.id))return;
      this.importedIds.add(item.id);
    }
    const hit=item.lane===this.position;
    const points=item.points??1, prior=this.level;
    if(hit){
      this.score+=points;
      this.caught++;
      this.maxStreak=Math.max(this.maxStreak,++this.streak);
    }else{this.streak=0;this.misses++;}
    if(this.mode!=='training'&&(hit||this.plan)){
      const change=tempo(this.progress,prior,points);
      this.step=change.level;this.progress=change.progress;
    }
    this.events.push({id:item.id,t:item.hit,lane:item.lane,result:hit?'hit':'miss',score:this.score,
      misses:this.misses,caught:this.caught,points,step:this.level,prior,streak:this.streak,maxStreak:this.maxStreak});
    if(this.plan&&this.resolved===this.plan.length)this.finish('Вызов завершён');
    if(!this.plan&&this.mode!=='training'&&this.misses>=C.soloLives)this.finish('Три промаха');
  }
  // With inclusive=false a time tie remains pending until every same-time command has arrived.
  advance(t,position=null,inclusive=true) {
    if(this.state!=='running')return;
    t=Math.max(this.time,t);
    while(this.state==='running') {
      const due=this.items[0]?.hit??Infinity, next=Math.min(due,this.next);
      if(next>t||((!inclusive||position)&&next===t))break;
      this.time=next;
      if(due<=this.next)this.resolve(this.items[0]);else this.schedule(next);
    }
    if(this.state!=='running')return;
    this.time=t;
    if(position&&LANES.includes(position))this.position=position;
    if(inclusive&&position)this.advance(t);
  }
  finish(reason='Завершено игроком') {
    if(this.state==='result')return;
    this.state='result';this.reason=reason;
  }
  drain() {return this.events.splice(0);}
  snapshot() {
    const {mode,rng,time,score,misses,position,state,next,id,resolved,level,reason}=this;
    return {mode,rng,time,score,misses,position,state,next,id,resolved,level,reason,balance:this.rare||mode==='hardcore'?C.version:BALANCE,
      rare:this.rare,progress:this.progress,streak:this.streak,maxStreak:this.maxStreak,caught:this.caught,pending:this.pending,
      items:this.items.map(x=>({...x})),last:this.last&&{...this.last}};
  }
}

// Anchor to wall time on each explicit start/resume. A missed window of time never replays.
export class SessionClock {
  begin(now) {
    this.last=now;
    this.limit=now+READY;
    this.base=null;
  }
  read(now,gameTime) {
    now=Math.max(now,this.last);
    if(now-this.last>GAP)return null;
    this.last=now;
    if(now<this.limit)return {count:Math.ceil((this.limit-now)/1000),time:gameTime};
    if(this.base===null)this.base=now-gameTime;
    return {count:0,time:now-this.base};
  }
}

// Расчёт ведётся на тех же часах, что и игра. Ходы детей план не меняют.
export function makePlan(seed=Math.floor(Math.random()*4294967296),deck=shufflePair()){
  const g=new Game('classic',seed,{rare:true,deck:deck.slice()});
  const rows=[];
  while(rows.length<C.duel.lengthPerHero){
    const t=Math.min(g.next,g.items[0]?.hit??Infinity);
    g.advance(t,g.items[0]?.lane);
    g.drain();
    if(g.id>rows.length){
      const {id,lane,points,spawn,hit,levelAtSpawn}=g.last;
      rows.push({id,lane,points,levelAtSpawn,spawnMs:spawn,hitMs:hit});
    }
  }
  return checkPlan(rows);
}
export function checkPlan(rows){
  const bad=()=>{throw Error('Неверный план вызова')};
  if(!Array.isArray(rows)||rows.length!==C.duel.lengthPerHero)bad();
  if(!validCards(rows.map(e=>e?.points),0))bad();
  let level=1,progress=0,earliest=C.firstSpawnMs;
  const queue=[],out=[];
  for(const e of rows){
    const {id,lane,points,levelAtSpawn,spawnMs,hitMs}=e;
    if(id!==out.length+1||!LANES.includes(lane)||!values.includes(points)||
      !Number.isSafeInteger(spawnMs)||spawnMs<earliest||id===1&&spawnMs!==earliest)bad();
    while(queue.length&&queue[0].hit<=spawnMs){
      ({level,progress}=tempo(progress,level,queue.shift().points));
    }
    const p=profile('classic',0,level,points);
    const item={spawn:spawnMs,hit:hitMs,lane,points};
    if(levelAtSpawn!==level||hitMs!==spawnMs+p.travel||queue.some(x=>x.lane===lane)||
      !valid(queue,item,p))bad();
    queue.push(item);earliest=spawnMs+p.interval;
    out.push(Object.freeze({id,lane,points,levelAtSpawn,spawnMs,hitMs}));
  }
  return Object.freeze(out);
}
