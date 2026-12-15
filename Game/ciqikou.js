import * as THREE from 'three';
import { world, nearestRoad, buildingAt } from './map.js';
import { streetArt, retailBay, atlasUV, wallSection, storeForFrontage, glazingFor } from './urban.js';
import { streetFixtures, storePlate } from './streetscape.js';
import { hedges } from './map.js';

export const streetStudy = {
  start: [1405.4, 1644],
  angle: Math.PI - .034,
  bounds: [1175, 1385, 1562, 1950],
};

const profiles = {
  w478339736: { height:27.0, ground:4.65, storeys:7, bays:2.52, style:'band', face:0xb1aaa0 },
  w478339743: { height:25.2, ground:4.1, storeys:7, bays:2.7, style:'grid', face:0xb9b1a4 },
  w478339649: { height:15.75, ground:4.6, storeys:4, bays:3.05, style:'shop', face:0xc7beb1 },
  w478339665: { height:19.1, ground:4.25, storeys:5, bays:2.45, style:'grid', face:0xc3b9a9 },
  w478339730: { height:14.0, ground:4.3, storeys:3, bays:2.7, style:'grid', face:0xaf9c8c },
  w478339660: { height:25.2, ground:4.45, storeys:7, bays:2.60, style:'grid', face:0xb8b6b1 },
  w478339662: { height:18.9, ground:3.85, storeys:5, bays:2.65, style:'grid', face:0xb6b3ac },
  w478339663: { height:15.75, ground:4.18, storeys:4, bays:3.55, style:'band', face:0xbcb9b1 },
  w478339659: { height:28.35, ground:4.25, storeys:8, bays:2.25, style:'grid', face:0xbbbab0 },
  w478339666: { height:25.2, ground:4.05, storeys:7, bays:2.45, style:'grid', face:0xbfb6a7 },
  w297698638: { height:22, ground:4.6, storeys:5, bays:2.8, style:'band', face:0xc9bbad },
  w477916218: { height:29, ground:4.3, storeys:7, bays:2.9, style:'grid', face:0xd2c6b5 },
  w297698639: { height:18, ground:4.1, storeys:4, bays:2.8, style:'grid', face:0xb3aca0 },
};
export const hasStreetModel = id => Object.hasOwn(profiles, id);
export const streetProfile = id => profiles[id];

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function texture(size, draw, repeat = true) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  if (repeat) result.wrapS = result.wrapT = THREE.RepeatWrapping;
  result.anisotropy = 8;
  return result;
}

