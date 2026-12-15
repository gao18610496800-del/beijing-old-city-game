import { copyFile, readFile, writeFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';

const root=dirname(fileURLToPath(import.meta.url));
const out=resolve(root,'five');
const source=resolve(root,'../street-release');
await mkdir(out,{recursive:true});
const oldText=await readFile(resolve(source,'试玩说明.txt'),'utf8');
const guide=(await readFile(resolve(root,'街头试玩.txt'),'utf8')).replace('这个版本单独存档','本版沿用五章主线存档');
const notes=guide+'\n\n'+await readFile(resolve(root,'五章说明.txt'),'utf8');
await writeFile(resolve(out,'试玩说明.txt'),notes+'\n\n'+oldText.slice(oldText.indexOf('这版的建模范围')).replace(/目前可玩前两章和自由探索。第三至第五章、/,''));
for(const filename of ['materials.js','city-data.js','shops.js','car.js','LICENSE','材质来源.txt']) {
  await copyFile(resolve(source,filename),resolve(out,filename));
}
for(const filename of ['index.html','game.css','Rocketbox-LICENSE.txt']) {
  await copyFile(resolve(root,filename),resolve(out,filename));
}
const read=name=>readFile(resolve(root,'media',name));
const models=[
  ['m1','Male_Adult_10','m024'],['m2','Male_Adult_07','m013'],
  ['f1','Female_Adult_07','f007'],['f2','Female_Adult_05','f005'],
  ['m3','Male_Adult_02','m003'],['m4','Male_Adult_09','m017'],
  ['f3','Female_Adult_08','f008'],['f4','Female_Adult_09','f009'],
];
const cast={models:{},motion:{m:{},f:{}}};
for(const [key,id,prefix] of models) {
  const files={};
  for(const map of ['body','head','opacity']) {
    files[map]='data:image/webp;base64,'+(await read(prefix+'_'+map+'_color.webp')).toString('base64');
  }
  cast.models[key]={actor:(await read(id+'.fbx')).toString('base64'),files};
}
const actionFiles={idle:'idle_breathe_01',walk:'walk_neutral_01',run:'run_slow_01',sit:'sit_chair_breathe_01'};
for(const sex of ['m','f']) {
  for (const [name,src] of Object.entries(actionFiles)) {
    const bytes=await read(sex+'_'+src+'.max.fbx');
    const scene=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    const [clip]=scene.animations;
    const tracks=[];
    for(const t of clip.tracks) {
      if(!t.name.startsWith('Bip01')||(!t.name.endsWith('.quaternion')&&t.name!=='Bip01.position'))continue;
      if(/Nub|Footsteps|Finger|Tongue|Eye|Lip|Jaw|Mouth|Cheek|Brow|Chin|Nose|Teeth/i.test(t.name))continue;
      const kind=t.name==='Bip01.position'?'pos':'rot';
      if(kind==='pos') {
        const initial=t.values[1];
        for(let i=0;i<t.values.length;i+=3) {
          t.values[i]=0;t.values[i+2]=0;
          if(name!=='sit')t.values[i+1]-=initial;
        }
      }
      t.optimize();
      tracks.push({kind,name:t.name,times:Array.from(t.times,x=>+x.toFixed(5)),values:Array.from(t.values,x=>+x.toFixed(6))});
    }
    cast.motion[sex][name]={duration:clip.duration,tracks};
  }
}
await writeFile(resolve(out,'cast.js'),'window.CAST='+JSON.stringify(cast)+';\n');
await build({entryPoints:[resolve(root,'game-entry.js')],bundle:true,minify:true,format:'iife',outfile:resolve(out,'game.js'),logLevel:'info'});
