import {BALANCE} from './core.js';
import C from './config.js';
import {validCards} from './tiers.js';

export function storeKey(path) {
  return 'catch:'+path.replace(/\/index\.html$/,'/').replace(/\/*$/,'/')+':v1';
}
function merge(target,source,pattern){
  for(const [k,v] of Object.entries(source||{}))
    if(pattern.test(k)&&Number.isSafeInteger(v)&&v>=0)target[k]=Math.max(v,target[k]||0);
}
export function storage(warn,path=location.pathname){
  const key=storeKey(path), ext=key+'.1',memory=new Map();
  let reported=false;
  function failed(){if(!reported){reported=true;warn();}}
  function read(k){
    if(memory.has(k))return memory.get(k);
    let raw;
    try{raw=localStorage.getItem(k);}catch{failed();}
    try{return JSON.parse(raw||'null');}catch{return null;}
  }
  function write(k,x){
    try{localStorage.setItem(k,JSON.stringify(x));memory.delete(k);}
    catch{memory.set(k,structuredClone(x));failed();}
  }
  const input=read(key)||{},prefs=read(ext)||{};
  const data={hero:'V',world:'G',mode:'training',music:true,sfx:true,effects:true,
    reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,manualMotion:false,seen:false,records:{},
    rare:{classic:false,hardcore:true}};
  for(const k in data)if(typeof data[k]==='boolean'&&typeof input[k]==='boolean')data[k]=input[k];
  if(!data.manualMotion)data.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(const mode in data.rare)if(typeof prefs.rare?.[mode]==='boolean')data.rare[mode]=prefs.rare[mode];
  if(Object.hasOwn(C.heroes,input.hero))data.hero=input.hero;
  if(['G','M'].includes(input.world))data.world=input.world;
  if(['classic','training'].includes(input.mode))data.mode=input.mode;
  if(Object.hasOwn(C.worlds,prefs.world))data.world=prefs.world;
  if(['classic','hardcore','training'].includes(prefs.mode))data.mode=prefs.mode;
  const extra={};
  function refresh(){
    merge(data.records,read(key)?.records,/^[VA]:classic:[a-z0-9.-]+$/);
    merge(extra,read(ext+':records'),/^[VA]:(classic|hardcore):[01]:[a-z0-9.-]+$/);
  }
  refresh();
  function save(){
    refresh();
    const {rare,...compat}=data;
    if(!['G','M'].includes(compat.world))compat.world='G';
    if(compat.mode==='hardcore')compat.mode='classic';
    write(key,compat);
    write(ext,{mode:data.mode,world:data.world,rare});
  }
  function slot(h,mode,rare){
    if(mode==='classic'&&!rare)return [data.records,h+':classic:'+BALANCE];
    return [extra,[h,mode,+!!rare,C.version].join(':')];
  }
  function best(h,mode='classic',rare=false){
    const [target,k]=slot(h,mode,rare);return target[k]||0;
  }
  function record(h,n,mode='classic',rare=false){
    if(!['hardcore','classic'].includes(mode)||!Object.hasOwn(C.heroes,h))return false;
    refresh();
    if(!Number.isSafeInteger(n)||n<=best(h,mode,rare))return false;
    const [target,k]=slot(h,mode,rare);target[k]=n;
    if(target===extra)write(ext+':records',extra);else save();
    return true;
  }
  function pack(h,m){
    const k=[ext,C.version,h,m].join(':');
    const readDeck=()=>{
      const deck=read(k);
      return Array.isArray(deck)&&validCards(deck,80-deck.length)?deck.slice():[];
    };
    return {deck:readDeck(),readDeck,commit:rest=>write(k,rest)};
  }
  const clubKey=ext+':club';
  return {data,save,refresh,best,record,pack,isRecordKey:k=>!k||k===key||k===ext+':records',club:()=>read(clubKey),saveClub:x=>write(clubKey,x)};
}