function mineralTexture(seed, colour, contrast, lines) {
  const random = seeded(seed);
  return texture(256,(ctx,n)=>{
    const pixels=ctx.createImageData(n,n);
    const cloud=Array.from({length:64},()=>random());
    const sample=(x,y)=>{
      const i=x/32,j=y/32,u=Math.floor(i),v=Math.floor(j);
      const a=i-u,b=j-v;
      const at=(col,row)=>cloud[((row+8)%8)*8+(col+8)%8];
      return (at(u,v)*(1-a)+at(u+1,v)*a)*(1-b)+(at(u,v+1)*(1-a)+at(u+1,v+1)*a)*b;
    };
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const v=(random()-.50)*contrast+(sample(x,y)-.5)*contrast*.54;
      const p=(y*n+x)*4;
      for(let c=0;c<3;c++) pixels.data[p+c]=colour[c]+v;
      pixels.data[p+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    if (lines) lines(ctx,n);
  });
}

function makePaints() {
  const standard=(colour,options={})=>new THREE.MeshStandardMaterial({
    color:colour,roughness:.88,...options,
  });
  const asphalt=streetArt('asphalt');
  const quartz=mineralTexture(71,[166,164,158],46,(ctx,n)=>{
    ctx.strokeStyle='#777773'; ctx.lineWidth=2.1;
    for(let y=0;y<n;y+=64) {
      ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(n,y);ctx.stroke();
      for(let x=y%128?32:0;x<n;x+=64) {
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+64);ctx.stroke();
      }
    }
  });
  const renderStone=mineralTexture(889,[206,197,183],34,(ctx,n)=>{
    ctx.strokeStyle='#979388';ctx.lineWidth=1.1;
    for(const i of [0,n/2]) {
      ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,n); ctx.moveTo(0,i); ctx.lineTo(n,i); ctx.stroke();
    }
  });
  const glassMap=texture(128,(ctx,n)=>{
    const sky=ctx.createLinearGradient(0,0,0,n);
    sky.addColorStop(0,'#adc1d0');
    sky.addColorStop(.31,'#7c929f');
    sky.addColorStop(.66,'#435360');
    sky.addColorStop(1,'#354048');
    ctx.fillStyle=sky;ctx.fillRect(0,0,n,n);
    const random=seeded(958);
    for(let i=0;i<9;i++) {
      const x=Math.floor(random()*n),w=1+random()*6;
      ctx.fillStyle=i%2?'#acbfcb22':'#10192135';
      ctx.fillRect(x,0,w,n);
    }
    ctx.fillStyle='#d4dfdf24';
    ctx.fillRect(0,n*.69,n,1);
  });
  const white=standard(0xcbc8bd,{map:mineralTexture(179,[209,207,200],62)});
  const leaves=new THREE.MeshLambertMaterial({map:streetArt('trees'),side:THREE.DoubleSide,alphaTest:.42});
  return {
    asphalt:standard(0xb5b7ba,{map:asphalt,roughness:.89,side:THREE.DoubleSide}),
    shopWindows:standard(0xffffff,{map:streetArt('windows'),side:THREE.DoubleSide,roughness:.39,metalness:.05}),
    shops:new THREE.MeshLambertMaterial({map:streetArt('retail'),side:THREE.DoubleSide,emissiveMap:streetArt('retail'),emissive:0x6f5949,emissiveIntensity:.7}),
    brass:standard(0xb8945e,{roughness:.4,metalness:.48}),
    paving:standard(0xc4c2bb,{map:quartz,side:THREE.DoubleSide}),
    curb:standard(0xa9a396),
    soil:standard(0x604b35,{map:renderStone,side:THREE.DoubleSide}),
    stone:standard(0xc4baac,{map:renderStone,side:THREE.DoubleSide}),
    concrete:standard(0x99928a),
    shopBase:standard(0x3c3a35),
    glass:[0xb8cad5,0x99afbd,0x91928e,0x7f949f].map(c=>standard(c,{map:glassMap,roughness:.36,metalness:.16})),
    steel:standard(0x485053,{roughness:.62,metalness:.35}),
    aluminium:standard(0xadafaf,{roughness:.55,metalness:.37}),
    bark:standard(0x615546),
    shop:[0x727567,0x765146,0xc0a778,0x394849,0x4c4444].map(c=>standard(c)),
    leaves,white,
    marking:standard(0xd1cec2,{map:white.map,roughness:1,side:THREE.DoubleSide}),
    yellow:standard(0xd3a24f,{roughness:1,side:THREE.DoubleSide}),
    sign:standard(0x28547b),
    lamp:standard(0xb9c1bd,{emissive:0x232322,emissiveIntensity:.27}),
  };
}

class Objects {
  constructor() {
    this.box=new THREE.BoxGeometry(1,1,1);
    this.pole=new THREE.CylinderGeometry(.5,.5,1,10);
    this.bough=new THREE.CylinderGeometry(.37,.5,1,7);
    this.leaf=new THREE.PlaneGeometry(1,1);
    this.batches=new Map();
    this.up=new THREE.Vector3(0,1,0);
  }

  add(geometry,material,position,scale,orientation,tint) {
    if (!this.batches.has(geometry)) this.batches.set(geometry,new Map());
    const batches=this.batches.get(geometry);
    if (!batches.has(material)) batches.set(material,[]);
    batches.get(material).push([
      new THREE.Matrix4().compose(new THREE.Vector3(...position),orientation,new THREE.Vector3(...scale)),
      tint,
    ]);
  }

  cuboid(m,x,y,z,w,h,d,angle=0,tint=null) {
    this.add(this.box,m,[x,y,z],[w,h,d],new THREE.Quaternion().setFromAxisAngle(this.up,angle),tint);
  }

