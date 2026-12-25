export const KEYMAP={KeyQ:'LT',KeyW:'RT',KeyA:'LB',KeyS:'RB'};

export function attachInput(buttons,actions) {
  const contacts=new Map();
  function release(e) {
    const target=contacts.get(e.pointerId);
    if(!target)return;
    contacts.delete(e.pointerId);
    if(![...contacts.values()].includes(target))target.classList.remove('down');
  }
  for(const [lane,el] of Object.entries(buttons)){
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0||!actions.active())return;
      e.preventDefault();
      if(actions.doubleTap(e))return;
      contacts.set(e.pointerId,el);
      try{el.setPointerCapture(e.pointerId);}catch{}
      el.classList.add('down');actions.select(lane);
    });
    el.addEventListener('lostpointercapture',release);
    el.addEventListener('click',e=>{
      // Keyboard and assistive activation only. Pointers are handled on first contact.
      if(e.detail===0&&actions.active())actions.select(lane);
    });
    el.addEventListener('contextmenu',e=>e.preventDefault());
  }
  document.addEventListener('pointerup',release,true);
  document.addEventListener('pointercancel',release,true);
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return;
    if(e.repeat&&['Enter','Space','Escape',...Object.keys(KEYMAP)].includes(e.code)) {
      e.preventDefault();return;
    }
    if(!actions.active())return;
    if(e.code==='Escape') {
      e.preventDefault();actions.pause();
    }else if(KEYMAP[e.code]){
      e.preventDefault();actions.select(KEYMAP[e.code]);
    }
  });
  return ()=>{
    for(const el of contacts.values())el.classList.remove('down');
    contacts.clear();
  };
}
