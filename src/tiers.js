import C from './config.js';
export const values=C.pointsByTier;
export function shufflePair(random=Math.random){
  const blocks=C.soloRareBlocks.slice();
  if(random()<.5)blocks.reverse();
  return blocks.flatMap(counts=>{
    const a=counts.flatMap((n,i)=>Array(n).fill(values[i]));
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  });
}
export function tempo(progress,level,value){
  if(!value)return {progress,level};
  const drop=C.tierDrops[values.indexOf(value)];
  if(drop==='reset')return {progress:0,level:1};
  progress++;
  return {progress,level:drop?Math.max(1,level-drop):
    Math.min(level+1,C.levelCap,1+Math.floor(progress/C.levelStepCatches))};
}
export function duration(mode,level,points){
  return C.travelMs[mode][level-1][values.indexOf(points)];
}

// Проверка сохранённого хвоста и первых 50 карт вызова.
export function validCards(cards,offset){
  if(!Array.isArray(cards)||offset<0||offset+cards.length>80)return false;
  return [0,1].some(first=>{
    const counts=[C.soloRareBlocks[first].slice(),C.soloRareBlocks[1-first].slice()];
    return cards.every((v,i)=>--counts[Math.floor((offset+i)/40)][values.indexOf(v)]>=0);
  });
}
