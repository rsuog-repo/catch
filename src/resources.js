import C from './config.js';
import {GEOMETRY,LANES} from './core.js';

export const HEROES = {V:'Владимир', A:'Александр'};
export const WORLDS = Object.fromEntries(Object.entries(C.worlds).map(([id,w])=>[id,w.title]));
export const base = new URL('../assets/',import.meta.url);
export const url = file => new URL(file,base).href;

function requireAsset(ok, name) {
  if (!ok) throw Error('Не удалось проверить '+name);
}
function equalPoints(a,b) { return Array.isArray(a) && a.length===b.length &&
  b.every((n,i)=>Array.isArray(n)?equalPoints(a[i],n):a[i]===n); }
function goodRect(r) {
  return r?.length===4 && r.every(Number.isFinite) && r[2]>0 && r[3]>0;
}
// Validate the same contract during the build and before switching a live scene.
export function validate(data, id) {
  const {art,motion}=data, g=art.geometry, w=art.worlds[id];
  requireAsset(art.status==='FINAL' && g.width===GEOMETRY.width && g.height===GEOMETRY.height &&
    g.rim===GEOMETRY.rim && equalPoints(g.feet,GEOMETRY.feet) && equalPoints(g.item,GEOMETRY.item)
    && LANES.every(l=>equalPoints(g.paths[l],GEOMETRY.paths[l])),'геометрию мира');
  const files=new Set();
  function add(file) {
    requireAsset(typeof file==='string' && /^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*\.(?:webp|svg|png)$/i.test(file)
      && file.startsWith(id+'/'),'путь ресурса');
    files.add(file);
  }
  function layer(k) {
    const obj=w.layers[k];
    requireAsset(goodRect(obj?.rect),'слой '+k);
    add(obj.file);
    return obj;
  }
  add(w.background);
  layer('lanes'); layer('mid'); layer('item');
  for(const l of LANES) {
    for(const z of ['front','back']) layer('receiver_'+l+'_'+z);
  }
  for(const h of Object.keys(HEROES)) {
    const m=motion.worlds[id][h];
    layer('portrait_'+h);
    add(m.end.file); add(m.card.file);
    for(const l of LANES) {
      const pose=layer('pose_'+h+'_'+l), anim=m.poses[l];
      requireAsset(anim.body.file===pose.file && equalPoints(anim.body.rect,pose.rect),'позу '+l);
      for(const type of ['select','hit','miss']) {
        const f=anim[type];
        requireAsset(goodRect(f.rect) && f.duration_ms>0 &&
          f.anchor.every((p,i)=>Math.abs(p+f.rect[i]-g.paths[l][2][i])<0.01),'эффект '+type);
        add(f.file);
      }
    }
  }
  if(w.items){
    for(const n of C.pointsByTier){
      requireAsset(w.items[n]===C.worlds[id].items[n].file,'предмет '+n);
      add(w.items[n]);
    }
    for(const fx of w.effects||[]){
      requireAsset(goodRect(fx.rect)&&fx.durationMs>0,'эффект '+fx.id);
      if(fx.file)add(fx.file);
      for(const path of fx.frames??fx.keyframes?.frames??[])if(typeof path==='string')add(path);
    }
  }
  return files;
}
export function sharedFiles(art) {
  const {icons,effects}=art.shared;
  const files=new Set([...Object.values(icons),...effects.filter(e=>e.file).map(e=>e.file)]);
  for(const file of files)requireAsset(/^shared\/(?:fx|icons)\/[a-z0-9_-]+\.svg$/i.test(file),'общий ресурс');
  return files;
}
async function readJSON(file,signal) {
  const r=await fetch(url(file),{signal});
  if(!r.ok) throw Error(file+' '+r.status);
  return r.json();
}
export async function catalog(signal) {
  const [art,motion,ui,audio]=await Promise.all(
    ['manifest.json','ANIMATION_METADATA.json','ui/tokens.json','AUDIO_MANIFEST.json']
      .map(x=>readJSON(x,signal)));
  requireAsset(ui?.files?.logo && ui.files.heart_full && ui.files.mute && ui.files.sound,'интерфейс');
  requireAsset(audio?.events && [...Object.keys(WORLDS).flatMap(w=>[w+'.music',w+'.hit']),'select','click','start','finish','pause','miss','record']
    .every(k=>typeof audio.events[k]?.file==='string'),'звуковую карту');
  return {art,motion,ui,audio};
}
async function image(file,signal) {
  const img = new Image();
  const cancel=()=>{img.removeAttribute('src')};
  if(signal.aborted)throw Error('Отменено');
  signal.addEventListener('abort',cancel,{once:true});
  try {
    img.src=url(file);
    await img.decode();
    if(signal.aborted || !img.naturalWidth) throw Error(file);
    return img;
  } finally { signal.removeEventListener('abort',cancel); }
}
export async function loadWorld(catalog,id,signal) {
  const files=validate(catalog,id);
  const cache=catalog.common??=new Map();
  const images=new Map();
  async function decode(f,shared=false){
    try{
      const bitmap=cache.get(f)??await image(f,signal);
      if(shared)cache.set(f,bitmap);
      images.set(f,bitmap);
    }catch(err){
      // Декоративный SVG может быть недоступен. Цифры остаются в Canvas.
      if(signal.aborted||!f.endsWith('.svg')||(!shared&&!f.startsWith(id+'/fx/')))throw err;
    }
  }
  await Promise.all([...Array.from(files,f=>decode(f)),...Array.from(sharedFiles(catalog.art),f=>decode(f,true))]);
  const graphics=catalog.art.worlds[id];
  const effects=graphics.effects||[];
  const byTrigger=new Map(effects.map(e=>[e.trigger,e]));
  const shared=catalog.art.shared;
  return {id, images,byTrigger,shared,common:new Map(shared.effects.map(e=>[e.id,e])),supports:graphics.supports,effects:graphics.effects||[],
    item:n=>images.get(graphics.items[n]), layers:graphics.layers, background:images.get(graphics.background),
    motion:catalog.motion.worlds[id], get:key=>images.get(graphics.layers[key].file)};
}
