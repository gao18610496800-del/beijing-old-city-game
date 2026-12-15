import {build} from 'esbuild';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {MeshBasicMaterial,Matrix4,Vector3,Quaternion,Box3} from 'three';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(root,'Unreal/Content/CityData');
mkdirSync(out,{recursive:true});
globalThis.window=globalThis;
for(const name of ['city-data','shops','car','materials'])
  await import(new URL('../street-release/'+name+'.js',import.meta.url));
const built=await build({stdin:{contents:['urban','ciqikou','story','map','campaign','parking']
  .map(name=>"export * from './Game/"+name+".js'").join(';'),resolveDir:root},format:'esm',bundle:true,write:false});
const game=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));
game.prepareWorld();game.prepareStory();
const w=game.world,grid=game.buildingCells(()=>false);
const size=220,cell=(x,y)=>Math.floor(x/size)+','+Math.floor(y/size);
const save=(name,data)=>writeFileSync(resolve(out,name),data);
const json=(name,x)=>save(name,JSON.stringify(x));
const cm=p=>p.map(v=>Math.round(v*100));
const start=game.scenes.call.target.position;
const route=game.getRoute(start,game.scenes.receipt.target.position,1);
assert(route.length>=3);
const tiles=new Map();
function tile(x,y){
  const key=cell(x,y);
  if(!tiles.has(key))tiles.set(key,[]);
  return tiles.get(key);
}
function ribbon(a,b,width,height,id,off=0){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  if(len<.04)return;
  const point=(t,s)=>[100*(a[0]+dx*t-dy*(s+off)/len),100*(a[1]+dy*t+dx*(s+off)/len),height,s/6,t*len/6];
  const l=point(0,-width/2),r=point(0,width/2),u=point(1,-width/2),v=point(1,width/2);
  const bucket=tile((a[0]+b[0])/2,(a[1]+b[1])/2);
  (bucket[id]??=[]).push(...l,...r,...v,...l,...v,...u);
}
let ground=0;
for(const [way,kind,name,width,direction,mode,pts,ids,layer,lanes] of w.roads){
  if(layer!==0)continue;
  ground++;
  const motor=mode&1;
  const h=motor?1+Math.min(1,width/25)+(Number(way)%17)*.015:.45;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],len=game.distance(a,b);
    const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    const n=Math.max(1,Math.ceil(len/90));
    for(let j=0;j<n;j++)ribbon(at(j/n),at((j+1)/n),width,h,motor?4:5);
    if(!motor||width<6)continue;
    const count=lanes||Math.max(2,Math.round(width/3.6));
    for(let j=1;j<count;j++){
      const center=!direction&&j*2===count;
      for(let d=0;d<len;d+=center?90:8)
        ribbon(at(d/len),at(Math.min(1,(d+(center?90:3))/len)),.11,2.8,center?7:6,width*(j/count-.5));
    }
  }
}
for(const pts of w.crossings)for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i],len=game.distance(a,b);
  const at=d=>[a[0]+(b[0]-a[0])*d/len,a[1]+(b[1]-a[1])*d/len];
  for(let d=.3;d+.38<len;d+=.76){
    const road=game.nearestRoad(...at(d),1);
    if(road&&road.edge.layer===0&&road.d<=road.edge.width*.5)ribbon(at(d),at(d+.38),2.65,3,6);
  }
}
// Each section has a palette index, a vertex count, and a triangle list of XYZ in centimetres plus UV.
function pack(name,parts){
  const chunks=[Buffer.from('BJC1')];
  let triangles=0;
  parts.forEach((values,id)=>{
    if(!values?.length)return;
    assert.equal(values.length%15,0);
    const header=Buffer.alloc(8);
    header.writeInt32LE(id);header.writeInt32LE(values.length/5,4);
    const data=Float32Array.from(values);
    assert(data.every(Number.isFinite));
    chunks.push(header,Buffer.from(data.buffer));
    triangles+=data.length/15;
  });
  save(name+'.bjc',Buffer.concat(chunks));
  return triangles;
}
const materialNames=['facade','courtyard','shops','roof'];
const materials=Object.fromEntries(materialNames.map(k=>[k,new MeshBasicMaterial({name:k})]));
const rows=[],manifest=[];
for(const key of new Set([...grid.keys(),...tiles.keys()])){
  const parts=tiles.get(key)||[],items=grid.get(key)||[];
  for(const item of items){
    const r=item.row,custom=game.streetProfile(r[0]);
    if(custom)item.profile.height=custom.height;
    rows.push([r[0],r[1],key,r[3],r[4],item.profile.height,!!custom]);
  }
  if(items.length){
    const group=game.buildBlock(items,materials);
    for(const mesh of group.children){
      const {position,uv}=mesh.geometry.attributes;
      const out=new Float32Array(position.count*5);
      for(let j=0;j<position.count;j++)
        out.set([100*position.getX(j),100*position.getZ(j),100*position.getY(j),uv.getX(j),1-uv.getY(j)],j*5);
      parts[materialNames.indexOf(mesh.material.name)]=out;
      mesh.geometry.dispose();
    }
  }
  const name='t_'+key.replace(',','_');
  manifest.push({key,name,triangles:pack(name,parts),buildings:items.length});
  tiles.delete(key);
}
json('buildings.json',rows);
json('roads.json',w.roads);
json('shops.json',game.stores);
json('parking.json',game.parkingSpaces.map(([x,y,yaw])=>[...cm([x,y]),Math.atan2(-Math.cos(yaw),-Math.sin(yaw))*180/Math.PI]));
for(const name of ['windows','court','retail','asphalt']){
  const data=window.BEIJING_MATERIALS[name];
  save(name+(data.includes('image/jpeg')?'.jpg':'.png'),Buffer.from(data.split(',')[1],'base64'));
}
// Read the actual car mesh and all node transformations, without loading a DOM or GPU.
const glb=Buffer.from(window.CITY_CAR,'base64'),offset=glb.readUInt32LE(12)+20;
const gltf=JSON.parse(glb.subarray(20,offset)),bin=glb.subarray(offset+8);
function accessor(id){
  const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView];
  const bytes={5121:1,5123:2,5125:4,5126:4}[a.componentType],stride=view.byteStride||bytes*(a.type==='VEC3'?3:1);
  assert(bytes&&!a.sparse);
  const base=(view.byteOffset||0)+(a.byteOffset||0);
  return {count:a.count,read(i,k=0){
    const start=base+i*stride+k*bytes;
    return a.componentType===5126?bin.readFloatLE(start):bin.readUIntLE(start,bytes);
  }};
}
const bounds=new Box3(),car=[];
function visit(index,parent){
  const n=gltf.nodes[index];
  const local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...(n.translation||[0,0,0])),
    new Quaternion(...(n.rotation||[0,0,0,1])),new Vector3(...(n.scale||[1,1,1])));
  const matrix=parent.clone().multiply(local);
  if(n.mesh!==undefined)for(const p of gltf.meshes[n.mesh].primitives){
    const position=accessor(p.attributes.POSITION),index=accessor(p.indices);
    const mat=gltf.materials[p.material]?.name||'';
    const id=mat==='Paint 1 Carmine'?8:mat==='Glass'?9:/Headlight|Rim|Mirror/.test(mat)?10:mat==='Brakelight'?11:12;
    const list=car[id]??=[];
    for(let j=0;j<index.count;j++){
      const i=index.read(j);
      const v=new Vector3(position.read(i,0),position.read(i,1),position.read(i,2)).applyMatrix4(matrix);
      bounds.expandByPoint(v);list.push(v.z,-v.x,v.y,0,0);
    }
  }
  for(const child of n.children||[])visit(child,matrix);
}
for(const node of gltf.scenes[gltf.scene||0].nodes)visit(node,new Matrix4());
const center=bounds.getCenter(new Vector3()),scale=454/(bounds.max.z-bounds.min.z);
for(const list of car)if(list)for(let i=0;i<list.length;i+=5) {
  list[i]=(list[i]-center.z)*scale;list[i+1]=(list[i+1]+center.x)*scale;list[i+2]=(list[i+2]-bounds.min.y)*scale;
}
const carTriangles=pack('player',car);
const trip=step=>{const state={step};game.startTrip(state);return game.tripRoute(state).map(cm);};
// Enumerate reachable branches using the current story code. Retry choices stay on the same node.
const nodes=[],seen=new Map();
function expand(s){
  const hash=JSON.stringify(s);
  if(seen.has(hash))return seen.get(hash);
  const id=nodes.length,scene=game.scenes[s.step];
  const resolve=v=>typeof v==='function'?v(s):v;
  const node={id,step:s.step,chapter:scene.chapter,title:scene.title,speaker:scene.speaker||'',lines:resolve(scene.lines)||[],
    position:scene.target?cm(scene.target.position):[],travel:scene.travel?trip(s.step):[],choices:[]};
  nodes.push(node);seen.set(hash,id);
  for(const c of resolve(scene.choices)||[]) {
    const next={...s,...c.set,step:c.next};
    if(c.choice)next.branch=c.choice;
    if(c.decision)next.decision=c.decision;
    if(c.evidence)next.evidence=c.evidence;
    if(c.next&&game.scenes[c.next].target)[next.x,next.z]=game.scenes[c.next].target.position;
    node.choices.push({text:c.text,next:c.retry?id:expand(next),retry:c.retry||''});
  }
  if(scene.travel)node.choices.push({text:'抵达',next:expand({...s,step:scene.next})});
  return id;
}
expand({step:'call',role:{name:'陈默'},x:start[0],z:start[1]});
json('story.json',nodes);
const summary={tileMetres:size,axis:'X east, Y south, Z up, cm',origin:w.origin,scale:w.scale,extent:w.extent,
  date:w.extractDate,sourceHeights:w.heightCounts,areaKm2:w.areaKm2,playableRoads:w.playableRoadCount,
  groundRoads:ground,buildings:rows.length,shops:game.stores.length,carTriangles,spawn:cm(start),
  route:route.map(cm),tiles:manifest,sourceLicenses:w.supplementLicenses};
json('manifest.json',summary);
console.log({tiles:manifest.length,buildings:rows.length,shops:summary.shops,carTriangles,storyNodes:nodes.length,spawn:summary.spawn});
