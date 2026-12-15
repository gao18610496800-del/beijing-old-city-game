import { makeCabin } from './cabin.js';
import * as THREE from 'three';
import { buildSedan } from './vehicle.js';
import { scenes } from './story.js';
import { vans, departure } from './campaign.js';

function material(color,metalness=.05,roughness=.64) {
  return new THREE.MeshStandardMaterial({color,metalness,roughness});
}
function box(parent,paint,x,y,z,w,h,d) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),paint);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}
function placard(parent,text,x,y,z,width,height,rotation=0,colour='#17525a') {
  const canvas=document.createElement('canvas');
  canvas.width=640;canvas.height=184;
  const c=canvas.getContext('2d');
  c.fillStyle=colour;c.fillRect(0,0,640,184);
  c.strokeStyle='#fff5db99';c.lineWidth=3;c.strokeRect(8,8,624,168);
  c.font='bold 100px "Microsoft YaHei",sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillStyle='#fff5db';c.fillText(text,320,91,570);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map}));
  panel.position.set(x,y,z);panel.rotation.y=rotation;parent.add(panel);
}

function minibus(code,colour) {
  const g=new THREE.Group();
  const body=material(colour,.19,.32),rubber=material(0x192022),chrome=material(0x888e91,.65,.28);
  const glass=material(0x314958,.53,.16),white=material(0xf4f4dc),tail=material(0xc3312a);
  box(g,body,0,.87,0,2.02,1.12,5.5);
  box(g,body,0,1.76,.29,1.98,1.2,4.86);
  box(g,body,0,2.39,.32,2.01,.12,4.98);
  box(g,glass,0,1.76,-2.18,1.9,1.01,.07).rotation.x=-.11;
  box(g,glass,0,1.83,2.742,1.78,.81,.04);
  box(g,rubber,0,.72,-2.763,1.10,.36,.06);
  for(const k of [-1,1]) {
    for(let i=0;i<4;i++)box(g,glass,k*1.004,1.815,-1.51+i*1.18,.037,.89,1.095);
    box(g,chrome,k*1.028,.65,0,.025,.084,5.28);
    box(g,chrome,k*1.031,1.24,-.97,.02,.045,.24);
    box(g,rubber,k*1.115,1.61,-2.14,.20,.23,.13);
    box(g,white,k*.79,.90,-2.772,.39,.19,.05);
    box(g,tail,k*.907,.98,2.762,.16,.61,.05);
    for(const axle of [1.7,-1.8]) {
      for(const [paint,r,w,off] of [[rubber,.424,.27,.92],[chrome,.247,.28,.951],[rubber,.093,.29,.974]]) {
        const wheel=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,24),paint);
        wheel.rotation.z=Math.PI/2;
        wheel.position.set(k*off,.43,axle);
        g.add(wheel);
      }
    }
    placard(g,code,k*1.032,1.83,-.36,.96,.36,k*Math.PI/2);
    placard(g,'球队接送',k*1.033,1.045,.66,1.4,.42,k*Math.PI/2,'#275684');
    placard(g,code,0,1.68,k*2.79,1.06,.38,k>0?0:Math.PI);
  }
  box(g,rubber,0,.035,0,1.92,.034,5.3);
  return g;
}

function counter(name) {
  const group=new THREE.Group();
  const base=material(0x474e4a),wood=material(0x997458),grey=material(0x93938d);
  box(group,base,0,.52,0,1.8,.94,.77);
  box(group,wood,0,1.03,0,1.95,.08,.90);
  for(const side of [-1,1]) {
    box(group,grey,side*.86,1.73,0,.05,1.52,.06);
    placard(group,name,0,2.30,side*.05,1.84,.48,side<0?Math.PI:0);
    placard(group,'材料交接',0,.63,side*.405,1.35,.35,side<0?Math.PI:0,'#475144');
  }
  box(group,base,0,2.6,0,2.24,.12,1.4);
  for(let i=0;i<4;i++)box(group,material(i%2?0xd8c7a6:0x6c8c8d),-.4,1.1+i*.046,0,.54,.044,.32);
  box(group,material(0xdedacf),.30,1.09,.09,.38,.032,.28);
  return group;
}

export function campaignSet(scene) {
  const sedan=new THREE.Group();
  const body=buildSedan();
  const interior=makeCabin();
  body.traverse(obj=>{
    if(!obj.isMesh)return;
    if(obj.material.color.getHex()===0x697477) {
      obj.material.color.setHex(0xb8c4ca);
      obj.material.metalness=.56;
    } else if(obj.material.color.getHex()===0x273a45) {
      obj.material.transparent=true;obj.material.opacity=.24;obj.material.depthWrite=false;
    }
  });
  sedan.add(body,interior.cabin);
  const parked=vans.map(van=>{
    const g=minibus(van.code,van.colour);
    g.position.set(van.position[0],.069,van.position[1]);
    g.rotation.y=Math.PI-.032;
    return g;
  });
  const spareA=minibus('备 01',0xdbe0db),spareB=minibus('备 02',0x546980);
  const counters=Object.entries({slip:'接送值班台',dispatch:'车辆调度',archive:'车队档案',statement:'材料登记'})
    .map(([id,name])=>{
      const obj=counter(name);
      const [x,z]=scenes[id].target.position;
      obj.position.set(x,.074,z);
      obj.rotation.y=Math.PI/2;
      return [id,obj];
    });
  scene.add(sedan,...parked,spareA,spareB,...counters.map(row=>row[1]));
  function update(s,inside) {
    sedan.visible=s.mode===3||s.step==='board';
    body.visible=!inside;
    if(sedan.visible) {
      const [x,z]=s.mode===3?[s.x,s.z]:departure;
      sedan.position.set(x,.066,z);
      sedan.rotation.y=s.mode===3?-s.angle:Math.PI/2;
    }
    for(const [index,g] of parked.entries()) {
      g.visible=['inspect','coach','dispatch','handoff'].includes(s.step)||
        (s.teamSafe&&index===1);
    }
    spareA.visible=s.step==='handoff';
    spareB.visible=spareA.visible&&s.rescue==='dispatch';
    spareA.position.set(1377.7,.07,1278);
    spareB.position.set(1378.1,.07,1288);
    for(const [step,obj] of counters)obj.visible=s.step===step;
  }
  return {update,sedan,interior};
}
