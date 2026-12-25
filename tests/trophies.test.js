import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game,checkPlan,makePlan,LANES} from '../src/core.js';
import {duration,tempo,shufflePair,values} from '../src/tiers.js';
import C from '../src/config.js';
import {storage} from '../src/storage.js';
const checks=JSON.parse(readFileSync(new URL('./CHECKS.json',import.meta.url)));
test('A02 A04 таблица скорости и примеры HQ',()=>{
 for(const mode of ['classic','hardcore'])for(let i=0;i<8;i++){
   const b=mode==='classic'?Math.max(1600,3200-230*i):1600-i*20;
   values.forEach((v,k)=>assert.equal(duration(mode,i+1,v),Math.round(b/(1+k*Math.min(.04,(b/1400-1)/4)))));
 }
 for(const {before:b,caughtValueOrZeroForMiss:v,after:a} of checks.solo){
   assert.deepEqual({...tempo(b.progress,b.level,v),pointsDelta:v,missDelta:+!v},a);
 }
 for(const mode of ['classic','hardcore']){
   const g=new Game(mode,3,{rare:true,deck:[1,3,5,10,25,...Array(20).fill(1)]});
   while(g.caught<5)next(g);
   assert.deepEqual([g.score,g.caught,g.step,g.streak,g.progress],[44,5,1,5,0]);
   while(g.caught<15)next(g);
   assert.equal(g.level,2);
   while(g.state==='running')next(g,false);
   assert.equal(g.misses,3);
 }
});
function next(g,hit=true){
 const x=g.items[0];
 g.advance(Math.min(g.next,x?.hit??Infinity),x?(hit?x.lane:LANES.find(l=>l!==x.lane)):null);
 g.drain();
}
test('A03 A05 64 × 400 выпусков, два профиля',()=>{
 for(const mode of ['classic','hardcore'])for(let seed=1;seed<=32;seed++){
   const g=new Game(mode,seed,{rare:true});
   const list=[];
   while(list.length<400){
     const old=g.items.map(x=>({...x})),deck=g.deck.slice();
     next(g);
     for(const x of old)if(x.hit>g.time)assert.deepEqual(x,g.items.find(y=>y.id===x.id));
     if(g.id===list.length){if(deck.length)assert.deepEqual(g.deck,deck);continue;}
     const x=g.last,prev=list.at(-1);
     if(prev)assert.ok(x.hit-prev.hit>=(prev.lane===x.lane?850:550));
     assert.ok(g.items.length<=3&&new Set(g.items.map(y=>y.lane)).size===g.items.length);
     assert.ok(x.hit-x.spawn>=1400);list.push(x);
     if(list.length%80===0){
       const a=list.slice(-80).map(x=>x.points);
       assert.deepEqual(values.map(v=>a.filter(n=>n===v).length),[59,14,4,2,1]);
       assert.equal(a.reduce((a,b)=>a+b),166);
     }
   }
 }
});
test('A09 один план для двух попыток',()=>{
 for(const plan of [checks.duel.plan,...Array.from({length:32},(_,i)=>makePlan(i+1))]){
   const logs=[];
   for(const hit of [true,false]){
     const g=new Game('duel',42,{plan}),rows=[];
     while(g.state==='running'){next(g,hit);if(g.id>rows.length)rows.push(g.last);}
     assert.equal(g.resolved,50);assert.equal(g.misses,hit?0:50);
     assert.equal(g.score,hit?plan.reduce((s,x)=>s+x.points,0):0);
     if(plan===checks.duel.plan)assert.equal(g.score,hit?115:0);
     logs.push(JSON.stringify(rows));
   }
   assert.equal(...logs);
 }
 const bad=structuredClone(checks.duel.plan);bad[5].hitMs++;
 assert.throws(()=>checkPlan(bad));
});
test('A08 остаток пары, версии, вкладки',()=>{
 globalThis.matchMedia=()=>({matches:false});
 const db=new Map();
 globalThis.localStorage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
 const open=()=>storage(assert.fail,'/game/');
 const a=open(),b=open();
 a.record('V',40);b.record('V',12,'hardcore',true);a.refresh();
 assert.equal(a.best('V','hardcore',true),12);assert.equal(a.best('V','hardcore'),0);
 assert.equal(a.best('A'),0);assert.equal(a.best('V'),40);
 a.data.mode='hardcore';a.data.world='P';a.save();a.saveClub({n:4});
 const g=new Game('hardcore',7,a.pack('V','hardcore'));
 g.advance(400);assert.equal(g.deck.length,79);
 const c=open();assert.equal(c.data.world,'P');assert.equal(c.data.mode,'hardcore');
 assert.deepEqual(c.pack('V','hardcore').deck,g.deck);assert.deepEqual(c.club(),{n:4});
 assert.equal(c.pack('A','hardcore').deck.length,0);
});
import {journal} from './classic-log.js';
test('A01 контрольный журнал принятого RC2, 32 начальных состояния',()=>{
 assert.equal(journal(Game),readFileSync(new URL('./RC2.sha256',import.meta.url),'utf8').trim());
});
test('A04 пропуск +25 и повторное событие',()=>{
 const g=new Game('hardcore',1,{deck:[25,10,1,1]});
 g.progress=70;g.step=8;g.misses=1;
 g.advance(400);const x=g.last;
 g.advance(x.hit,LANES.find(v=>v!==x.lane));
 assert.deepEqual([g.misses,g.level,g.progress,g.caught],[2,8,70,0]);
 const y=g.items[0];g.advance(y.hit,y.lane);g.resolve(y);
 assert.deepEqual([g.misses,g.level,g.score,g.caught,g.streak],[2,4,10,1,1]);
});
test('A08 две вкладки расходуют общий блок по порядку',()=>{
 globalThis.matchMedia=()=>({matches:false});const db=new Map();globalThis.localStorage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
 const a=storage(assert.fail,'/two/'),b=storage(assert.fail,'/two/');
 const x=new Game('hardcore',1,a.pack('V','hardcore')),y=new Game('hardcore',2,b.pack('V','hardcore'));
 x.advance(400);const expected=x.deck[0];y.advance(400);
 assert.equal(y.last.points,expected);assert.equal(y.deck.length,78);
 assert.equal(a.pack('V','hardcore').deck.length,78);
});
test('A09 отказ от повреждённого плана с избыточными +25',()=>{
 const x=structuredClone(checks.duel.plan);x[0].points=25;x[0].hitMs=3159;
 assert.throws(()=>checkPlan(x));
});
test('A05 одна и та же партия с трофеями на 30, 60 и 120 Гц',()=>{
 const deck=shufflePair(()=>.26);
 function play(hz){
   const g=new Game('hardcore',9314,{rare:true,deck:deck.slice()});
   const log=[];
   for(let frame=1;g.caught<80;frame++){
     const t=1000*frame/hz;
     if(g.items[0]?.hit<=t)g.advance(g.items[0].hit,g.items[0].lane);
     g.advance(t);
     log.push(...g.drain());
     assert.equal(g.misses,0);
   }
   assert.equal(g.score,166);return log;
 }
 const events=play(30);assert.deepEqual(events,play(60));assert.deepEqual(events,play(120));
});
test('A04 совпадение поступления, ввода, поимки и выпуска',()=>{
 const g=new Game('classic',1,{rare:true,deck:[1,1,1]});
 const a={id:1,spawn:0,hit:1400,lane:'RT',points:25};
 const b={id:2,spawn:1000,hit:2600,lane:'RB',points:3};
 Object.assign(g,{progress:70,step:8,id:2,items:[a,b],last:b,next:1400});
 const immutable={...b};
 g.advance(1400,'LT',false);g.advance(1400,'RT');
 assert.equal(g.score,25);assert.equal(g.progress,0);assert.equal(g.level,1);
 assert.deepEqual(g.items[0],immutable);assert.equal(g.last.hit,4600);
 assert.equal(g.events.length,1);
});
test('A08 отказ записи при сохранении трофеев',()=>{
 let warned=0;
 globalThis.matchMedia=()=>({matches:false});
 globalThis.localStorage={getItem:()=>null,setItem(){throw Error('quota')}};
 const s=storage(()=>warned++,'/quota/');
 const g=new Game('hardcore',12,s.pack('A','hardcore'));g.advance(400);
 s.saveClub({album:{A:1}});s.record('A',10,'hardcore',true);
 assert.equal(s.best('A','hardcore',true),10);
 assert.deepEqual(s.club(),{album:{A:1}});
 assert.deepEqual(s.pack('A','hardcore').deck,g.deck);assert.equal(warned,1);
});
