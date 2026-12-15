import * as THREE from 'three';
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const pos=o=>o.getWorldPosition(v());
const original=new WeakMap();
export function releasePose(actor) {
  const previous=original.get(actor);
  if(previous)for(const [bone,rest] of previous)bone.quaternion.copy(rest);
  original.delete(actor);
}
function point(saved,joint,end,target,weight) {
  const from=pos(end).sub(pos(joint)).normalize();
  const to=target.clone().sub(pos(joint)).normalize();
  const delta=new THREE.Quaternion().setFromUnitVectors(from,to);
  const world=joint.getWorldQuaternion(new THREE.Quaternion());
  const local=joint.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(delta).multiply(world);
  saved.push([joint,joint.quaternion.clone()]);
  joint.quaternion.slerp(local,weight);joint.updateWorldMatrix(false,true);
}
export function gesture(actor,kind,t) {
  if(!kind||t<=0)return;
  const saved=[];
  original.set(actor,saved);
  const weight=kind==='guard'?Math.min(1,t*5):Math.min(1,Math.max(0,t/.3),Math.max(0,(.79-t)/.38));
  const root=actor.root;
  root.updateWorldMatrix(true,true);
  for(const side of kind==='guard'||kind==='hit'?['R','L']:['R']){
    const joint=n=>root.getObjectByName('Bip01_'+side+'_'+n);
    const arm=joint('UpperArm'),forearm=joint('Forearm'),hand=joint('Hand');
    const sign=side==='R'?-1:1;
    const guard=kind==='guard'||side==='L';
    const wave=kind==='talk'||kind==='sorry';
    const push=kind==='hit';
    const elbow=v(sign*(guard?.32:wave?.4:.23),guard?1.14:wave?1.3:push?1.32:1.02,guard?.18:.29);
    const goal=v(sign*(guard?.13:wave?.37:.14),guard?1.54:wave?1.62:push?1.35:.98,guard?.29:wave?.36:.79);
    point(saved,arm,forearm,root.localToWorld(elbow),weight);
    point(saved,forearm,hand,root.localToWorld(goal),weight);
  }
}
export function satchel() {
  const bag=new THREE.Group();
  const leather=new THREE.MeshStandardMaterial({color:0x713f26,roughness:.58});
  const seam=new THREE.MeshStandardMaterial({color:0x392119});
  const brass=new THREE.MeshStandardMaterial({color:0xe0b56c,metalness:.67});
  function panel(m,x,y,z,w,h,d) {
    const part=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);
    part.position.set(x,y,z);bag.add(part);
  }
  panel(leather,0,-.16,0,.09,.167,.238);
  panel(seam,0,-.114,0,.096,.078,.24);
  panel(brass,0,-.144,0,.102,.034,.047);
  panel(seam,0,-.015,0,.018,.018,.119);
  for(const side of [-1,1])panel(seam,0,-.046,side*.052,.017,.067,.016);
  return bag;
}
export function carry(actor,bag) {
  const hand=actor.root.getObjectByName('Bip01_R_Finger2');
  bag.position.copy(pos(hand));
  bag.rotation.y=actor.root.rotation.y;
  bag.position.x-=.053*Math.cos(bag.rotation.y);
  bag.position.z+=.053*Math.sin(bag.rotation.y);
}

// Face the impact and bend the legs as the torso settles. Keep the root
// upright outside the reaction, including when a pooled actor is reused.
export function impactPose(actor,a) {
  const h=a.impact;
  if(!h)return;
  const root=actor.root;
  root.rotation.set(0,h.angle,0,'YXZ');
  if(h.age>=h.duration)return;
  const ease=u=>{u=THREE.MathUtils.clamp(u,0,1);return u*u*(3-2*u);};
  const amount=ease(h.age/(h.down?.51:.24))*ease((h.duration-h.age)/.84);
  const tilt=amount*(h.down?1.52:.27);
  root.rotation.x=-tilt;
  root.position.y+=amount*(h.down?.16:.028);
  const pivot=.46*Math.sin(tilt);
  root.position.x+=Math.sin(h.angle)*pivot;
  root.position.z+=Math.cos(h.angle)*pivot;
  gesture(actor,'guard',amount);
  const saved=original.get(actor);
  if(!saved||!h.down)return;
  for(const side of ['R','L']) {
    const knee=root.getObjectByName('Bip01_'+side+'_Calf');
    if(!knee)continue;
    saved.push([knee,knee.quaternion.clone()]);
    knee.rotateZ(amount*(side==='L'?.22:.36));
  }
}
