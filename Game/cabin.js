import * as THREE from 'three';
import { pad, pane, pipe, cylinder, shell, stitch, surface, cabinMaterials, vec } from './cabin-materials.js';
import { instruments } from './instruments.js';
import { wheelRig,poseDriver } from './wheel.js';

const pi=Math.PI;

function vent(parent,mat,w,h,x,y,z,angle=0) {
  const group=new THREE.Group();
  group.position.set(x,y,z);
  group.rotation.y=angle;
  parent.add(group);
  pad(group,mat.satin,w,h,.033,0,0,0,.013);
  pad(group,mat.black,w-.006,h-.006,.032,0,0,.003,.011);
  const limit=w*.5-.01;
  for(let i=-2;i<=2;i++) {
    const blade=pad(group,mat.slat,w-.019,.0038,.013,0,i*h*.142,.018,.0015);
    blade.rotation.x=-.18;
  }
  for(let i=-1;i<=1;i++)pad(group,mat.black,.002,h-.012,.012,i*limit*.56,0,.02,.001);
  pad(group,mat.satin,.038,.008,.011,0,0,.029,.003);
  pad(group,mat.trim,.028,.003,.006,0,.001,.035,.001);
}

function sill(parent,mat) {
  const curve=x=>-.536+.117*x*x-.033*Math.cos(3*x);
  const top=x=>.882+.018*Math.cos(4.4*x)+.089*Math.exp(-(((x+.381)/.211)**4));
  const rim=x=>curve(x)+.021;
  pad(parent,mat.rim,1.60,.516,.18,0,.526,-.698,.052);
  pad(parent,mat.rim,.537,.364,.137,-.421,.556,-.53,.035);
  pad(parent,mat.black,1.609,.59,.05,0,.51,-1.03,.021);
  shell(parent,mat.hide,96,18,(u,v)=>{
    const x=(u-.5)*1.65;
    const z=-1.29+(curve(x)+1.29)*v;
    return [x,.814+.034*v+(top(x)-.848)*Math.sin(v*pi*.5)+.016*Math.sin(v*pi),z];
  },6,2);
  shell(parent,mat.hide,96,10,(u,v)=>{
    const x=(u-.5)*1.65;
    return [x,top(x)-.029+.029*Math.cos(v*pi/2),curve(x)+.025*Math.sin(v*pi/2)];
  },6,.13);
  shell(parent,mat.hide,96,6,(u,v)=>{
    const x=(u-.5)*1.65;
    return [x,top(x)-.029+(.74-top(x)+.029)*v,curve(x)+.025-.017*v];
  },6,.58);
  const across=(y,z,r,m,lo=-.786,hi=.786)=>{
    pipe(parent,m,Array.from({length:29},(_,i)=>{
      const x=lo+(hi-lo)*i/28;
      return [x,y,curve(x)+z];
    }),r,42);
  };
  for(const inset of [.025,.031])stitch(parent,Array.from({length:55},(_,i)=>{
    const x=-.793+i*.02935;
    return [x,top(x)+.002,curve(x)-inset];
  }),0xbfae95);
  shell(parent,mat.wood,64,5,(u,v)=>{
    const x=.164+u*.619;
    return [x,.746+v*.076,rim(x)+.015*Math.sin(pi*v)];
  },1.65,.86);
  across(.818,.026,.0034,mat.satin,.165,.778);
  across(.743,.036,.0061,mat.alloy,.16,.78);
  across(.737,.029,.0024,mat.light,.155,.776);
  shell(parent,mat.tan,64,16,(u,v)=>{
    const x=.15+u*.633;
    return [x,.731-v*.343,curve(x)+.026-.08*v*v+.024*Math.sin(pi*v)];
  },3.2,1.7);
  across(.678,.038,.0027,mat.darkTan,.19,.748);
  const glove=pad(parent,mat.darkTan,.119,.025,.014,.489,.654,curve(.489)+.046,.006);
  glove.rotation.y=-.20;
  pad(parent,mat.satin,.089,.007,.015,.488,.662,curve(.49)+.055,.003).rotation.y=-.20;
  for (const s of [-1,1]) {
    pad(parent,mat.black,.43,.014,.038,s*.35,.873,-.936,.005).rotation.y=-s*.17;
    const base=s>0?.246:-.485;
    pipe(parent,mat.trim,[[base,.85,-1.18],[base+.103,.861,-1.136],[base+.226,.863,-1.132]],.006);
    pipe(parent,mat.rim,[[base-.036,.866,-1.124],[base+.22,.866,-1.132],[base+.389,.866,-1.098]],.005);
    vent(parent,mat,.164,.079,s*.683,.81,curve(s*.68)+.04,-s*.19);
  }
  for(let i=0;i<24;i++) {
    pad(parent,mat.trim,.0025,.003,.035,.213+i*.013,.862,-.926,.001);
  }
}

