import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const game=pathToFileURL(resolve(process.argv[2]||'five/index.html')).href+'?diagnostics';
const before=process.argv.includes('before');
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const p=await browser.newPage({offline:true,viewport:{width:1366,height:768}});
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
const info=()=>p.evaluate(()=>inspectGame());
const shot=n=>p.screenshot({path:resolve('shots/crash-'+n+'.jpg'),quality:96,type:'jpeg'});
try{
 await p.addInitScript(()=>{
   const key='beijing-old-city-campaign-v3';
   if(localStorage.getItem(key))return;
   const s={x:786,z:1863.65,angle:1.527,carX:786,carZ:1863.65,carAngle:1.527,carY:0,mode:1,speed:0,step:'receipt',role:{model:'m2',name:'周华'}};
   localStorage.setItem(key,JSON.stringify({state:s,checkpoint:s}));
 });
 await p.goto(game);
 await p.click('#start');
 await p.keyboard.down('w');
 await p.waitForTimeout(2780);
 await p.keyboard.up('w');
 const a=await info();
 await shot(before?'before':'after');
 console.log('parked',a.state.x,a.state.speed,a.state.street,a.state.dents,a.traffic?.wrecks?.slice(0,4));
 if(before){assert(!a.state.street?.collisions);assert(a.state.x<801);}
 else{
   assert(a.state.street.collisions>0);
   assert(a.state.dents.front>0);
   assert(a.traffic.wrecks.some(c=>c.parked&&c.x>804));
   await p.keyboard.down('Space');await p.waitForTimeout(650);await p.keyboard.up('Space');
   await p.keyboard.press('j');
   assert.match(await p.innerText('#quest-steps'),/车辆碰撞/);
   await p.keyboard.press('j');
   await p.reload();await p.click('#start');
   const b=await info();
   assert.equal(b.state.dents.front,a.state.dents.front);
   assert(b.traffic.wrecks.some(c=>c.parked&&c.x>804));
   assert(b.state.street.collisions>=a.state.street.collisions);
   await p.keyboard.down('s');await p.waitForTimeout(1350);await p.keyboard.up('s');
   assert((await info()).state.x<b.state.x-1);
   await p.keyboard.press('Escape');await p.click('#repair');
   assert.equal((await info()).state.dents,undefined);
   console.log('PASS dent, parked push, journal, saved car, reverse and repair');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
