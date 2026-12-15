import {chromium} from 'playwright';
import {dirname, resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const root=dirname(fileURLToPath(import.meta.url));
const url=pathToFileURL(process.argv[2]||resolve(root,'play/index.html')).href+'?diagnostics';
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']});
const ctx=await browser.newContext({viewport:{width:1366,height:768},offline:true});
const errors=[];
const key='beijing-old-city-story-v1';
const prior={x:1150,z:1841,angle:1.57,carX:1150,carZ:1841,carY:0,carAngle:1.57,mode:1,speed:0,step:'receipt',branch:'',decision:''};
async function openFrom(state) {
  const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,state})=>{
    if(!sessionStorage.getItem('seeded')) {
      localStorage.removeItem('beijing-old-city-role-preview-v2');
      localStorage.removeItem('beijing-old-city-campaign-v3');
      localStorage.setItem(key,JSON.stringify({state,checkpoint:state}));
      sessionStorage.setItem('seeded','yes');
    }
  },{key,state});
  await page.goto(url);
  await page.locator('#start:enabled').waitFor({timeout:45000});
  return page;
}
async function snap(p,n) {
  await p.waitForTimeout(400);
  await p.screenshot({path:resolve(root,'shots',n+'.jpg'),type:'jpeg',quality:92});
}
async function invoke(p) {
  await p.keyboard.press('e');
  await p.locator('#dialogue').waitFor({timeout:5000});
}
const inspect=p=>p.evaluate(()=>window.inspectGame());
try {
  let page=await openFrom({...prior,step:'yard'});
  await page.locator('#start').click();
  assert.match(await page.locator('#role-title').textContent(),/补建/);
  await page.locator('#role-cancel').click();
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).state.role,key),undefined);
  await page.locator('#start').click();
  await page.locator('[data-style="2"]').click();
  await page.locator('#role-name').fill('程远');
  await page.locator('#role-accept').click();
  await page.waitForFunction(()=>inspectGame().neighbourhood.actor==='m2');
  let data=await inspect(page);
  assert.equal(data.state.x,1150);
  assert.equal(data.state.step,'yard');
  assert.equal(data.state.role.name,'程远');
  console.log('PASS fixture old save passed through editor, original location and mission preserved');
  const [x,z]=data.checkpoints.receipt;
  await page.close();
  const role={name:'程远',model:'m2'};
  page=await openFrom({...prior,role,mode:2,x:x-2.25,z:z-2.45,angle:Math.PI-.74});
  await page.locator('#start').click();
  await snap(page,'desk');
  await invoke(page);
  assert.match(await page.locator('#lines').innerText(),/程远/);
  await snap(page,'receipt');
  await page.locator('#choices button').click();
  assert.equal((await inspect(page)).state.evidence,'receipt');
  await page.keyboard.press('j');
  assert.match(await page.locator('#quest-steps').innerText(),/钥匙暂由周野保管/);
  await page.keyboard.press('j');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>inspectGame().state.x>1377.5,undefined,{timeout:8000});
  await page.keyboard.up('w');
  await page.waitForTimeout(250);
  await snap(page,'family');
  await invoke(page);
  await page.locator('#choices button').first().click();
  let outcome=await inspect(page);
  assert.equal(outcome.state.step,'shop');
  assert.equal(outcome.state.branch,'truth');
  assert.equal(outcome.state.evidence,'receipt');
  await page.reload();
  await page.locator('#start').click();
  outcome=await inspect(page);
  assert.equal(outcome.state.evidence,'receipt');
  assert.equal(outcome.state.step,'shop');
  await page.keyboard.press('j');
  assert.match(await page.locator('#quest-steps').innerText(),/钥匙照片/);
  console.log('PASS at-location scenario: recovered receipt, walked to Lin Ran, reached second chapter, evidence retained');
  await page.close();
  page=await openFrom({...prior,step:'done',role,branch:'guarded',decision:'tell'});
  await page.locator('#restart').click();
  page.once('dialog',d=>d.dismiss());
  await page.locator('#role-accept').click();
  await page.locator('#role-cancel').click();
  await page.locator('#start').click();
  assert.equal((await inspect(page)).state.step,'phoneLin');
  assert.equal((await inspect(page)).state.decision,'tell');
  assert.equal((await inspect(page)).state.role.name,'程远');
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  assert.match(await page.locator('#quest-steps').innerText(),/许成/);
  await page.keyboard.press('j');
  await page.keyboard.press('Escape');
  await page.locator('#pause-home').click();
  await page.setViewportSize({width:390,height:844});
  await page.locator('#restart').click();
  await page.locator('[data-sex="f"]').click();
  await snap(page,'mobile');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log('PASS cancel new game keeps previous ending choice, continued into third chapter, quest review and 390 wide layout');
}finally {await browser.close();}
