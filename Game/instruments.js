import * as THREE from 'three';
import { tripRoute, tripProgress } from './campaign.js';
import { world } from './map.js';

function panel(w,h) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return {ctx:canvas.getContext('2d'),map,material:new THREE.MeshBasicMaterial({map,toneMapped:false})};
}

function print(ctx,value,x,y,size,colour,align='left',weight=500) {
  ctx.fillStyle=colour;
  ctx.font=weight+' '+size+'px "Microsoft YaHei UI",sans-serif';
  ctx.textBaseline='middle';ctx.textAlign=align;
  ctx.fillText(value,x,y);
}

function gauge(ctx,cx,cy,r,max,step,value) {
  const start=Math.PI*.76,arc=Math.PI*1.48;
  const circle=(rad,from,to,width,colour)=>{
    ctx.beginPath();ctx.lineWidth=width;ctx.strokeStyle=colour;
    ctx.arc(cx,cy,rad,from,to);ctx.stroke();
  };
  circle(r+11,start,start+arc,4,'#446069');
  circle(r+5,start,start+arc,2,'#b4cad0');
  circle(r+8,start,start+arc*Math.min(value/max,1),7,'#e09853');
  const point=(radius,theta)=>[cx+Math.cos(theta)*radius,cy+Math.sin(theta)*radius];
  for(let i=0;i<=max/step*5;i++) {
    const angle=start+arc*i*step/(max*5);
    ctx.strokeStyle='#e4e8e7';ctx.lineWidth=i%5===0?4:1.6;
    ctx.beginPath();ctx.moveTo(...point(r,angle));ctx.lineTo(...point(r-(i%5===0?14:7),angle));ctx.stroke();
    if(i%5===0)print(ctx,i/5*step,...point(r-30,angle),17,'#f2f0e8','center');
  }
  ctx.lineWidth=4;ctx.strokeStyle='#ff9760';ctx.beginPath();ctx.moveTo(cx,cy);
  ctx.lineTo(...point(r-16,start+arc*Math.min(value/max,1)));ctx.stroke();
  ctx.beginPath();ctx.fillStyle='#c9d0d1';ctx.arc(cx,cy,8,0,Math.PI*2);ctx.fill();
}

function plot(ctx,points,project,colour,width) {
  if(points.length<2)return;
  ctx.beginPath();ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';
  ctx.strokeStyle=colour;
  ctx.moveTo(...project(points[0]));
  for(let i=1;i<points.length;i++)ctx.lineTo(...project(points[i]));
  ctx.stroke();
}

export function instruments() {
  const cluster=panel(864,304),nav=panel(960,450),climate=panel(740,118);
  const localRoads=world.roads.filter(r=>r[5]&1&&r[6].some(([x,z])=>x>350&&x<2550&&z>150&&z<1900));
  const climateCtx=climate.ctx;
  climateCtx.fillStyle='#090e10';climateCtx.fillRect(0,0,740,118);
  print(climateCtx,'22.0°',28,57,52,'#e2e8ef');
  print(climateCtx,'AUTO',203,59,30,'#8fd6d5');
  print(climateCtx,'A/C',435,59,30,'#f0f4f2');
  print(climateCtx,'22.0°',713,57,52,'#e2e8ef','right');
  for(let i=0;i<6;i++) {
    climateCtx.fillStyle=i<3?'#cadee0':'#49585e';
    climateCtx.fillRect(326+i*12,77-6*i,8,9+6*i);
  }
  let lastSpeed=-1,lastUpdate='',readout={};
  function update(s) {
    const speed=Math.round(3.6*Math.abs(s.speed));
    if(lastSpeed!==speed) {
      const c=cluster.ctx;
      c.fillStyle='#080e12';c.fillRect(0,0,864,304);
      gauge(c,167,160,123,8,1,.85+speed*.033);
      gauge(c,697,160,123,240,30,speed);
      print(c,'×1000 rpm',167,241,17,'#a1b8bd','center');
      print(c,'km/h',697,241,18,'#a1b8bd','center');
      print(c,'D',432,60,33,'#8bc9c1','center');
      print(c,speed,432,146,96,'#f4f7f9','center',600);
      print(c,'km/h',432,215,22,'#afc3cc','center');
      plot(c,[[329,265],[536,265]],p=>p,'#537782',3);
      cluster.map.needsUpdate=true;
      lastSpeed=speed;
    }
    const destination=['detour','arrival'].includes(s.step)?'急诊接送点':'事故路口';
    const metres=['ride','detour'].includes(s.step)?tripProgress(s).metres:0;
    const updateId=s.step+'/'+metres+'/'+Math.round(s.angle*40)+'/'+speed;
    if(updateId===lastUpdate)return;
    lastUpdate=updateId;
    const ctx=nav.ctx;
    ctx.fillStyle='#121f29';ctx.fillRect(0,0,960,450);
    const dir=Math.sin(s.angle),fwd=-Math.cos(s.angle);
    const project=([x,z])=>[605+((x-s.x)*-fwd+(z-s.z)*dir)*1.14,317-((x-s.x)*dir+(z-s.z)*fwd)*1.14];
    ctx.save();ctx.beginPath();ctx.rect(252,0,708,450);ctx.clip();
    for(const road of localRoads) {
      const line=road[6];
      if(!line.some(([x,z])=>Math.abs(x-s.x)<540&&Math.abs(z-s.z)<540))continue;
      plot(ctx,line,project,road[3]>8?'#495e6c':'#324854',Math.max(2,road[3]*.86));
    }
    const route=tripRoute(s);
    plot(ctx,route,project,'#102227',22);plot(ctx,route,project,'#69e6ce',12);
    ctx.beginPath();ctx.moveTo(605,286);ctx.lineTo(585,340);ctx.lineTo(605,331);ctx.lineTo(625,340);ctx.closePath();
    ctx.fillStyle='#f4fbf8';ctx.fill();ctx.restore();
    ctx.fillStyle='#0b151e';ctx.fillRect(0,0,252,450);
    print(ctx,'行程导航',28,52,30,'#91cabe');
    print(ctx,metres?metres+' m':'已到达',25,140,53,'#f6f8f6','left',600);
    print(ctx,destination,28,203,35,'#f6f8f6');
    ctx.fillStyle='#324753';ctx.fillRect(27,276,192,2);
    print(ctx,speed+' km/h',28,373,37,'#c5d8db');
    nav.map.needsUpdate=true;
    readout={speed,metres,destination};
  }
  return {cluster:cluster.material,nav:nav.material,climate:climate.material,update,stats:()=>readout};
}
