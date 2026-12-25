import test from 'node:test';import assert from 'node:assert/strict';
globalThis.location={pathname:'/demo/catch/index.html'};globalThis.matchMedia=()=>({matches:false});
let values=new Map();let blocked=false;
globalThis.localStorage={getItem:k=>{if(blocked)throw Error('blocked');return values.get(k)},setItem:(k,v)=>{if(blocked)throw Error('blocked');values.set(k,v)}};
const {storage}=await import('../src/storage.js');
test('T11 per hero records, strict improvement, isolated folder, shared index URL',()=>{let x=storage(()=>{});assert.equal(x.record('V',0),false);assert.equal(x.record('V',12),true);assert.equal(x.record('V',12),false);assert.equal(x.record('V',10),false);assert.equal(x.record('A',3),true);x.data.world='M';x.save();location.pathname='/demo/catch/';x=storage(()=>{});assert.equal(x.best('V'),12);assert.equal(x.best('A'),3);assert.equal(x.data.world,'M')})
test('T11 blocked read/write, one warning and memory records',()=>{blocked=true;let n=0,x=storage(()=>n++);assert.equal(x.data.hero,'V');assert.equal(x.record('A',4),true);assert.equal(x.best('A'),4);x.save();assert.equal(n,1);blocked=false})
test('T11 corrupted fields safely default, good fields survive',()=>{const key=[...values.keys()][0];values.set(key,JSON.stringify({hero:'wrong',world:'M',music:false,mode:'other',records:{'V:classic:v1-engine-b1':18,'A:classic:v1-engine-b1':-4}}));const x=storage(()=>{});assert.equal(x.data.hero,'V');assert.equal(x.data.world,'M');assert.equal(x.data.music,false);assert.equal(x.best('V'),18);assert.equal(x.best('A'),0)})
test('T11 cross-tab maximum, older balance namespace and subfolder isolation',()=>{
  const key='catch:/nested/b/:v1';
  values.set(key,JSON.stringify({records:{'A:classic:v0':170,'V:classic:v1-engine-b1':10}}));
  const x=storage(()=>{},'/nested/b/'), y=storage(()=>{},'/nested/b/index.html');
  assert.equal(x.best('A'),0);
  assert.equal(x.record('V',91),true);assert.equal(y.record('V',12),false);
  assert.equal(y.best('V'),91);y.save();
  assert.equal(JSON.parse(values.get(key)).records['A:classic:v0'],170);
  assert.equal(storage(()=>{},'/nested/c/').best('V'),0);
});
