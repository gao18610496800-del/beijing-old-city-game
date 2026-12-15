import { createCast, castingRoom } from './actors.js';
import { trafficView } from './traffic-view.js';
import { collisionEffects } from './crash-effects.js';
import { releasePose,impactPose } from './street-poses.js';
import { scenes } from './story.js';
import { campaignSet } from './setpieces.js';
import * as THREE from 'three';
import { world, nearestRoad } from './map.js';
import { disposeSurvey } from './survey.js';
import { buildCiqikou, hasStreetModel } from './ciqikou.js';
import { makePlayerCar } from './player-car.js';
import { neighbourhoods, streetArt } from './urban.js';

const CHUNK = 320;
const chunkKey = ([x, z]) => Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
const surfaceMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const landMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite:false });

const colour = hex => new THREE.Color(hex);
const streets = {
  trunk: 0x4c5058, motorway: 0x424650, primary: 0x51565d, secondary: 0x474a50,
  tertiary: 0x42444a, residential: 0x555456, living_street: 0x555456,
  footway: 0x6d6761, cycleway: 0x5d5960, pedestrian: 0x7b7066, path: 0x696359,
};

class Batch {
  positions = [];
  colors = [];
  triangle(a, b, c, paint) {
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(paint.r, paint.g, paint.b);
  }
  quad(a, b, c, d, paint) {
    this.triangle(a, b, c, paint);
    this.triangle(a, c, d, paint);
  }
  polygon(rings, y, paint) {
    const parts = rings.map(ring => {
      const points = ring.map(p => new THREE.Vector2(...p));
      if (points[0]?.equals(points.at(-1))) points.pop();
      return points;
    }).filter(points => points.length > 2);
    if (!parts.length) return;
    const faces = THREE.ShapeUtils.triangulateShape(parts[0], parts.slice(1));
    const ps = parts.flat();
    for (const [a, b, c] of faces) {
      this.triangle([ps[a].x, y, ps[a].y], [ps[c].x, y, ps[c].y],
        [ps[b].x, y, ps[b].y], paint);
    }
  }
  strip(a, b, width, y, paint) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length = Math.hypot(dx, dz);
    if (length < 0.01) return;
    const x = dz / length * width / 2, z = -dx / length * width / 2;
    this.quad([a[0]-x,y,a[1]-z], [a[0]+x,y,a[1]+z],
      [b[0]+x,y,b[1]+z], [b[0]-x,y,b[1]-z], paint);
  }
  render(material) {
    if (!this.positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    if (material === surfaceMaterial) {
      const uv=[];
      for(let i=0;i<this.positions.length;i+=3)uv.push(this.positions[i]/4.9,this.positions[i+2]/4.9);
      geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }
}

function placeBatch(chunks, point) {
  const key = chunkKey(point);
  if (!chunks.has(key)) chunks.set(key, new Batch());
  return chunks.get(key);
}

function ribbon(points,width) {
  const normal=(a,b)=>{
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz) || 1;
    return [dz/length,-dx/length];
  };
  return points.map((p,i)=>{
    const before=i?normal(points[i-1],p):normal(p,points[i+1]);
    const after=i+1<points.length?normal(p,points[i+1]):before;
    const sx=before[0]+after[0],sz=before[1]+after[1],length=Math.hypot(sx,sz);
    const n=length>.01?[sx/length,sz/length]:after;
    const m=width/2/Math.max(.55,n[0]*after[0]+n[1]*after[1]);
    return [[p[0]-n[0]*m,p[1]-n[1]*m],[p[0]+n[0]*m,p[1]+n[1]*m]];
  });
}

function pathSurface(chunks,points,width,y,paint) {
  points=points.filter((p,i)=>!i||p[0]!==points[i-1][0]||p[1]!==points[i-1][1]);
  if (points.length<2) return;
  const strip=ribbon(points,width);
  for (let i=1;i<points.length;i++) {
    const batch=placeBatch(chunks,points[i-1]);
    const [a,b]=strip[i-1], [d,c]=strip[i];
    batch.quad([a[0],y,a[1]],[b[0],y,b[1]],[c[0],y,c[1]],[d[0],y,d[1]],paint);
  }
}

function alongZ(roads,z) {
  for (const row of roads) {
    const pts=row[6];
    for (let i=1;i<pts.length;i++) {
      const [a,b]=[pts[i-1],pts[i]];
      if (z<Math.min(a[1],b[1]) || z>Math.max(a[1],b[1]) || Math.abs(b[1]-a[1])<.1) continue;
      return a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]);
    }
  }
  return null;
}

