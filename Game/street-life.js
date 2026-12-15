import {world,streetEdges,nearbyEdges,throughRoad,clearance,passable,onIsland,buildingAt,inside,streetWalkable} from './map.js';
import {clipsParkedVehicle} from './parking.js';
import {owns,personKey} from './encounters.js';

export const stops=[
  [1398.8,1684.1,Math.PI/2-.021,'磁器口北'],[1432.4,1657.6,-Math.PI/2-.031,'磁器口北'],
  [925.7,1852.4,Math.PI+.058,'水道子'],[1200.8,1844.4,Math.PI+.036,'磁器口西']
];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const limit=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const offset=(a,d)=>({x:a.x+a.dx*d,z:a.z+a.dz*d});
const hash=x=>{const n=Math.sin(x*13.127)*44817.147;return n-Math.floor(n);};
const major=/^(trunk|primary|secondary|tertiary)$/;
function segment(e,reverse=false,side=0) {
  const a=reverse?e.b:e.a, b=reverse?e.a:e.b;
  const dx=(b[0]-a[0])/e.length,dz=(b[1]-a[1])/e.length;
  return {x:a[0]-dz*side,z:a[1]+dx*side,dx,dz,length:e.length,edge:e,reverse};
}
function projection(p,l) {return (p.x-l.x)*l.dx+(p.z-l.z)*l.dz;}
function lateral(p,l) {return Math.abs((p.x-l.x)*l.dz-(p.z-l.z)*l.dx);}
function axis(p) {return {x:p.x,z:p.z,dx:Math.sin(p.angle),dz:-Math.cos(p.angle)};}
function freeWalk({x,z},cross=false,shoulder=null) {
  if(!streetWalkable(x,z,cross,shoulder))return false;
  if(shoulder && z>1490&&z<1753 && x>1386&&x<1444)return false;
  if(shoulder && z>1630&&z<1740 && Math.abs(x-1384.4-(z-1646)*.026)<1.05)return false;
  for(const [sx,sz,yaw] of stops) {
    if(Math.abs(x-sx)>5||Math.abs(z-sz)>5)continue;
    if(Math.abs((x-sx)*Math.cos(yaw)-(z-sz)*Math.sin(yaw))<4.3 &&
      Math.abs((x-sx)*Math.sin(yaw)+(z-sz)*Math.cos(yaw))<.75)return false;
  }
  // Tree beds and kerbs in the hand-modelled section.
  if(x>623&&x<1243) {
    const z0=1857.9-(x-777)*.049;
    if(Math.abs(z-z0-7.1)<1.1||Math.abs(z-z0+40)<1.1)return false;
  }
  return true;
}
const footSamples=new WeakMap();
// Walking corridors inside the paved area modelled in ciqikou.js.
// The west sidewalk follows the storefronts rather than the service road.
const frontage=[
  [[1380,1603],[1383.7,1731]],[[1378.4,1603],[1382,1731]],
  [[1443.6,1590],[1451.7,1725]],
].map(([a,b])=>({a,b,mode:2,length:Math.hypot(b[0]-a[0],b[1]-a[1])}));
function pathsAround(s,edges) {
  const routes=[];
  function walk(l,id,step) {
    const n=projection(s,l),a=Math.max(0,Math.floor(n-138)),b=Math.min(l.length,n+138);
    let cache=footSamples.get(l.edge);
    if(!cache){cache=new Map();footSamples.set(l.edge,cache);}
    if(!cache.has(id))cache.set(id,new Uint8Array(Math.ceil(l.length)+1));
    const valid=cache.get(id);
    let start=null;
    for(let d=a;d<=b+1;d++) {
      if(d<=b&&!valid[d]) valid[d]=freeWalk(offset(l,d),false,l.edge.mode&1?l:null)?1:2;
      if(d<=b&&valid[d]===1) {start??=d;continue;}
      if(start!==null && d-start>=10) {
        const length=d-1-start;
        const line={...l,...offset(l,start),length};
        for(let t=4+hash(id+start)*step*.65;t<length-2;t+=step*(.8+hash(id+t)*.6)) {
          routes.push({line,t,id:id+Math.floor(t),kind:'walk'});
        }
      }
      start=null;
    }
  }
  frontage.forEach((e,i)=>{
    if(Math.hypot(s.x-e.a[0],s.z-e.a[1])<270)walk(segment(e),7000+i,i===0?16:24);
  });
  for(const e of edges) {
    if(e.length<10||clearance(s.x,s.z,e)>128)continue;
    const seed=Number(e.way)%100000+e.a[0];
    if(e.mode&1) {
      if(e.width<4.4||/motorway|trunk|link/.test(e.kind))continue;
      for(const side of e.direction?[e.direction]:[-1,1])walk(segment(e,false,side*(e.width/2+1.9)),seed+side,major.test(e.kind)?17:39);
    } else if((e.mode&2)&&/footway|pedestrian|path/.test(e.kind))
      walk(segment(e),seed,19);
  }
  for(const [x,z,yaw] of stops) {
    if(dist({x,z},s)>149)continue;
    for(const u of [-2.9,-1.15,.34,2.53]) {
      const side=1.02+hash(u+x)*.27;
      const line={x:x+u*Math.cos(yaw)+side*Math.sin(yaw),z:z-u*Math.sin(yaw)+side*Math.cos(yaw),
        dx:Math.sin(yaw),dz:Math.cos(yaw),length:0};
      if(passable(line.x,line.z,2)&&!onIsland(line.x,line.z,.21))
        routes.push({line,t:0,id:x+u,kind:'wait'});
    }
  }
  // Keep pedestrians on mapped zebra lines, joining consecutive collinear
  // sections across divided roads, never cutting diagonally across a corner.
  for(const pts of world.crossings||[]) {
    for(let i=1;i<pts.length;i++) {
      const a=pts[i-1];
      if(Math.hypot(s.x-a[0],s.z-a[1])>155)continue;
      let b=pts[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<1)continue;
      const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
      while(i+1<pts.length) {
        const c=pts[i+1],cx=c[0]-b[0],cz=c[1]-b[1];
        if(cx*dx+cz*dz<.98*Math.hypot(cx,cz)||length+Math.hypot(cx,cz)>65)break;
        b=c;length=Math.hypot(b[0]-a[0],b[1]-a[1]);i++;
      }
      if(length<6||length>65)continue;
      const line={x:a[0],z:a[1],dx,dz,length};
      let ok=true,road=false;
      for(let d=0;d<length;d+=1) {
        const p=offset(line,d);
        if(!freeWalk(p,true)){ok=false;break;}
        if(nearbyEdges(p.x,p.z).some(e=>(e.mode&1)&&e.layer===0&&clearance(p.x,p.z,e)<0))road=true;
      }
      if(ok&&road&&freeWalk(line)&&freeWalk(offset(line,length)))
        routes.push({line,t:0,id:a[0]+b[1],kind:'cross'});
    }
  }
  return routes;
}

