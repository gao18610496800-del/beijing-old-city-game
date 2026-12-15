import * as THREE from 'three';
import {bodyDamage} from './crash-effects.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function instrumentPanel(material) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(material.emissiveMap.image,0,0,1024,256);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='600 178px "Segoe UI",sans-serif';
  const screen=new THREE.CanvasTexture(canvas);
  screen.flipY=false;
  screen.colorSpace=THREE.SRGBColorSpace;
  screen.generateMipmaps=false;
  screen.minFilter=THREE.LinearFilter;
  material.emissiveMap=screen;
  material.emissive.setHex(0xffc878);
  material.emissiveIntensity=1.32;
  let oldSpeed=null;
  return speed=>{
    if(oldSpeed===speed)return;
    ctx.fillStyle='#000';
    ctx.fillRect(462,31,285,167);
    ctx.fillStyle='#fff';
    ctx.fillText(String(speed),598,112,257);
    screen.needsUpdate=true;
    oldSpeed=speed;
  };
}

// The body and suspension positions are those of the CC BY Car Concept mesh.
// Rotate its native forward axis into the game's negative Z driving direction.
export async function makePlayerCar() {
  const serial=atob(window.CITY_CAR);
  const bytes=new Uint8Array(serial.length);
  for (let i=0;i<serial.length;i++) bytes[i]=serial.charCodeAt(i);
  const {scene:model}=await new GLTFLoader().parseAsync(bytes.buffer,'');
  const frame=new THREE.Group();
  frame.name='PlayerCar';
  model.rotation.y=Math.PI;
  const paint=new THREE.MeshPhysicalMaterial({
    color:0x486477,metalness:.62,roughness:.21,clearcoat:1,clearcoatRoughness:.093,envMapIntensity:1.37,
  });
  const graphite=new THREE.MeshStandardMaterial({
    color:0x282e32,roughness:.30,metalness:.47,envMapIntensity:1.20,
  });
  const glass=new THREE.MeshPhysicalMaterial({
    color:0x52616b,transparent:true,opacity:.51,metalness:.22,roughness:.075,
    clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.05,side:THREE.DoubleSide,depthWrite:false,
  });
  const brake=new THREE.MeshStandardMaterial({
    color:0xa92519,emissive:0xff1511,emissiveIntensity:.62,roughness:.22,metalness:.17,
  });
  const wheels=[],windshields=[];
  const seats=new THREE.MeshStandardMaterial({color:0x5b4334,roughness:.68});
  let steering,steeringHome,drawSpeed;
  model.traverse(node=>{
    if(/^Wheel(Front|Rear)[LR]$/.test(node.name)) {
      const front=node.name.includes('Front');
      // Original presentation has wheels turned to one side.
      const home=node.quaternion.clone();
      if (front) home.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),Math.PI/6));
      wheels.push({node,front,home});
      node.quaternion.copy(home);
    }
    if(node.name==='InteriorSteeringCylinder') {
      steering=node;
      steeringHome=node.quaternion.clone().multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/12));
    }
    if(!node.isMesh)return;
    node.receiveShadow=true;
    const m=node.material;
    if (m.name==='Glass') {
      node.material=glass;
      windshields.push(node);
    } else if(m.name==='Dashboard')drawSpeed=instrumentPanel(m);
    else if(m.name==='Paint 1 Carmine')node.material=paint;
    else if(m.name==='Paint 2 Carmine')node.material=graphite;
    else if(m.name==='Brakelight')node.material=brake;
    else if(m.name==='License')node.material=graphite;
    else if(/Interior 3/.test(m.name))node.material=seats;
    else if(m.name==='Headlight') m.emissiveIntensity=.83;
    if(/SteeringEmblem/.test(node.name))node.visible=false;
  });
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model,true);
  const center=bounds.getCenter(new THREE.Vector3());
  const scale=4.54/(bounds.max.z-bounds.min.z);
  model.scale.setScalar(scale);
  model.position.set(-center.x*scale,.067-bounds.min.y*scale,-center.z*scale);
  frame.add(model);
  const shade=document.createElement('canvas');
  shade.width=256;shade.height=512;
  const ctx=shade.getContext('2d');
  ctx.filter='blur(16px)';
  ctx.fillStyle='rgba(5,9,13,.88)';
  ctx.beginPath();ctx.roundRect(30,46,196,420,55);ctx.fill();
  ctx.filter='blur(5px)';
  ctx.fillStyle='rgba(4,7,9,.84)';
  for(const x of [31,224])for(const y of [102,391])ctx.fillRect(x-12,y-20,24,42);
  const map=new THREE.CanvasTexture(shade);
  const ambient=new THREE.Mesh(new THREE.PlaneGeometry(3.38,6.12),
    new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.99}));
  ambient.rotation.x=-Math.PI/2;
  ambient.position.y=.107;
  ambient.renderOrder=1;
  frame.add(ambient);
  // Use a fictional in-game plate in place of the sample model's decorative plate.
  const plate=document.createElement('canvas');plate.width=512;plate.height=144;
  const panel=plate.getContext('2d');
  panel.fillStyle='#154589';panel.fillRect(0,0,512,144);
  panel.strokeStyle='#d8e1e1';panel.lineWidth=4;panel.strokeRect(6,6,500,132);
  panel.fillStyle='#eff2e6';panel.font='bold 88px "Microsoft YaHei UI",sans-serif';
  panel.textAlign='center'; panel.textBaseline='middle';
  panel.fillText('京 A·07X25',256,70,462);
  const plateMap=new THREE.CanvasTexture(plate);plateMap.colorSpace=THREE.SRGBColorSpace;
  const registration=new THREE.Mesh(new THREE.PlaneGeometry(.44,.126),new THREE.MeshStandardMaterial({map:plateMap}));
  registration.position.set(model.position.x,model.position.y+.315*scale,model.position.z+1.924*scale);
  registration.rotation.x=-.26;
  frame.add(registration);
  const damage=bodyDamage(frame,model,[paint,graphite,brake],registration);
  let rotation=0,turn=0;
  const localX=new THREE.Vector3(1,0,0),localZ=new THREE.Vector3(0,0,1),localY=new THREE.Vector3(0,1,0);
  const heading=new THREE.Quaternion(),roll=new THREE.Quaternion();
  let dashSpeed=0;
  return {
    object:frame,
    damage,
    setReflections(probe) {
      for (const mat of [paint,glass,graphite]) {
        if(mat.envMap===probe)continue;
        mat.envMap=probe;
        mat.needsUpdate=true;
      }
    },
    update(distance,steer,braking,interior,dt,speed) {
      turn=THREE.MathUtils.damp(turn,steer,9,dt);
      rotation=(rotation+distance/(.37*scale))%(2*Math.PI);
      heading.setFromAxisAngle(localZ,-turn*.43);
      roll.setFromAxisAngle(localX,rotation);
      for(const {node,front,home} of wheels) {
        node.quaternion.copy(home).multiply(roll);
        if(front)node.quaternion.premultiply(heading);
      }
      if(steering)steering.quaternion.copy(steeringHome).multiply(heading.setFromAxisAngle(localY,turn*1.4));
      dashSpeed=Math.round(Math.abs(speed)*3.6);
      if(drawSpeed)drawSpeed(dashSpeed);
      brake.emissiveIntensity=braking?4.8:.59;
      for(const pane of windshields)pane.visible=!interior;
    },
    stats:()=>({wheels:wheels.length,rotation,turn,braking:brake.emissiveIntensity>1,dashSpeed}),
  };
}
