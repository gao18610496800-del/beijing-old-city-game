import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { appearance, dress, prepareGarments } from './appearance.js';

export const choices={m1:'短发',m2:'平头',m3:'偏分',m4:'休闲短发',f1:'束发',f2:'短发',f3:'长发',f4:'盘发'};
export function validRole(role) {
  return role && Object.hasOwn(choices,role.model) && typeof role.name==='string' &&
    role.name.trim().length>0 && Array.from(role.name.trim()).length<=10;
}
function makeClip(group,sex,action) {
  const spec=window.CAST.motion[sex][action];
  const rest=group.getObjectByName('Bip01').position.y;
  const tracks=[];
  for(const track of spec.tracks) {
    if(!group.getObjectByName(track.name.split('.')[0]))continue;
    if(track.kind==='pos') {
      const values=track.values.map((v,i)=>i%3===1 && action!=='sit'?v+rest:v);
      tracks.push(new THREE.VectorKeyframeTrack(track.name,track.times,values));
    } else {
      tracks.push(new THREE.QuaternionKeyframeTrack(track.name,track.times,track.values));
    }
  }
  return new THREE.AnimationClip(action,spec.duration,tracks);
}
async function actorSource(key) {
  const data=window.CAST.models[key];
  const textures={};
  await Promise.all(Object.entries(data.files).map(async ([channel,url])=>{
    const t=await new THREE.TextureLoader().loadAsync(url);
    t.colorSpace=THREE.SRGBColorSpace;
    t.anisotropy=4;
    textures[channel]=t;
  }));
  // The original FBX refers to external TGA files. Rebind its named material
  // slots to the colour maps shipped with this offline build.
  const manager=new THREE.LoadingManager();
  manager.addHandler(/.*/,{setPath(){return this;},load(){return new THREE.Texture();}});
  const content=Uint8Array.from(atob(data.actor),ch=>ch.charCodeAt(0));
  const group=new FBXLoader(manager).parse(content.buffer,'');
  group.children.filter(child=>child.isLight||child.isCamera).forEach(child=>group.remove(child));
  group.traverse(node=>{
    if(!node.isMesh)return;
    const make=m=>{
      const opacity=/opacity/i.test(m.name);
      const channel=opacity?'opacity':/head/i.test(m.name)?'head':'body';
      return new THREE.MeshStandardMaterial({
        name:m.name,map:textures[channel],roughness:opacity?.83:.79,
        alphaTest:opacity?.32:0,side:opacity?THREE.DoubleSide:THREE.FrontSide,
      });
    };
    node.material=Array.isArray(node.material)?node.material.map(make):make(node.material);
    node.frustumCulled=false;
    node.receiveShadow=true;
  });
  group.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(group,true);
  const height=bounds.max.y-bounds.min.y;
  group.scale.setScalar((key[0]==='f'?1.69:1.79)/height);
  const clips={};
  for(const action of ['idle','walk','run','sit'])clips[action]=makeClip(group,key[0],action);
  return {group,clips};
}

function shadow() {
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),shade=ctx.createRadialGradient(64,64,5,64,64,64);
  shade.addColorStop(0,'#0e151ac9'); shade.addColorStop(.45,'#10161965'); shade.addColorStop(1,'#0b0c0e00');
  ctx.fillStyle=shade;ctx.fillRect(0,0,128,128);
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.9,.66),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,
  }));
  mesh.rotation.x=-Math.PI/2;
  mesh.position.y=.025;
  return mesh;
}

export async function createCast() {
  const sources=new Map(await Promise.all(Object.keys(choices).map(async key=>[key,await actorSource(key)])));
  prepareGarments(sources);
  function instantiate(key) {
    const src=sources.get(key);
    const rig=clone(src.group);
    const root=new THREE.Group();
    root.add(rig);
    const shade=shadow();
    root.add(shade);
    const mixer=new THREE.AnimationMixer(rig);
    let actionName='',action;
    function animate(name,dt,rate=1) {
      if(actionName!==name) {
        const previous=action;
        action=mixer.clipAction(src.clips[name]);
        action.reset().play();
        if(previous) {
          if(name==='sit'||actionName==='sit')previous.stop();
          else action.crossFadeFrom(previous,.16,false);
        }
        actionName=name;
        shade.visible=name!=='sit';
      }
      action.timeScale=rate;
      mixer.update(dt);
    }
    animate('idle',.1);
    const mesh=rig.children.find(node=>node.isSkinnedMesh);
    let outfitKey='',faceKey='',shape;
    function release() {
      if(!shape)return;
      mesh.geometry.dispose();
      for(const m of mesh.material)if(m.userData.dyed)m.dispose();
    }
    function apply(role) {
      if(!role)return;
      const look=appearance(role);
      const outfit=JSON.stringify(look.clothes),face=JSON.stringify(look.face);
      if(outfitKey!==outfit) {
        release();
        shape=dress(mesh,sources,look);
        outfitKey=outfit;
        faceKey='';
      }
      if(face!==faceKey) {
        shape(look.face);
        faceKey=face;
      }
    }
    function dispose(){
      release();
      shade.geometry.dispose();
      shade.material.map.dispose();
      shade.material.dispose();
    }
    function fingerprint(){
      const pos=mesh.geometry.attributes.position;
      let signature=0;
      for(let i=0;i<pos.count;i+=7)signature+=(pos.getX(i)*.37+pos.getY(i)*.29+pos.getZ(i)*.31)*(i%19);
      return [pos.count,Math.round(signature*100),faceKey,outfitKey];
    }
    return {root,animate,key,apply,dispose,fingerprint,animation:()=>actionName};
  }
  return {instantiate};
}

export function castingRoom(cast,environment) {
  const stage=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(29,1,.06,35);
  stage.environment=environment;
  stage.environmentIntensity=.36;
  const key=new THREE.DirectionalLight(0xffeee1,2.25);
  key.position.set(3,4,3.5);
  const rim=new THREE.DirectionalLight(0xffcf93,2);
  rim.position.set(-3,3,-3);
  stage.add(key,rim,new THREE.HemisphereLight(0xe2ebff,0xa6a29a,1.35));
  const actors=Object.keys(choices).map(cast.instantiate);
  for(const actor of actors)stage.add(actor.root);
  const floor=new THREE.Mesh(new THREE.CircleGeometry(1.45,80),
    new THREE.MeshStandardMaterial({color:0x363d3b,roughness:1}));
  floor.rotation.x=-Math.PI/2;
  stage.add(floor);
  stage.background=new THREE.Color(0x252d2b);
  return (renderer,role,angle,dt,zoom)=>{
    const model=role.model;
    const {clientWidth:w,clientHeight:h}=renderer.domElement;
    const vertical=w<700;
    camera.aspect=w/h;
    const distance=zoom?(vertical?2.1:1.02):(vertical?8.55:4.55);
    const focus=zoom?(model[0]==='f'?1.55:1.65):.90;
    camera.position.set(0,zoom?focus+.04:1.15,distance);
    camera.lookAt(0,focus,0);
    camera.setViewOffset(w,h,vertical?0:-w*.185,vertical?h*.235:0,w,h);
    camera.updateProjectionMatrix();
    for(const actor of actors) {
      actor.root.visible=actor.key===model;
      if(actor.root.visible) {
        actor.apply(role);
        actor.root.rotation.y=angle;
        actor.animate('idle',dt);
      }
    }
    renderer.render(stage,camera);
  };
}
