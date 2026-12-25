import {readFile, mkdir, writeFile, rm, cp, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import C from './src/config.js';
import {validate,sharedFiles} from './src/resources.js';
import {fileURLToPath} from 'node:url';

process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const readJSON=async name=>JSON.parse(await readFile('assets/'+name+'.json','utf8'));
const model={art:await readJSON('manifest'), motion:await readJSON('ANIMATION_METADATA'),
  ui:await readJSON('ui/tokens'), audio:await readJSON('AUDIO_MANIFEST')};
const assets=await readdir('assets',{recursive:true,withFileTypes:true});
if(JSON.stringify(C)!==JSON.stringify(JSON.parse(await readFile('docs/CATCH.json'))))throw Error('Разные контракты');
for(const f of ['club.js','club.css'])await readFile('src/'+f);
for(const w of Object.keys(C.worlds)){
  const art=model.art.worlds[w];
  if(!art?.items||art.cover!==w+'/cover.webp'||!model.audio.events[w+'.music']||!model.audio.events[w+'.hit'])throw Error('Не хватает материалов '+w);

  const files=validate(model,w);
  const paths=new Set([...files,...sharedFiles(model.art),art.cover, ...Object.values(model.ui.files),model.ui.font.regular, model.ui.font.bold]);
  for(const entry of Object.values(model.audio.events)){
    paths.add(entry.file);
    if(entry.fallback) paths.add(entry.fallback.file);
  }
  for(const path of paths){
    if(path.startsWith('/')||! /^[a-z0-9_./-]+$/i.test(path)||path.includes('..')||path.startsWith('/')) throw Error('Invalid path '+path);
    if(!(await readFile('assets/'+path)).length) throw Error('Empty asset '+path);
  }
}
const digest=createHash('sha256');
for(const folder of ['assets','src']){
  const entries=folder==='assets'?assets:await readdir(folder,{recursive:true,withFileTypes:true});
  for(const file of entries.filter(x=>x.isFile()).map(x=>x.parentPath+'/'+x.name).sort()){
    digest.update(file).update(await readFile(file));
  }
}
const html=await readFile('index.html','utf8');
const rev='game-'+digest.update(await readFile('styles.css')).update(html).digest('hex').slice(0,14);
await rm('dist',{recursive:true,force:true});
await mkdir('dist/'+rev,{recursive:true});
for(const path of ['src','assets','styles.css']) await cp(path,'dist/'+rev+'/'+path,{recursive:true});
await writeFile('dist/index.html',html.replaceAll('="./','="./'+rev+'/'));
console.log('Catch v1.1.1 Трофеи • dist/index.html • '+rev);
