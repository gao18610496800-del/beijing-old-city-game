import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
global.window=global;
eval(readFileSync('five/city-data.js','utf8'));
const result=await build({stdin:{contents:"export * from './map.js';export * from './vehicle-contact.js'",resolveDir:process.cwd()},format:'esm',bundle:true,write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
m.prepareWorld();
function test({x,z=0,angle=0,v=0,speed=14,expect,label}) {
 const driver={mode:1,x:800,z:1846.2,speed,angle:Math.PI/2};
 const car={id:1,x:driver.x+x,z:driver.z+z,dx:Math.cos(angle),dz:Math.sin(angle),v};
 const solver=m.vehicleContact({cars:[car]});
 solver.drift(driver,.01);
 const result=solver.step(driver,.01);
 if(!expect){assert(!result);assert.equal(driver.speed,speed);return;}
 assert.ok(result?.includes(expect),[result,expect].join(' / '));
 assert.equal(driver.street.collisions,1);
 assert.ok(car.dents&&driver.dents);
 assert.notEqual(driver.speed,speed);
 if(label==='offset')assert(Math.abs(car.spin)>.05);
 for(let j=0;j<5;j++)solver.step(driver,.01);
 assert.equal(driver.street.collisions,1);
 console.log(label,result,'speed',driver.speed.toFixed(2),'spin',car.spin.toFixed(2));
}
test({x:4.44,v:4,expect:'追尾',label:'rear'});
test({x:4.4,angle:Math.PI,v:8,expect:'正面碰撞',label:'head'});
test({x:3.16,z:1.26,angle:Math.PI/2,v:2,expect:'侧撞',label:'offset'});
test({x:-4.41,speed:-5,expect:'车尾',label:'reverse'});
test({x:2.7,z:1.8,angle:-.12,v:5,expect:'擦碰',label:'brush'});
test({x:0,z:3.5,v:9,label:'parallel'});
console.log('PASS');
