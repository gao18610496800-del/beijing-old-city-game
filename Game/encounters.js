import {passable,onIsland} from './map.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const facing=(from,to)=>Math.atan2(to.x-from.x,to.z-from.z);
export function personKey(a) {
  return a.key??=(a.kind+'-'+a.id.toFixed(3)+'-'+a.line.x.toFixed(1)+'-'+a.line.z.toFixed(1));
}
export const owns=(s,a)=>s.street?.item?.key===personKey(a);
export const upset=(s,a)=>!!s.street?.disputes?.includes(personKey(a));
export function encounters(traffic) {
  let action=null;
  function near(s) {
    if(s.mode!==2||action)return null;
    let best=null,score=Infinity;
    for(const a of traffic.people) {
      if(a.impact)continue;
      const d=distance(s,a);
      if(d>3.4||d<.05)continue;
      const front=((a.x-s.x)*Math.sin(s.angle)-(a.z-s.z)*Math.cos(s.angle))/d;
      const rank=d-front*.65-(owns(s,a)?1.8:0);
      if(rank>=score)continue;
      if(!clear(s,a))continue;
      score=rank;best=a;
    }
    return best;
  }
  function clear(s,a) {
    for(let t=.125;t<1;t+=.125) {
      const x=s.x+(a.x-s.x)*t,z=s.z+(a.z-s.z)*t;
      if(!passable(x,z,2)||onIsland(x,z,.18)||traffic.obstructs(s,x,z))return false;
    }
    return true;
  }
  function start(s,a,kind,finish) {
    if(action||s.mode!==2||!a||!traffic.people.includes(a)||distance(s,a)>3.45||!clear(s,a))return false;
    if(kind==='take'&&s.street?.item||kind==='return'&&!owns(s,a))return false;
    action={s,a,kind,finish,t:0,done:false};
    s.speed=0;
    s.angle=Math.atan2(a.x-s.x,s.z-a.z);
    a.rest=3;
    a.face=facing(a,s);a.watch=3;
    return true;
  }
  function resolve(s,a,kind) {
    const street=s.street??={events:[],disputes:[],reports:0};
    const id=personKey(a);
    let line='',reply='';
    if(kind==='take'||kind==='hit') {
      const witnesses=traffic.people.filter(b=>b!==a&&distance(b,a)<13);
      const take=kind==='take';
      if(take) {
        const {x,z,dx,dz,length}=a.line;
        street.item={key:id,x:a.x,z:a.z,model:a.actor?.key,kind:a.kind,
          line:{x,z,dx,dz,length},t:a.t,id:a.id};
        street.taken=(street.taken||0)+1;
      } else street.hits=(street.hits||0)+1;
      if(!street.disputes.includes(id))street.disputes.push(id);
      a.watch=take?30:.86;a.rest=a.watch;a.recoil=.58;a.face=facing(a,s);
      if(!take&&!owns(s,a)) {
        a.flee=5;
        a.dir=(a.x-s.x)*a.line.dx+(a.z-s.z)*a.line.dz>=0?1:-1;
      }
      for(const [i,b] of witnesses.entries()) {
        b.watch=i===0?5:1.6;b.rest=b.watch;b.face=facing(b,s);
        b.warned=12;
        if(i!==0&&b.kind==='walk') {
          b.flee=3.4;
          b.dir=(b.x-s.x)*b.line.dx+(b.z-s.z)*b.line.dz>=0?1:-1;
        }
      }
      line=take?'拿走了路人的手包':'打了路人';
      if(witnesses.length) {
        street.reports++;
        line+='，有人呼救';
      }
      reply=take?'“把我的包还给我！”':'“你怎么打人啊！”';
      if(witnesses.length)reply+='　路人喊道：“快来人！”';
      if(take)reply+='　靠近失主按 G 归还';
    } else if(kind==='return') {
      street.item=null;
      a.rest=3;a.watch=3;
      line='已把手包还给失主';
      reply='“东西都在。你别再跟着我了。”';
    } else if(kind==='sorry') {
      street.disputes=street.disputes.filter(k=>k!==id);
      a.flee=0;a.warned=0;
      line='向路人道了歉';
      reply='“行了，离我远点吧。”';
    } else {
      const guarded=upset(s,a)||a.warned>0;
      reply=guarded?'“别过来，我不想跟你说话。”':a.kind==='wait'?'“我等车呢，您也在这儿坐车？”':
        a.kind==='cross'?'“过街看着点儿车。”':a.met?'“又碰见您了。”':'“您好，您找谁？”';
      a.met=true;
      line=guarded?'路人拒绝交谈':'和路人打了招呼';
    }
    street.events=[...street.events.slice(-7),line];
    return reply;
  }
  function advance(s,dt) {
    if(!action)return false;
    if(action.s!==s||s.mode!==2||!traffic.people.includes(action.a)) { action=null;return false; }
    const {a,kind,finish}=action;
    const d=distance(s,a);
    const reach=kind==='talk'||kind==='sorry'?1.7:1.02;
    if(!action.t&&d>reach+.02) {
      const step=Math.min(d-reach,dt*2.45);
      const x=s.x+(a.x-s.x)*step/d,z=s.z+(a.z-s.z)*step/d;
      if(!passable(x,z,2)||traffic.obstructs(s,x,z)||onIsland(x,z,.18)){
        action=null;s.speed=0;finish('中间有障碍，换个位置再靠近。',false);return true;
      }
      s.x=x;s.z=z;s.speed=2.45;
      return true;
    }
    s.speed=0;
    action.t+=dt;
    if(action.t>=.32&&!action.done) {
      action.done=true;
      finish(resolve(s,a,kind),true);
    }
    if(action.t>=.84)action=null;
    return true;
  }
  return {near,start,advance,reset(){action=null;},get action(){return action;}};
}
