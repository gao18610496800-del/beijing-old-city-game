import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {buildSedan} from './vehicle.js';
import {phase,streetLife} from './street-life.js';
import {encounters,owns,personKey,upset} from './encounters.js';
import {carry,gesture,releasePose,satchel,impactPose} from './street-poses.js';
import {impacts} from './impacts.js';
import {vehicleContact} from './vehicle-contact.js';

const finishes=[0xbfc6c9,0x1e2c39,0xe7e4d9,0x25575b,0x738592,0x343843,0x722d29,0xedece6,0x8b9594,0x172d4a];
function vehicleBatches(group) {
  const sample=buildSedan();
  // Set lenses proud of the curved boot panel, including side returns.
  const add=(material,x,y,z,w,h,d)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
    mesh.position.set(x,y,z);
    sample.add(mesh);
  };
  const red=new THREE.MeshBasicMaterial({color:0xa62e2e});
  const bevel=new THREE.MeshStandardMaterial({color:0x25272b,metalness:.5,roughness:.4});
  const chrome=new THREE.MeshStandardMaterial({color:0xa4afb1,metalness:.73,roughness:.23});
  const white=new THREE.MeshBasicMaterial({color:0xe6e3d9});
  for(const side of [-1,1]) {
    add(bevel,.53*side,.687,2.17,.43,.16,.06);
    add(red,.53*side,.70,2.2,.40,.088,.024);
    add(white,.405*side,.632,2.2,.123,.022,.024);
    add(red,.767*side,.69,2.069,.115,.09,.21);
    add(chrome,.58*side,.735,-2.18,.34,.029,.034);
    add(white,.575*side,.69,-2.185,.36,.067,.029);
    add(chrome,.64*side,.39,2.177,.19,.042,.025);
  }
  add(bevel,0,.802,2.154,1.47,.033,.082);
  add(chrome,0,.607,2.19,.633,.018,.019);
  add(chrome,0,.683,2.2,.093,.047,.02);
  add(red,0,.926,1.272,.32,.034,.033);
  add(bevel,0,.535,-2.184,.752,.239,.024);
  add(chrome,0,.666,-2.198,.798,.022,.012);
  sample.updateMatrixWorld(true);
  const sets=new Map();
  sample.traverse(obj=>{
    if(!obj.isMesh)return;
    const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(obj.matrixWorld);
    const key=obj.material;
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(g);
  });
  const all=[];
  function batch(geom,material,kind) {
    const mesh=new THREE.InstancedMesh(geom,material,64);
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    all.push({mesh,kind});
    group.add(mesh);
  }
  for(const [mat,parts] of sets) {
    const geom=mergeGeometries(parts,false);
    const colour=mat.color.getHex();
    if(colour===0x697477) {
      mat.color.setHex(0xffffff);
      mat.roughness=.26;
      batch(geom,mat,'paint');
    } else if(colour===0xa62e2e) {
      batch(geom,new THREE.MeshBasicMaterial(),'tail');
    } else batch(geom,mat,'trim');
    parts.forEach(g=>g.dispose());
  }
  const shadow=new THREE.PlaneGeometry(2.17,4.65).rotateX(-Math.PI/2).translate(0,.039,0);
  batch(shadow,new THREE.MeshBasicMaterial({color:0x101013,transparent:true,opacity:.55,depthWrite:false}),'shadow');
  const tmp=new THREE.Object3D(),tint=new THREE.Color();
  return cars=>{
    cars.forEach((c,i)=>{
      tmp.position.set(c.x,c.parked?.116:.058,c.z);
      tmp.rotation.y=Math.atan2(-c.dx,-c.dz);
      tmp.scale.set(c.id%3===0?1.035:1,c.id%4===0?1.14:1,c.id%5===0?1.07:1);
      if(c.dents){
        const {front=0,rear=0,left=0,right=0}=c.dents;
        tmp.scale.z*=1-.074*(front+rear);tmp.scale.x*=1-.065*(left+right);
        tmp.position.x+=.155*(rear-front)*c.dx+.06*(right-left)*c.dz;
        tmp.position.z+=.155*(rear-front)*c.dz-.06*(right-left)*c.dx;
      }
      tmp.updateMatrix();
      for(const {mesh,kind} of all) {
        mesh.setMatrixAt(i,tmp.matrix);
        if(kind==='paint')mesh.setColorAt(i,tint.setHex(finishes[c.id%finishes.length]));
        if(kind==='tail')mesh.setColorAt(i,tint.setHex(c.brake?0xff3f22:0x89191b));
      }
    });
    for(const {mesh} of all) {
      mesh.count=cars.length;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  };
}
export function trafficView(scene,cast) {
  const simulation=streetLife(),root=new THREE.Group();
  const interaction=encounters(simulation);
  const impact=impacts(simulation);
  const collision=vehicleContact(simulation);
  const playerBag=satchel();
  const marker=new THREE.Mesh(new THREE.RingGeometry(.36,.39,40),
    new THREE.MeshBasicMaterial({color:0xffdb86,transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));
  marker.rotation.x=-Math.PI/2;
  root.add(playerBag,marker);
  scene.add(root);
  const drawCars=vehicleBatches(root);
  const pool=[],models=['m3','f1','m2','f4','f3','m4','m1','f2'];
  const lamps=[];
  scene.traverse(n=>{if(n.material?.name?.startsWith('NS-light-'))lamps.push(n.material);});
  let prior=0;
  function render(state) {
    collision.bind(state);
    simulation.advance(state,0);
    const selected=interaction.action?.a||interaction.near(state);
    marker.visible=!!selected;
    const dt=simulation.time-prior;
    prior=simulation.time;
    const signal=phase(prior);
    const light=signal==='ns'?2:signal==='amberNS'?1:0;
    for(const m of lamps)m.emissiveIntensity=m.name==='NS-light-'+light?2.2:0;
    drawCars([...simulation.cars,...collision.parked]);
    const used=new Set(simulation.people.map(p=>p.actor));
    for(const actor of pool)if(!used.has(actor)){
      actor.root.visible=false;
      if(actor.bag)actor.bag.visible=false;
    }
    for(const a of simulation.people) {
      if(!a.actor) {
        let actor=pool.find(p=>!used.has(p)&&(!a.model||p.key===a.model));
        if(!actor) {
          actor=cast.instantiate(a.model||models[pool.length%models.length]);
          actor.root.scale.setScalar(.955+((pool.length*13)%11)/100);
          root.add(actor.root);
          pool.push(actor);
        }
        used.add(actor);a.actor=actor;
        actor.animate(a.moving?'walk':'idle',Math.abs(a.id%1));
      }
      const p=a.actor,l=a.line;
      p.root.visible=true;
      const foot=a.kind==='cross'?.078:
        (a.x>590&&a.x<1240&&a.z>1778&&a.z<1892)||(a.x>1374&&a.x<1458&&a.z>1480&&a.z<1750)?.151:.023;
      p.root.position.set(a.x,foot,a.z);
      p.root.rotation.set(0,a.watch>0?a.face:Math.atan2(l.dx*a.dir,l.dz*a.dir)+a.look,0,'YXZ');
      const fleeing=a.flee>0&&a.moving;
      releasePose(p);
      p.animate(a.moving?(fleeing?'run':'walk'):'idle',Math.min(dt,.25),a.moving&&!fleeing?a.v/1.34:1);
      if(a.impact)impactPose(p,a);
      else if(a.recoil>0)gesture(p,'guard',a.recoil);
      if(a===selected) {
        marker.position.set(a.x,Math.max(.11,foot+.018),a.z);
      }
      const showBag=!a.impact&&!owns(state,a)&&Math.hypot(state.x-a.x,state.z-a.z)<24&&
        (Math.abs(Math.floor(a.id))%3===1||a===selected);
      if(showBag&&!p.bag){p.bag=playerBag.clone();root.add(p.bag);}
      if(p.bag)p.bag.visible=showBag;
      if(showBag){
        p.bag.scale.setScalar(.64+.4*Math.abs(a.id%7)/7);
        carry(p,p.bag);
      }
    }
  }
  function playerPose(s,p) {
    const act=interaction.action;
    if(act?.s===s&&act.t)gesture(p,act.kind,act.t);
    playerBag.visible=!!s.street?.item&&s.mode===2&&p.root.visible;
    if(playerBag.visible)carry(p,playerBag);
  }
  function stats(s) {
    const a=interaction.near(s);
    return {...simulation.stats(),wrecks:collision.stats(),burst:collision.burst,impacts:impact.stats(),near:a?{key:personKey(a),x:a.x,z:a.z,owner:owns(s,a),upset:upset(s,a)}:null,
      reacting:simulation.people.filter(p=>p.recoil>0||p.watch>0||p.flee>0).length,
      gesture:interaction.action?.kind,carrying:playerBag.visible};
  }
  function reset(){simulation.reset();collision.reset();impact.reset();interaction.reset();prior=0;}
  function startOnFoot(s) {
    simulation.advance(s,0);
    const a=simulation.people.find(p=>p.kind==='walk'&&p.x>1378&&p.x<1384&&p.z>1668&&p.z<1705);
    s.mode=2;
    s.x=a?a.x-.12:1382.4;s.z=a?a.z-2.35:1658;
    s.angle=Math.PI-.05;
    if(a){a.rest=9;a.watch=9;a.face=Math.atan2(s.x-a.x,s.z-a.z);}
  }
  function advance(s,dt){simulation.advance(s,dt);impact.advance(s,dt);}
  return {render,advance,impact,obstructs:simulation.obstructs,safeSpeed:simulation.safeSpeed,
    stats,interaction,playerPose,reset,startOnFoot,collision,startQueue:simulation.startQueue};
}
