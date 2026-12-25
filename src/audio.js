import {url} from './resources.js';

export function musicSources(event,aac) {
  return [aac && event.file,event.fallback?.file].filter(Boolean);
}
export class Sound {
  constructor(settings) {
    this.settings=settings;
    this.ctx=null;
    this.id=null;
    this.events={};
    this.cache=new Map();
    this.offsets={};
    this.nodes=new Set();
    this.track=null;
    this.live=false;
    this.muted=false;
    this.background=false;
    this.epoch=0;
    this.aac=!!document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"');
  }
  bind(events,id) {
    this.pause();
    this.events=events;
    if(id!==this.id) {
      for(const k of this.cache.keys())if(events[k]?.world===this.id)this.cache.delete(k);
    }
    this.id=id;
  }
  unlock() {
    if(this.background||this.muted||(!this.settings.sfx&&!this.settings.music))return;
    try {
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      if(!this.ctx){
        try{this.ctx=new Context({latencyHint:'interactive'});}
        catch{this.ctx=new Context();}
      }
      if(this.ctx.state!=='running')this.ctx.resume().catch(()=>{});
    } catch { /* Silent play is supported. */ }
  }
  async decode(event) {
    const paths=event.loop?musicSources(event,this.aac):[event.file];
    for(const path of paths) {
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),9000);
      try {
        const response=await fetch(url(path),{signal:controller.signal});
        if(!response.ok)continue;
        const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());
        if(buffer.duration>0)return buffer;
      } catch { /* Try the alternate encoding, if supplied. */ }
      finally {clearTimeout(timeout);}
    }
    return null;
  }
  buffer(key) {
    if(!this.ctx||!this.events[key])return Promise.resolve(null);
    if(!this.cache.has(key)) {
      const task=this.decode(this.events[key]);
      this.cache.set(key,task);
      task.then(buf=>{
        if(!buf&&this.cache.get(key)===task)this.cache.delete(key);
      });
    }
    return this.cache.get(key);
  }
  prepare(fresh=false) {
    this.pause();
    if(fresh)this.offsets={};
    this.unlock();
    if(!this.ctx||this.muted)return;
    if(this.settings.music)this.buffer(this.id+'.music');
    if(this.settings.sfx) {
      for(const [key,e] of Object.entries(this.events))
        if(e.bus==='sfx'&&(e.world==='shared'||e.world===this.id))this.buffer(key);
    }
  }
  source(buffer,level) {
    const source=this.ctx.createBufferSource(), gain=this.ctx.createGain();
    source.buffer=buffer; gain.gain.value=level;
    source.connect(gain);gain.connect(this.ctx.destination);
    source.onended=()=>{
      this.nodes.delete(source);
      source.disconnect();gain.disconnect();
    };
    return source;
  }
  async fx(name,points=1) {
    if(!this.settings.sfx||this.muted||this.background||!this.ctx)return;
    const token=this.epoch, when=performance.now();
    const special=this.events['rare'+points]&&'rare'+points;
    const key=name==='hit'?(special||this.id+'.hit'):name;
    const decoded=await this.buffer(key);
    if(!decoded||this.epoch!==token||this.muted||this.background||!this.settings.sfx||
      this.ctx.state!=='running'||performance.now()-when>400)return;
    if(this.nodes.size>=6) {
      const oldest=this.nodes.values().next().value;
      oldest.stop();this.nodes.delete(oldest);
    }
    const source=this.source(decoded,this.events[key].gain);
    this.nodes.add(source);source.start();
  }
  async start() {
    this.live=true;
    if(!this.ctx||this.muted||this.background||!this.settings.music||this.track)return;
    const key=this.id+'.music', token=this.epoch;
    const buffer=await this.buffer(key);
    if(!buffer||token!==this.epoch||this.track||!this.live||this.muted||this.background||!this.settings.music)return;
    const e=this.events[key];
    const end=Math.min(buffer.duration,e.loopEndMs/1000);
    const offset=(this.offsets[this.id]||0)%end;
    const node=this.source(buffer,e.gain);
    node.loop=true;node.loopStart=e.loopStartMs/1000;node.loopEnd=end;
    this.track={node,end,origin:this.ctx.currentTime-offset};
    node.start(0,offset);
  }
  silence() {
    this.epoch++;
    if(this.track) {
      const {node,origin,end}=this.track;
      this.offsets[this.id]=(this.ctx.currentTime-origin)%end;
      node.stop();this.track=null;
    }
    for(const node of this.nodes)node.stop();
    this.nodes.clear();
  }
  pause() {this.live=false;this.silence();}
  toggle() {
    this.muted=!this.muted;
    this.silence();
    if(!this.muted) {this.unlock();if(this.live)this.start();}
  }
  sleep() {
    this.background=true;
    this.pause();
    if(this.ctx?.state==='running')this.ctx.suspend().catch(()=>{});
  }
}
