import * as THREE from 'three';
import { world, inside } from './map.js';

const GRID = 220;
const MATERIALS = Object.create(null);
const generatedHeights = new WeakMap();
export const stores = window.CITY_SHOPS.filter(s=>inside(s.x,s.z,world.extent));
const storesByCell = new Map();
const storeKey=(x,z)=>Math.floor(x/32)+','+Math.floor(z/32);
for(const store of stores) {
  if ((store.level && !['0','G'].includes(store.level)) || store.indoor==='room')continue;
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
    const key=storeKey(store.x+32*i,store.z+32*j);
    if(!storesByCell.has(key))storesByCell.set(key,[]);
    storesByCell.get(key).push(store);
  }
}

export function storeForFrontage(a,b) {
  const x=(a[0]+b[0])/2, z=(a[1]+b[1])/2;
  const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
  if(length<.5)return;
  let best, closest=5.4;
  for (const s of storesByCell.get(storeKey(x,z)) || []) {
    const u=((s.x-a[0])*dx+(s.z-a[1])*dz)/(length*length);
    if (u<0||u>=1)continue;
    const d=Math.hypot(a[0]+u*dx-s.x,a[1]+u*dz-s.z);
    if(d<closest) {closest=d;best=s;}
  }
  return best;
}

export function glazingFor(s) {
  if(s.category==='bank')return 1;
  if(['bakery','pastry','confectionery'].includes(s.category))return 2;
  if(['restaurant','fast_food','cafe','food_court','bar'].includes(s.category))return 3;
  return 0;
}

export function visualHeight(row) {
  return row[3] ?? generatedHeights.get(row);
}

function seedFor(id) {
  let seed = 2166136261;
  for (let i=0;i<id.length;i++) seed = Math.imul(seed ^ id.charCodeAt(i), 16777619);
  return seed >>> 0;
}

export async function loadStreetArt() {
  const loader = new THREE.TextureLoader();
  await Promise.all(Object.entries(window.BEIJING_MATERIALS).map(async ([name, uri]) => {
    const map = await loader.loadAsync(uri);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = name === 'trees' ? 2 : 8;
    if (name === 'sky') map.mapping = THREE.EquirectangularReflectionMapping;
    if (name === 'asphalt') map.wrapS=map.wrapT=THREE.RepeatWrapping;
    MATERIALS[name] = map;
  }));
  return MATERIALS;
}

export function streetArt(name) {
  return MATERIALS[name];
}

export function atlasUV(slot, u0=0, v0=0, u1=1, v1=1) {
  const x = (slot % 2)*.5+.004;
  const y = slot<2 ? .504 : .004;
  const L=x+.492*u0, R=x+.492*u1, B=y+.492*v0, T=y+.492*v1;
  return [[L,B],[L,T],[R,T],[R,B]];
}

// The first span runs left to right from the street. A texture may be divided
// into several physical panels without stretching glass across the metal frame.
export function wallSection(surfaces,material,edge,s1,s2,y1,y2,depth,uv) {
  const {a,along,out}=edge;
  const point=(s,y)=>[a[0]+along[0]*s+out[0]*depth,y,a[1]+along[1]*s+out[1]*depth];
  const left = along[0]*out[1]-along[1]*out[0] > 0 ? s1 : s2;
  const right = left===s1?s2:s1;
  surfaces.quad(material,point(left,y1),point(left,y2),point(right,y2),point(right,y1),uv);
}