  rod(m,from,to,width,branch=false) {
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to);
    const d=b.clone().sub(a);
    if(d.lengthSq()<1e-6) return;
    const q=new THREE.Quaternion().setFromUnitVectors(this.up,d.clone().normalize());
    this.add(branch?this.bough:this.pole,m,a.lerp(b,.5).toArray(),[width,d.length(),width],q);
  }

  foliage(m,center,dimensions,rotation,tint) {
    this.add(this.leaf,m,center,dimensions,new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),tint);
  }

  commit(parent) {
    for(const [geom,materials] of this.batches) for(const [mat,items] of materials) {
      const mesh=new THREE.InstancedMesh(geom,mat,items.length);
      let tinted=false;
      items.forEach(([matrix,colour],i)=>{
        mesh.setMatrixAt(i,matrix);
        if(colour) {mesh.setColorAt(i,colour);tinted=true;}
      });
      mesh.instanceMatrix.needsUpdate=true;
      if(tinted) mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
      parent.add(mesh);
    }
  }
}

class Surfaces {
  constructor() {this.buckets=new Map();}

  triangle(mat,vertices,uv) {
    if(!this.buckets.has(mat)) this.buckets.set(mat,{p:[],uv:[]});
    const bucket=this.buckets.get(mat);
    bucket.p.push(...vertices);
    bucket.uv.push(...uv);
  }

  quad(mat,p,q,r,s,uv) {
    const [a,b,c,d]=uv;
    this.triangle(mat,[...p,...q,...r],[...a,...b,...c]);
    this.triangle(mat,[...p,...r,...s],[...a,...c,...d]);
  }

  ground(mat,pts,y,metres=3.5) {
    const ring=pts.map(p=>new THREE.Vector2(...p));
    const faces=THREE.ShapeUtils.triangulateShape(ring,[]);
    for(const face of faces) {
      const verts=face.map(i=>[ring[i].x,y,ring[i].y]);
      this.triangle(mat,verts.flat(),verts.flatMap(v=>[v[0]/metres,v[2]/metres]));
    }
  }

  strip(mat,a,b,width,y,metres=3.5) {
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
    if(span<.03)return;
    const nx=dz/span*width*.5,nz=-dx/span*width*.5;
    const pts=[[a[0]-nx,y,a[1]-nz],[a[0]+nx,y,a[1]+nz],[b[0]+nx,y,b[1]+nz],[b[0]-nx,y,b[1]-nz]];
    this.quad(mat,...pts,pts.map(p=>[p[0]/metres,p[2]/metres]));
  }

  commit(parent) {
    for(const [material,{p,uv}] of this.buckets) {
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geo.computeVertexNormals();
      parent.add(new THREE.Mesh(geo,material));
    }
  }
}

