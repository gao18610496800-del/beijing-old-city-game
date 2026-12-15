import * as THREE from 'three';
import { wallSection } from './urban.js';
import { world } from './map.js';

function lettering(width,height,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  draw(canvas.getContext('2d'),width,height);
  const map=new THREE.CanvasTexture(canvas);
  map.anisotropy=8;
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide});
}

const full=[[0,0],[0,1],[1,1],[1,0]];
const signColours={
  '便利蜂':'#21575a','中国邮政储蓄银行':'#22573f','招商银行':'#803331',
  '味多美':'#795144','好利来':'#537e83','中国农业银行':'#24534e','中国建设银行':'#245077',
  '肯德基':'#862d29','西部马华':'#3b5143',
};
const signCache=new Map();

export function storePlate(surfaces,store,edge,mid,width,height) {
  // Only storefronts close to a mapped street-level point get a local name.
  if(store.indoor || store.category==='hotel' || (store.level && store.level!=='0'))return;
  const colour=signColours[store.name]||'#474641';
  if(!signCache.has(store.id)) {
    const mat=lettering(768,112,(c,w,h)=>{
      c.fillStyle=colour;c.fillRect(0,0,w,h);
      c.fillStyle='#f5f0db';c.textAlign='center';c.textBaseline='middle';
      c.font='600 69px "Microsoft YaHei UI", sans-serif';
      c.fillText(store.name,w/2,h*.50,w-86);
      c.fillStyle='#ffffff40';c.fillRect(0,h-4,w,2);
    });
    mat.name='OSM node '+store.id;
    signCache.set(store.id,mat);
  }
  wallSection(surfaces,signCache.get(store.id),edge,mid-width/2,mid+width/2,
    height*.84,height-.01,.411,full);
}

function vertical(parent,material,x,y,z,w,h,angle) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);
  mesh.rotation.y=angle;
  parent.add(mesh);
}

