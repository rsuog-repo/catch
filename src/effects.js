import {GEOMETRY,point,progress} from './core.js';

const {paths,width:W,height:H}=GEOMETRY;
const clamp=t=>Math.max(0,Math.min(1,t));
const rad=Math.PI/180;

// Две формы ключей у художников — строки с метками времени и равные интервалы.
export function sample(rows,t,column=1){
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(t<=b[0])return a[column]+(b[column]-a[column])*clamp((t-a[0])/(b[0]-a[0]));
  }
  return rows.at(-1)[column];
}
function even(values,t){
  const u=clamp(t)*(values.length-1),i=Math.floor(u);
  return values[i]+((values[i+1]??values[i])-values[i])*(u-i);
}
function frame(f,t){
  if(f.keyframes?.frames){
    const files=f.keyframes.frames;
    return files[Math.round(t*(files.length-1))];
  }
  if(typeof f.frames?.[0]==='string')return f.frames[Math.min(f.frames.length-1,Math.floor(t*f.frames.length))];
  return f.file;
}
function transform(f,t){
  const k=f.keyframes;
  if(k)return [k.opacity?even(k.opacity,t):1,k.scale?even(k.scale,t):1,0,k.dy?even(k.dy,t):0,k.degrees?even(k.degrees,t):0];
  if(f.keys)return [1,2,3,4].map(i=>sample(f.keys,t,i)).concat(f.angle?sample(f.angle,t):0);
  return [sample(f.frames,t,2),sample(f.frames,t),0,-(f.rise||0)*t,0];
}
function paint(c,w,f,x,y,t){
  if(!f||t<0||t>=1)return;
  const image=w.images.get(frame(f,t));
  if(!image)return;
  const [alpha,scale,dx,dy,degrees]=transform(f,t);
  c.save();
  c.globalAlpha*=clamp(alpha);
  c.translate(x+dx,y+dy);
  c.rotate(degrees*rad);c.scale(scale,scale);
  c.drawImage(image,...f.rect);
  c.restore();
}

// Движется только изображение. Точка касания из ядра неизменна.
export function item(c,w,x,y,angle=0,value=1,animate=false,age=0,lane='LT',u=0,badge=true){
  const dir=lane[0]==='R'?-1:1;
  const f=animate?w.byTrigger.get('flight:'+value):null;
  const t=f?(age%f.durationMs)/f.durationMs:0;
  let image=w.item(value);
  if(f?.keyframes?.degrees)angle+=even(f.keyframes.degrees,t)*rad*clamp((1-u)/GEOMETRY.drop);
  if(f?.layer==='item'||f?.keyframes?.replace)image=w.images.get(frame(f,t));
  c.save();c.translate(x,y);c.rotate(angle);
  if(w.id==='F')c.scale(dir,1);
  if(f?.id==='wheel'){
    c.translate(0,-13);c.rotate(dir*rad*sample(f.angle,t));c.translate(0,13);
  }
  c.shadowColor='#080a20a1';c.shadowBlur=3;c.shadowOffsetY=1.5;
  if(value>1&&animate){
    c.shadowColor=w.shared.palette[value].color;c.shadowBlur=5+2*Math.sin(age*.008);
  }
  c.drawImage(image,-22,-26,44,26);
  if(f?.layer==='itemOverlay'){c.shadowBlur=0;paint(c,w,f,0,0,t);}
  c.restore();
  if(value===1||!badge)return;
  // Метка всегда горизонтальна и не обрезается у входа на правую дорожку.
  c.save();
  const bx=Math.min(W-15,Math.max(15,x+dir*19)),by=Math.max(15,y-33);
  c.translate(bx,by);c.lineWidth=2;
  c.strokeStyle=w.shared.palette[value].color;c.fillStyle='#0c152a';
  c.beginPath();c.arc(0,0,12,0,2*Math.PI);c.fill();c.stroke();
  if(value===25){
    c.strokeStyle='#7eefff';c.lineWidth=1.3;
    c.beginPath();c.arc(0,0,14,0,2*Math.PI);c.stroke();
  }
  c.font='700 14px Inter, Arial, sans-serif';c.textAlign='center';c.fillStyle='#fff';
  c.fillText(String(value),0,5);
  c.restore();
}
export function approach(c,w,obj,now){
  const age=now-obj.spawn;
  if(age<0)return;
  const splash=w.byTrigger.get('spawn');
  if(splash)paint(c,w,splash,...paths[obj.lane][0],age/splash.durationMs);
  if(obj.points!==5)return;
  const trail=w.common.get('trail5');
  for(const ms of trail.historyMs){
    if(ms>age)continue;
    const [x,y]=point(obj.lane,progress(obj,now-ms));
    paint(c,w,trail,x,y-13,ms/trail.durationMs);
  }
}
export function flex(c,w,lane,event,time){
  if(event?.type!=='hit'||event.lane!==lane)return false;
  const f=w.effects.find(e=>e.layer==='back'&&e.lane===lane);
  if(!f||time-event.at>=f.durationMs)return false;
  paint(c,w,f,...paths[lane][2],(time-event.at)/f.durationMs);
  return true;
}

