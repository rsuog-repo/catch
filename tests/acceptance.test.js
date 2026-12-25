import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game,point} from '../src/core.js';
import {sharedFiles,validate} from '../src/resources.js';
import {createClub,reduceClub,refreshPlayers} from '../src/club.js';
import {fixture} from './club/events.js';
import C from '../src/config.js';
const json=name=>JSON.parse(readFileSync(new URL('../'+name+'.json',import.meta.url)));
const model={art:json('assets/manifest'),motion:json('assets/ANIMATION_METADATA')};

test('A07 все шесть каталогов, 144 привязки и кадры, общие SVG',()=>{
 const files=sharedFiles(model.art);
 assert.equal(files.size,16);
 for(const id of Object.keys(C.worlds)){
  const imgs=validate(model,id);
  const w=model.art.worlds[id];
  for(const k of Object.values(w.items))assert.ok(imgs.has(k));
  for(const fx of w.effects){
   for(const f of [fx.file,...(fx.frames||fx.keyframes?.frames||[])])
     if(typeof f==='string')assert.ok(imgs.has(f));
  }
  for(const actor of Object.values(model.motion.worlds[id]))for(const [lane,pose] of Object.entries(actor.poses)){
   for(const effect of ['hit','select','miss']){
    const fx=pose[effect];assert.deepEqual(fx.anchor.map((v,i)=>v+fx.rect[i]),point(lane,1));
   }
  }
 }
 const bad=structuredClone(model);
 bad.art.worlds.F.effects.find(f=>f.id==='tail5a').frames[1]='M/item.webp';
 assert.throws(()=>validate(bad,'F'));
 bad.art.shared.icons.reset='../icons/reset.svg';
 assert.throws(()=>sharedFiles(bad.art));
});

test('A08 вкладки сохраняют активные раунды и раннюю дату открытия',()=>{
 const a=fixture(C,[]),b=fixture(C,[]);
 const first=a.start('V','hardcore','tab1');
 a.item(3,'F');a.item(3,'F');
 b.start('A','hardcore','tab2');b.item(25,'R');
 const saved=b.s;
 const local=refreshPlayers(a.s,saved,C);
 assert.equal(local.runs[0].runId,first);
 assert.equal(local.players.A.items['R.25'].count,1);
 assert.equal(local.players.V.items['F.3'].count,2);
 const later=createClub(local,C);
 later.players.V.items['F.3'].firstAtMs+=1000;
 later.players.V.items['F.3'].count=1;
 const again=refreshPlayers(local,later,C);
 assert.deepEqual(again.players,local.players);
 assert.strictEqual(reduceClub(again,{eventId:again.events[0]},C),again);
});

test('A02–A04 после полного сброса хардкор остаётся вдвое быстрее на старте',()=>{
 for(const mode of ['classic','hardcore']){
  const g=new Game(mode,47,{rare:true,deck:[25,1,...Array(20).fill(1)]});
  g.progress=70;g.step=8;g.misses=2;g.streak=8;
  g.advance(400);const x=g.items[0];
  g.advance(x.hit,x.lane);
  assert.deepEqual([g.score,g.caught,g.misses,g.streak,g.level,g.progress],[25,1,2,9,1,0]);
  // Уже видимые объекты сохраняют срок. Берём первый выпуск после поимки.
  for(const committed of g.items){
   assert.ok(committed.spawn<x.hit);
   assert.equal(committed.hit-committed.spawn,mode==='classic'?1600:1460);
  }
  while(g.last.spawn<x.hit)g.advance(Math.min(g.next,g.items[0]?.hit??Infinity),g.items[0]?.lane);
  assert.equal(g.last.levelAtSpawn,1);
  assert.equal(g.last.hit-g.last.spawn,mode==='classic'?3200:1600);
 }
});
