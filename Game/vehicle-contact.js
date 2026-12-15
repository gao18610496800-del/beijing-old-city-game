import {parkingSpaces} from './parking.js';
import {buildingAt,onIsland,nearestRoad,inside,world} from './map.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const original=parkingSpaces.map(row=>[...row]);
const radius=(a,x,z)=>a.len*Math.abs(a.dx*x+a.dz*z)+a.width*Math.abs(a.dx*z-a.dz*x);
const cross=(x,z,u,v)=>x*v-z*u;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Oriented rectangles in the road plane. The midpoint of the overlapping
// edge intervals gives an off-centre lever arm without snagging on corners.
export function contact(a,b) {
  const x=b.x-a.x,z=b.z-a.z;
  if(x*x+z*z>27)return null;
  let depth=Infinity,nx,nz;
  for(const [u,v] of [[a.dx,a.dz],[-a.dz,a.dx],[b.dx,b.dz],[-b.dz,b.dx]]) {
    const d=x*u+z*v,h=radius(a,u,v)+radius(b,u,v)-Math.abs(d);
    if(h<=0)return null;
    if(h<depth){depth=h;nx=d<0?-u:u;nz=d<0?-v:v;}
  }
  const ta=radius(a,-nz,nx),tb=radius(b,-nz,nx),t=z*nx-x*nz;
  const mid=(Math.max(-ta,t-tb)+Math.min(ta,t+tb))*.5;
  const f=radius(a,nx,nz)-depth*.5;
  return {nx,nz,depth,x:a.x+nx*f-nz*mid,z:a.z+nz*f+nx*mid};
}
function body(c,player=false) {
  const mass=player?1.52:c.parked?1.47:1.31;
  const len=player?2.27:c.id%5===0?2.36:2.21;
  const width=player?1.01:c.id%3===0?.97:.94;
  const v=c.v||0;
  return {c,player,x:c.x,z:c.z,dx:c.dx,dz:c.dz,len,width,inv:1/mass,
    inertia:3/(mass*(len*len+width*width)),vx:c.vx??v*c.dx,vz:c.vz??v*c.dz,spin:c.spin||0};
}
function dent(a,x,z,strength) {
  const along=x*a.dx+z*a.dz,side=z*a.dx-x*a.dz;
  const region=Math.abs(along)/a.len>=Math.abs(side)/a.width*.91?
    (along>0?'front':'rear'):(side>0?'right':'left');
  const old=a.c.dents||{};
  a.c.dents={...old,[region]:Math.min(1,(old[region]||0)+strength)};
  return region;
}
function solve(a,b,h) {
  const {nx,nz,x,z,depth}=h;
  const ax=x-a.x,az=z-a.z,bx=x-b.x,bz=z-b.z;
  const u=a.vx-az*a.spin-b.vx+bz*b.spin,v=a.vz+ax*a.spin-b.vz-bx*b.spin;
  const speed=u*nx+v*nz;
  const denom=a.inv+b.inv;
  const shift=Math.max(0,depth-.002)*.85/denom;
  a.x-=nx*shift*a.inv;a.z-=nz*shift*a.inv;
  b.x+=nx*shift*b.inv;b.z+=nz*shift*b.inv;
  if(speed<=0)return null;
  const effective=(tx,tz)=>denom+cross(ax,az,tx,tz)**2*a.inertia+cross(bx,bz,tx,tz)**2*b.inertia;
  const j=(speed>1.5?1.19:1)*speed/effective(nx,nz);
  const tangent=v*nx-u*nz;
  const jt=clamp(tangent/effective(-nz,nx),-.41*j,.41*j);
  const ix=nx*j-nz*jt,iz=nz*j+nx*jt;
  a.vx-=ix*a.inv;a.vz-=iz*a.inv;
  b.vx+=ix*b.inv;b.vz+=iz*b.inv;
  a.spin=clamp(a.spin-cross(ax,az,ix,iz)*a.inertia,-2.6,2.6);
  b.spin=clamp(b.spin+cross(bx,bz,ix,iz)*b.inertia,-2.6,2.6);
  return {x,z,speed,tangent:Math.abs(tangent),ax,az,bx,bz};
}
function clear(x,z) {return !buildingAt(x,z)&&!onIsland(x,z,.88)&&inside(x,z,world.extent);}
export function vehicleContact(sim) {
  let parked=[],driver=null,side=0,spin=0,clock=0,burst=null,pile=0,lastEvent=-10;
  const recent=new Map();
  function reset(){
    driver=null;side=spin=clock=pile=0;burst=null;recent.clear();lastEvent=-10;
    original.forEach((p,i)=>parkingSpaces[i]=[...p]);
    parked=[];
  }
  function bind(s) {
    if(driver===s)return;
    reset();driver=s;
    parked=original.map((p,i)=>{
      const saved=s.parking?.[i];
      const [x,z,angle]=saved&&[saved.x,saved.z,saved.angle].every(Number.isFinite)?
        [saved.x,saved.z,saved.angle]:p;
      parkingSpaces[i]=[x,z,angle];
      return {x,z,id:i+51,slot:i,parked:true,dx:-Math.sin(angle),dz:-Math.cos(angle),
        v:0,dents:saved?.dents};
    });
  }
  function drift(s,dt) {
    bind(s);
    clock+=dt;
    if(s.mode!==1){side=spin=0;return 0;}
    s.angle+=spin*dt;
    spin*=Math.exp(-3.1*dt);side*=Math.exp(-3.6*dt);
    return side;
  }
  function coast(c,dt) {
    const forward=c.dx*c.vx+c.dz*c.vz,lateral=c.dx*c.vz-c.dz*c.vx;
    const speed=Math.sign(forward)*Math.max(0,Math.abs(forward)-(c.parked?5.6:3.4)*dt);
    const slide=lateral*Math.exp(-3*dt);
    const angle=Math.atan2(c.dx,-c.dz)+c.spin*dt;
    c.dx=Math.sin(angle);c.dz=-Math.cos(angle);c.spin*=Math.exp(-2.5*dt);
    c.vx=speed*c.dx-slide*c.dz;c.vz=speed*c.dz+slide*c.dx;
    const x=c.x+c.vx*dt,z=c.z+c.vz*dt;
    if(clear(x,z)){c.x=x;c.z=z;}else{c.vx=c.vz=c.spin=0;}
    c.v=Math.hypot(c.vx,c.vz);c.brake=true;c.coasting-=dt;
    if(c.coasting>0||c.v>.1)return;
    if(c.parked){c.coasting=0;c.vx=c.vz=c.spin=c.v=0;return;}
    // Yield after an impact, then steer back toward the lane from this pose.
    const l=c.l;
    if(l){
      c.t=clamp((c.x-l.x)*l.dx+(c.z-l.z)*l.dz,0,l.length);
      c.rejoin=1.6;
      delete c.vx;delete c.vz;delete c.spin;c.v=0;c.coasting=0;
    }
  }
  function step(s,dt) {
    bind(s);
    const all=[...sim.cars,...parked];
    for(const c of all)if(c.coasting)coast(c,dt);
    const near=all.filter(c=>dist(s,c)<48||c.coasting);
    const bodies=near.map(c=>body(c));
    let player=null,notice;
    if(s.mode===1) {
      const road=nearestRoad(s.x,s.z,1,true);
      if(!road||!road.edge.layer||road.d>road.edge.width/2) {
        const dx=Math.sin(s.angle),dz=-Math.cos(s.angle);
        player=body({x:s.x,z:s.z,dx,dz,id:0,dents:s.dents,
          vx:dx*s.speed-dz*side,vz:dz*s.speed+dx*side,spin},true);
        bodies.unshift(player);
      }
    }
    for(let pass=0;pass<3;pass++)for(let i=0;i<bodies.length;i++){
      const a=bodies[i];
      for(let k=i+1;k<bodies.length;k++) {
        const b=bodies[k];
        if(!a.player&&!a.c.coasting&&!b.c.coasting&&!a.touched&&!b.touched)continue;
        const h=contact(a,b);
        if(!h)continue;
        const hit=solve(a,b,h);
        a.touched=b.touched=true;
        if(!hit)continue;
        const key=Math.min(a.c.id,b.c.id)+'/'+Math.max(a.c.id,b.c.id);
        if(clock-(recent.get(key)??-10)<.65)continue;
        const severity=hit.speed+Math.min(hit.tangent*.19,2.6);
        if(severity<.48)continue;
        recent.set(key,clock);
        const strength=clamp(severity/23,.025,.92);
        const region=dent(a,hit.ax,hit.az,strength);
        dent(b,hit.bx,hit.bz,strength*1.09);
        const log=s.street??={events:[],disputes:[],reports:0};
        if(a.player) {
          log.collisions=(log.collisions||0)+1;
          pile=clock-lastEvent<1.3?pile+1:1;
        }else{pile++;log.secondary=(log.secondary||0)+1;}
        lastEvent=clock;
        const dot=a.dx*b.dx+a.dz*b.dz;
        const type=pile>1?'连环碰撞':hit.tangent>hit.speed*1.8?'擦碰':
          a.player&&s.speed<0&&region==='rear'?'倒车碰撞':b.c.parked?'撞到停放车辆':
          Math.abs(dot)<.72?'侧撞':dot<0?'正面碰撞':region==='rear'?'被追尾':'追尾';
        const text=type+' · '+(a.player?({front:'车头',rear:'车尾',left:'左侧',right:'右侧'})[region]+'受损':'波及其他车辆');
        log.events=[...log.events.slice(-7),text];
        notice=text;
        burst={x:h.x,z:h.z,power:strength,when:clock,type};
      }
    }
    for(const b of bodies) {
      if(!b.touched)continue;
      const c=b.c;
      if(b.player) {
        if(clear(b.x,b.z)){s.x=b.x;s.z=b.z;}
        s.speed=clamp(b.vx*b.dx+b.vz*b.dz,-9,22);
        side=b.vz*b.dx-b.vx*b.dz;spin=b.spin;s.dents=c.dents;
      }else{
        if(clear(b.x,b.z)){c.x=b.x;c.z=b.z;}
        Object.assign(c,{vx:b.vx,vz:b.vz,spin:b.spin,v:Math.hypot(b.vx,b.vz),coasting:2.7,brake:true});
      }
    }
    for(const c of parked)if(c.dents||c.coasting) {
      const angle=Math.atan2(-c.dx,-c.dz);
      parkingSpaces[c.slot]=[c.x,c.z,angle];
      (s.parking??={})[c.slot]={x:c.x,z:c.z,angle,dents:c.dents};
    }
    return notice;
  }
  return {reset,bind,drift,step,get parked(){return parked;},get burst(){return burst;},
    get age(){return burst?clock-burst.when:Infinity;},
    stats:()=>[...sim.cars,...parked].filter(c=>c.dents).map(({x,z,id,dx,dz,v,dents,parked})=>({x,z,id,dx,dz,v,dents,parked:!!parked}))};
}
