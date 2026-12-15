import {passable,onIsland,nearestRoad} from './map.js';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const norm=(x,z)=>Math.hypot(x,z);
function canLand(x,z) {
  return !onIsland(x,z,.19)&&passable(x,z,2);
}
function clearOfCar(s,x,z) {
  const driver=s.mode===1;
  const dx=x-(driver?s.x:s.carX),dz=z-(driver?s.z:s.carZ);
  const yaw=driver?s.angle:s.carAngle;
  return Math.abs(dx*Math.sin(yaw)-dz*Math.cos(yaw))>2.7||
    Math.abs(dx*Math.cos(yaw)+dz*Math.sin(yaw))>1.43;
}
export function impacts(sim) {
  let contact=null;
  function sync(target) {
    if(!target?.person){contact=null;return;}
    const [x,z]=target.position;
    if(contact?.homeX!==x||contact?.homeZ!==z)contact={x,z,homeX:x,homeZ:z,mission:true};
  }
  function strike(s,a,dx,dz,cross,speed) {
    const side=cross>0?1:-1;
    const lateral=side*(Math.abs(cross)>.65?.86:.55);
    const forward=Math.sqrt(1-lateral*lateral);
    const force=clamp(2.6+speed*.51,3,10.8);
    a.impact={x:a.x,z:a.z,age:0,vx:(dx*forward-dz*lateral)*force,
      vz:(dz*forward+dx*lateral)*force,angle:Math.atan2(-dx,-dz),
      down:speed>=2.3,duration:speed<2.3?1.12:clamp(2.3+speed*.15,2.8,5.2)};
    a.moving=false;
    a.flee=0;
    const witnesses=sim.people.filter(b=>b!==a&&!b.impact&&norm(b.x-a.x,b.z-a.z)<15);
    for(const [i,b] of witnesses.entries()) {
      b.watch=i?1.3:4;b.rest=b.watch;b.warned=14;
      b.face=Math.atan2(a.x-b.x,a.z-b.z);
      if(i&&b.kind==='walk'){
        b.flee=3;b.dir=(b.x-a.x)*b.line.dx+(b.z-a.z)*b.line.dz>0?1:-1;
      }
    }
    const log=s.street??={events:[],disputes:[],reports:0};
    log.crashes=(log.crashes||0)+1;
    if(witnesses.length)log.reports++;
    const text=(a.impact.down?'撞倒了':'碰到了')+(a.mission?'任务人物':'行人')+
      (witnesses.length?'，旁边有人呼救':'');
    log.events=[...log.events.slice(-7),text];
    return text;
  }
  function collide(s,x,z) {
    const speed=Math.abs(s.speed);
    if(s.mode!==1||speed<.045)return '';
    const road=nearestRoad(s.x,s.z,1,true);
    if(road&&road.edge.layer!==0&&road.d<=road.edge.width/2)return '';
    const dir=Math.sign(s.speed),dx=Math.sin(s.angle)*dir,dz=-Math.cos(s.angle)*dir;
    let result='';
    function check(a) {
      if(!a||a.impact||a.respite>0)return;
      const u=a.x-x,v=a.z-z;
      const along=u*dx+v*dz,cross=v*dx-u*dz;
      if(along<-.05||along>2.56||Math.abs(cross)>1.24)return;
      result=strike(s,a,dx,dz,cross,speed);
      s.speed*=speed<2.3?.75:.66;
    }
    check(contact);
    sim.people.forEach(check);
    return result;
  }
  function update(s,a,dt) {
    if(!a)return;
    if(a.respite>0)a.respite-=dt;
    const h=a.impact;
    if(!h)return;
    h.age+=dt;
    a.moving=false;
    if(h.age<h.duration) {
      const friction=h.down?2.4:4.3;
      const x=a.x+h.vx*dt,z=a.z+h.vz*dt;
      if(canLand(x,z)){a.x=x;a.z=z;}
      else {h.vx*=.1;h.vz*=.1;}
      h.vx*=Math.exp(-friction*dt);h.vz*=Math.exp(-friction*dt);
      return;
    }
    // Return to the original path, waiting if a parked car covers that spot.
    const dx=h.x-a.x,dz=h.z-a.z,d=norm(dx,dz);
    const step=Math.min(1,1.38*dt/Math.max(.001,d));
    const x=a.x+dx*step,z=a.z+dz*step;
    if(clearOfCar(s,x,z)&&canLand(x,z)) {
      a.x=x;a.z=z;a.moving=true;h.angle=Math.atan2(dx,dz);
    } else {
      h.wait=(h.wait||0)+dt;
      if(h.wait<3||!clearOfCar(s,a.x,a.z))return;
      if(!a.mission&&a.line.length) {
        const l=a.line;
        a.t=clamp((a.x-l.x)*l.dx+(a.z-l.z)*l.dz,0,l.length);
      }
    }
    if(d>.12&&!(h.wait>=3))return;
    a.impact=null;a.respite=1.1;a.warned=15;
    if(a.mission)return;
    if(a.kind==='walk'){a.flee=3.8;a.rest=0;}
  }
  function advance(s,dt) {
    update(s,contact,dt);
    for(const a of sim.people)update(s,a,dt);
  }
  return {sync,collide,advance,get contact(){return contact;},reset(){contact=null;},
    stats:()=>[contact,...sim.people].filter(a=>a?.impact).map(a=>({
      x:a.x,z:a.z,mission:!!a.mission,down:a.impact.down,age:a.impact.age,returning:!!a.moving
    }))};
}