function instrumentStack(parent,mat,panels) {
  const cluster=new THREE.Group();
  cluster.position.set(-.375,.871,-.492);cluster.rotation.x=-.117;
  parent.add(cluster);
  pad(cluster,mat.rim,.465,.193,.106,0,0,-.008,.047);
  pad(cluster,mat.piano,.433,.16,.029,0,.005,.042,.013);
  pane(cluster,panels.cluster,.404,.141,0,.005,.058,.017);
  const dash=new THREE.Group();
  parent.add(dash);
  dash.rotation.y=-.065;
  dash.position.set(.003,.805,-.488);
  pad(dash,mat.rim,.352,.488,.129,0,-.135,-.029,.043);
  pad(dash,mat.satin,.331,.171,.028,0,.039,.044,.014);
  pad(dash,mat.piano,.327,.168,.027,0,.039,.047,.013);
  pad(dash,mat.hide,.34,.023,.107,0,.128,-.003,.009);
  pane(dash,panels.nav,.307,.144,0,.04,.0615,.008);
  for(const s of [-1,1]) {
    vent(dash,mat,.126,.048,s*.086,-.081,.027);
    pad(dash,mat.satin,.005,.195,.003,s*.16,-.167,.041,.001);
  }
  pad(dash,mat.piano,.036,.046,.008,0,-.081,.045,.004);
  pipe(dash,mat.red,[[-.010,-.087,.051],[0,-.069,.051],[.01,-.087,.051],[-.01,-.087,.051]],.00135,3);
  pad(dash,mat.trim,.310,.083,.033,0,-.163,.039,.011);
  pane(dash,panels.climate,.188,.029,0,-.153,.057,.003);
  for(let i=-3;i<=3;i++) {
    pad(dash,mat.slat,.022,.015,.016,i*.026,-.184,.061,.003);
    pad(dash,i===0?mat.light:mat.satin,.010,.0017,.004,i*.026,-.182,.070,.0005);
  }
  for(const s of [-1,1]) {
    const x=s*.122;
    cylinder(dash,mat.satin,x,-.159,.066,.026,.025);
    cylinder(dash,mat.piano,x,-.159,.08,.022,.009);
    for(let i=0;i<24;i++) {
      const a=i*pi/12;
      pad(dash,mat.slat,.002,.002,.015,x+.026*Math.cos(a),-.159+.026*Math.sin(a),.068,.001);
    }
    pad(dash,mat.light,.003,.009,.002,x,-.143,.086,.001);
  }
  pad(parent,mat.rim,.34,.29,1.24,0,.465,.066,.047);
  pad(parent,mat.satin,.276,.022,.511,0,.613,-.171,.01);
  pad(parent,mat.piano,.265,.028,.498,0,.617,-.17,.009);
  pad(parent,mat.tan,.293,.087,.41,0,.652,.34,.035);
  pad(parent,mat.rim,.105,.085,.12,-.047,.671,-.18,.032);
  pad(parent,mat.alloy,.089,.017,.097,-.047,.711,-.18,.008);
  for (let i=0;i<4;i++) {
    pad(parent,i===3?mat.light:mat.satin,.009,.003,.014,.056,.632,-.254+i*.032,.001);
  }
  pad(parent,mat.rim,.278,.095,.23,.004,.544,-.35,.023);
}

