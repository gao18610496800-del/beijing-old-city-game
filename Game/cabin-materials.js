import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const vec=(...a)=>new THREE.Vector3(...a);
export function surface(color,roughness=.75,metalness=.04,options={}) {
  return new THREE.MeshStandardMaterial({color,metalness,roughness,side:THREE.DoubleSide,...options});
}
export function pad(parent,mat,w,h,d,x,y,z,radius=.009) {
  const g=new RoundedBoxGeometry(w,h,d,2,Math.min(radius,w*.49,h*.49,d*.49));
  const o=new THREE.Mesh(g,mat);
  o.position.set(x,y,z);parent.add(o);
  return o;
}
export function cylinder(parent,mat,x,y,z,r,depth) {
  const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,depth,40),mat);
  o.rotation.x=Math.PI/2;o.position.set(x,y,z);parent.add(o);
  return o;
}
export function pane(parent,mat,w,h,x,y,z,r=.001) {
  const path=new THREE.Shape();
  path.moveTo(-w/2+r,-h/2);
  path.lineTo(w/2-r,-h/2);path.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);
  path.lineTo(w/2,h/2-r);path.quadraticCurveTo(w/2,h/2,w/2-r,h/2);
  path.lineTo(-w/2+r,h/2);path.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);
  path.lineTo(-w/2,-h/2+r);path.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
  const g=new THREE.ShapeGeometry(path,6),uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/w+.5,uv.getY(i)/h+.5);
  const o=new THREE.Mesh(g,mat);o.position.set(x,y,z);parent.add(o);
  return o;
}
export function pipe(parent,mat,points,radius,steps=30) {
  const curve=new THREE.CatmullRomCurve3(points.map(p=>vec(...p)));
  const o=new THREE.Mesh(new THREE.TubeGeometry(curve,steps,radius,8,false),mat);
  parent.add(o);
  return o;
}
export function shell(parent,mat,n,m,at,u=1,v=1) {
  const positions=[],uv=[],index=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    positions.push(...at(i/n,j/m));uv.push(u*i/n,v*j/m);
    if(i<n&&j<m) {
      const a=j*(n+1)+i,b=a+n+1;
      index.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  const o=new THREE.Mesh(geo,mat);parent.add(o);return o;
}
export function stitch(parent,points,colour=0xbf9980) {
  const path=new THREE.CatmullRomCurve3(points.map(p=>vec(...p)));
  const g=new THREE.BufferGeometry().setFromPoints(path.getPoints(80));
  const m=new THREE.LineDashedMaterial({color:colour,dashSize:.004,gapSize:.0025});
  const o=new THREE.Line(g,m);o.computeLineDistances();parent.add(o);
}
function grain(kind) {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d');
  const data=ctx.createImageData(512,256);
  let seed=95823;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<256;y++) {
    const fibre=rnd();
    for(let x=0;x<512;x++) {
      const i=(y*512+x)*4;
      const t=x/512*2*Math.PI;
      const warped=y+3*Math.sin(t*2+y*.014)+1.75*Math.sin(3*t-y*.05);
      const tone=kind==='wood'?164+fibre*27+10*Math.sin(warped*.8)+14*Math.sin(warped*1.8)+rnd()*9:
        kind==='alloy'?184+fibre*19+rnd()*9:190+rnd()*56+Math.sin(x*2+y)*6;
      data.data[i]=tone;
      data.data[i+1]=tone*(kind==='wood'?.81:1);
      data.data[i+2]=tone*(kind==='wood'?.67:1);
      data.data[i+3]=255;
    }
  }
  ctx.putImageData(data,0,0);
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=6;
  return map;
}
export function cabinMaterials() {
  const leather=grain('leather'),wood=grain('wood'),brushed=grain('alloy');
  const hide=colour=>surface(colour,.76,.015,{map:leather,bumpMap:leather,bumpScale:.00025});
  return {
    hide:hide(0x313437),rim:hide(0x22262a),tan:hide(0x945c3e),darkTan:hide(0x613d2e),
    cloth:hide(0x77736e),liner:hide(0x454441),
    trim:surface(0x181c20,.42,.28),piano:surface(0x11161b,.21,.43),
    wood:surface(0x936343,.40,.1,{map:wood}),black:surface(0x080a0b,.9,0),
    alloy:surface(0xc2c5c5,.32,.62,{map:brushed}),
    satin:surface(0x99a0a4,.31,.6),slat:surface(0x34383b,.46,.3),
    paint:surface(0x92a0ae,.32,.54),
    light:new THREE.MeshBasicMaterial({color:0xb0d5d5}),
    red:new THREE.MeshBasicMaterial({color:0xee6656})
  };
}
