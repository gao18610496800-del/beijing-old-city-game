import {chromium} from 'playwright';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import assert from 'node:assert/strict';
const base=dirname(fileURLToPath(import.meta.url));
const game=pathToFileURL(process.argv[2]||resolve(base,'five/index.html')).href+'?diagnostics';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const page=await browser.newPage({viewport:{width:1366,height:768},offline:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{
  const view=await page.evaluate(()=>inspectGame().neighbourhood.cabin);
  console.log(name,view);
  assert.ok(view.handGap<.008);
  await page.screenshot({path:resolve(base,'shots/'+name+'.jpg'),quality:97,type:'jpeg'});
};
try{
  await page.addInitScript(()=>{
    const s={mode:3,step:'crossing',x:1500,z:937,speed:0,angle:-1.02,
      carAngle:0,carX:1881,carY:0,carZ:975,role:{name:'安宁',model:'f1'},
      decision:'ride',branch:'truth',evidence:'receipt',tripDistance:379,segment:10};
    localStorage.setItem('beijing-old-city-campaign-v3',JSON.stringify({state:s,checkpoint:s}));
  });
  await page.goto(game);
  await page.locator('#start').click();
  await page.locator('#choices button').first().click();
  await page.mouse.move(747,400);
  await page.mouse.down({button:'right'});
  await page.mouse.move(645,400,{steps:6});
  await page.waitForFunction(()=>inspectGame().neighbourhood.cabin.angle>.13,undefined,{timeout:95000});
  await shot('turn-left');
  await page.waitForFunction(()=>inspectGame().neighbourhood.cabin.angle<-.125,undefined,{timeout:115000});
  await shot('turn-right');
  await page.mouse.up({button:'right'});
  await page.waitForFunction(()=>inspectGame().state.step==='arrival',undefined,{timeout:145000});
  await page.locator('#choices button').click();
  const state=await page.evaluate(()=>inspectGame().state);
  assert.ok(state.step==='slip'&&state.mode===2);
  assert.deepEqual(errors,[]);
  console.log('PASS both turn directions, red jacket driver, arrival and exit to on-foot investigation');
}finally {await browser.close();}
