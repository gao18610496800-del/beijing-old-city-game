import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
global.window=global;
eval(readFileSync('five/city-data.js','utf8'));
const result=await build({stdin:{contents:"export * from './map.js'; export * from './street-life.js'",resolveDir:process.cwd()},format:'esm',bundle:true,write:false});
const m=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
m.prepareWorld();
if(process.argv.includes('--walk')){
 for(let z=1644;z<1744;z+=5){
 const spots=[];
 for(let x=1375;x<1388;x+=.5)if(m.streetWalkable(x,z))spots.push(x);
 console.log(z,spots[0],spots.at(-1));
 }
}
for(let x=774;x<841;x+=2)for(let z=1847;z<1857;z+=.1)assert(m.passable(x,z,1),[x,z].join());
for(const p of [[803,1862.9],[1397,1688],[1415.7,1675],[1094,1839]])assert(!m.passable(...p,1));
for(const [x,z] of [[800,1852.55],[1405.4,1644],[1407,1740],[925,1839],[-1900,950],[2400,-1700],[-1193,-2645],[1255,-3200],[2692,1740]]) {
 const road=m.nearestRoad(x,z,1);
 const [px,pz]=road.point;
 const s={x:px,z:pz,angle:1.54,mode:1,carX:px,carZ:pz};
 const a=m.streetLife();
 const start=performance.now();
 a.advance(s,0);
 const ms=performance.now()-start;
 const before=a.stats();
 if(x===1405.4&&process.argv.includes('--walk'))console.log(before.people.filter(p=>p[1]<1388));
 const kinds={};
 for(const r of a.people)kinds[r.kind]=(kinds[r.kind]||0)+1;
 let movingCross=false;
 for(let i=0;i<(x===1405.4?1550:300);i++){
  a.advance(s,1/30);
  movingCross||=a.people.some(p=>p.kind==='cross'&&p.moving);
 }
 console.log(x,road.edge.name,px,pz,ms.toFixed(1),before.cars.length,'->',a.cars.length,kinds,'crossing',movingCross);
 if(x===1405.4){
   assert(movingCross&&kinds.wait>=2);
   assert(before.people.filter(([k,x,z])=>k==='walk'&&x<1385&&x>1376&&z>1659&&z<1715).length>=3);
 }
 if(x===800)assert(kinds.wait>=2);
 assert.ok(before.cars.length>0&&before.people.length>0);
 assert(a.cars.some(c=>c.v>1)&&a.people.some(p=>p.moving));
 for(const c of a.cars) {
   const dir=c.l.edge.direction;
   assert(!dir||dir===(c.l.reverse?-1:1));
 }
}
const a=m.streetLife(),s={mode:1,x:800,z:1852.55,carX:800,carZ:1852.55,angle:Math.PI/2,speed:14};
a.advance(s,0);
const stop=a.cars[0];
Object.assign(stop,{x:s.x+5,z:s.z,v:0,dx:1,dz:0});
assert.equal(a.safeSpeed(s),0);
assert(a.obstructs(s,800.2,s.z));
assert(!a.obstructs(s,799.8,s.z));
console.log('PASS road seam, barriers, traffic direction, walking, crossing, stops, braking and reverse');
for(const fps of [30,60,120]) {
  const sim=m.streetLife();
  sim.advance(s,0);
  for(const car of sim.cars)car.v=0;
  const snapshot=sim.stats();
  for(let t=0;t<fps*2;t++)sim.advance(s,1/fps);
  const moved=sim.cars.filter(c=>snapshot.cars.some(([i,x,z])=>c.id===i&&Math.hypot(x-c.x,z-c.z)>2)).length;
  assert(moved>=20,'vehicle restart at '+fps+' fps');
  console.log('PASS from rest',fps,moved);
}
