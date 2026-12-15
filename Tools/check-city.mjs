import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir=new URL('../Unreal/Content/CityData/',import.meta.url);
const load=f=>readFileSync(new URL(f,dir));
const json=f=>JSON.parse(load(f+'.json'));
const m=json('manifest'),story=json('story'),b=json('buildings'),roads=json('roads');
assert.equal(m.areaKm2,64.2);assert.equal(m.tileMetres,220);
assert.equal(m.playableRoads,10415);assert.equal(m.buildings,77550);assert.equal(m.shops,1643);
assert.equal(roads.length,11201);assert.equal(json('shops').length,1643);
assert.equal(b.length,m.buildings);
const tiles=new Map(m.tiles.map(t=>[t.key,t]));
assert.equal(tiles.size,m.tiles.length);
for(const r of b){assert(tiles.has(r[2])&&Number.isFinite(r[5]));if(r[4]==='unknown')assert.equal(r[3],null);}
assert.equal(b.filter(r=>r[6]).length,13);
assert.equal(b.find(r=>r[0]==='w478339730')[5],14);
const mesh=name=>{
  const buf=load(name+'.bjc');assert.equal(buf.toString('ascii',0,4),'BJC1');
  let n=0,i=4,min=Infinity,max=-Infinity;
  while(i<buf.length){
    const kind=buf.readInt32LE(i),count=buf.readInt32LE(i+4);i+=8;
    assert(kind>=0&&kind<=12&&count>0&&count%3===0&&i+20*count<=buf.length);
    for(let j=0;j<count;j++,i+=20){
      for(let k=0;k<20;k+=4)assert(Number.isFinite(buf.readFloatLE(i+k)));
      const x=buf.readFloatLE(i);
      min=Math.min(min,x);max=Math.max(max,x);
    }
    n+=count/3;
  }
  assert.equal(i,buf.length);
  return {n,length:max-min};
};
for(const t of m.tiles)assert.equal(mesh(t.name).n,t.triangles);
assert(Math.abs(mesh('player').length-454)<.001);
assert.equal(mesh('player').n,m.carTriangles);
let d=0;
for(const [i,p] of m.route.entries()){
  const key=p.map(c=>Math.floor(c/22000)).join(',');
  assert(tiles.get(key)?.triangles>0);
  if(i)d+=Math.hypot(p[0]-m.route[i-1][0],p[1]-m.route[i-1][1])/100;
}
assert(d>600&&d<630);
assert.deepEqual(m.spawn,m.route[0]);
const visited=new Set(),endings=new Set();
function walk(id) {
  if(visited.has(id))return;
  visited.add(id);
  const node=story[id];
  assert.equal(node.id,id);
  if(node.step==='outcome')endings.add(node.lines[0]);
  if(node.step!=='done')assert(node.choices.some(c=>c.next!==id));
  if(['ride','detour'].includes(node.step))assert(node.travel.length>=2);
  for(const c of node.choices)walk(c.next);
}
walk(0);
assert.equal(visited.size,story.length);
assert.equal(endings.size,4);
assert.equal(new Set(story.map(s=>s.step)).size,25);
console.log('PASS',m.tiles.length,'tiles',m.tiles.reduce((a,t)=>a+t.triangles,0),'triangles',d.toFixed(1),'m route',story.length,'states',endings.size,'endings');