export function retailBay(surfaces,paint,edge,place,mid,width,h,slot) {
  const lo = mid-width/2, hi = mid+width/2;
  const threshold=.22, head=h*.84;
  const offset=.245;
  const flip=edge.along[0]*edge.out[1]-edge.along[1]*edge.out[0]<0;
  const x=u=>flip?hi-u*width:lo+u*width;
  const splits = [0,.286,.714,1];
  for (let i=1;i<splits.length;i++) {
    const u=splits[i-1], v=splits[i];
    const start=x(u), end=x(v);
    const depth=i===2?.08:offset;
    wallSection(surfaces,paint.shops,edge,Math.min(start,end),Math.max(start,end),
      threshold,head,depth,atlasUV(slot,u,.013,v,.922));
    if(i===2) {
      for(const side of [start,end]) place(paint.steel,side,(head+threshold)/2,.064,head-threshold,.32,.155);
      for(const handle of [-.085,.085]) place(paint.brass,(start+end)/2+handle,1.26,.035,.45,.048,.149);
      place(paint.stone,(start+end)/2,.19,Math.abs(end-start),.08,.56,.29);
    }
  }
  place(paint.steel,mid,(head+h)/2,width,h-head,.29,.25);
  place(paint.shopBase,mid,h+.04,width+.04,.10,.54,.23);
  place(paint.shopBase,mid,head-.045,width+.04,.084,.42,.20);
  place(paint.stone,lo,(h+.15)/2,.21,h-.15,.51,.21);
  place(paint.stone,hi,(h+.15)/2,.21,h-.15,.51,.21);
  place(paint.steel,mid,.18,width,.10,.27,.22);
}

function makeMaterials() {
  const facade=(texture,colour)=>new THREE.MeshLambertMaterial({
    map:texture,color:colour,side:THREE.DoubleSide,vertexColors:true,
  });
  return {
    facade:facade(MATERIALS.windows,0xffffff),
    courtyard:facade(MATERIALS.court,0xffffff),
    shops:facade(MATERIALS.retail,0xfff6e8),
    roof:new THREE.MeshLambertMaterial({ vertexColors:true,side:THREE.DoubleSide }),
  };
}

function boundsOf(pts) {
  let xmin=Infinity, xmax=-Infinity, zmin=Infinity, zmax=-Infinity;
  for(const [x,z] of pts) {
    xmin=Math.min(xmin,x); xmax=Math.max(xmax,x);
    zmin=Math.min(zmin,z); zmax=Math.max(zmax,z);
  }
  return {x:(xmin+xmax)/2,z:(zmin+zmax)/2,w:xmax-xmin,d:zmax-zmin};
}

function profileOf(row, bounds, seed, nearby) {
  const [,name,kind,recorded,method,base] = row;
  const small = Math.min(bounds.w,bounds.d);
  const area = bounds.w*bounds.d;
  const historic = /殿$|宫门$|鼓楼$|钟楼$|祈年殿|正阳门|永定门$/.test(name) || /^(temple|palace|gatehouse|pagoda)$/.test(kind);
  const office = /^(commercial|office|retail|hotel|hospital|school|university)$/.test(kind) ||
    /中心|商场|大厦|饭店|医院|酒店|百货|日报社/.test(name);
  const residence = /^(apartments|dormitory)$/.test(kind);
  const low = /^(bungalow|house|garage|garages|wall|hut|shed|gate|roof)$/.test(kind);
  let height = recorded;
  if (!height) {
    // Only used for rendering. The original metadata continues to say unknown.
    let floors = 1;
    if (!low && !historic) {
      if (office) floors=area>2000 ? 6 : 3;
      else if (residence) floors=5;
      else if (small>=10 && area>425) {
        const candidates=nearby.filter(item=>item.size>420 && item.h>=6 && item.h<=45)
          .map(item=>({h:item.h, dist:Math.hypot(item.x-bounds.x,item.z-bounds.z)}))
          .filter(item=>item.dist<140).sort((a,b)=>a.dist-b.dist).slice(0,4);
        if(candidates.length>=2) {
          const sorted=candidates.map(v=>v.h).sort((a,b)=>a-b);
          floors=Math.max(2,Math.min(7,Math.round(sorted[Math.floor(sorted.length/2)]/3.15)));
        } else floors=small>16&&area>1200?4:2;
      } else if (area>235 && small>8 && kind==='residential') floors=2;
    }
    height=base+(historic?6.2:kind==='wall'?2.65:floors===1?3.45:floors*3.15);
    generatedHeights.set(row,height);
  }
  const cottage = (height-base<5.1 || historic) && kind!=='roof';
  const retail = !historic&&!cottage&&office&&height-base>5.5&&!/学校|医院|酒店|日报社/.test(name);
  const slot = office ? (seed%3===0?3:0) : (seed%2===0?1:2);
  return {height,cottage,retail,slot,historic,base,kind,method};
}