function belts(parent,mat) {
  const loom=surface(0x25282a,.96);
  for(const side of [-1,1]) {
    const knots=[[.72,1.18,.405],[.59,1.036,.136],[.524,.98,.027],
      [.408,.876,-.033],[.315,.772,-.04],[.193,.593,-.031],[.127,.47,.052]];
    const path=new THREE.CatmullRomCurve3(knots.map(([x,y,z])=>vec(x*side,y,z)));
    shell(parent,loom,3,36,(u,v)=>{
      const p=path.getPoint(v);
      const a=(u-.5)*.046;
      return [p.x+side*a*.76,p.y-a*.65,p.z+.002*Math.sin(pi*u)];
    });
    pad(parent,mat.rim,.042,.104,.069,side*.136,.499,.046,.014);
    pad(parent,mat.red,.028,.012,.038,side*.136,.555,.046,.005);
  }
}

function cabinStructure(parent,mat) {
  // Curved windshield surround: 1.56 m between the sills, headliner over
  // the eye position instead of a low, flat visor across the horizon.
  shell(parent,mat.liner,42,8,(u,v)=>{
    const x=(u-.5)*1.55;
    return [x,1.475-.098*x*x-.02*v,-.533+2.02*v+.12*x*x];
  },4,5);
  pipe(parent,mat.rim,[[-.702,1.403,-.411],[-.45,1.436,-.457],[0,1.451,-.49],[.45,1.436,-.457],[.702,1.403,-.411]],.034);
  pad(parent,mat.liner,.265,.069,.233,0,1.444,-.401,.023);
  pad(parent,mat.trim,.174,.027,.116,0,1.413,-.414,.012);
  for(const s of [-1,1])pad(parent,mat.satin,.055,.008,.055,s*.04,1.397,-.428,.004);
  pad(parent,mat.rim,1.61,.15,2.65,0,.22,.329,.05);
  for(const side of [-1,1]) {
    const p=(x,y,z)=>[side*x,y,z];
    const outer=[p(.8,.811,-1.053),p(.779,1.021,-.856),p(.722,1.282,-.58),p(.684,1.446,-.389)];
    const inner=outer.map(([x,y,z])=>[x-side*.04,y,z+.012]);
    pipe(parent,mat.trim,outer,.044);
    pipe(parent,mat.cloth,inner,.038);
    pipe(parent,mat.black,inner.map(([x,y,z])=>[x-side*.041,y-.01,z-.01]),.009);
    pipe(parent,mat.rim,[p(.704,1.41,-.413),p(.712,1.432,.005),p(.724,1.411,.725),p(.79,.836,1.494)],.032);
    pad(parent,mat.liner,.085,.62,.093,...p(.754,1.134,.45),.014).rotation.z=side*.14;
    pad(parent,mat.rim,.104,.765,1.98,...p(.814,.547,.16),.039);
    pad(parent,mat.hide,.117,.128,1.91,...p(.801,.847,.132),.038);
    pad(parent,mat.wood,.046,.065,1.55,...p(.748,.766,.114),.012);
    pad(parent,mat.tan,.084,.308,1.52,...p(.782,.56,.144),.033);
    pad(parent,mat.satin,.019,.009,1.63,...p(.729,.724,.13),.003);
    pad(parent,mat.darkTan,.132,.106,.77,...p(.719,.601,.054),.032);
    pad(parent,mat.piano,.034,.083,.256,...p(.72,.747,-.276),.015);
    pad(parent,mat.alloy,.038,.028,.147,...p(.705,.747,-.258),.009);
    pad(parent,mat.rim,.042,.026,.161,...p(.69,.658,-.149),.012);
    for(let k=0;k<2;k++)pad(parent,mat.satin,.025,.006,.024,...p(.686,.673,-.2+k*.05),.002);
    pipe(parent,mat.black,[p(.77,.92,-.76),p(.758,.90,.036),p(.768,.873,1.25)],.012);
    pad(parent,mat.cloth,.497,.033,.19,...p(.317,1.426,-.293),.016).rotation.x=-.04;
    pad(parent,mat.tan,.53,.142,.525,...p(.373,.442,.157),.058);
    pad(parent,mat.darkTan,.544,.65,.134,...p(.373,.802,.436),.058).rotation.x=.17;
    pad(parent,mat.tan,.48,.57,.141,...p(.373,.84,.407),.057).rotation.x=.17;
    for(const arm of [-.082,.082])pad(parent,mat.satin,.014,.184,.014,...p(.373+arm,1.134,.48),.005);
    pad(parent,mat.tan,.309,.223,.13,...p(.373,1.248,.499),.052);
    for(const lip of [-.185,.185]) {
      const bolster=pad(parent,mat.darkTan,.107,.534,.134,...p(.373+lip,.848,.356),.049);
      bolster.rotation.x=.17;
      stitch(parent,[p(.373+lip,.61,.245),p(.373+lip,.85,.284),p(.373+lip,1.09,.325)],0xc18c70);
    }
    pipe(parent,mat.rim,[p(.762,.82,-.58),p(.849,.872,-.631),p(.936,.905,-.652)],.032);
    pad(parent,mat.paint,.217,.119,.14,...p(.932,.95,-.685),.058).rotation.y=-side*.27;
  }
  pad(parent,mat.tan,1.47,.197,.5,0,.411,.967,.061);
  pad(parent,mat.darkTan,1.53,.538,.147,0,.777,1.197,.053).rotation.x=.24;
  for(const x of [-.44,0,.44])pad(parent,mat.tan,.291,.215,.122,x,1.09,1.228,.056);
  pad(parent,mat.rim,1.68,.16,.61,0,.836,1.448,.046);
  pad(parent,mat.rim,1.68,.644,.15,0,.52,1.396,.044);
  pipe(parent,mat.trim,[[-.79,.934,1.49],[0,.936,1.573],[.79,.934,1.49]],.031);
  pad(parent,mat.paint,1.54,.083,.96,0,.777,-1.565,.041).rotation.x=-.078;
  for(const side of [-1,1]) {
    pipe(parent,mat.trim,[[side*.189,.838,-1.144],[side*.408,.838,-1.13],[side*.664,.831,-1.08]],.0045);
  }
}

