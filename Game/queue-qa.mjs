import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const game=pathToFileURL(resolve(process.argv[2]||'five/index.html')).href+'?diagnostics';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const p=await browser.newPage({offline:true,viewport:{width:1440,height:810}});
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
const info=()=>p.evaluate(()=>inspectGame());
const shot=n=>p.screenshot({path:resolve('shots/queue-'+n+'.jpg'),quality:94,type:'jpeg'});
const key=k=>p.keyboard.press(k);
const brake=async()=>{await p.keyboard.down('Space');await p.waitForTimeout(650);await p.keyboard.up('Space');};
try{
 await p.goto(game);await p.click('#crash-start');
 await p.waitForTimeout(350);await shot('start');
 await p.keyboard.down('w');
 await p.waitForFunction(()=>inspectGame().state.street?.secondary>0,null,{timeout:6000});
 await p.keyboard.up('w');
 await shot('hit');
 await brake();
 const data=await info();
 console.log('queue',data.state.street,data.state.dents,data.traffic.wrecks.slice(0,3));
 assert(data.traffic.wrecks.filter(c=>!c.parked).length>=2);
 assert(data.state.dents.front>0);
 await p.keyboard.down('s');await p.waitForTimeout(1330);await p.keyboard.up('s');
 await brake();
 await p.mouse.move(490,410);
 await p.mouse.down({button:'right'});
 await p.mouse.move(820,410,{steps:5});
 await p.waitForTimeout(650);
 await shot('front');
 await p.mouse.up({button:'right'});
 await key('Escape');await shot('condition');
 await p.click('#recover');
 assert(!(await info()).state.dents);
 await p.keyboard.down('w');await p.waitForTimeout(1320);await p.keyboard.up('w');
 await brake();
 assert(!(await info()).state.dents);
 await key('Escape');await p.click('#recover');
 await key('Escape');await p.click('#assist');await p.click('#resume');
 await p.keyboard.down('w');await p.waitForTimeout(3850);await p.keyboard.up('w');
 const assist=(await info()).state;
 console.log('assist',assist.x,assist.speed,assist.dents);
 assert(assist.x<767.6&&assist.x>750&&!assist.dents);
 await key('Escape');await p.click('#recover');
 await p.evaluate(async()=>{
   const keys=new Set();
   const set=(code,down)=>{
     if(keys.has(code)===down)return;
     if(down)keys.add(code);else keys.delete(code);
     window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
   };
   const start=performance.now();
   while(performance.now()-start<7200){
     const {x,z,angle,speed}=inspectGame().state;
     if(x>782)break;
     const targetZ=1849.05-(x-745)*8.5/169.1-3.65;
     const desired=1.52057+Math.atan2(targetZ-z,8);
     set('KeyA',angle>desired+.064);set('KeyD',angle<desired-.064);
     set('KeyW',speed<10);
     await new Promise(requestAnimationFrame);
   }
   for(const code of keys)set(code,false);
 });
 const bypass=(await info()).state;
 console.log('bypass',bypass.x,bypass.z,bypass.dents);
 assert(bypass.x>773&&!bypass.dents);
 await p.click('#street-exit');
 assert.equal(await p.evaluate(()=>localStorage.getItem('beijing-old-city-campaign-v3')),null);
 await p.setViewportSize({width:390,height:844});await shot('menu');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#crash-start').getBoundingClientRect().bottom<innerHeight));
 assert.deepEqual(errors,[]);
 console.log('PASS queue, chain, recovery, braking, assistance, trial isolation and narrow menu');
} catch (e) {await shot('error');console.log((await info()).state);throw e;}
finally{await browser.close()}