class Faces {
  constructor() {
    this.points=[];this.uv=[];this.colours=[];
  }
  add(p,uv,tint) {
    this.points.push(...p); this.uv.push(...uv);
    this.colours.push(tint.r,tint.g,tint.b);
  }
  quad(a,b,c,d,uv,tint) {
    for (const i of [0,1,2,0,2,3]) this.add([a,b,c,d][i],uv[i],tint);
  }
  mesh(material) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.points,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colours,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    g.computeVertexNormals();
    const mesh=new THREE.Mesh(g,material);
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    return mesh;
  }
}

const plainUV=[[0,0],[0,1],[1,1],[1,0]];

function wall(batch,p1,p2,bottom,top,segment,tint) {
  const [x,z]=p1,[u,v]=p2;
  batch.quad([x,bottom,z],[x,top,z],[u,top,v],[u,bottom,v],segment,tint);
}

function townHouseRoof(batch, ring, h, colour, historic) {
  const v=ring.slice(0,4);
  const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  if(length(v[0],v[1])<length(v[1],v[2])) v.push(v.shift());
  const base=v.map(([x,z])=>[x,h-.025,z]);
  const rise=Math.min(historic?3.3:1.3,Math.max(.35,length(v[0],v[3])*.19));
  const ridge=(a,b)=>[(a[0]+b[0])/2,h+rise,(a[1]+b[1])/2];
  const left=ridge(v[0],v[3]),right=ridge(v[1],v[2]);
  batch.quad(base[0],left,right,base[1],plainUV,colour);
  batch.quad(base[2],right,left,base[3],plainUV,colour);
  const gable=new THREE.Color(historic?0x8c4338:0x817f78);
  for(const p of [base[0],base[3],left,base[1],right,base[2]])batch.add(p,[0,0],gable);
}

export function buildBlock(items, materials) {
  const group=new THREE.Group();
  const parts={facade:new Faces(),courtyard:new Faces(),shops:new Faces(),roof:new Faces()};
  for (const {row,profile,seed} of items) {
    const {height:h,cottage,retail,slot,historic,base,kind}=profile;
    const rings=row[6].map(ring=>ring.slice(0,ring.length>1&&
      ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1]?-1:undefined)).filter(r=>r.length>=3);
    if (!rings.length || h<=base)continue;
    const wallTint=new THREE.Color(0xffffff).multiplyScalar(.80+(seed%21)*.01);
    const roofTint=new THREE.Color(historic?0x957144:cottage?0x505455:0x989794).multiplyScalar(.75+(seed%20)*.015);
    const shell=rings[0];
    if(cottage && shell.length===4 && rings.length===1 && kind!=='wall') {
      townHouseRoof(parts.roof,shell,h,roofTint,historic);
    } else {
      const vectors=rings.map(r=>r.map(p=>new THREE.Vector2(...p)));
      const tris=THREE.ShapeUtils.triangulateShape(vectors[0],vectors.slice(1));
      const flat=vectors.flat();
      for(const face of tris)for(const idx of face)parts.roof.add([flat[idx].x,h,flat[idx].y],[0,0],roofTint);
    }
    if(kind==='roof')continue;
    for (const ring of rings) {
      let entrance=0,longest=0;
      const signed=ring.reduce((sum,a,i)=>{
        const b=ring[(i+1)%ring.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(length>longest){longest=length;entrance=i;}
        return sum+a[0]*b[1]-b[0]*a[1];
      },0);
      const sign=Math.sign(signed)||1;
      for(let i=0;i<ring.length;i++) {
        const a=ring[i], b=ring[(i+1)%ring.length];
        const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        if(len<.1)continue;
        const edge=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
        const bayCount=Math.min(48,Math.max(1,Math.round(len/(cottage?4.4:11.2))));
        const bottom=retail?base+3.98:base;
        if(retail) {
          const shops=Math.min(40,Math.max(1,Math.floor(len/6.3)));
          for(let s=0;s<shops;s++) {
            const p=edge(s/shops),q=edge((s+1)/shops);
            const address=storeForFrontage(p,q);
            wall(address?parts.shops:parts.facade,sign>0?q:p,sign>0?p:q,base,bottom,
              address?atlasUV(glazingFor(address)):atlasUV(slot,.02,.058,.62,.305),wallTint);
          }
        }
        for(let c=0;c<bayCount;c++) {
          const p=edge(c/bayCount),q=edge((c+1)/bayCount);
          const l=sign>0?q:p,r=sign>0?p:q;
          if(cottage) {
            const gate=kind!=='wall'&&len>2&&i===entrance&&c===Math.floor(bayCount/2);
            const style=gate?0:kind==='wall'||len<2.3?3:1+(seed+i+c)%3;
            wall(parts.courtyard,l,r,base,h,atlasUV(style),wallTint);
          } else {
            const floors=Math.max(1,Math.round((h-bottom)/3.15));
            for(let first=0;first<floors;first+=3) {
              const n=Math.min(3,floors-first);
              wall(parts.facade,l,r,bottom+(h-bottom)*first/floors,bottom+(h-bottom)*(first+n)/floors,
                atlasUV(slot,0,0,1,n/3),wallTint);
            }
          }
        }
      }
    }
  }
  for (const [name,batch] of Object.entries(parts)) {
    if(batch.points.length)group.add(batch.mesh(materials[name]));
  }
  return group;
}