function shell(surfaces,objects,paint,row,profile) {
  const raw=row[6][0];
  const ring=raw[0][0]===raw.at(-1)[0]&&raw[0][1]===raw.at(-1)[1]?raw.slice(0,-1):raw;
  const area=ring.reduce((sum,a,i)=>{
    const b=ring[(i+1)%ring.length];
    return sum+a[0]*b[1]-b[0]*a[1];
  },0);
  const side=Math.sign(area)||1;
  const h=profile.height;
  const skin=paint.stone.clone();
  skin.color.setHex(profile.face);
  surfaces.ground(paint.paving,ring,h-.46,4.5);
  for(let q=0;q<ring.length;q++) {
    const a=ring[q],b=ring[(q+1)%ring.length];
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
    if(span<.06)continue;
    const along=[dx/span,dz/span],out=[side*along[1],-side*along[0]];
    const angle=Math.atan2(-dz,dx);
    const at=(m,s,y,w,height,depth,offset=0,tint=null)=>{
      objects.cuboid(m,a[0]+s*along[0]+out[0]*offset,y,a[1]+s*along[1]+out[1]*offset,w,height,depth,angle,tint);
    };
    surfaces.quad(skin,[a[0],0,a[1]],[a[0],h,a[1]],[b[0],h,b[1]],[b[0],0,b[1]],
      [[0,0],[0,h/2],[span/2,h/2],[span/2,0]]);
    at(paint.concrete,span/2,h-.42,span,.48,.30,.10);
    at(paint.shopBase,span/2,.115,span,.19,.09,.04);
    if(span<3.3)continue;
    const count=Math.max(1,Math.round(span/(profile.bays*4)));
    const bay=span/count;
    const levels=(h-profile.ground-.9)/profile.storeys;
    const band=profile.style==='band';
    const edge={a,along,out};
    const slot=band?3:0;
    for(let floor=0;floor<profile.storeys;floor++) {
      const bottom=profile.ground+floor*levels;
      const rowIndex=(floor+q)%3;
      at(paint.concrete,span/2,bottom+.048,span,.124,band?.55:.30,.17);
      at(paint.aluminium,span/2,bottom+.18,span,.045,.115,.19);
      for(let k=0;k<count;k++) {
        const sourceRow=(rowIndex+(k%2))%3;
        wallSection(surfaces,paint.shopWindows,edge,k*bay,(k+1)*bay,bottom,bottom+levels,.09,
          atlasUV(slot,0,sourceRow/3,1,(sourceRow+1)/3));
        if(band) at(skin,(k+.5)*bay,bottom+levels*.82,bay,.53,.42,.24);
        for(let v=0;v<4;v++) {
          at(paint.steel,(k+v/4)*bay,bottom+levels*.40,.043,levels*.68,.13,.108);
        }
        if(!band) at(skin,k*bay,bottom+levels/2,.32,levels,.34,.173);
      }
    }
    const stalls=Math.max(1,Math.round(span/5.35));
    const stall=span/stalls;
    for(let i=0;i<stalls;i++) {
      const x=(i+.5)*stall;
      const point=t=>[a[0]+along[0]*t,a[1]+along[1]*t];
      const store=storeForFrontage(point(i*stall),point((i+1)*stall));
      if(store) {
        retailBay(surfaces,paint,edge,at,x,stall-.28,profile.ground-.18,glazingFor(store));
        storePlate(surfaces,store,edge,x,stall-.44,profile.ground-.18);
        continue;
      }
      const w=stall-.62;
      const shopHeight=Math.min(3.18,profile.ground-.52);
      at(paint.shopBase,x,shopHeight*.5+.18,w+.16,shopHeight,.09,.044);
      wallSection(surfaces,paint.shopWindows,edge,x-w*.5,x+w*.5,.23,shopHeight+.17,.126,
        atlasUV(slot,.005,(i%3)/3+.065,.748,(i%3)/3+.273));
      at(paint.steel,x-.13,shopHeight*.5+.19,.074,shopHeight-.05,.14,.15);
      at(paint.steel,x,2.38,w,.065,.15,.137);
      at(paint.concrete,x+w*.51,shopHeight*.5+.10,.15,shopHeight+.11,.24,.135);
      at(paint.steel,x,shopHeight+.48,w,.44,.19,.14);
      if(i%3===0) at(paint.shopBase,x,shopHeight+.12,w+.11,.16,.50,.26);
      if(i%4===1) at(paint.aluminium,x-.37,1.08,.04,.25,.04,.23);
    }
    at(paint.concrete,span/2,profile.ground-.08,span,.20,1.12,.42);
  }
}

function cropSegment(a,b,bounds) {
  let lo=0,hi=1;
  for(let axis=0;axis<2;axis++) {
    const step=b[axis]-a[axis],min=bounds[axis],max=bounds[axis+2];
    if(Math.abs(step)<1e-7) {
      if(a[axis]<min||a[axis]>max)return null;
      continue;
    }
    const t1=(min-a[axis])/step,t2=(max-a[axis])/step;
    lo=Math.max(lo,Math.min(t1,t2));
    hi=Math.min(hi,Math.max(t1,t2));
  }
  if(hi-lo<.0001)return null;
  const at=t=>[THREE.MathUtils.lerp(a[0],b[0],t),THREE.MathUtils.lerp(a[1],b[1],t)];
  return [at(lo),at(hi)];
}