// Изолированный слой между фоном и декорациями. При движении не приходится
// заново выводить два больших полноэкранных изображения каждый кадр.
export class Environment {
  constructor(backdrop){
    this.ground=document.createElement('canvas');
    this.ground.id='ground';
    this.ground.setAttribute('aria-hidden','true');
    backdrop.after(this.ground);
  }
  setup(w,width,floor,crop,playing){
    this.art?.remove();this.art=null;
    this.def=w.byTrigger.get('idle')||w.byTrigger.get('ambient');
    const f=this.def;
    if(!f||(!playing&&f.trigger==='ambient')){
      this.ground.hidden=true;
      this.ground.width=this.ground.height=1;
      return false;
    }
    const a=this.art=w.images.get(f.file);
    this.ground.hidden=false;
    this.ground.before(a);
    this.sx=width/W;this.sy=floor/(H-crop/2);
    a.alt='';a.className='ambient';
    a.style.width=f.rect[2]*this.sx+'px';a.style.height=f.rect[3]*this.sy+'px';
    a.style.left=f.rect[0]*this.sx+'px';
    a.style.top=(f.rect[1]-crop/2)*this.sy+'px';
    this.draw(0,false);
    return true;
  }
  draw(ms,animate){
    const {art:a,def:f}=this;
    if(!a)return;
    const car=f.trigger==='ambient';
    const age=car?(ms-f.delayMs)%f.periodMs:ms%f.durationMs;
    const hide=car&&(!animate||ms<f.delayMs||age>=f.durationMs);
    if(a.hidden!==hide)a.hidden=hide;
    if(hide)return;
    const t=animate?age/f.durationMs:0;
    const dx=car?sample(f.keys,t,3):0;
    const dy=car?sample(f.keys,t,4):even(f.keyframes.dy,t);
    a.style.transform='translate3d('+(dx*this.sx).toFixed(2)+'px,'+(dy*this.sy).toFixed(2)+'px,0)';
  }
}

// Короткие локальные реакции и частицы имеют собственное время жизни.
// Вся анимация использует те же игровые часы, что и летящие предметы.
export class Reactions {
  constructor(scene){
    this.scene=scene;
    this.plane=document.createElement('div');this.plane.id='bursts';
    this.plane.setAttribute('aria-hidden','true');
    document.querySelector('#game').before(this.plane);
    this.reset();
  }
  reset(){
    this.list=[];this.plane.replaceChildren();
  }
  start(w,hero,lane,at,value){
    this.reset();
    const local=w.effects.filter(f=>f.trigger==='hit:'+value&&(!f.hero||f.hero===hero));
    const common=w.shared.effects.filter(f=>f.trigger==='hit:'+value);
    const joy=local.find(f=>f.hero===hero)||w.byTrigger.get('hit:'+value+':'+hero);
    for(const f of [...common,...local]){
      if(f.hero)continue;
      const e={f,at,lane,hero,joy};
      if(f.to==='score'){
        const img=w.images.get(f.file);
        if(!img)continue;
        const s=this.scene.getBoundingClientRect(),target=document.querySelector('#score').getBoundingClientRect();
        if(s.width<225)continue;
        const scale=s.width/W;
        e.origin=[s.left+paths[lane][2][0]*scale,s.top+paths[lane][2][1]*scale];
        e.target=[target.left+target.width/2,target.bottom];
        e.scale=scale;
        e.nodes=Array.from({length:f.count},()=>{
          const node=img.cloneNode();node.alt='';node.hidden=true;
          this.plane.append(node);return node;
        });
      }
      this.list.push(e);
    }
  }
  draw(c,w,now,mode){
    if(!this.list.length)return;
    this.list=this.list.filter(e=>{
      const {f,at,lane,hero,joy}=e;
      const age=now-at,t=age/f.durationMs;
      if(t>=1){e.nodes?.forEach(n=>n.remove());return false;}
      if(t<0||f.excludeModes?.includes(mode))return false;
      if(e.nodes){
        const [x,y]=e.origin,[X,Y]=e.target;
        e.nodes.forEach((node,i)=>{
          const wait=i*f.staggerMs,v=(age-wait)/(f.durationMs-wait);
          if(v<0)return;
          const arc=4*v*(1-v);
          const px=x+(X-x)*v+arc*(i-(f.count-1)/2)*9*e.scale;
          const py=y+(Y-y)*v-arc*f.arc*e.scale;
          const [alpha,size]=transform(f,v);
          node.hidden=false;
          node.style.opacity=alpha;
          node.style.transform='translate3d('+(px-6)+'px,'+(py-6)+'px,0) scale('+size*e.scale+')';
        });
      }else if(f.origin==='hudHero'){
        const [alpha,scale]=transform(f,t);
        const j=joy&&age<joy.durationMs?transform(joy,age/joy.durationMs):null;
        const radius=joy?24:20;
        // Круглая рамка удерживает эмоцию отдельно от позы и контрастно на любом фоне.
        c.save();c.translate(195,43+(j?j[3]*.35:0));c.scale(scale,scale);
        c.globalAlpha=alpha;c.fillStyle='#142139';c.strokeStyle=f.colors[0];c.lineWidth=2;
        c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();c.stroke();c.clip();
        const face=w.images.get(joy?.file||w.motion[hero].end.file);
        const size=radius*2.15*(j?.[1]||1);
        c.drawImage(face,-size/2,radius-size,size,size);c.restore();
      }else if(f.origin==='tempo')paint(c,w,f,231,35,t);
      else paint(c,w,f,...paths[lane][2],t);
      return true;
    });
  }
}