function drawVerifiedVerge(chunks) {
  const ref=world.observations?.plantedVerge;
  if (!ref) return;
  const primary=world.roads.filter(row=>ref.main.includes(row[0]));
  const auxiliary=world.roads.filter(row=>ref.side.includes(row[0]));
  const center=[];
  for (let z=ref.northLimitZ;z<=ref.southLimitZ;z+=4) {
    const a=alongZ(primary,z), b=alongZ(auxiliary,z);
    if (a!==null && b!==null && Math.abs(a-b)>13) center.push([(a+b)/2,z]);
  }
  if (center.length<2) return;
  pathSurface(chunks,center,ref.displayWidth+.45,.09,colour(0x9e9785));
  pathSurface(chunks,center,ref.displayWidth,.116,colour(0x586347));
}

function paintCrossings(chunks) {
  const paint=colour(0xd4d1c3);
  for (const points of world.crossings || []) {
    for (let i=1;i<points.length;i++) {
      const a=points[i-1],b=points[i];
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (length<.7) continue;
      const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
      for (let t=.45;t<length-.21;t+=.74) {
        const p=[a[0]+dx*t,a[1]+dz*t];
        const road=nearestRoad(...p,1);
        if (!road || road.d>road.edge.width/2-.45 ||
            Math.abs((dx*(road.edge.b[0]-road.edge.a[0])+dz*(road.edge.b[1]-road.edge.a[1]))/road.edge.length)>.68) continue;
        const q=[p[0]+dx*.35,p[1]+dz*.35];
        placeBatch(chunks,a).strip(p,q,2.65,deckY(road.edge.layer)+.079,paint);
      }
    }
  }
}

function cityGeometry(scene) {
  const streetsByChunk = new Map();
  const land = new Batch(), vegetation = new Batch(), waterways = new Batch();
  const green = colour(0x66764b), water = colour(0x4b798e), ground = colour(0xa8a59b);
  land.polygon([[[-15000,-15000],[15000,-15000],[15000,15000],[-15000,15000]]], -0.19, ground);
  for (const [kind, rings] of world.surface) {
    if (kind === 'channel') {
      const line = rings[0];
      for (let i=1;i<line.length;i++) waterways.strip(line[i-1], line[i], 3, -0.12, water);
    } else if (kind === 'water') {
      waterways.polygon(rings,-0.075,water);
    } else {
      vegetation.polygon(rings,-0.13,green);
    }
  }
  // Draw the large terrain surfaces first without letting their depth hide the road meshes.
  [land,vegetation,waterways].forEach((batch,i)=>{
    const terrain=batch.render(landMaterial);
    if (!terrain) return;
    terrain.renderOrder=i-3;
    scene.add(terrain);
  });

  const curb = colour(0xa29c92), paint = colour(0xb6b3a5);
  for (const [way, kind, , width, direction, mode, points, , layer, lanes] of world.roads) {
    if (layer < 0) continue;
    const motor=Boolean(mode&1);
    const shade = colour(streets[kind] ?? 0x555051);
    const stableOffset=Number(way)%11*.00032;
    const deck=layer>0&&!motor?5.1:deckY(layer);
    const height = deck + (motor ? .032 + width*.0007+stableOffset : .009+stableOffset);
    if (motor) pathSurface(streetsByChunk,points,width+.84,height-.003,curb);
    pathSurface(streetsByChunk,points,width,height,shade);
    const lines=lanes>1?Array.from({length:lanes-1},(_,i)=>(i+1)*width/lanes-width/2):
      motor && direction===0 && width>=8 ? [0] : [];
    if (!lines.length) continue;
    let distanceFromStart=0;
    for (let i=1;i<points.length;i++) {
      const a = points[i-1], b = points[i];
      const batch = placeBatch(streetsByChunk, a);
      const length = Math.hypot(b[0]-a[0],b[1]-a[1]);
      if (length<.06) continue;
      const nx=(b[1]-a[1])/length, nz=(a[0]-b[0])/length;
      for (let d = (8-distanceFromStart%8)%8; d < length-.12; d+=8) {
        const u = d / length, v = Math.min(1,(d+2.8)/length);
        for (const offset of lines) {
          batch.strip([THREE.MathUtils.lerp(a[0],b[0],u)+nx*offset,THREE.MathUtils.lerp(a[1],b[1],u)+nz*offset],
            [THREE.MathUtils.lerp(a[0],b[0],v)+nx*offset,THREE.MathUtils.lerp(a[1],b[1],v)+nz*offset], .10,height+.009,paint);
        }
      }
      distanceFromStart+=length;
    }
  }
  drawVerifiedVerge(streetsByChunk);
  paintCrossings(streetsByChunk);
  for (const batch of streetsByChunk.values()) {
    const mesh=batch.render(surfaceMaterial);
    if (!mesh)continue;
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

export function deckY(layer) {
  return layer < 0 ? -3 : layer > 0 ? 2.4 : 0;
}

function handoverDesk() {
  const desk=new THREE.Group();
  function slab(size,position,colour) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshStandardMaterial({color:colour}));
    mesh.position.set(...position);
    desk.add(mesh);
    return mesh;
  }
  for(const x of [-.72,.72])for(const z of [-.27,.27])slab([.056,.79,.056],[x,.395,z],0x505354);
  slab([1.69,.085,.74],[0,.815,0],0x856748);
  slab([1.5,.41,.05],[0,.54,0],0x495154);
  const papers=new THREE.Group();
  desk.add(papers);
  papers.add(slab([.44,.052,.33],[-.24,.875,-.02],0x9f6121));
  papers.add(slab([.33,.021,.28],[-.26,.91,-.02],0xeee8db));
  for(let i=0;i<6;i++)papers.add(slab([.24,.004,.006],[-.26,.922,-.112+i*.032],0x676361));
  slab([.28,.13,.16],[.47,.90,.12],0x33434a);
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=112;
  const c=canvas.getContext('2d');
  c.fillStyle='#18464a';c.fillRect(0,0,512,112);
  c.fillStyle='#fff6e7';c.font='bold 71px "Microsoft YaHei",sans-serif';c.textAlign='center';c.fillText('车辆交接',256,82);
  const sign=new THREE.CanvasTexture(canvas);
  sign.colorSpace=THREE.SRGBColorSpace;
  for(const face of [1,-1]) {
    const label=new THREE.Mesh(new THREE.PlaneGeometry(1.38,.30),new THREE.MeshBasicMaterial({map:sign}));
    label.position.set(0,.54,face*.03);
    if(face<0)label.rotation.y=Math.PI;
    desk.add(label);
  }
  return {desk,papers};
}

