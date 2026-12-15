import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const path=fileURLToPath(new URL('./five-live.mjs',import.meta.url));
const test=readFileSync(path,'utf8');
const start=test.indexOf(" const read=()=>p.evaluate(");
if(start<0)throw Error('Missing end of chapter one');
const code=test.slice(0,start).replace('import.meta.url',JSON.stringify(import.meta.url)).replace("shots/finished-first.jpg","shots/live-first.jpg")
 .replace('logs.push([Math.round(x),Math.round(z)])','logs.push([Math.round(x),Math.round(z),Math.round(speed),Math.floor((performance.now()-start)/1000)])')
 .replace("clear();hold('Space',true);","const cut=inspectGame();logs.push(['near',cut.traffic.cars.filter(([,x,z])=>Math.hypot(x-cut.state.x,z-cut.state.z)<28)]);clear();hold('Space',true);")+
`
 await p.reload();
 await p.locator('#start').click();
 assert.equal(await p.evaluate(()=>inspectGame().state.step),'shop');
 console.log('PASS chapter two restored');
`+test.slice(test.lastIndexOf('} catch (error)'));
const {writeFileSync}=await import('node:fs');
writeFileSync(new URL('chapter-run.mjs',import.meta.url),code);
await import('./chapter-run.mjs');