function roadDetails(surfaces,objects,paint) {
  const bounds=[535,1345,1655,1960];
  const localWays=new Set(['237008293','1052210026','1059317065','146586679','173319047','144821732','237008295']);
  for(const [way,kind,,width,direction,mode,points,,layer] of world.roads) {
    if(!(mode&1)||layer!==0||!['primary','secondary','tertiary','residential','service'].includes(kind))continue;
    for(let i=1;i<points.length;i++) {
      const seg=cropSegment(points[i-1],points[i],bounds);
      if(!seg)continue;
      const [a,b]=seg;
      surfaces.strip(paint.asphalt,a,b,width,.061+Number(way)%9*.00045,6.35);
      if(!localWays.has(way)||kind!=='primary'||!direction)continue;
      const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
      if(span<2)continue;
      const u=[dx/span,dz/span],n=[u[1],-u[0]];
      for(const offset of [-width/6,width/6]) {
        for(let s=1+Math.abs(a[1])%8;s+2.7<span;s+=8) {
          const line=t=>[a[0]+u[0]*t+n[0]*offset,a[1]+u[1]*t+n[1]*offset];
          surfaces.strip(paint.marking,line(s),line(s+2.65),.11,.078,1.08);
        }
      }
      for(const offset of [-width*.46,width*.46]) {
        const edge=p=>[p[0]+n[0]*offset,p[1]+n[1]*offset];
        surfaces.strip(paint.marking,edge(a),edge(b),.088,.078,1.08);
      }
    }
  }
  const walkway=[[1374,1492],[1376,1536],[1380,1603],[1381.9,1670],[1383.8,1731],[1381.9,1743],[1371,1754],[1350,1761]];
  const opposite=[[1441,1490],[1442,1560],[1448,1645],[1452,1715],[1460,1752]];
  for(const line of [walkway,opposite]) {
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i];
      surfaces.strip(paint.paving,a,b,4.15,.145,1.85);
      const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
      const curbX=a[0]+dx*.5+(line===walkway?1:-1)*dz/span*2.11;
      const curbZ=a[1]+dz*.5-(line===walkway?1:-1)*dx/span*2.11;
      objects.cuboid(paint.curb,curbX,.072,curbZ,span,.145,.24,Math.atan2(-dz,dx));
    }
  }
  surfaces.ground(paint.paving,[
    [1373.1,1629],[1376.9,1734],[1374.6,1743],[1370,1748],[1381.5,1747],
    [1385.0,1733],[1383.4,1671],[1382.2,1627],
  ],.144,1.85);
  for(const [a,b,width] of [
    [[1395,1502],[1398.5,1604],2.05],[[1398.5,1604],[1400.5,1634],2.05],
    [[1410.3,1510],[1414.6,1639],1.9],[[1414.6,1639],[1417.7,1714],2.05],
    [[1426.8,1551],[1430.5,1667],2.05],
  ]) {
    const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
    objects.cuboid(paint.curb,(a[0]+b[0])*.5,.10,(a[1]+b[1])*.5,span,.20,width+.22,Math.atan2(-dz,dx));
    surfaces.strip(paint.soil,a,b,width,.216,2.8);
  }
  for(const [a,b,width] of [
    [[1395.1,1502],[1398.4,1604],3.6],
    [[1410.2,1510],[1414.7,1641],3.5],
    [[1414.7,1641],[1417.7,1714],3.55],
  ]) surfaces.strip(paint.paving,a,b,width,.126,1.82);
}

function makeTree(objects,paint,random,x,z,scale) {
  const baseHeight=(3.0+random()*1.2)*scale;
  const fork=[x+(random()-.5)*.36,baseHeight,z+(random()-.5)*.44];
  objects.rod(paint.bark,[x,.1,z],fork,.32*scale,true);
  objects.rod(paint.curb,[x,.11,z],[x+(fork[0]-x)*.32,baseHeight*.32,z+(fork[2]-z)*.32],.33*scale,true);
  const spin=random()*Math.PI;
  for(let branch=0;branch<8;branch++) {
    const angle=spin+branch*2.4;
    const radius=(branch>=6?.5:1.15+random()*.75)*scale;
    const end=[fork[0]+Math.cos(angle)*radius,fork[1]+(branch>=6?3:1.2+random()*1.7)*scale,fork[2]+Math.sin(angle)*radius];
    objects.rod(paint.bark,fork,end,(.11+random()*.06)*scale,true);
    const shade=new THREE.Color().setHSL(.26+random()*.035,.13+random()*.16,.68+random()*.19);
    for(let card=0;card<3;card++) {
      const yaw=angle+card*1.047;
      const size=scale*(3.7+random()*1.05);
      objects.foliage(paint.leaves,[end[0],end[1]+.86*scale,end[2]],
        [size,size*(.85+random()*.31),1],
        [random()*.63-.31,yaw,random()*.61-.305],shade);
    }
  }
}

