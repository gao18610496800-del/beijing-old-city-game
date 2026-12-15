import { chromium } from 'playwright';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=dirname(fileURLToPath(import.meta.url));
const game=pathToFileURL(process.argv[2]||resolve(root,'five/index.html')).href+'?diagnostics';
const run=process.argv[3]||'merge';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const p=await browser.newPage({offline:true,viewport:{width:1366,height:768}});
const errors=[];
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message);});
p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
try {
 const state={mode:1,step:'receipt',role:{name:'程远',model:'m1'},x:800,z:1852.55,angle:1.32,carX:800,carZ:1852.55,carAngle:1.32,carY:0,speed:0};
 await p.addInitScript(s=>localStorage.setItem('beijing-old-city-campaign-v3',JSON.stringify({state:s,checkpoint:s})),state);
 await p.goto(game);
 await p.locator('#start').click({timeout:40000});
 await p.waitForTimeout(360);
 await p.screenshot({path:resolve(root,'shots',run+'-start.jpg'),quality:92,type:'jpeg'});
 await p.keyboard.down('w');
 await p.waitForTimeout(2820);
 await p.keyboard.up('w');
 const info=await p.evaluate(()=>inspectGame());
 console.log('Merging',run,info.state.x,info.state.z,info.state.speed);
 await p.screenshot({path:resolve(root,'shots',run+'-end.jpg'),quality:92,type:'jpeg'});
 assert.ok(info.state.x>814&&info.state.z<1849&&info.state.speed>6,'car should merge onto the main carriageway');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
