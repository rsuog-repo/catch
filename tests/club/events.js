import {createClub,reduceClub} from '../../src/club.js'

export function fixture(c,plan) {
  let state=createClub(null,c),base,seq=0,i,score,caught,misses
  const send=e=>state=reduceClub(state,{...base,eventId:++seq,atMs:1770000000000+seq,...e},c)
  function start(hero='V',mode='classic',runId='r'+seq){
    base={mode,hero,runId,rare:true,world:'G'}
    i=score=caught=misses=0
    send({type:'start'})
    return runId
  }
  function item(points=1,world='G',hit=true,lane='LT') {
    if(hit){score+=points;caught++}else misses++
    send({type:hit?'hit':'miss',itemId:++i,lane,points,world,score,caught,misses,step:1})
  }
  function finish(){send({type:'finish',reason:'end',best:score})}
  function duel(a=true,b=false,firstHero='V'){
    const secondHero=firstHero==='V'?'A':'V',challengeId='d'+seq
    const runs=[firstHero,secondHero].map((h,j)=>{
      const run=start(h,'duel')
      for(const x of plan) item(x.points,'G',j?b:a,x.lane)
      finish()
      return run
    })
    send({type:'duelComplete',runs,challengeId})
    return {runs,challengeId,firstHero,secondHero}
  }
  function full(h='V'){
    const run=start(h,'hardcore')
    for(const w of Object.keys(c.worlds)) for(const n of c.pointsByTier) item(n,w)
    for(let j=0;j<236;j++) item(1,'S')
    finish()
    return run
  }
  return {start,item,finish,send,duel,full,get s(){return state},restore(){state=createClub(JSON.parse(JSON.stringify(state)),c)}}
}
