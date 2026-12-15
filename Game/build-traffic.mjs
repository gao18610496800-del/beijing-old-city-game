import {build} from 'esbuild';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,writeFile,copyFile,mkdir,readdir} from 'node:fs/promises';
const base=dirname(fileURLToPath(import.meta.url));
const live=true;
const out=resolve(base,'street-test');
await mkdir(out,{recursive:true});
for(const f of await readdir(resolve(base,'five'))) {
  if(f==='game.js')continue;
  await copyFile(resolve(base,'five',f),resolve(out,f));
}
await build({entryPoints:[resolve(base,'game-entry.js')],bundle:true,minify:true,format:'iife',
  define:{__STREET_TEST__:String(live)},outfile:resolve(out,'game.js'),logLevel:'info'});
if(live) {
  const notes=await readFile(resolve(base,'five','试玩说明.txt'),'utf8');
  await writeFile(resolve(out,'试玩说明.txt'),notes.replace('本版沿用五章主线存档','这个版本单独存档').replace('上版通关档从第三章继续，旧存档仍保留。','街头试玩使用独立存档。'));
  const html=await readFile(resolve(base,'index.html'),'utf8');
  await writeFile(resolve(out,'index.html'),html.replace('交车之前 · 北京老城','交车之前 · 北京街头试玩')
    .replace('北京老城</p>','北京老城 · 动态街道试玩</p>')
    .replace('街景按北京地图建模，','车流和行人由游戏模拟，'));
}