function lightPole(objects,paint,x,z,double) {
  const h=double?9.8:7.7;
  objects.rod(paint.steel,[x,.10,z],[x,h,z],double?.215:.17);
  objects.rod(paint.concrete,[x,.10,z],[x,.47,z],.34);
  for(const side of double?[-1,1]:[1]) {
    const end=x+side*(double?2.04:1.48);
    objects.rod(paint.steel,[x,h-.5,z],[x+side*.64,h+.24,z],.095);
    objects.rod(paint.steel,[x+side*.64,h+.24,z],[end,h+.51,z],.074);
    objects.cuboid(paint.steel,end,h+.50,z,.63,.12,.32);
    objects.cuboid(paint.lamp,end,h+.428,z,.48,.02,.23);
  }
}

function signal(objects,paint,x,z,arm) {
  const dark=new THREE.MeshStandardMaterial({color:0x22292b,roughness:.82});
  objects.rod(paint.steel,[x,.1,z],[x,6.2,z],.18);
  objects.rod(paint.steel,[x,6.08,z],[x+arm,6.08,z],.126);
  objects.cuboid(dark,x+arm,5.95,z,.82,.88,.32);
  for(const offset of [-.24,0,.24]) {
    const i=offset<0?0:offset>0?2:1;
    const m=new THREE.MeshStandardMaterial({color:0x28292a,emissive:[0xf32210,0xffa909,0x13be5c][i]});
    m.name='NS-light-'+i;
    objects.cuboid(m,x+arm+offset,6.02,z-.175,.133,.154,.032);
  }
}

