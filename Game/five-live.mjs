import {chromium} from 'playwright';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=dirname(fileURLToPath(import.meta.url));
const target=process.argv[2]||resolve(root,'five/index.html');
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const p=await b.newPage({offline:true,viewport:{width:1152,height:720}});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto(pathToFileURL(target).href+'?diagnostics');
 await p.locator('#start').click();
 await p.locator('[data-sex="f"]').click();
 await p.locator('#role-name').fill('陈晨');
 await p.locator('#role-accept').click();
 await p.locator('#choices button').first().click();
 const steps=await p.evaluate(async()=>{
   const route=inspectGame().currentRoute;
   const logs=[];
   const down=new Set();
   function hold(code,pressed) {
     if(pressed===down.has(code))return;
     if(pressed)down.add(code); else down.delete(code);
     window.dispatchEvent(new KeyboardEvent(pressed?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
   }
   function clear(){for(const key of down)hold(key,false);}
   function centerAt(x) {
     for(let i=1;i<route.length;i++) {
       const a=route[i-1],b=route[i];
       if(x>b[0])continue;
       const t=Math.max(0,(x-a[0])/(b[0]-a[0]));
       return a[1]+(b[1]-a[1])*t;
     }
     return route.at(-1)[1];
   }
   const start=performance.now();
   let passed=0;
   while(performance.now()-start<81000) {
     const state=inspectGame().state;
     const {x,z,angle,speed}=state;
     if(x>=1371.8)break;
     const aim=Math.min(1380,x+(x>1355?7:15));
     const heading=Math.atan2(aim-x,z-centerAt(aim));
     const delta=Math.atan2(Math.sin(heading-angle),Math.cos(heading-angle));
     const expected=x>1355?4:x>1320?8:17;
     hold('KeyW',speed<expected);
     hold('KeyA',delta<-.035);
     hold('KeyD',delta>.035);
     if(x>passed) {logs.push([Math.round(x),Math.round(z)]);passed=x+50;}
     await new Promise(requestAnimationFrame);
   }
   clear();hold('Space',true);
   while(Math.abs(inspectGame().state.speed)>.28)await new Promise(requestAnimationFrame);
   clear();
   return [logs,inspectGame().state];
 });
 console.log(JSON.stringify(steps));
 assert.ok(steps[1].x>1365,'approach parking point');
 await p.keyboard.press('f');
 for (const [step,action] of [['receipt','收好原件，去找林冉'],['yard','如实说我见过那辆车，问她要钥匙照片']]) {
   const result=await p.evaluate(async()=>{
     const start=performance.now(),held=new Set();
     const change=(code,on)=>{
       if(held.has(code)===on)return;
       if(on)held.add(code);else held.delete(code);
       window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
     };
     while(performance.now()-start<15000){
       const {state,target}=inspectGame();
       const dx=target.position[0]-state.x,dz=target.position[1]-state.z;
       if(Math.hypot(dx,dz)<2.6)break;
       const diff=Math.atan2(dx,-dz)-state.angle;
       const offset=Math.atan2(Math.sin(diff),Math.cos(diff));
       change('KeyA',offset<-.07);change('KeyD',offset>.07);change('KeyW',Math.abs(offset)<.48);
       await new Promise(requestAnimationFrame);
     }
     for(const c of held)change(c,false);
     return inspectGame().state;
   });
   assert.equal(result.step,step);
   await p.locator('#act').waitFor({timeout:3000});
   await p.keyboard.press('e');
   await p.getByRole('button',{name:action,exact:true}).click();
 }
 assert.equal(await p.evaluate(()=>inspectGame().state.step),'shop');
 await p.keyboard.press('j');
 await p.screenshot({path:resolve(root,'shots/finished-first.jpg'),quality:92,type:'jpeg'});
 assert.deepEqual(errors,[]);
 console.log('PASS continuous first chapter on clean profile: drove to handover, walked, took document, spoke to Lin, reached chapter 2.');
await p.keyboard.press('j');
 const read=()=>p.evaluate(()=>inspectGame());
 async function choose(step,button=0) {
   const info=await read();
   assert.equal(info.state.step,step);
   if(!(await p.locator('#dialogue').isVisible())) {
     await p.locator('#act').waitFor({timeout:4000});
     await p.keyboard.press('e');
   }
   await p.locator('#choices button').nth(button).click({timeout:8000});
   console.log(step,'->',(await read()).state.step);
 }
 const shot=async n=>{await p.waitForTimeout(300);await p.screenshot({path:resolve(root,'shots/'+n+'.jpg'),quality:91,type:'jpeg'});};
 async function walk(step,stopDistance=2.65,direct=false) {
   const info=await read();
   assert.equal(info.state.step,step);
   const route=[];
   if(!direct)for(let i=1;i<info.currentRoute.length;i++) {
     const a=info.currentRoute[i-1],b=info.currentRoute[i];
     const count=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/7);
     for(let j=1;j<=count;j++)route.push([a[0]+(b[0]-a[0])*j/count,a[1]+(b[1]-a[1])*j/count]);
   }
   route.push(info.target.position);
   const stream=await p.evaluate(async({route,stopDistance})=>{
     const held=new Set();
     const setKey=(code,on)=>{
       if(held.has(code)===on)return;
       if(on)held.add(code);else held.delete(code);
       window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code,bubbles:true,cancelable:true}));
     };
     const elapsed=performance.now();
     let progress=elapsed,min=Infinity,index=0;
     setKey('ShiftLeft',true);
     while(index<route.length&&performance.now()-progress<6800) {
       const state=inspectGame().state;
       const [x,z]=route[index];
       const dx=x-state.x,dz=z-state.z,d=Math.hypot(dx,dz);
       if(d<(index===route.length-1?stopDistance:1.0)) {
         index++;min=Infinity;progress=performance.now();continue;
       }
       if(d<min-.22){progress=performance.now();min=d;}
       const diff=Math.atan2(dx,-dz)-state.angle;
       const yaw=Math.atan2(Math.sin(diff),Math.cos(diff));
       setKey('KeyA',yaw<-.092);setKey('KeyD',yaw>.092);setKey('KeyW',Math.abs(yaw)<.38);
       await new Promise(requestAnimationFrame);
     }
     for(const code of held)setKey(code,false);
     const {x,z}=inspectGame().state;
     return {index,count:route.length,next:route[index],x,z,seconds:Math.floor((performance.now()-elapsed)/1000)};
   },{route,stopDistance});
   console.log('WALK',step,JSON.stringify(stream));
   await p.waitForTimeout(250);
   if(stream.index<stream.count){await shot('blocked-'+step);throw Error('Blocked at '+step);}
 }
 await walk('shop');
 await choose('shop');
 await walk('friend');
 await choose('friend');
 await walk('board',4,true);
 await choose('board');
 await shot('passenger');
 await p.waitForFunction(()=>inspectGame().state.step==='crossing',undefined,{timeout:75000});
 await choose('crossing',1);
 await p.waitForTimeout(1400);
 await p.keyboard.press('c');
 await shot('detour');
 await p.waitForFunction(()=>inspectGame().state.step==='arrival',undefined,{timeout:185000});
 await choose('arrival');
 await walk('slip',2.8,true);
 await choose('slip',1);await choose('warn');
 await walk('inspect',3,true);
 await shot('bus-check');
 await choose('inspect');
 await walk('coach',3,true);
 await choose('coach',1);
 await walk('dispatch',2.6,true);
 await choose('dispatch',1);
 await walk('handoff',3,true);
 await choose('handoff');
 await walk('archive');
 await choose('archive',1);
 await walk('partner');
 await choose('partner');
 await walk('statement');
 await choose('statement',0);
 await shot('resolution');
 await choose('outcome');
 assert.equal((await read()).state.completed,true);
 await p.reload();await p.locator('#start').click();
 assert.equal((await read()).state.step,'done');
 await p.keyboard.press('j');
 await shot('last-page');
 assert.deepEqual(errors,[]);
 console.log('PASS: chapter one to end, true regular inputs and one continuous saved game.');
} catch (error) {
 console.log(await p.evaluate(()=>JSON.stringify(inspectGame().state)));
 await p.screenshot({path:resolve(root,'shots/campaign-failure.jpg'),type:'jpeg',quality:92});
 throw error;
} finally {await b.close();}

