import {GEOMETRY,point,progress} from './core.js';
import {item as drawItem,sample as curve,flex,approach,Reactions,Environment} from './effects.js';
export {curve};

const {width:W,height:H,feet,paths}=GEOMETRY;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

function bitmap(canvas,w,h,top=2) {
  const scale=Math.min(devicePixelRatio||1,top,Math.sqrt(3200000/(w*h)));
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
  if(canvas.width!==width||canvas.height!==height) {
    canvas.width=width;
    canvas.height=height;
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(width/w,0,0,height/h,0,0);
  ctx.imageSmoothingEnabled=true;
  return ctx;
}
function layer(ctx,world,key) {
  ctx.drawImage(world.get(key),...world.layers[key].rect);
}
function shadow(ctx,x,y,r) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(1,.17);
  const g=ctx.createRadialGradient(0,0,r*.3,0,0,r);
  g.addColorStop(0,'#0c133f83');g.addColorStop(1,'#0c133f00');
  ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);
  ctx.restore();
}
function drawActor(c,w,hero,lane,sy=1,event=null,now=0) {
  shadow(c,...feet,66);
  c.save();
  c.translate(...feet);c.scale(1,sy);c.translate(-feet[0],-feet[1]);
  layer(c,w,'pose_'+hero+'_'+lane);
  c.restore();
  if(!flex(c,w,lane,event,now))layer(c,w,'receiver_'+lane+'_back');
}
function drawFx(c,w,f,t) {
  if(!w.images.has(f.file))return;
  c.save();
  c.globalAlpha=clamp(curve(f.opacity,t),0,1);
  c.drawImage(w.images.get(f.file),...f.rect);
  c.restore();
}

// The gameplay coordinate system is never stretched. Only scenic side extensions fill overscan.
function scenery(c,w,width,height,field,environment) {
  const wide=width/height>1.05;
  const landscapeMenu=wide&&!field;
  const ground=field?field.y+field.h*.885:height*.91;
  const floor=Math.min(height,ground+(field?field.h*.12:height*.1));
  const bg=w.background, mid=w.get('mid');
  const objectScale=Math.min(width/780,floor/960);
  const crop=wide?Math.min(190,(width/height-.95)*175):0;
  c.drawImage(bg,0,crop,780,960-crop,0,0,width,floor);
  if(floor<height) {
    c.save();
    c.translate(0,floor);c.scale(1,-1);
    c.drawImage(bg,0,690,780,270,0,-(height-floor),width,height-floor+.5);
    c.restore();
    const haze=c.createLinearGradient(0,floor-40,0,height);
    haze.addColorStop(0,'#0c123400');haze.addColorStop(1,'#09162cf7');
    c.fillStyle=haze;c.fillRect(0,floor-40,width,height-floor+40);
  }
  if(environment.setup(w,width,floor,crop,!!field)){
    c=bitmap(environment.ground,width,height);
    c.clearRect(0,0,width,height);
  }
  if(w.supports==='custom'){
    const ms=objectScale;
    c.drawImage(mid,(width-780*ms)/2,ground-850*ms,780*ms,960*ms);
  }else if(width/height<=1.05) {
    const Y=ground-850*objectScale;
    c.drawImage(mid,0,Y,width,960*objectScale);
  } else {
    // The independent scenery halves retain their scale at the edges on a wide display.
    const ms=Math.min(width/780,objectScale*(landscapeMenu?1.26:1.10));
    const my=ground-ms*860;
    if(w.supports==='wood') {
      c.drawImage(mid,0,0,210,840,0,my,210*ms,840*ms);
      c.drawImage(mid,505,0,275,840,width-275*ms,my,275*ms,840*ms);
    } else {
      c.drawImage(mid,0,0,205,900,0,my,205*ms,900*ms);
      c.drawImage(mid,490,0,290,900,width-290*ms,my,290*ms,900*ms);
    }
  }
  return c;
}

// Separate decorative supports behind both ramps, outside each item's path.
function stands(c,workshop) {
  const tones=workshop?
    ['#42291e','#794627','#aa6535','#df9347','#ffc773']:
    ['#182336','#3b455c','#677c97','#b9d1e4','#edf7ff'];
  for(const mirror of [false,true]) {
    c.save();
    if(mirror){c.translate(W,0);c.scale(-1,1);}
    const bar=(x,y,w,h,tone)=>{ c.fillStyle=tones[tone];c.fillRect(x,y,w,h); };
    shadow(c,12,411,26);
    bar(7,109,11,298,0);bar(8,110,8,296,1);
    bar(9,110,5,296,2);bar(9,111,1,289,3);
    for(const y of [119,269,391]){
      bar(5,y,15,12,0);bar(6,y+1,13,9,2);bar(6,y+1,13,2,3);
      bar(11,y+4,3,3,0);bar(11,y+4,2,1,4);
    }
    bar(2,401,21,11,0);bar(3,402,19,7,2);bar(3,402,19,2,3);
    c.restore();
  }
}

