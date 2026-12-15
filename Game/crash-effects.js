import * as THREE from 'three';

let audio=null;
export function enableAudio(){
  try{
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{ /* Visual feedback remains available without browser audio. */ }
}
export function thud(power) {
  if(audio?.state!=='running')return;
  const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*.61),audio.sampleRate);
  const sample=buffer.getChannelData(0);
  let low=0;
  for(let i=0;i<sample.length;i++) {
    const t=i/audio.sampleRate,noise=Math.random()*2-1;
    low=.84*low+.16*noise;
    const bass=Math.sin(6.283*(96*t-76*t*t))*.38;
    const body=(bass+low)*Math.exp(-10*t);
    const crack=noise*(.47*Math.exp(-44*t)+.13*Math.exp(-10*t));
    sample[i]=(body+crack)*Math.min(.85,.14+power);
  }
  const node=audio.createBufferSource();
  node.buffer=buffer;node.connect(audio.destination);node.start();
}

// Apply dents in vehicle coordinates to the paint, trim and light meshes.
// Always work from their original positions so repair is lossless.
export function bodyDamage(frame,model,materials,plate) {
  const parts=[],p=new THREE.Vector3();
  frame.updateMatrixWorld(true);
  model.traverse(o=>{
    if(!o.isMesh)return;
    if(!materials.includes(o.material)&&!(/^(Body|Engine|InteriorDoor|InteriorRear|License|Axles)/.test(o.name+' '+o.parent.name)))return;
    const matrix=o.matrixWorld.clone();
    const geom=o.geometry.clone();
    o.geometry=geom;
    const attr=geom.getAttribute('position');
    parts.push({attr,matrix,inverse:matrix.clone().invert(),base:attr.clone()});
  });
  const home=plate.position.clone();
  let prior='';
  return dents=>{
    const {front=0,rear=0,left=0,right=0}=dents||{};
    const signature=[front,rear,left,right].join(',');
    if(signature===prior||(!prior&&!dents))return;
    prior=signature;
    for(const {attr,matrix,inverse,base} of parts) {
      for(let i=0;i<attr.count;i++) {
        p.fromBufferAttribute(base,i);
        if(dents) {
          p.applyMatrix4(matrix);
          const z=Math.abs(p.z),x=Math.abs(p.x);
          const frontBack=(p.z<0?front:rear)*Math.max(0,(z-1.34)/.93)**1.55;
          const door=(p.x<0?left:right)*Math.max(0,(x-.68)/.37)*Math.max(0,1-z/1.58);
          // Keep folds broader than the hood's sparse underlying triangles.
          // The trim and outer skin otherwise cross along the crumple line.
          const fold=.73+.22*Math.cos(p.x*3.7+p.y*1.9);
          p.z-=Math.sign(p.z)*frontBack*fold*.36;
          p.y+=frontBack*(.047+.054*Math.sin(p.x*4.6+p.z*1.8));
          p.x-=Math.sign(p.x)*door*fold*.235;
          p.applyMatrix4(inverse);
        }
        attr.setXYZ(i,p.x,p.y,p.z);
      }
      attr.needsUpdate=true;
    }
    plate.position.copy(home);plate.position.z-=rear*.27;
    plate.rotation.z=rear*.135;
  };
}

export function collisionEffects(scene) {
  const material=new THREE.MeshBasicMaterial({color:0xffc56b});
  const sparks=new THREE.InstancedMesh(new THREE.BoxGeometry(.017,.022,.11),material,22);
  sparks.frustumCulled=false;sparks.visible=false;scene.add(sparks);
  const tmp=new THREE.Object3D();
  return (camera,collision)=>{
    const t=collision.age,e=collision.burst;
    sparks.visible=!!e&&t<.42&&e.power>.08;
    if(!e||t>.55)return;
    const power=e.power;
    const shake=Math.exp(-8*t)*power;
    camera.position.x+=Math.sin(t*87)*shake*.24;
    camera.position.y+=Math.cos(t*110)*shake*.26;
    camera.rotateZ(Math.sin(t*73)*shake*.035);
    if(!sparks.visible)return;
    for(let i=0;i<22;i++){
      const theta=i*2.4, r=t*(1+(i%6)*.75)*(power+.35);
      const y=.46+(i%7)*.43*t-5*t*t;
      tmp.position.set(e.x+Math.sin(theta)*r,Math.max(.1,y),e.z+Math.cos(theta)*r);
      tmp.rotation.set(Math.atan(9*t-(i%7)*.43),theta,0);
      tmp.scale.setScalar(y>.09?Math.max(0,1-t/.42):0);
      tmp.updateMatrix();sparks.setMatrixAt(i,tmp.matrix);
    }
    sparks.instanceMatrix.needsUpdate=true;
  };
}