export async function buildScene(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled=true;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  host.append(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));
  const scene = new THREE.Scene();
  scene.background=streetArt('sky');
  scene.backgroundRotation.y=1.65;
  scene.environment=scene.background;
  scene.environmentRotation.y=scene.backgroundRotation.y;
  scene.environmentIntensity=.65;
  scene.backgroundIntensity=1.08;
  scene.fog = new THREE.FogExp2(0xc2d0d7,.00285);
  const camera = new THREE.PerspectiveCamera(60,1,.105,1250);
  scene.add(new THREE.HemisphereLight(0xe2edff,0xb6a68e,1.77));
  const sun = new THREE.DirectionalLight(0xffedcb,2.44);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-92;
  sun.shadow.camera.right=92;
  sun.shadow.camera.top=92;
  sun.shadow.camera.bottom=-92;
  sun.shadow.camera.near=8;
  sun.shadow.camera.far=410;
  sun.shadow.bias=-.00029;
  sun.shadow.normalBias=.03;
  sun.shadow.intensity=.72;
  scene.add(sun,sun.target);
  surfaceMaterial.map=streetArt('asphalt');
  surfaceMaterial.color.setScalar(2.28);
  cityGeometry(scene);
  const city=neighbourhoods(scene,hasStreetModel);
  const ciqikou=buildCiqikou();
  scene.add(ciqikou);
  const [vehicle,cast]=await Promise.all([makePlayerCar(),createCast()]);
  const car=vehicle.object;
  const traffic=trafficView(scene,cast);
  const shake=collisionEffects(scene);
  const campaign=campaignSet(scene);
  const driver=cast.instantiate('m1');
  const alternate=cast.instantiate('m2');
  campaign.sedan.add(driver.root,alternate.root);
  const {desk,papers}=handoverDesk();
  const [deskX,deskZ]=scenes.receipt.target.position;
  desk.position.set(deskX,.1,deskZ);
  scene.add(desk);
  const showRole=castingRoom(cast,scene.environment);
  let player=cast.instantiate('m1');
  let npc=cast.instantiate('f2');
  scene.add(car,player.root,npc.root);
  const environment=new THREE.WebGLCubeRenderTarget(128,{
    generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,
  });
  const capture=new THREE.CubeCamera(.65,280,environment);
  let lastProbe=null;
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,5,8),
    new THREE.MeshBasicMaterial({ color:0xe7aa56,transparent:true,opacity:.83 }));
  scene.add(beacon);
  let currentSurvey=null;
  const resize = () => {
    const width = host.clientWidth, height = host.clientHeight;
    renderer.setSize(width,height);
    camera.aspect=width/Math.max(height,1);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize',resize);
  resize();
  const eye=new THREE.Vector3(), aim=new THREE.Vector3();
  let oldMode=-1;
  let shadowOriginX=Infinity, shadowOriginZ=Infinity;
  let poseX=0, poseZ=0;
  return {
    traffic,
    preview:(role,yaw,dt,zoom)=>showRole(renderer,role,yaw,dt,zoom),
    stats:()=>({...city.stats(),car:vehicle.stats(),actor:player.key,pose:player.animation(),visible:player.root.visible,shape:player.fingerprint(),cabin:campaign.interior.stats()}),
    useSurvey(survey) {
      if (currentSurvey) {
        scene.remove(currentSurvey.group);
        disposeSurvey(currentSurvey.group);
      }
      currentSurvey=survey;
      for (const material of [landMaterial,surfaceMaterial,...city.materials]) {
        material.clippingPlanes=survey?.planes || null;
        material.clipIntersection=true;
        material.needsUpdate=true;
      }
      ciqikou.traverse(child=>{
        if (!child.isMesh) return;
        child.material.clippingPlanes=survey?.planes || null;
        child.material.clipIntersection=true;
        child.material.needsUpdate=true;
      });
      if (survey) scene.add(survey.group);
      renderer.shadowMap.needsUpdate=true;
    },
    frame(state, target, dt, orbit, eyeLevel=false, controls={}) {
      traffic?.render(state);
      const inside=state.mode===3&&eyeLevel;
      campaign.update(state,inside);
      const fov=inside?THREE.MathUtils.clamp(2*Math.atan(1.21/camera.aspect)*180/Math.PI,63,81):60;
      if(Math.abs(camera.fov-fov)>.01) {
        camera.fov=fov;
        camera.updateProjectionMatrix();
      }
      const changed=city.refresh(state.x,state.z);
      if (changed || Math.hypot(state.x-shadowOriginX,state.z-shadowOriginZ)>42) {
        shadowOriginX=state.x;
        shadowOriginZ=state.z;
        sun.target.position.set(state.x,0,state.z);
        sun.position.set(state.x+142,137,state.z-83);
        renderer.shadowMap.needsUpdate=true;
      }
      const inCar=state.mode===1;
      const passenger=state.mode===3;
      const seated=inCar||passenger;
      const road=nearestRoad(state.x,state.z,state.mode,true);
      const y=inCar && road?.d < 7 ? deckY(road.edge.layer) : 0;
      if (inCar) {
        car.position.set(state.x,y,state.z);
        car.rotation.y=-state.angle;
      } else {
        car.position.set(state.carX,state.carY,state.carZ);
        car.rotation.y=-state.carAngle;
      }
      const delta=Math.hypot(state.x-poseX,state.z-poseZ);
      const traveled=inCar&&delta<10&&dt>0?delta*Math.sign(state.speed):0;
      vehicle.damage(state.dents);
      vehicle.update(traveled,inCar?(controls.steer||0):0,inCar&&controls.braking,inCar&&eyeLevel,dt,inCar?state.speed:0);
      const appearance=state.role?.model||'m1';
      if(appearance!==player.key) {
        scene.remove(player.root);
        player.dispose();
        player=cast.instantiate(appearance);
        scene.add(player.root);
      }
      player.apply(state.role);
      const moving=!seated && delta>.004 && delta<6;
      const pose=seated?'sit':moving?(Math.abs(state.speed)>4?'run':'walk'):'idle';
      player.root.visible=!eyeLevel;
      releasePose(player);
      player.animate(pose,dt,moving?(state.speed<0?-1:1)*1.18:1);
      driver.root.visible=passenger&&appearance!=='m1';
      alternate.root.visible=passenger&&appearance==='m1';
      if(passenger) {
        const chauffeur=appearance==='m1'?alternate:driver;
        const dx=Math.cos(state.angle)*.38,dz=Math.sin(state.angle)*.38;
        const cx=state.x-Math.sin(state.angle)*.135,cz=state.z+Math.cos(state.angle)*.135;
        chauffeur.animate('sit',dt);
        chauffeur.root.scale.setScalar(.91);
        chauffeur.root.position.set(-.376,.015,.112);
        chauffeur.root.rotation.y=Math.PI;
        campaign.interior.update(state,chauffeur.root,campaign.sedan,dt);
        player.root.scale.setScalar(.87);
        player.root.position.set(cx+dx,.087,cz+dz);
      } else if(inCar) {
        player.root.scale.setScalar(.84);
        player.root.position.set(state.x-Math.sin(state.angle)*.37,y-.16,state.z+Math.cos(state.angle)*.37);
      } else {
        player.root.scale.setScalar(1);
        player.root.position.set(state.x,y+.069,state.z);
      }
      player.root.rotation.y=Math.PI-state.angle;
      traffic.playerPose(state,player);
      poseX=state.x; poseZ=state.z;
      desk.visible=state.step==='receipt'||state.step==='yard'||state.evidence==='receipt';
      papers.visible=state.step==='receipt';
      const separation=target?Math.hypot(state.x-target.position[0],state.z-target.position[1]):Infinity;
      beacon.visible=Boolean(target)&&separation>(target.prop?3.8:7);
      if(target)beacon.position.set(target.position[0],3.45,target.position[1]);
      let actor=target?.actor||({receipt:'f2',yard:'f2',witness:'m2',shop:'f1',friend:'m1'})[state.step];
      if(actor===appearance)actor=appearance[0]+(appearance[1]==='1'?'2':'1');
      if(actor && actor!==npc.key) {
        scene.remove(npc.root);
        npc.dispose();
        npc=cast.instantiate(actor);
        scene.add(npc.root);
      }
      const contact=state.step==='receipt'?scenes.yard.target:target;
      traffic.impact.sync(contact);
      npc.root.visible=Boolean(contact?.person);
      if(contact?.person) {
        const person=traffic.impact.contact;
        releasePose(npc);
        npc.root.position.set(person.x,.105,person.z);
        npc.root.rotation.set(0,Math.atan2(state.x-person.x,state.z-person.z),0,'YXZ');
        npc.animate(person.moving?'walk':'idle',dt);
        impactPose(npc,person);
      }
      if(!lastProbe || lastProbe.distanceToSquared(car.position)>155*155) {
        lastProbe=car.position.clone();
        capture.position.copy(car.position);
        capture.position.y+=1.3;
        const showBeacon=beacon.visible;
        beacon.visible=false;
        car.visible=false;
        player.root.visible=false;
        capture.update(renderer,scene);
        player.root.visible=!eyeLevel;
        car.visible=true;
        beacon.visible=showBeacon;
        vehicle.setReflections(environment.texture);
      }
      const angle=state.angle+orbit, dx=Math.sin(angle), dz=-Math.cos(angle);
      const back=seated?7.15:4.65;
      const cameraMode=eyeLevel?state.mode+3:state.mode;
      if(inside) {
        eye.set(.341,1.177,.161);
        campaign.sedan.localToWorld(eye);
        const look=state.angle-.32+THREE.MathUtils.clamp(orbit,-1.48,1.76);
        aim.set(eye.x+Math.sin(look)*14,eye.y-2.49,eye.z-Math.cos(look)*14);
        campaign.interior.rear(renderer,scene,campaign.sedan,performance.now());
      } else if(eyeLevel) {
        const h=inCar?1.068:1.69, ahead=inCar?.12:0;
        eye.set(state.x+Math.sin(state.angle)*ahead,y+h,state.z-Math.cos(state.angle)*ahead);
        aim.set(eye.x+dx*18, y+h-(inCar?1.8:.12),eye.z+dz*18);
      } else {
        eye.set(state.x-dx*back-dz*(seated?.52:.65),y+(seated?2.76:2.55),state.z-dz*back+dx*(seated?.52:.65));
        aim.set(state.x+dx*(seated?14:9), y+(seated?1.26:1.3),state.z+dz*(seated?14:9));
      }
      if (eyeLevel || oldMode!==cameraMode || dt===0 || delta>24) camera.position.copy(eye);
      else camera.position.lerp(eye,1-Math.exp(-dt*10));
      oldMode=cameraMode;
      camera.lookAt(aim);
      shake(camera,traffic.collision);
      renderer.render(scene,camera);
    },
    canvas: renderer.domElement,
  };
}