export function buildingCells(customIds) {
  const grid=new Map();
  const keyFor=(x,z)=>Math.floor(x/GRID)+','+Math.floor(z/GRID);
  const helpers=new Map();
  for (const row of world.buildings) {
    const bounds=boundsOf(row[6][0]),key=keyFor(bounds.x,bounds.z);
    if(['levels','tag'].includes(row[4])) {
      if(!helpers.has(key))helpers.set(key,[]);
      helpers.get(key).push({x:bounds.x,z:bounds.z,h:row[3],size:bounds.w*bounds.d});
    }
    if(customIds(row[0]))continue;
    if(!grid.has(key))grid.set(key,[]);
    grid.get(key).push({row,bounds,seed:seedFor(row[0])});
  }
  for(const [key,items] of grid) {
    const [i,j]=key.split(',').map(Number),nearby=[];
    for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)nearby.push(...(helpers.get(x+','+z)||[]));
    for(const item of items)item.profile=profileOf(item.row,item.bounds,item.seed,nearby);
  }
  return grid;
}

export function neighbourhoods(scene, customIds) {
  const grid=buildingCells(customIds),loaded=new Map(),materials=makeMaterials();
  const keyFor=(x,z)=>Math.floor(x/GRID)+','+Math.floor(z/GRID);
  let lastCell=null;
  function refresh(x,z) {
    const cell=keyFor(x,z);
    if(lastCell===cell)return false;
    const [i,j]=cell.split(',').map(Number);
    const wanted=new Set();
    for(let a=i-3;a<=i+3;a++)for(let b=j-3;b<=j+3;b++) {
      const key=a+','+b;
      if(!grid.has(key))continue;
      wanted.add(key);
      if(loaded.has(key))continue;
      const block=buildBlock(grid.get(key),materials);
      scene.add(block);
      loaded.set(key,block);
    }
    for(const [key,block] of loaded) {
      if(wanted.has(key))continue;
      scene.remove(block);
      for(const mesh of block.children)mesh.geometry.dispose();
      loaded.delete(key);
    }
    lastCell=cell;
    return true;
  }
  return {
    refresh,materials:Object.values(materials),
    stats:()=>({blocks:loaded.size,buildingParts:[...loaded.keys()].reduce((n,k)=>n+grid.get(k).length,0)}),
  };
}
