import * as THREE from 'three';

const P=new THREE.Vector3();
function shape(vertices,indices,material) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices.flat(),3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,material);
}

function panel(parent,material,a,b,c,d) {
  parent.add(shape([a,b,c,d],[0,1,2,0,2,3],material));
}

function box(parent,material,size,center,angles=[0,0,0]) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);
  mesh.position.set(...center);
  mesh.rotation.set(...angles);
  parent.add(mesh);
  return mesh;
}

function ring(row) {
  const [z,w,bottom,waist,deck]=row;
  return [
    [-w*.84,bottom,z],[-w,.37,z],[-w,waist,z],[-w*.86,deck-.035,z],[-w*.58,deck,z],
    [w*.58,deck,z],[w*.86,deck-.035,z],[w,waist,z],[w,.37,z],[w*.84,bottom,z],
  ];
}

function skin(slices,material) {
  const rings=slices.map(ring);
  const vertices=rings.flat();
  const segments=rings[0].length;
  const indices=[];
  for(let row=1;row<rings.length;row++) {
    for(let k=0;k<segments;k++) {
      const n=(k+1)%segments;
      const base=(row-1)*segments, top=row*segments;
      indices.push(base+k,top+k,top+n,base+k,top+n,base+n);
    }
  }
  const last=(rings.length-1)*segments;
  for(let i=1;i<segments-1;i++) {
    indices.push(0,i+1,i,last,last+i,last+i+1);
  }
  return shape(vertices,indices,material);
}

function line(parent,a,b,r,material) {
  const v=new THREE.Vector3(...a), w=new THREE.Vector3(...b);
  const dir=w.clone().sub(v);
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),6),material);
  mesh.position.copy(v.lerp(w,.5));
  mesh.quaternion.setFromUnitVectors(P.set(0,1,0),dir.normalize());
  parent.add(mesh);
}

function wheel(parent,tire,hub,dark,x,z) {
  const group=new THREE.Group();
  group.position.set(x,.34,z);
  group.rotation.y=Math.PI/2;
  const tread=new THREE.Mesh(new THREE.TorusGeometry(.265,.092,8,20),tire);
  const side=new THREE.Mesh(new THREE.CylinderGeometry(.249,.249,.134,28),tire);
  side.rotation.x=Math.PI/2;
  group.add(tread,side);
  const alloy=new THREE.Mesh(new THREE.CylinderGeometry(.185,.185,.16,28),hub);
  alloy.rotation.x=Math.PI/2;
  group.add(alloy);
  const sign=Math.sign(x);
  for(let i=0;i<10;i++) {
    const a=Math.PI*2*i/10;
    box(group,dark,[.026,.103,.012],[Math.sin(a)*.116,Math.cos(a)*.116,sign*.085],[0,0,-a]);
  }
  parent.add(group);
}

export function buildSedan() {
  const group=new THREE.Group();
  const std=(color,roughness=.53,metalness=0)=>new THREE.MeshStandardMaterial({
    color,roughness,metalness,side:THREE.DoubleSide,
  });
  const body=std(0x697477,.38,.26);
  const trim=std(0x33383a,.63,.12), rubber=std(0x27292a,.96);
  const glass=std(0x273a45,.29,.2);
  const headlight=std(0xd6e0de,.19,.22);
  const alloy=std(0xb2b3ad,.41,.42);
  const red=std(0xa62e2e,.26,.13);
  red.emissive.setHex(0x661511);
  red.emissiveIntensity=.22;
  group.add(skin([
    [-2.18,.72,.33,.63,.81],[-2.07,.83,.29,.72,.85],[-1.75,.91,.27,.76,.87],
    [-1.12,.93,.28,.76,.89],[-.50,.92,.27,.76,.90],[.30,.93,.27,.74,.91],
    [1.15,.93,.27,.74,.91],[1.83,.89,.29,.72,.90],[2.10,.82,.31,.67,.86],[2.18,.72,.33,.64,.83],
  ],body));
  box(group,trim,[1.52,.16,3.82],[0,.255,0]);
  box(group,trim,[1.6,.27,.19],[0,.445,-2.08]);
  box(group,trim,[1.61,.25,.18],[0,.435,2.08]);

  const floor=[[-.78,.87,-1.13],[.78,.87,-1.13],[-.79,.88,1.35],[.79,.88,1.35]];
  const top=[[-.65,1.39,-.66],[.65,1.39,-.66],[-.64,1.39,.76],[.64,1.39,.76]];
  panel(group,glass,floor[0],floor[1],top[1],top[0]);
  panel(group,glass,floor[3],floor[2],top[2],top[3]);
  panel(group,glass,floor[2],floor[0],top[0],top[2]);
  panel(group,glass,floor[1],floor[3],top[3],top[1]);
  panel(group,body,top[0],top[1],top[3],top[2]);
  for(const sign of [-1,1]) {
    const f=sign===-1?0:1,b=sign===-1?2:3;
    line(group,floor[f],top[f],.049,body);
    line(group,floor[b],top[b],.070,body);
    line(group,[sign*.78,.89,.04],[sign*.66,1.39,.10],.027,trim);
    line(group,top[f],top[b],.041,body);
    line(group,floor[f],floor[b],.019,alloy);
    box(group,trim,[.25,.13,.15],[sign*.84,.95,-.77],[0,sign*.1,0]);
    box(group,body,[.154,.11,.16],[sign*.93,1.0,-.76],[0,sign*.1,.12]);
    for(const z of [-.17,.78])box(group,alloy,[.026,.037,.19],[sign*.925,.763,z]);
    for(const z of [-1.4,1.39]) wheel(group,rubber,alloy,trim,sign*.86,z);
    const x=sign*.61;
    panel(group,red,[x-.20,.72,2.156],[x+.2,.71,2.155],[x+.17,.57,2.181],[x-.20,.59,2.184]);
    panel(group,headlight,[x-.21,.715,-2.154],[x+.20,.720,-2.145],[x+.18,.62,-2.18],[x-.21,.635,-2.187]);
  }
  box(group,trim,[1.24,.16,.055],[0,.44,2.171]);
  box(group,trim,[1.20,.18,.055],[0,.51,-2.182]);
  box(group,std(0x335993),[.40,.117,.011],[0,.505,-2.217]);
  box(group,std(0x355787),[.42,.115,.026],[0,.68,2.186]);
  box(group,alloy,[.15,.022,.014],[0,.80,2.182]);
  box(group,trim,[1.19,.055,.014],[0,.54,-2.201]);
  return group;
}
