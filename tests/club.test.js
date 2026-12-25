import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createClub,reduceClub} from '../src/club.js'
import {fixture} from './club/events.js'
const read=name=>JSON.parse(readFileSync(new URL('./club/'+name+'.json',import.meta.url)))
const c=read('CATCH'),{duel,pauseSwitch}=read('CHECKS')
const make=()=>fixture(c,duel.plan)
test('Два героя, 60 ячеек, все 12 наград каждому, сохранение',()=>{
  const f=make()
  for(const h of ['V','A']){
    f.full(h)
    const p=f.s.players[h]
    assert.equal(p.best,500)
    assert.equal(Object.keys(p.items).length,30)
    assert.equal(p.awards.length,10)
    assert.ok(!p.awards.includes('A12'))
  }
  f.duel()
  for(const p of Object.values(f.s.players))assert.deepEqual(p.awards,Array.from({length:12},(_,i)=>'A'+String(i+1).padStart(2,'0')))
  const before=f.s
  f.restore()
  assert.deepEqual(f.s,before)
  f.duel()
  assert.ok(f.s.runs.every(r=>!r.awards.length))
})
test('Смена мира, первая дата, дубликат, отказ',()=>{
  const f=make(),x=pauseSwitch
  const runId=f.start(x.hero)
  const before=f.s
  f.item(x.tierPoints,x.to,true,x.lane)
  const one=f.s,hit={type:'hit',hero:'A',mode:'classic',world:'S',runId,eventId:2,itemId:1,score:25,caught:1,misses:0,points:25}
  assert.equal(reduceClub(one,hit,c),one)
  assert.equal(reduceClub(one,{...hit,eventId:'copy'},c),one)
  assert.deepEqual(before.players.A.items,{})
  f.restore()
  f.item(25,'S')
  f.send({type:'discard'})
  f.finish()
  assert.deepEqual(f.s.players.A.items,{'S.25':{count:2,firstAtMs:1770000000002}})
  assert.deepEqual(f.s.players.A.awards,['A10'])
  assert.deepEqual(f.s.players.V.items,{})
})
test('Серия обрывается при промахе и старте, 25 подряд',()=>{
  const f=make()
  for(let n=0;n<2;n++){
    f.start()
    for(let i=0;i<24;i++)f.item()
    assert.ok(!f.s.players.V.awards.includes('A02'))
  }
  f.item(25,'G',false)
  f.item()
  assert.equal(f.s.runs[0].streak,1)
  for(let i=0;i<24;i++)f.item()
  assert.equal(f.s.runs[0].maxStreak,25)
  assert.deepEqual(f.s.players.V.awards,['A02'])
})
test('Сотня только при подтверждении, никаких сумм между партиями',()=>{
  const f=make()
  for(const n of [4,2,2,4]){
    f.start()
    for(let i=0;i<n;i++)f.item(25)
    assert.equal(f.s.players.V.best<100,true)
    n===4&&!f.s.players.V.best?f.send({type:'discard'}):f.finish()
  }
  assert.deepEqual(f.s.players.V.awards,['A01','A10'])
  const old=f.s
  f.finish()
  assert.equal(old,f.s)
  f.start('V','hardcore')
  for(let i=0;i<4;i++)f.item(25)
  f.finish()
  assert.ok(f.s.players.V.awards.includes('A03'))
})
test('Обучение, номиналы и промах',()=>{
  const f=make()
  f.start('A','training')
  for(const n of c.pointsByTier)f.item(n)
  f.item(25,'G',false)
  f.finish()
  assert.equal(f.s.runs[0].score,44)
  assert.equal(f.s.runs[0].caught,5)
  assert.deepEqual(f.s.players.A,createClub(null,c).players.A)
})
test('Образец HQ, ничья, реванш, отсутствие личных начислений',()=>{
  const f=make()
  f.duel()
  const [a,b]=f.s.runs
  assert.deepEqual([a.score,a.caught,a.maxStreak,b.score,b.misses],[duel.allCaught.score,50,50,0,50])
  assert.deepEqual(f.s.players.A,f.s.players.V)
  assert.deepEqual(f.s.players.V.awards,['A11'])
  assert.deepEqual(f.s.players.V.items,{})
  f.duel(false,false,'A')
  assert.deepEqual(f.s.runs.map(r=>[r.hero,r.score]),[['A',0],['V',0]])
  f.duel(true,true)
  assert.ok(f.s.runs.every(r=>r.score===115))
})
test('Досрочный выход и подмена пары',()=>{
  const f=make()
  const runs=['V','A'].map(h=>{
    const run=f.start(h,'duel')
    for(let i=0;i<(h==='A'?49:50);i++) f.item()
    f.finish()
    return run
  })
  f.send({type:'duelComplete',runs,challengeId:1})
  assert.equal(f.s.challengeId,null)
  f.item()
  f.finish()
  f.send({type:'duelComplete',runs:runs.slice().reverse(),challengeId:1})
  assert.equal(f.s.challengeId,null)
  assert.deepEqual(f.s.players.A.awards,[])
})
test('Битые поля, ограниченная память и старое событие',()=>{
  const f=make()
  f.start()
  for(let i=0;i<1000;i++)f.item()
  assert.equal(f.s.events.length,64)
  const before=f.s
  f.send({type:'hit',eventId:2,itemId:1,score:1,points:1,caught:1,misses:0})
  assert.equal(before,f.s)
  const broken=createClub({version:1,runs:[{},null],players:{A:{hard:-1,items:{'G.1':{count:'x'},bad:2},awards:['A12']}}},c)
  assert.deepEqual(broken,createClub(null,c))
})
test('Космонавт на сотой ловле за несколько игр, рыбы и миры отдельно',()=>{
  const f=make()
  f.start()
  for(let i=0;i<99;i++)f.item(1,'S')
  f.finish()
  f.start()
  for(const w of 'GMFPR')f.item(1,w)
  assert.ok(f.s.players.V.awards.includes('A06'))
  assert.ok(!f.s.players.V.awards.includes('A09'))
  f.item(1,'S')
  assert.ok(f.s.players.V.awards.includes('A09'))
  for(const n of [3,5,10])f.item(n,'F')
  assert.ok(!f.s.players.V.awards.includes('A05'))
  f.item(25,'F')
  assert.ok(f.s.players.V.awards.includes('A05'))
})
test('Общая награда открывает A12 обеим сторонам ровно один раз',()=>{
  const f=make()
  f.full('A')
  f.full('V')
  const d=f.duel(false,false)
  f.restore()
  for(const r of f.s.runs)assert.deepEqual(r.awards,['A11','A12'])
  const old=f.s
  f.send({...d,type:'duelComplete',challengeId:'another'})
  assert.equal(f.s,old)
  f.duel(false,false)
  assert.ok(f.s.runs.every(r=>!r.awards.length))
})