function stopPlatform(parent,objects,paint,x,z,angle,name) {
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const pos=(u,v)=>[x+u*cos+v*sin,z-u*sin+v*cos];
  function place(m,u,y,v,w,h,d) {
    const [a,b]=pos(u,v);
    objects.cuboid(m,a,y,b,w,h,d,angle);
  }
  const rail=paint.steel;
  const deep=paint.shopBase;
  for(const end of [-3.88,0,3.88]) {
    place(rail,end,1.64,-.52,.105,2.9,.11);
    place(paint.aluminium,end,2.98,.025,.10,.105,1.6);
  }
  place(deep,0,3.07,0,8.4,.14,1.9);
  place(paint.aluminium,0,3.145,0,8.26,.04,1.82);
  place(rail,0,.42,-.16,5.55,.13,.46);
  place(rail,0,1.63,-.50,7.88,1.98,.064);
  for (const u of [-2.75,0,2.75])place(paint.aluminium,u,.26,-.16,.12,.44,.36);
  const head=lettering(768,90,(ctx,w,h)=>{
    ctx.fillStyle='#145a4a';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#eff3ed';ctx.font='bold 48px "Microsoft YaHei",sans-serif';
    ctx.textBaseline='middle';ctx.fillText(name,42,43);
    ctx.font='25px "Microsoft YaHei",sans-serif';ctx.fillText('北京公交',596,44);
    ctx.fillStyle='#d5b779';ctx.fillRect(0,h-4,w,4);
  });
  const map=lettering(768,256,(ctx,w,h)=>{
    ctx.fillStyle='#e1dfd1';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#245044';ctx.font='bold 20px "Microsoft YaHei",sans-serif';ctx.fillText(name,18,28);
    for(let j=0;j<4;j++) {
      const y=55+j*52;
      ctx.fillStyle=['#287457','#825a35','#486279','#984844'][j];
      ctx.fillRect(21,y,w-44,4);
      for(let i=0;i<18;i++) {
        ctx.beginPath();ctx.arc(28+41*i,y+2,5,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#747269';ctx.fillRect(26+41*i,y+12,3,15);
      }
    }
  });
  const [hx,hz]=pos(0,.95),[mx,mz]=pos(0,-.458);
  vertical(parent,head,hx,2.79,hz,8.38,.46,angle);
  vertical(parent,map,mx,1.60,mz,7.69,1.81,angle);
}

function pavingAndStreetDetails(surfaces,objects,paint) {
  const pave=(pts,y=.134)=>surfaces.ground(paint.paving,pts,y,2.5);
  // The handover desk stands on the paved corner below the road surface.
  // Keep it below asphalt and crossing paint so there is no raised lip.
  pave([[1256,1826],[1385,1828],[1408,1906],[1378,1906],
    [1360,1882],[1341,1887],[1256,1889]],.023);
  pave([[594,1870.7],[681,1866.1],[842,1859.0],[868,1857.1],[949,1849.0],[1010,1845.8],
    [1113,1847.3],[1230,1843.5],[1230,1874],[993,1878],[856,1895],[594,1900]],.128);
  pave([[593,1819.8],[840,1794],[1050,1777],[1241,1762],[1245,1792],[1117,1801],[868,1810.8],[723,1819.6],[592,1835.2]]);
  pave([[1384,1615],[1387.4,1690],[1385.7,1748],[1380,1745],[1382,1730],[1380,1615]],.132);
  for(let x=630;x<1216;x+=1.35) {
    const z=1861.8-(x-777)*.051;
    if((x>834&&x<877)||x>1145)continue;
    objects.cuboid(paint.curb,x,.093,z,1.33,.19,.18,.051);
  }
  for(let z=1642;z<1740;z+=1.1) {
    const x=1386.4+(z-1642)*.024;
    objects.cuboid(paint.curb,x,.082,z,.24,.17,1.07,-.024);
  }
  for(let x=626;x<1238;x+=13.2) {
    if(Math.abs(x-854)<18||Math.abs(x-720)<14)continue;
    const z=1857.9-(x-777)*.049;
    for(const [a,b] of [[x,z+7.1],[x+3,z-40]]) {
      objects.cuboid(paint.curb,a,.146,b,1.83,.13,1.75,.048);
      objects.cuboid(paint.soil,a,.216,b,1.56,.04,1.56,.048);
    }
  }
  for(let z=1648;z<1750;z+=12.7) {
    const x=1384.4+(z-1646)*.026;
    objects.cuboid(paint.curb,x,.14,z,1.65,.16,1.68,-.025);
    objects.cuboid(paint.soil,x,.222,z,1.48,.05,1.5,-.025);
  }
  for(let i=0;i<11;i++) {
    const x=1380.05+.036*(i*5.7);
    const z=1662+i*5.7;
    const c=i%2?paint.steel:paint.aluminium;
    objects.rod(c,[x+5.9,.12,z],[x+5.9,.85,z],.137);
    objects.rod(paint.white,[x+5.9,.59,z],[x+5.9,.66,z],.145);
  }
  // Southbound lane arrows, with an unobstructed central through lane.
  for(const z of [1664,1712,1757]) {
    const x=1405.4+(z-1644)*.024;
    for(const line of [-3.6,0,3.6]) {
      const cx=x+line;
      surfaces.strip(paint.marking,[cx,z-2.2],[cx,z+1.35],.20,.086,1.15);
      surfaces.ground(paint.marking,[[cx-.62,z+.61],[cx,z+2.37],[cx+.62,z+.61],[cx,z+.90]],.087,.86);
    }
    if(z<1750) {
      for(let j=0;j<24;j++) {
        const p=z-11+j*.41;
        objects.cuboid(paint.steel,1411.7+(p-1644)*.027,.48,p,.037,.74,.039);
      }
      for(const h of [.15,.85]) objects.cuboid(paint.steel,1411.7+(z-6.3-1644)*.027,h,z-6.3,.057,.052,10,.027);
    }
  }
  for(const road of world.roads) {
    const [id,,,,,,line]=road;
    if(!['144821732','237008295'].includes(id))continue;
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i];
      if(a[0]<622||b[0]<622||a[0]>1325||b[0]>1325)continue;
      const offset=id==='144821732'?-5.38:5.38;
      surfaces.strip(paint.yellow,[a[0],a[1]+offset],[b[0],b[1]+offset],.134,.084,1.1);
    }
  }
}

export function streetFixtures(surfaces,objects,paint,root) {
  pavingAndStreetDetails(surfaces,objects,paint);
  // OSM stop positions are lane/boarding points. Shelters are moved to the curb.
  stopPlatform(root,objects,paint,1398.8,1684.1,Math.PI/2-.021,'磁器口北');
  stopPlatform(root,objects,paint,1432.4,1657.6,-Math.PI/2-.031,'磁器口北');
  stopPlatform(root,objects,paint,925.7,1852.4,Math.PI+.058,'水道子');
  stopPlatform(root,objects,paint,1200.8,1844.4,Math.PI+.036,'磁器口西');
}