function rearVision(parent,mat) {
  const target=new THREE.WebGLRenderTarget(512,144,{depthBuffer:true});
  const cam=new THREE.PerspectiveCamera(24,512/144,.15,460);
  const mirror=new THREE.MeshBasicMaterial({map:target.texture,color:0xe6eef3});
  const glass=(group,width,height,distance)=>{
    const face=pane(group,mirror,width,height,0,0,distance,.011);
    const uv=face.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
  };
  const mount=new THREE.Group();parent.add(mount);
  mount.position.set(-.015,1.326,-.466);mount.rotation.y=-.115;
  pad(mount,mat.trim,.278,.087,.042,0,0,0,.019);
  glass(mount,.257,.068,.022);
  pipe(parent,mat.rim,[[-.014,1.341,-.476],[0,1.377,-.499],[.005,1.433,-.46]],.013);
  pad(mount,mat.light,.006,.002,.003,.094,-.038,.021,.001);
  for(const side of [-1,1]) {
    const housing=new THREE.Group();parent.add(housing);
    housing.position.set(side*.922,.954,-.628);housing.rotation.y=-side*.32;
    pad(housing,mat.rim,.21,.118,.052,0,0,0,.025);
    const face=pane(housing,mirror,.19,.097,0,0,.027,.016);
    const uv=face.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setX(i,(side>0?1:.41)-uv.getX(i)*.41);
  }
  let stamp=-Infinity;
  return (renderer,scene,car,now)=>{
    if(now-stamp<100)return;
    stamp=now;
    cam.position.copy(car.localToWorld(vec(0,1.187,1.72)));
    cam.lookAt(car.localToWorld(vec(0,1,16)));
    const prev=renderer.getRenderTarget();
    const visible=car.visible;
    try {
      car.visible=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,cam);
    } finally {
      car.visible=visible;renderer.setRenderTarget(prev);
    }
  };
}

export function makeCabin() {
  const cabin=new THREE.Group(),mat=cabinMaterials();
  const panels=instruments();
  sill(cabin,mat);
  cabinStructure(cabin,mat);
  belts(cabin,mat);
  instrumentStack(cabin,mat,panels);
  const wheel=wheelRig(cabin,mat);
  const rear=rearVision(cabin,mat);
  let error=0,angle=0;
  return {
    cabin,
    update(state,driver,car,dt) {
      panels.update(state);
      angle=wheel.update(state,dt);
      error=poseDriver(driver,car,wheel.wheel);
    },
    rear,
    stats:()=>({...panels.stats(),angle,handGap:error})
  };
}
