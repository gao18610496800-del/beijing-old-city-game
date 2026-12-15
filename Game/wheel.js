import * as THREE from 'three';
import { vec,pad,cylinder,pipe,pane } from './cabin-materials.js';

const hubCenter=vec(-.376,.854,-.282);
const tilt=-.36;
const radius=.177;
const axes=['L','R'];

function spoke(rig,mat,points,z,depth) {
  const curve=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const g=new THREE.ExtrudeGeometry(curve,{depth,bevelSize:.003,bevelThickness:.003,bevelSegments:3});
  const mesh=new THREE.Mesh(g,mat);mesh.position.z=z;rig.add(mesh);
}

export function wheelRig(parent,mat) {
  const pivot=new THREE.Group();
  pivot.position.copy(hubCenter);pivot.rotation.x=tilt;
  parent.add(pivot);
  const mount=cylinder(pivot,mat.rim,0,0,-.126,.051,.24);
  mount.scale.z=1.2;
  for(const side of [-1,1]) {
    const stem=pipe(pivot,mat.trim,[[0,.018,-.085],[side*.097,.028,-.103],[side*.136,.05,-.077]],.008);
    stem.position.y=-.009;
    pad(pivot,mat.trim,.054,.023,.022,side*.137,.042,-.082).rotation.z=side*.25;
  }
  const wheel=new THREE.Group();
  pivot.add(wheel);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(radius,.0185,16,112),mat.rim);
  wheel.add(rim);
  const inner=new THREE.Mesh(new THREE.TorusGeometry(radius-.014,.0014,6,105),mat.darkTan);
  inner.position.z=.009;wheel.add(inner);
  for(const side of [-1,1]) {
    spoke(wheel,mat.rim,[[.044,.015],[.165,.041],[.170,.008],[.074,-.043]].map(([x,y])=>[x*side,y]),-.019,.034);
    const b=pad(wheel,mat.trim,.068,.041,.015,side*.113,.005,.017,.008);
    b.rotation.z=side*.2;
    for(let i=-1;i<=1;i++) {
      pad(wheel,mat.slat,.013,.014,.003,side*(.112+i*.017),i*.003+.006,.026,.001);
      pad(wheel,mat.alloy,.006,.0013,.002,side*(.112+i*.017),i*.003+.006,.028,.0005);
    }
    pipe(wheel,mat.satin,[[side*.061,-.037,.017],[side*.096,-.023,.025],[side*.155,-.006,.022]],.0027,10);
  }
  spoke(wheel,mat.satin,[[-.063,-.034],[-.023,-.162],[.023,-.162],[.063,-.034]],-.013,.021);
  spoke(wheel,mat.trim,[[-.047,-.043],[-.013,-.146],[.013,-.146],[.047,-.043]],.009,.008);
  pad(wheel,mat.rim,.167,.127,.083,0,-.008,.002,.039);
  const badge=cylinder(wheel,mat.satin,0,.004,.046,.022,.004);
  badge.scale.y=.76;
  cylinder(wheel,mat.piano,0,.004,.049,.018,.003).scale.y=.73;
  pipe(wheel,mat.alloy,[[-.012,.002,.052],[-.001,.011,.052],[.012,.002,.052]],.0017,6);
  let steering=0,previous=0,lastDistance=0;
  return {
    wheel,
    update(state,dt) {
      const reset=!lastDistance || (state.tripDistance||0)<lastDistance;
      const delta=state.angle-previous;
      const rate=reset?0:Math.atan2(Math.sin(delta),Math.cos(delta))/Math.max(.01,dt);
      previous=state.angle;
      lastDistance=state.tripDistance||0;
      const demand=THREE.MathUtils.clamp(-.37*rate,-.54,.54);
      steering=THREE.MathUtils.damp(steering,demand,6.4,dt);
      wheel.rotation.z=steering;
      return steering;
    }
  };
}

function bonePosition(bone) {
  return bone.getWorldPosition(new THREE.Vector3());
}

function direct(bone,source,target) {
  const rotation=new THREE.Quaternion().setFromUnitVectors(source.normalize(),target.normalize());
  const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  const old=bone.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(rotation).multiply(old));
  bone.updateWorldMatrix(false,true);
}