function lane(e,rev,index) {
  const side=e.direction===0?e.width*.25:e.width>=10?index*e.width/3:0;
  return segment(e,rev,side);
}
function parked(s) {return axis({x:s.carX,z:s.carZ,angle:s.carAngle});}
function blocked(p) {
  return onIsland(p.x,p.z,.92)||clipsParkedVehicle(p.x,p.z,1)||buildingAt(p.x,p.z)||!inside(p.x,p.z,world.extent);
}
// A local controller for the modelled Ciqikou junction. All times are simulated.
export function phase(t) {
  const n=t%62;
  return n<15?'ns':n<18?'amberNS':n<21?'allRed':n<36?'ew':n<39?'amberEW':n<42?'allRed':'walk';
}
function signalGap(c,t) {
  if(Math.abs(c.x-1418)>100||Math.abs(c.z-1810)>105)return Infinity;
  const ns=Math.abs(c.dz)>.9, state=phase(t);
  if(state===(ns?'ns':'ew'))return Infinity;
  const gap=ns?(c.dz>0?1779-c.z:c.z-1841):(c.dx>0?1391-c.x:c.x-1446);
  const across=ns?Math.abs(c.x-1418):Math.abs(c.z-1810);
  if(across>28||gap<2.6)return Infinity;
  return Math.max(0,gap-4);
}
export function streetLife() {
  let cars=[],people=[],center=null,elapsed=0,serial=0,refill=0,lanes=[];
  function addCars(s,initial) {
    const slots=[];
    for(const l of lanes) {
      const seed=Number(l.edge.way)%10000+l.x+l.index*11;
      const step=l.edge.width>=8?39:58;
      const along=projection(s,l);
      for(let t=4+hash(seed)*step*.8;t<l.length;t+=step*(.72+hash(seed+t)*.6)) {
        if(Math.abs(t-along)>210)continue;
        const p=offset(l,t),d=dist(p,s);
        if(d<(initial?11:105)||d>210||(!initial&&t>along+15))continue;
        if(d<45&&lateral(s,l)<2.4&&Math.sin(s.angle)*l.dx-Math.cos(s.angle)*l.dz>.6)continue;
        slots.push({l,t,p,d,rank:d+hash(seed+t)*28});
      }
    }
    slots.sort((a,b)=>a.rank-b.rank);
    for(const {l,t,p} of slots) {
      if(cars.length>=40)break;
      if(cars.some(c=>dist(c,p)<9)||blocked(p)||dist(parked(s),p)<6||people.some(a=>dist(a,p)<4))continue;
      const id=++serial;
      // Keep through traffic moving at 30–35 km/h on urban service lanes.
      const cruise=(l.edge.width>9?11.7:l.edge.width>7?9.3:8.3)+hash(id)*1.5;
      cars.push({...p,l,t,dx:l.dx,dz:l.dz,id,v:cruise*.72,cruise,index:l.index,stopped:0});
    }
  }
  function refresh(s) {
    const initial=!center||dist(s,center)>100;
    if(initial){cars=[];people=[];}
    center={x:s.x,z:s.z};
    const edges=streetEdges(s.x,s.z,215);
    lanes=[];
    for(const e of edges) {
      if(!(e.mode&1)||e.width<5.8||/motorway|link/.test(e.kind))continue;
      for(const rev of [false,true]) {
        if(e.direction===(rev?1:-1))continue;
        for(const index of e.direction&&e.width>=10?[-1,0,1]:[0])lanes.push({...lane(e,rev,index),index});
      }
    }
    people=people.filter(a=>dist(s,a)<142&&
      (owns(s,a)||a.kind!=='walk'||projection(a,axis(s))>-82));
    const owner=s.street?.item;
    if(owner&&dist(s,owner)<128&&!people.some(a=>owns(s,a))) {
      const {x,z,key,model}=owner;
      people.unshift({x,z,key,model,kind:owner.kind||'wait',line:owner.line||{x,z,dx:0,dz:1,length:0},
        id:owner.id??x+z,t:owner.t||0,v:1.2,look:0,dir:1,rest:0});
    }
    const candidates=pathsAround(s,edges).map(r=>{
      const p=offset(r.line,r.t);
      return {...r,...p,d:dist(s,p)};
    }).sort((a,b)=>(a.d+(a.kind==='walk'?160:0))-(b.d+(b.kind==='walk'?160:0)));
    for(const a of candidates) {
      if(people.length>=42)break;
      if(a.d>(a.kind==='walk'?119:143)||a.d<(initial?4:67)||dist(parked(s),a)<4||
        people.some(b=>dist(a,b)<(a.kind==='wait'?1:3)||personKey(a)===personKey(b)))continue;
      a.v=1.05+hash(a.id)*.49;
      a.dir=a.kind==='walk'&&hash(a.id+77)<.5?-1:1;
      a.rest=a.kind==='cross'?1.5:0;
      a.look=a.kind==='wait'?(hash(a.id)*.94-.47):0;
      people.push(a);
    }
    addCars(s,initial);
    refill=0;
  }
  function walk(a,s,dt) {
    if(a.impact)return;
    a.moving=false;
    for(const field of ['watch','recoil','warned'])if(a[field]>0)a[field]=Math.max(0,a[field]-dt);
    if(owns(s,a)) {
      a.face=Math.atan2(s.x-a.x,s.z-a.z);a.watch=1;return;
    }
    if(a.kind==='wait')return;
    a.rest-=dt;
    if(a.rest>0)return;
    const l=a.line;
    if(a.kind==='cross'&&(a.t===0||a.t===l.length)) {
      const near=Math.hypot(a.x-1418,a.z-1810)<55;
      if(near&&phase(elapsed)!=='walk'&&
        !(Math.abs(l.dx)>.9&&phase(elapsed)==='ew')&&
        !(Math.abs(l.dz)>.9&&phase(elapsed)==='ns'))return;
      if(cars.some(c=>{const ahead=projection(a,c);return ahead>0&&ahead<c.v*1.65+5&&lateral(a,c)<4;}))return;
    }
    if(a.flee>0)a.flee=Math.max(0,a.flee-dt);
    const t=limit(a.t+dt*(a.flee>0?3.8:a.v)*a.dir,0,l.length),p=offset(l,t);
    const blockedByCar=c=>Math.abs(projection(p,c))<2.98&&lateral(p,c)<1.55;
    if((s.mode===2?dist(s,p)<.85:blockedByCar(axis(s)))||(s.mode!==1&&blockedByCar(parked(s)))||cars.some(blockedByCar))return;
    if(people.some(b=>b!==a&&dist(b,p)<.82&&dist(b,p)<dist(a,b))) {
      if(a.kind==='walk'){a.dir*=-1;a.rest=.9;}
      return;
    }
    Object.assign(a,p,{t,moving:true});
    if(t===0||t===l.length){a.dir*=-1;a.rest=a.kind==='cross'?8:1+hash(a.id)*3;}
  }
  function drive(c,s,dt) {
    if(c.coasting)return dist(s,c)<235;
    if(c.queued&&!c.dents) {
      if(s.x>747)c.queued-=dt;
      if(c.queued>0)return true;
      c.queued=0;
    }
    let gap=signalGap(c,elapsed);
    function yieldTo(p,width,space) {
      const d=projection(p,c);
      if(d>0&&d<42&&lateral(p,c)<width)gap=Math.min(gap,d-space);
    }
    yieldTo(s,s.mode===2?1.7:2.45,s.mode===2?3.6:6.4);
    if(s.mode!==1)yieldTo(parked(s),2.25,6.3);
    for(const b of cars)if(b!==c) {
      const dot=c.dx*b.dx+c.dz*b.dz;
      yieldTo(b,Math.abs(dot)<.7?3.6:2.14,6.6);
    }
    // Sidewalks around a bend can lie on the tangent of the current lane.
    // Only zebra pedestrians need advance priority beyond the immediate lane.
    for(const a of people) {
      if(a.kind==='cross')yieldTo(a,2.5,3.9);
      else if(projection(a,c)<10)yieldTo(a,1.42,3.9);
    }
    const target=Math.min(c.cruise,Math.sqrt(6*Math.max(0,gap)));
    c.v=limit(target,c.v-4.6*dt,c.v+2.1*dt);
    c.brake=c.v>target+.05||c.v<.5;
    const step=Math.max(0,Math.min(c.v*dt,gap));
    // At high frame rates the first acceleration step travels less than 1 mm.
    // Only an actual stop condition may zero velocity.
    if(gap<=.00001){c.stopped+=dt;c.v=0;return c.stopped<52||dist(s,c)<65;}
    c.stopped=0;
    let t=c.t+step,l=c.l;
    while(t>l.length) {
      const n=throughRoad(l.edge,l.reverse);
      if(!n)return false;
      t-=l.length;
      l=lane(n.edge,n.reverse,c.index);
    }
    const p=offset(l,t);
    // Ease lateral changes where the road width or lane count changes.
    const from=offset(c,step),k=Math.min(1,step*.31);
    p.x=from.x+(p.x-from.x)*k;p.z=from.z+(p.z-from.z)*k;
    if(blocked(p)){
      if(c.dents&&dist(c,s)<65){c.v=0;c.brake=true;return true;}
      return false;
    }
    if(s.mode!==1&&dist(p,s)<(s.mode===2?3.05:4.85)&&dist(p,s)<dist(c,s)&&lateral(s,c)<2.2){c.v=0;return true;}
    if(c.rejoin>0) {
      const a=Math.atan2(c.dx,-c.dz),delta=Math.atan2(l.dx,-l.dz)-a;
      const yaw=a+limit(Math.atan2(Math.sin(delta),Math.cos(delta)),-dt*2.4,dt*2.4);
      c.rejoin-=dt;
      Object.assign(c,p,{t,l,dx:Math.sin(yaw),dz:-Math.cos(yaw)});
    }else Object.assign(c,p,{t,l,dx:l.dx,dz:l.dz});
    return dist(c,s)<235;
  }
  function advance(s,dt) {
    if(!center||dist(s,center)>29)refresh(s);
    if(!dt)return;
    elapsed+=dt;refill+=dt;
    if(refill>3){addCars(s,false);refill=0;}
    for(const a of people)walk(a,s,dt);
    cars=cars.filter(c=>drive(c,s,dt));
  }
  function safeSpeed(s) {
    const p=axis(s);
    if(s.speed<0){p.dx*=-1;p.dz*=-1;}
    let speed=Infinity;
    for(const c of cars) {
      const d=projection(c,p);
      if(d<=0||d>38||lateral(c,p)>2.06)continue;
      const lead=Math.max(0,c.v*(c.dx*p.dx+c.dz*p.dz));
      speed=Math.min(speed,Math.sqrt(lead*lead+14*Math.max(0,d-5.55)));
    }
    return speed;
  }
  function obstructs(s,x,z) {
    const player=axis(s),p={...player,x,z};
    const touch=(b,long,wide)=>{
      const d=Math.abs(projection(b,p)),side=lateral(b,p);
      return d<long&&side<wide&&Math.hypot(d,side)<dist(b,s)-1e-7;
    };
    if(s.mode===2)return cars.some(c=>Math.abs(projection(p,c))<2.64&&lateral(p,c)<1.3&&dist(p,c)<dist(s,c));
    return cars.some(c=>{
      const side=Math.abs(c.dx*p.dz-c.dz*p.dx);
      return touch(c,4.9-side*.85,2.08+side*1.39);
    });
  }
  function reset(){center=null;people=[];cars=[];elapsed=0;serial=0;}
  function startQueue(s) {
    advance(s,0);
    const l=lanes.find(l=>l.edge.way==='144821732'&&l.index===0&&l.x<745&&l.x+l.dx*l.length>788);
    if(!l)return;
    const t=projection(s,l);
    cars=cars.filter(c=>Math.abs(projection(c,l)-t-31)>17||lateral(c,l)>2.5).slice(0,38);
    for(const gap of [27,34]) {
      const p=offset(l,t+gap);
      cars.push({...p,l,t:t+gap,dx:l.dx,dz:l.dz,id:++serial,v:0,cruise:11,index:0,stopped:0,
        brake:true,queued:7});
    }
  }
  return {advance,obstructs,safeSpeed,reset,startQueue,get cars(){return cars;},get people(){return people;},get time(){return elapsed;},
    stats:()=>({seconds:elapsed,signal:phase(elapsed),cars:cars.map(({id,x,z,v})=>[id,x,z,v]),
      people:people.map(({kind,x,z,moving})=>[kind,x,z,!!moving])})};
}
