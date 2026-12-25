// Test-only module tail. The runner appends this to a disposable copy under a separate URL.
window.qa={
  closeGame(){pause();home(false);},
  snapshot:()=>({core:game?.snapshot(),state,world:world.id,hero,fx:scene.fx?.type||null,
    muted:sound.muted,playing:!!sound.track,offset:sound.track?.origin??null,channels:sound.nodes.size,
    audio:sound.ctx?.state,cached:[...sound.cache.keys()],assets:world.images.size,
    pixels:[...world.images.values()].reduce((v,i)=>v+i.naturalHeight*i.naturalWidth,0),
    queued:!!actionFrame,record:store.best(hero)}),
  freeze(){cancelAnimationFrame(actionFrame);actionFrame=0;},
  sync(){
    scene.clearFX();scene.draw(game,performance.now());hud(true);
  },
  fixture(f){
    this.freeze();
    Object.assign(game,{time:f.time,position:f.position,score:f.score,misses:f.misses,
      next:f.next_spawn,items:f.active.map(({id,lane,spawn,hit})=>({id,lane,spawn,hit})),
      rng:545713,events:[],resolved:0,last:null});
    // The HQ example specifies level 4, while a live 128-point session uses level 8.
    Object.defineProperty(game,'level',{value:f.level,configurable:true});
    this.sync();
  },
  replay(){
    this.freeze();
    const log=[];
    for(const t of [1100,1450,1750]){
      game.advance(t,t===1450?'LB':null);
      for(const {t,id,result,score,misses} of game.events)log.push({t,id,result,score,hearts:3-misses});
      outcomes(performance.now());hud();scene.draw(game,performance.now());
    }
    return log;
  },
  setup(fields){
    this.freeze();
    state='running'; counts.hidden=hint.hidden=feedback.hidden=true;
    Object.assign(game,fields);this.sync();
  },
  resolve(hit){
    const t=game.time+1000;
    game.next=t+300;
    const lane=hit?game.position:LANES.find(l=>l!==game.position);
    game.items=[{id:++game.id,lane,spawn:game.time,hit:t}];
    game.advance(t);outcomes(performance.now());hud();scene.draw(game,performance.now());
    return [game.score,game.misses,state,document.querySelectorAll('#life img[src*="heart_full"]').length];
  },
  pose(lane){
    game.position=lane;
    game.items=LANES.map((l,i)=>({id:i+1,lane:l,spawn:0,
      hit:1000/(l===lane?.92:[.12,.34,.57,.72][i])}));
    game.time=1000;this.sync();
  },
  drawFx(type,lane){
    const now=performance.now();
    scene.react(type,lane,now,true);
    scene.draw(game,now+30);
    return scene.fx.type;
  },
  dense(){
    Object.assign(game,{score:70,rng:6713});
    let last=0;
    const tick=()=>{
      if(!active())return;
      if(game.items[0]&&(game.items[0].id!==last||game.items[0].hit-game.time<125&&game.position!==game.items[0].lane)){
        last=game.items[0].id;
        position(game.items[0].lane);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
};
window.qa.rareHit=()=>{game.advance(1500);outcomes(performance.now());hud();};
window.qa.duelRound=ok=>{
  qa.freeze();
  const log=[];
  while(game.state==='running'){
    const x=game.items[0];
    game.advance(Math.min(game.next,x?.hit??Infinity),x?(ok?x.lane:LANES.find(v=>v!==x.lane)):null);
    if(game.id>log.length)log.push({...game.last});
    outcomes(performance.now());
  }
  return log;
};

// Методы стенда v1.1 доступны только на локальной временной копии Q.
Object.assign(window.qa,{
  club:()=>club,
  plan:()=>duel?.plan,
  loadPlan(rows){duel.plan=rows;round();this.freeze();},
  status:()=>({runId,challenge:duel?.challengeId,items:game.items,life:life.textContent}),
  one(points=1){
    this.freeze();
    const t=game.time+1600;
    game.next=t+500;
    game.items=[{id:++game.id,lane:game.position,points,spawn:game.time,hit:t}];
    game.advance(t);outcomes(performance.now());hud();scene.draw(game);
    return game.snapshot();
  },
  fields(){return {world:world.id,hero,score:game.score,club,content:content.dataset.kind}},
  poses(){
    const log=[],draw=CanvasRenderingContext2D.prototype.drawImage;
    const art=new Set(),marks=[],txt=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
      if(img.src)art.add(img.src.split('/assets/').pop());
      return draw.call(this,img,...args);
    };
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
      const m=this.getTransform();
      marks.push({text:String(text),x:m.e*390/scene.scene.width,y:m.f*480/scene.scene.height,angle:m.b});
      return txt.call(this,text,...args);
    };
    try{
      this.freeze();
      for(const lane of LANES)for(const points of C.pointsByTier){
        game.position=lane;game.items=[{id:1,spawn:0,hit:1600,lane,points}];
        scene.clearFX();
        for(const ms of [0,30,123,180,250,367,470,800,1020,1250,1510,1600]){
          game.time=ms;scene.draw(game);
        }
        game.items=[];
        for(const type of ['select','miss','hit']){
          scene.react(type,lane,1600,true,points);
          for(const age of [1,32,92,139,220,387,520,621,730]){
            game.time=1600+age; scene.draw(game);
          }
        }
        log.push([lane,points]);
      }
      const missing=world.effects.flatMap(f=>[
        f.file,...(f.frames||f.keyframes?.frames||[]).filter(v=>typeof v==='string')
      ]).filter(k=>k&&!world.images.has(k));
      const bad=marks.filter(m=>m.x<13||m.x>377||Math.abs(m.angle)>.0001||m.y<13||m.y>467);
      return {id:world.id,hero,log,art:[...art],bad,missing,count:marks.length};
    }finally{
      CanvasRenderingContext2D.prototype.drawImage=draw;
      CanvasRenderingContext2D.prototype.fillText=txt;
    }
  },
  show(points=25){
    this.freeze();state='running';counts.hidden=hint.hidden=true;
    game.time=14950;game.position='RT';
    game.items=[{lane:'LT',points:3,spawn:13740,hit:15285},{lane:'RB',points:5,spawn:14410,hit:15903}];
    game.score=128;game.step=points===25?1:6;
    scene.clearFX();scene.react('hit','RT',game.time-132,true,points);
    feedback.textContent='+'+points+' · Темп '+game.level;
    feedback.dataset.points=points;feedback.dataset.hit='true';feedback.hidden=false;
    hud(true);scene.draw(game);
  },
  longSummary(){
    this.freeze();state='running';counts.hidden=hint.hidden=true;
    for(const id of Object.keys(C.worlds))for(const points of C.pointsByTier){
      const itemId=++game.id;game.score+=points;game.caught++;
      const e={type:'hit',runId,hero,world:id,mode:game.mode,rare:true,atMs:Date.now(),
        eventId:runId+'-test-'+itemId,points,itemId,caught:game.caught,score:game.score,misses:0};
      club=reduceClub(club,e,C);
    }
    store.saveClub(club);game.finish();result();
  },
  speed(){
    game.step=8;game.progress=80;
    game.deck=[25,5,10,3,1,25,5,10,3,1];game.readDeck=game.commit=null;
    game.rng=239049;
    const frame=()=>{
      if(!active())return;
      const head=game.items[0];
      if(head&&head.lane!==game.position)position(head.lane);
      requestAnimationFrame(frame);
    };requestAnimationFrame(frame);
  }
});
window.qa.sources=()=>[...world.images.keys()];