function closeGrip(bone,wheel,side) {
  const hand=bone('Hand');
  const direction=(x,y,z)=>vec(x,y,z).transformDirection(wheel.matrixWorld);
  const middle=bone('Finger2');
  const axis=bonePosition(middle).sub(bonePosition(hand)).normalize();
  const vertical=bonePosition(bone('Finger1')).sub(bonePosition(bone('Finger4')));
  const ideal=direction(-side*.30,.954,0);
  vertical.addScaledVector(axis,-vertical.dot(axis)).normalize();
  ideal.addScaledVector(axis,-ideal.dot(axis)).normalize();
  const twist=Math.atan2(axis.dot(vertical.clone().cross(ideal)),vertical.dot(ideal));
  const parent=hand.parent.getWorldQuaternion(new THREE.Quaternion());
  const orientation=hand.getWorldQuaternion(new THREE.Quaternion());
  hand.quaternion.copy(parent.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis,twist)).multiply(orientation));
  hand.updateWorldMatrix(false,true);
  for(let finger=1;finger<=4;finger++) {
    const name='Finger'+finger;
    const a=bone(name), b=bone(name+'1'), c=bone(name+'2');
    const radial=.40-.09*(finger-1);
    // The middle fingers are longer than the index finger and little finger.
    // Curve their distal joints farther around the far side of the rim.
    const curl=[0,.028,.229,.198,.087][finger];
    direct(a,bonePosition(b).sub(bonePosition(a)),direction(-side*(.59+curl),-radial,-.85+curl));
    direct(b,bonePosition(c).sub(bonePosition(b)),direction(-side*.96,-radial,.09+1.1*curl));
  }
  const thumb=bone('Finger0'), mid=bone('Finger01'),tip=bone('Finger02');
  direct(thumb,bonePosition(mid).sub(bonePosition(thumb)),direction(-side,.14,-.44));
  direct(mid,bonePosition(tip).sub(bonePosition(mid)),direction(-side,.63,-.23));
}

// Analytic shoulder/elbow solve. Wheel target and elbow pole are defined
// in the vehicle frame so both stay attached while the car turns.
export function poseDriver(driver,car,wheel) {
  const errors=[];
  driver.updateWorldMatrix(true,true);
  wheel.updateWorldMatrix(true,false);
  for(const letter of axes) {
    const sign=letter==='L'?-1:1;
    const bone=name=>driver.getObjectByName('Bip01_'+letter+'_'+name);
    const upper=bone('UpperArm'), lower=bone('Forearm'), hand=bone('Hand');
    const base=bonePosition(upper), bend=bonePosition(lower), wrist=bonePosition(hand);
    const lenA=base.distanceTo(bend),lenB=bend.distanceTo(wrist);
    const palm=wheel.localToWorld(vec(sign*.205,.081,-.013));
    const goal=wheel.localToWorld(vec(sign*.206,.061,.069));
    const ray=goal.clone().sub(base);
    const span=Math.min(lenA+lenB-.0001,Math.max(Math.abs(lenA-lenB)+.0001,ray.length()));
    ray.normalize();
    const along=(lenA*lenA-lenB*lenB+span*span)/(2*span);
    const pole=vec(sign*.5,-1,.22).transformDirection(car.matrixWorld);
    pole.addScaledVector(ray,-pole.dot(ray)).normalize();
    const elbow=base.clone().addScaledVector(ray,along).addScaledVector(pole,Math.sqrt(Math.max(0,lenA*lenA-along*along)));
    direct(upper,bend.sub(base),elbow.sub(base));
    const joint=bonePosition(lower);
    direct(lower,bonePosition(hand).sub(joint),goal.sub(joint));
    const knuckle=bone('Finger2'), grip=bonePosition(hand);
    direct(hand,bonePosition(knuckle).sub(grip),palm.clone().sub(grip));
    closeGrip(bone,wheel,sign);
    errors.push(bonePosition(knuckle).distanceTo(palm));
  }
  return Math.max(...errors);
}
