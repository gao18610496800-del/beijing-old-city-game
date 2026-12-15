import {chromium} from 'playwright';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=dirname(fileURLToPath(import.meta.url));
const game=pathToFileURL(process.argv[2]||resolve(root,'five/index.html')).href+'?diagnostics';
const b=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const ctx=await b.newContext({offline:true,viewport:{width:1366,height:768}});
const saved='beijing-old-city-campaign-v3',v2='beijing-old-city-role-preview-v2';
const errors=[];
let p;
const initial={x:1870,z:967,angle:3.14,carAngle:0,carX:1873,carZ:975,carY:0,mode:2,speed:0,role:{name:'陈曦',model:'m1'},evidence:'receipt',branch:'guarded',decision:'tell'};
async function open(data,key=saved) {
 if(p)await p.close();
 p=await ctx.newPage();
 p.setDefaultTimeout(30000);
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
 await p.addInitScript(({saved,key,data})=>{
   if(!sessionStorage.getItem('tested')) {
     localStorage.removeItem(saved);
     localStorage.setItem(key,JSON.stringify({state:data,checkpoint:data}));
     sessionStorage.setItem('tested','yes');
   }
 },{saved,key,data});
 await p.goto(game);
 await p.locator('#start').click();
}
const info=()=>p.evaluate(()=>inspectGame());
const click=async(sel)=>p.locator(sel).click();
async function choice(step,n=0){
 const data=await info();assert.equal(data.state.step,step);
 if(!await p.locator('#dialogue').isVisible()) {
   await p.locator('#act').waitFor({timeout:8000});
   await p.keyboard.press('e');
 }
 await p.locator('#choices button').nth(n).click();
}
async function shot(name) {
 await p.waitForTimeout(320);
 await p.screenshot({path:resolve(root,'shots/'+name+'.jpg'),quality:91,type:'jpeg'});
}
async function atStep(step,x,z,more={}) {
 await open({...initial,step,x,z,angle:Math.PI-.01,...more});
}
try {
 await open({...initial,step:'done',x:2117.7,z:821.7},v2);
 assert.equal((await info()).state.step,'phoneLin');
 await choice('phoneLin');
 assert.equal((await info()).state.step,'board');
 await choice('board');
 await p.waitForFunction(()=>inspectGame().state.tripDistance>33);
 await shot('passenger-save');
 await p.keyboard.press('Escape');
 const atPause=(await info()).state.tripDistance;
 await p.waitForTimeout(350);
 assert.equal((await info()).state.tripDistance,atPause);
 await click('#pause-home');
 await p.reload();await click('#start');
 await p.waitForFunction(d=>inspectGame().state.tripDistance>d,atPause);
 assert.equal((await info()).state.mode,3);
 console.log('PASS migrated v2 ending, switched to passenger seat, pause + reload at',atPause);
 await p.waitForFunction(()=>inspectGame().state.step==='crossing',undefined,{timeout:60000});
 await choice('crossing',0);
 await p.waitForFunction(()=>inspectGame().state.tripDistance>10);
 assert.equal((await info()).state.question,'time');
 await shot('detour-other');
 await atStep('slip',1382,1158,{hospital:true,question:'key'});
 await choice('slip',0);
 assert.match(await p.locator('#dialog-hint').innerText(),/批次/);
 await choice('slip',1);await choice('warn');
 assert.equal((await info()).state.held,true);
 await atStep('inspect',1379.4,1233,{hospital:true,batch:'042',held:true});
 await choice('inspect',0);
 assert.equal((await info()).state.step,'inspect');
 assert.match(await p.locator('#feedback').innerText(),/编号不符/);
 await atStep('inspect',1379.4,1245,{hospital:true,batch:'042',held:true});
 await choice('inspect',0);
 assert.ok((await info()).state.stopped);
 await atStep('coach',1380,1269,{stopped:true});
 await choice('coach',0);
 await choice('handoff');
 assert.ok((await info()).state.teamSafe);
 await atStep('dispatch',1383,1325,{rescue:'dispatch',stopped:true});
 await choice('dispatch',0);
 assert.match(await p.locator('#dialog-hint').innerText(),/随车教练/);
 await choice('dispatch',1);
 assert.ok((await info()).state.seats);
 console.log('PASS incorrect batch and vehicle recover, contact rescue, dispatch allocation and retry');
 for(const [index,confidant,z,label] of [[0,'family',1495,'那通回电'],[1,'partner',1542,'两个人的签名'],[2,'workers',1580,'最后一趟车']]) {
   await atStep('archive',1384,1448,{rescue:'contact',teamSafe:true,shared:true});
   await choice('archive',index);
   assert.equal((await info()).state.step,confidant);
   await atStep(confidant,1383,z-2,{confidant,teamSafe:true,shared:true});
   await choice(confidant);
   for(const responsibility of [0,1]) {
     await atStep('statement',1384,1609,{teamSafe:true,confidant,rescue:'contact',shared:true});
     await choice('statement',responsibility);
     const text=await p.locator('#lines').innerText();
     assert.ok(text.includes(responsibility?'未写完的那一页':label));
     if(!responsibility&&index===0)await shot('family-end');
     await choice('outcome');
     assert.equal((await info()).state.step,'done');
     assert.ok((await info()).state.completed);
   }
   console.log('PASS endings:',confidant);
 }
 await p.reload();await click('#start');
 assert.equal((await info()).state.step,'done');
 await p.keyboard.press('j');assert.match(await p.locator('#quest-steps').innerText(),/未写完的那一页/);
 assert.deepEqual(errors,[]);
 console.log('PASS final save free exploration and story review');
}finally{await b.close();}