export class Renderer {
  constructor(backdrop,scene,field,preview) {
    Object.assign(this,{backdrop,scene,field,preview});
    this.environment=new Environment(backdrop);
    this.reactions=new Reactions(scene);
    this.clearFX();
  }
  attach(world,hero) {
    this.world=world;this.hero=hero;
    this.clearFX();
  }
  resize(playing) {
    const {scene,field,backdrop,world}=this;
    if(!world)return;
    const r=backdrop.getBoundingClientRect();
    if(!(r.width&&r.height))return;
    let ctx=bitmap(backdrop,r.width,r.height);
    let box=null;
    if(playing) {
      const area=field.getBoundingClientRect();
      if(!(area.width&&area.height))return;
      const scale=Math.min(area.width/W,area.height/H);
      scene.style.width=scale*W+'px';scene.style.height=scale*H+'px';
      this.c=bitmap(scene,scale*W,scale*H);
      this.c.setTransform(scene.width/W,0,0,scene.height/H,0,0);
      const f=scene.getBoundingClientRect();
      box={x:f.x-r.x,y:f.y-r.y,w:f.width,h:f.height};
    }
    ctx=scenery(ctx,world,r.width,r.height,box,this.environment);
    if(box) {
      ctx.save();
      ctx.translate(box.x,box.y);
      ctx.scale(box.w/W,box.h/H);
      if(world.supports!=='custom')stands(ctx,world.supports==='wood');
      layer(ctx,world,'lanes');
      ctx.restore();
      this.last=null;
    } else this.home();
  }
  home() {
    const {preview,world,hero}=this;
    const c=preview.getContext('2d');
    const lane='LT';
    c.setTransform(1,0,0,1,0,0);
    c.clearRect(0,0,preview.width,preview.height);
    const scale=preview.height/355;
    c.setTransform(scale,0,0,scale,-62*scale,-88*scale);
    drawActor(c,world,hero,lane);
    layer(c,world,'receiver_LT_front');
    drawItem(c,world,110,142,-.13);
    if(this.effects)drawFx(c,world,world.motion[hero].poses.LT.hit,.28);
  }
  react(type,lane,now,enabled,points=1) {
    if(!enabled){this.clearFX();return;}
    const def=this.world.motion[this.hero].poses[lane][type];
    this.fx={type,lane,points,at:now,def};
    if(type==='hit')this.reactions.start(this.world,this.hero,lane,now,points);
    if(type==='select')this.net=null;
    else this.net=this.fx;
    this.last=null;
  }
  clearFX() {
    this.fx=null;this.net=null;this.last=null;
    this.reactions.reset();
  }
  draw(game,now=game.time) {
    const {c,world:w,hero}=this;
    if(!w||!c)return;
    const lane=game.position;
    if(!this.fx&&!this.net&&!this.reactions.list.length&&this.last===game.time&&this.lastLane===lane)return;
    this.environment.draw(game.time,this.effects);
    let f=this.fx, t=0,sy=1;
    if(f) {
      t=clamp((now-f.at)/f.def.duration_ms,0,1);
      if(t>=1){this.fx=f=null;}
      else if(f.type==='miss'||f.lane===lane)sy=curve(f.def.timeFraction.map((x,i)=>[x,f.def.bodyScaleY[i]]),t);
    }
    if(this.net&&now-this.net.at>=Math.max(240,this.net.def.duration_ms))this.net=null;
    this.last=game.time;this.lastLane=lane;
    c.clearRect(0,0,W,H);
    if(this.effects)for(const obj of game.items)approach(c,w,obj,game.time);
    drawActor(c,w,hero,lane,sy,this.net,now);
    for(const obj of game.items) {
      if(obj.spawn>game.time)continue;
      const u=progress(obj,game.time);
      const [x,y]=point(obj.lane,u);
      const slope=(obj.lane[0]==='L'?1:-1)*.32*clamp((1-u)/GEOMETRY.drop,0,1);
      drawItem(c,w,x,y,slope,obj.points,this.effects,game.time-obj.spawn,obj.lane,u);
    }
    if(f&&f.type!=='select') {
      const [x,y]=paths[f.lane][2];
      c.save();
      const hit=f.type==='hit';
      if(hit){
        c.beginPath();c.rect(x-37,y-38,74,51);c.clip();
        c.globalAlpha=clamp(1.7-t*1.9,0,1);
      }else c.globalAlpha=1-t;
      drawItem(c,w,x,y+(hit?32:42)*t,hit?0:.35*t,f.points,false,0,f.lane,1,false);
      c.restore();
    }
    layer(c,w,'receiver_'+lane+'_front');
    const customHit=f?.type==='hit'&&(w.byTrigger.get('hit:'+f.points)?.keyframes?.replace||
      (f.points>1&&['G','M'].includes(w.id)));
    if(f&&!customHit)drawFx(c,w,f.def,t);
    this.reactions.draw(c,w,now,game.mode);
  }
}
