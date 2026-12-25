import {createHash} from 'node:crypto';
export function journal(Game){
  const digest=createHash('sha256');
  for(let seed=1;seed<=32;seed++){
    const game=new Game('classic',seed);
    let id=0;
    while(game.state==='running'){
      const x=game.items[0];
      const lane=x&&(x.id%103?x.lane:x.lane==='RT'?'LT':'RT');
      game.advance(Math.min(game.next,x?.hit??Infinity),lane);
      if(id<game.id){
        const {spawn,hit,lane}=game.last;
        digest.update(JSON.stringify([seed,++id,spawn,hit,lane]));
      }
      for(const e of game.drain())digest.update(JSON.stringify([e.id,e.t,e.result,e.score,e.misses]));
    }
  }
  return digest.digest('hex');
}
