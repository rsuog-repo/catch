import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Game,SessionClock,LANES,point,profile} from '../src/core.js';
import {validate} from '../src/resources.js';
import {musicSources} from '../src/audio.js';
import {curve} from '../src/render.js';

test('T07 SessionClock freezes the countdown, rejects gaps >300 ms and resumes without catch-up',()=>{
  const c=new SessionClock();
  c.begin(30000);
  assert.deepEqual(c.read(30300,73),{count:2,time:73});
  assert.equal(c.read(30601,73),null);
  c.begin(50000);
  for(let i=0;i<2000;i+=250)assert.equal(c.read(50000+i,73).count,i<1000?2:1);
  assert.equal(c.read(52000,73).time,73);
  assert.equal(c.read(52300,73).time,373);
  assert.equal(c.read(52601,373),null);
  c.begin(92000);
  for(let i=0;i<2000;i+=250)c.read(92000+i,373);
  assert.deepEqual(c.read(94000,373),{count:0,time:373});
});
test('T04/T05 independent interval audit, adaptive levels and drops',t=>{
  const stats={seeds:'1..32',catches:0,notice:Infinity,different:Infinity,same:Infinity,
    diagonal:0,shortestDiagonal:Infinity,peak:0,longestQueue:0};
  const replay=(seed,step)=>{
    const g=new Game('classic',seed),journal=[],plan=new Map(),lastByLane={};
    let prior=null,t=0;
    while(g.score<500){
      t=Math.min(t+step(),g.items[0]?.hit??Infinity);
      const target=g.items[0];
      g.advance(t,t===target?.hit?target.lane:null);
      journal.push(...g.drain());
      assert.equal(g.misses,0);
      assert.equal(g.level,Math.min(8,Math.floor(g.score/10)+1));
      assert.ok(g.items.length<=3 && new Set(g.items.map(o=>o.lane)).size===g.items.length);
      stats.peak=Math.max(stats.peak,g.items.length);
      for(const o of g.items){
        if(plan.has(o.id)){
          assert.deepEqual(o,plan.get(o.id));
          continue;
        }
        plan.set(o.id,{...o});
        const travel=o.hit-o.spawn;
        stats.notice=Math.min(stats.notice,travel);
        assert.ok(travel>=1400);
        if(lastByLane[o.lane]){
          const d=o.hit-lastByLane[o.lane];
          stats.same=Math.min(stats.same,d);
          assert.ok(d>=850);
        }
        if(prior&&prior.lane!==o.lane){
          const d=o.hit-prior.hit;
          stats.different=Math.min(stats.different,d);
          assert.ok(d>=550);
          if(prior.lane[0]!==o.lane[0]&&prior.lane[1]!==o.lane[1]){
            stats.diagonal++;stats.shortestDiagonal=Math.min(stats.shortestDiagonal,d);
          }
        }
        lastByLane[o.lane]=o.hit;
        prior=o;
      }
      stats.longestQueue=Math.max(stats.longestQueue,g.events.length);
      assert.ok(t<2000000);
    }
    return journal;
  };
  for(let seed=1;seed<=32;seed++)stats.catches+=replay(seed,()=>255).length;
  assert.ok(stats.peak===3&&stats.diagonal>0);
  t.diagnostic(JSON.stringify(stats));
  let i=0;
  assert.deepEqual(replay(7,()=>[210,16,42,283,31,9][i++%6]),replay(7,()=>1000/30));
});
test('T05 busy lane defers spawn without moving a single committed arrival',()=>{
  const g=new Game('classic',7);
  g.random=()=>.27;
  g.advance(400);const item={...g.items[0]};
  assert.equal(item.lane,'RT');
  g.advance(2250);
  assert.deepEqual(g.items,[item]);assert.equal(g.next,item.hit);
  g.advance(item.hit,'RT');
  assert.equal(g.score,1);assert.equal(g.items[0].spawn,item.hit);
  assert.ok(g.items[0].hit>item.hit);
  assert.equal(profile('classic',1e7).level,8);
});
test('T06 primer covers four lanes once, four practice misses then one catch',()=>{
  const g=new Game('training',3),seen=[];
  for(let i=0;i<5;i++){
    g.advance(g.next);
    assert.equal(g.items.length,1);
    const {hit,lane}=g.items[0];
    if(i<4)seen.push(lane);
    g.advance(hit,i<4?LANES.find(x=>x!==lane):lane);
  }
  assert.deepEqual(new Set(seen),new Set(LANES));
  assert.equal(g.score,1);assert.equal(g.misses,4);assert.equal(g.state,'running');
});
test('T14/T17 all track endpoints, derivatives, animation anchors and fault rejection',()=>{
  const load=f=>JSON.parse(readFileSync(new URL('../assets/'+f+'.json',import.meta.url)));
  const model={art:load('manifest'),motion:load('ANIMATION_METADATA')};
  for(const id of ['G','M']){
    assert.ok(validate(model,id).size>16);
    const bad=structuredClone(model);
    bad.art.worlds[id].layers.pose_A_LT.rect[0]+=1;
    assert.throws(()=>validate(bad,id));
    delete bad.art.worlds[id].layers.receiver_RT_front;
    assert.throws(()=>validate(bad,id));
    for(const lane of LANES){
      let prev=-1;
      for(let f=0;f<=100;f++){
        const [x,y]=point(lane,f/100);
        assert.ok(x>=22&&x<=368&&y>=prev);prev=y;
      }
      for(const hero of ['V','A']) for(const type of ['select','hit','miss']){
        const a=model.motion.worlds[id][hero].poses[lane][type];
        assert.ok(a.duration_ms>0);
        for(const [u,v] of a.opacity)assert.ok(Math.abs(curve(a.opacity,u)-v)<1e-8);
      }
    }
  }
  const track=load('AUDIO_MANIFEST').events['G.music'];
  assert.deepEqual(musicSources(track,true),[track.file,track.fallback.file]);
  assert.deepEqual(musicSources(track,false),[track.fallback.file]);
});