function streetFurniture(objects,paint,root) {
  const random=seeded(13519);
  const boulevardRandom=seeded(2409);
  for (const [,,name,width,,mode,points,,layer] of world.roads) {
    if(layer!==0||!(mode&1)||!['崇文门东大街','崇文门外大街','国瑞西路','崇文门西大街'].includes(name))continue;
    for(let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i],dx=b[0]-a[0],dz=b[1]-a[1];
      const span=Math.hypot(dx,dz);
      for(let s=9;s<span-3;s+=19) {
        const pad=width*.5+2.45;
        const x=a[0]+(dx*s-dz*pad)/span,z=a[1]+(dz*s+dx*pad)/span;
        if(x<930||x>2165||z<750||z>1460||buildingAt(x,z))continue;
        const lane=nearestRoad(x,z,1);
        if(!lane||lane.d<lane.edge.width/2+1)continue;
        if(Math.floor(s/19)%4===1)lightPole(objects,paint,x,z,true);
        else makeTree(objects,paint,boulevardRandom,x,z,.92+boulevardRandom()*.34);
      }
    }
  }
  for(const [x,z,scale] of [
    [1379,1515,1.1],[1381,1546,.9],[1382.7,1580,1.05],[1384.2,1613,.88],
    [1385.8,1649,1.05],[1387.3,1690,.94],[1389.9,1723,1.02],
    [1444.2,1512,.95],[1448.1,1593,.85],[1450.1,1631,1.06],[1453,1670,.94],[1455.5,1713,1.01],
  ]) makeTree(objects,paint,random,x,z,scale);
  for(const [x,z] of [[1409.5,1511],[1411,1554],[1415,1605],[1416.9,1653],[1418.7,1701]]) lightPole(objects,paint,x,z,true);
  for(const [x,z] of [[1382.7,1559],[1385.4,1619],[1388.7,1682],[1450,1652]]) lightPole(objects,paint,x,z,false);
  const hedge=(a,b,width,height)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    const heading=Math.atan2(-dz,dx);
    objects.cuboid(paint.curb,(a[0]+b[0])/2,.125,(a[1]+b[1])/2,length,.25,width+.38,heading);
    objects.cuboid(paint.soil,(a[0]+b[0])/2,.238,(a[1]+b[1])/2,length,.08,width,heading);
    for(let s=0;s<length;s+=.54) {
      const x=a[0]+dx*s/length, z=a[1]+dz*s/length;
      for(const side of [-.35,0,.35]) {
        const tint=new THREE.Color().setHSL(.24+random()*.055,.2,.50+random()*.16);
        objects.foliage(paint.leaves,[x+side*width*dz/length,.46+random()*.15,z-side*width*dx/length],
          [1.5,height*(1.09+random()*.23),1],[random()*.28,heading+random()*.9-.45,0],tint);
      }
    }
  };
  for(const h of hedges.slice(0,4)) hedge(...h);
  for(let z=1642;z<=1740;z+=12.7) {
    makeTree(objects,paint,random,1396+(z-1639)*.02,z,.88+random()*.18);
    makeTree(objects,paint,random,1384.4+(z-1640)*.026,z+6,.98+random()*.18);
  }
  for(let x=626;x<=1238;x+=13.2) {
    if(Math.abs(x-854)<18||Math.abs(x-720)<14)continue;
    const z=1857.9-(x-777)*.049;
    makeTree(objects,paint,random,x,z+7.1,1.05+random()*.29);
    makeTree(objects,paint,random,x+3,z-40,1.07+random()*.35);
    if(Math.floor(x/13.2)%3===0) lightPole(objects,paint,x,z+7.4,false);
  }
  for(const h of hedges.slice(4)) hedge(...h);
  for(let z=1848;z<=2160;z+=12) {
    makeTree(objects,paint,random,1391+(z-1848)*.044,z,.88+random()*.45);
    makeTree(objects,paint,random,1457+(z-1848)*.045,z+4,.90+random()*.44);
  }
  signal(objects,paint,1387.8,1772.8,8.3);
  signal(objects,paint,1448.8,1775.2,-7.1);
  for(const x of [1401.9,1403.2,1423.7,1425.1]) {
    for(let z=1490;z<1740;z+=22) {
      const y=6.1-Math.sin((z-1490)*.041)*.11;
      objects.rod(paint.steel,[x+(z-1490)*.038,y,z],[x+(z+22-1490)*.038,6.1-Math.sin((z+22-1490)*.041)*.11,z+22],.021);
    }
  }
  const sx=1398.55,sz=1671.1;
  objects.rod(paint.steel,[sx,.1,sz],[sx,3.65,sz],.072);
  objects.cuboid(paint.sign,sx,3.44,sz,1.08,.72,.068,-.08);
  const label=texture(256,(ctx,n)=>{
    ctx.fillStyle='#29527a';ctx.fillRect(0,0,n,n);
    ctx.strokeStyle='#dce6e8';ctx.lineWidth=4;ctx.strokeRect(7,8,n-14,n-16);
    ctx.fillStyle='#f5f0e5';ctx.font='600 39px "Microsoft YaHei UI", sans-serif';
    ctx.textAlign='center';ctx.fillText('磁器口',n/2,162);
    ctx.beginPath();ctx.moveTo(n*.50,108);ctx.lineTo(n*.50,57);ctx.lineTo(n*.66,57);ctx.stroke();
    ctx.beginPath();ctx.moveTo(n*.61,43);ctx.lineTo(n*.70,57);ctx.lineTo(n*.61,71);ctx.fill();
  },false);
  const roadSign=new THREE.Mesh(new THREE.PlaneGeometry(1.02,.65),
    new THREE.MeshStandardMaterial({map:label,roughness:.78,side:THREE.DoubleSide}));
  roadSign.rotation.y=Math.PI-.08;
  roadSign.position.set(sx,3.44,sz-.05);
  root.add(roadSign);
}

export function buildCiqikou() {
  const root=new THREE.Group();
  root.name='磁器口手工重建样段';
  const paint=makePaints(), meshes=new Objects(), surfaces=new Surfaces();
  for(const row of world.buildings) {
    if(!hasStreetModel(row[0]))continue;
    shell(surfaces,meshes,paint,row,profiles[row[0]]);
  }
  roadDetails(surfaces,meshes,paint);
  streetFurniture(meshes,paint,root);
  streetFixtures(surfaces,meshes,paint,root);
  surfaces.commit(root);
  meshes.commit(root);
  root.traverse(object=>{
    if(!object.isMesh||object.material.transparent)return;
    object.receiveShadow=true;
    object.castShadow=true;
  });
  return root;
}
