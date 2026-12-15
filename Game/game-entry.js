import {chapterLog,taskInstruction} from './journal.js';
import {isolated} from './edition.js';
import {enableAudio,thud} from './crash-effects.js';
import {owns,upset} from './encounters.js';
import { world, prepareWorld, nearestRoad, passable, inside, distance, getRoute, buildingAt, onIsland } from './map.js';
import { buildScene } from './scene.js';
import { prepareStory, scenes } from './story.js';
import { readSurvey } from './survey.js';
import { streetStudy,streetProfile } from './ciqikou.js';
import { loadStreetArt, visualHeight, stores } from './urban.js';
import { choices,validRole } from './actors.js';
import { setupTailor, actorDraft, draftModel } from './tailor.js';
import { appearance } from './appearance.js';
import {startTrip, travel, disembark, nearestVan, tripRoute, tripProgress, endingLines} from './campaign.js';

const el = id => document.getElementById(id);
const SAVE = isolated?'beijing-old-city-traffic-preview':'beijing-old-city-campaign-v3';
const PRIOR_SAVE='beijing-old-city-role-preview-v2';
const LEGACY_SAVE = 'beijing-old-city-story-v1';
const keys = new Set();
const focusHistory=new WeakMap();
const keep = (value, min, max) => Math.max(min, Math.min(max, value));
const controlKeys = new Set([
  'KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'ShiftLeft','ShiftRight','Space','KeyE','KeyF','KeyM','KeyJ','KeyC','KeyG','KeyH','KeyR','Escape',
]);
let state, checkpoint, scene, active = false, orbit = 0;
let currentRoute = [], routedAt = null, lastCalcul = 0;
let radarPose = null;
const mapBounds=new WeakMap();
let statusUntil = 0, time = performance.now(), lastHud = 0, lastSave = 0;
let mapView = null, drag = null, orbitDrag = null;
let storeHits=[];
let surveyAsset = null;
let activeStudy=null, eyeLevel=false;
const radar = el('radar'), map = el('whole-map');
const extentBounds = [
  Math.min(...world.extent.map(p=>p[0])), Math.min(...world.extent.map(p=>p[1])),
  Math.max(...world.extent.map(p=>p[0])), Math.max(...world.extent.map(p=>p[1])),
];
const overviewCenter = [(extentBounds[0]+extentBounds[2])/2,(extentBounds[1]+extentBounds[3])/2];
const pause = el('pause'), intro = el('intro'), dialogue = el('dialogue'), panel = el('map-panel');
const surveyPanel=el('survey');
const creator=el('creator'), journal=el('quest-panel');
let draft=null,hasProgress=false,saveFailed=false;
let editorTab;
const currentTarget=()=>state.step==='call'?null:scenes[state.step].target;
const isCall=step=>step==='call'||scenes[step]?.phone;
const onBoard=step=>Boolean(scenes[step]?.travel||scenes[step]?.onboard);

function initialState() {
  const [x,z] = scenes.call.target.position;
  const road = nearestRoad(x,z,1);
  let angle = road ? Math.atan2(road.edge.b[0]-road.edge.a[0],road.edge.a[1]-road.edge.b[1]) : Math.PI/2;
  if (road?.edge.direction === -1 || (road?.edge.direction === 0 && Math.sin(angle)<0)) angle += Math.PI;
  return { x,z,angle,carX:x,carZ:z,carAngle:angle,carY:0,mode:1,speed:0,step:'call',branch:'',decision:'' };
}

function restoreState(raw) {
  if(!raw||!Object.hasOwn(scenes,raw.step)||![1,2,3].includes(raw.mode))return null;
  if(![raw.x,raw.z,raw.angle,raw.carX,raw.carZ,raw.carAngle].every(Number.isFinite)||
    !inside(raw.x,raw.z,world.extent))return null;
  const s={...raw,speed:0};
  // Old saves could be inside a rendered hedge before it had a collider.
  const parked=s.mode!==1;
  const cx=parked?s.carX:s.x, cz=parked?s.carZ:s.z;
  if(onIsland(cx,cz,.89)) {
    const road=nearestRoad(cx,cz,1);
    if(road && road.d<10 && passable(...road.point,1)) {
      [s.carX,s.carZ]=road.point;
      if(!parked) [s.x,s.z]=road.point;
    }
  }
  if(s.step==='done'&&!s.completed) {
    s.step=s.decision==='tell'?'phoneLin':'board';
    if(!passable(s.x,s.z,2)||distance([s.x,s.z],[2117.69,821.66])<25) {
      [s.x,s.z]=scenes.friend.target.position;
      s.mode=2;
    }
  }
  if(s.step==='friend'&&distance([s.x,s.z],[2117.69,821.66])<25){
    [s.x,s.z]=scenes.friend.target.position;
    s.mode=2;
  }
  if(s.mode===3&&!onBoard(s.step))return null;
  if(scenes[s.step].travel) {
    if(!Number.isFinite(s.tripDistance)||!Number.isInteger(s.segment)||s.segment<0||s.tripDistance<0||
      tripProgress(s).fraction>=1||tripRoute(s).length<2) startTrip(s);
    s.mode=3;
  }
  if(scenes[s.step].onboard)s.mode=3;
  if(!validRole(s.role))delete s.role;
  else s.role={name:s.role.name,...appearance(s.role)};
  return s;
}

function decodeProgress(text) {
  const item=JSON.parse(text);
  const current=restoreState(item?.state);
  if(!current)return null;
  const point=restoreState(item.checkpoint)||{...current};
  point.role=current.role;
  return {state:current,checkpoint:point};
}

function savedState() {
  for(const key of isolated?[SAVE]:[SAVE,PRIOR_SAVE,LEGACY_SAVE]) {
    try {
      const progress=decodeProgress(localStorage.getItem(key));
      if(progress)return progress;
    } catch {}
  }
  return null;
}

function save() {
  if (activeStudy) return;
  try {
    localStorage.setItem(SAVE,JSON.stringify({ state:{ ...state,speed:0 }, checkpoint }));
    hasProgress=true;
    saveFailed=false;
    return true;
  } catch {
    saveFailed=true;
    message('浏览器未能保存进度。允许本地存储后再试。',8000);
    return false;
  }
}

function message(text, ms=3300) {
  el('feedback').textContent = text;
  statusUntil = performance.now()+ms;
}

function targetDistance() {
  const target = currentTarget();
  return target ? distance([state.x,state.z],target.position) : Infinity;
}

function canTalk() {
  if (isCall(state.step)||scenes[state.step].onboard)return Math.abs(state.speed)<1.5;
  if(scenes[state.step].travel)return false;
  const target = scenes[state.step].target;
  const hit=scene?.traffic?.impact.contact?.impact;
  if(target?.person&&hit&&hit.age<hit.duration)return false;
  if(target?.lot)return state.mode===2&&distance([state.x,state.z],nearestVan(state).position)<5.7&&Math.abs(state.speed)<1.5;
  return target && targetDistance() < (target.prop ? 3.8 : target.vehicle?10.8:8) &&
    state.mode===2 && Math.abs(state.speed) < 1.5;
}

function show(layer, focus) {
  focusHistory.set(layer,document.activeElement);
  keys.clear();
  layer.hidden = false;
  focus?.focus();
}

function close(layer) {
  layer.hidden = true;
  drag = null;
  const focusBefore=focusHistory.get(layer);
  if (focusBefore && !focusBefore.closest('[hidden]')) focusBefore.focus();
}

function setRoute(force=false) {
  if(scenes[state.step].travel) {
    currentRoute=tripRoute(state);
    return;
  }
  const target = currentTarget();
  if (!target) {
    currentRoute = [];
    return;
  }
  const pos = [state.x,state.z];
  if (!force && routedAt && distance(pos,routedAt) < 16) return;
  currentRoute = getRoute(pos,target.position,state.mode);
  if(!currentRoute.length&&state.mode===2&&distance(pos,target.position)<95)currentRoute=[pos,target.position];
  routedAt = pos;
}

function openDialogue() {
  if (!canTalk()) return;
  const act = scenes[state.step];
  el('dialog-location').textContent = act.place;
  el('speaker').textContent = act.speaker;
  const lines = [...(typeof act.lines === 'function' ? act.lines(state.step==='shop'?state.branch:state) : act.lines)];
  if(state.step==='call' && state.role)lines[0]='“请问是'+state.role.name+'吗？'+lines[0].slice(1);
  if(state.step==='receipt')lines.splice(1,0,'经手人　'+state.role.name+'　　接收人　________');
  if(state.step==='yard' && state.evidence==='receipt')lines[0]='你收好原件。交接点旁，一个女人正拿着弟弟的急诊缴费单等你。';
  el('lines').replaceChildren(...lines.map(line => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  const choicesForStep=typeof act.choices==='function'?act.choices(state):act.choices;
  const buttons = choicesForStep.map((choice,index) => {
    const b = document.createElement('button');
    b.textContent = choice.text;
    if (index===0) b.className = 'primary';
    b.addEventListener('click',() => {
      if (state.step!==originalStep)return;
      if (originalStep==='arrival'&&activeStudy?.passenger) {
        close(dialogue);
        leaveStudy();
        return;
      }
      if(choice.retry) {
        if(choice.dismiss) {
          close(dialogue);message(choice.retry);
        } else el('dialog-hint').textContent=choice.retry;
        return;
      }
      state.step = choice.next;
      if(choice.set)Object.assign(state,choice.set);
      if(choice.evidence)state.evidence=choice.evidence;
      if (choice.choice) state.branch = choice.choice;
      if (choice.decision) state.decision = choice.decision;
      if(scenes[state.step].travel) {
        startTrip(state);
        eyeLevel=true;
        orbit=0;
      }
      if(originalStep==='arrival') {
        disembark(state);eyeLevel=false;orbit=0;
      }
      state.speed=0;
      checkpoint = { ...state,speed:0 };
      close(dialogue);
      setRoute(true);
      save();
      updateHud();
      if(state.step==='outcome')openDialogue();
      if (state.step === 'done' && !saveFailed)message(endingLines(state)[0]+' · 主线已完成',6500);
    });
    if (state.step==='arrival'&&activeStudy?.passenger)b.textContent='结束预览，回到首页';
    return b;
  });
  const originalStep=state.step;
  el('dialog-hint').textContent='';
  el('choices').replaceChildren(...buttons);
  show(dialogue,buttons[0]);
}

function meetPerson(quick) {
  const interaction=scene.traffic.interaction;
  const a=interaction.near(state);
  if(!a){message('再靠近一点，脚下有金圈的路人可以互动。');return;}
  const owner=owns(state,a);
  function choose(kind) {
    if(!dialogue.hidden)close(dialogue);
    el('view').focus();
    if(!kind)return;
    if(kind==='take'&&state.street?.item){
      message('手里已有一个包。按 J 查看失主所在方向。');return;
    }
    keys.clear();
    if(!interaction.start(state,a,kind,(line,changed)=>{
      if(changed&&!activeStudy) {
        checkpoint.street=state.street;
        save();
      }
      message(line,3900);
      updateHud();
    }))message('路人已经走开了。');
    else {orbit=0;eyeLevel=false;updateHud();}
  }
  if(quick){choose(quick);return;}
  const guarded=upset(state,a)||a.warned>0;
  el('dialog-location').textContent=el('road').textContent+'　·　街头';
  el('speaker').textContent=owner?'失主':a.kind==='wait'?'候车的乘客':a.kind==='cross'?'过街的行人':'路人';
  el('lines').textContent=owner?'“我的包还在你手里，快还给我！”':guarded?'对方警惕地看着你，往后退了一步。':'对方注意到了你。';
  el('dialog-hint').textContent='按 Esc 离开　·　互动会记录在 J 任务里';
  const choices=owner?[['return','归还手包']]:[['talk','打个招呼']];
  if(!owner&&upset(state,a))choices.push(['sorry','道歉']);
  if(!state.street?.item)choices.push(['take','抢走手包']);
  choices.push(['hit','动手打人'],['','离开']);
  const buttons=choices.map(([kind,label],i)=>{
    const b=document.createElement('button');
    b.textContent=label;b.dataset.street=kind;
    if(!i)b.className='primary';
    if(kind==='take'||kind==='hit')b.className='conflict';
    b.onclick=()=>choose(kind);return b;
  });
  el('choices').replaceChildren(...buttons);
  show(dialogue,buttons[0]);
}

function changeMode() {
  if(state.mode===3) {message('周野正在开车，抵达接送点后下车。');return;}
  if(state.step==='board'&&canTalk()){openDialogue();return;}
  if (state.mode === 1) {
    if (Math.abs(state.speed) > 2.1) {
      message('停车后按 F 下车');
      return;
    }
    const road = nearestRoad(state.x,state.z,1,true);
    if (road?.d < 10 && road.edge.layer !== 0) {
      message('请驶离桥面或隧道后再下车');
      return;
    }
    state.carX=state.x; state.carZ=state.z; state.carAngle=state.angle; state.carY=0;
    const dirs=[Math.PI/2,-Math.PI/2,Math.PI,0];
    const stand = dirs.map(a=>[
      state.x+Math.sin(state.angle+a)*2.15,state.z-Math.cos(state.angle+a)*2.15,
    ]).find(p=>passable(...p,2)&&!scene.traffic?.obstructs({...state,mode:2},...p));
    if (!stand) {
      message('这里空间不足，往前开一点再下车');
      return;
    }
    [state.x,state.z]=stand;
    state.mode=2;
  } else {
    if (distance([state.x,state.z],[state.carX,state.carZ]) > 7) {
      message('走到自己的车旁再按 F');
      return;
    }
    state.x=state.carX; state.z=state.carZ; state.angle=state.carAngle; state.mode=1;
  }
  state.speed=0;
  orbit=0;
  setRoute(true);
  save();
  updateHud();
}

function move(dt) {
  const side=scene.traffic.collision.drift(state,dt);
  scene.traffic?.advance(state,dt);
  if(scene.traffic.interaction.advance(state,dt))return;
  if(state.mode===3) {
    if(scenes[state.step].travel && travel(state,dt)) {
      state.step=scenes[state.step].next;
      state.speed=0;
      checkpoint={...state};
      setRoute(true);save();updateHud();openDialogue();
    }
    return;
  }
  const car = state.mode===1;
  const held = (...codes) => codes.some(code=>keys.has(code));
  const input = Number(held('KeyW','ArrowUp'))-Number(held('KeyS','ArrowDown'));
  const turn = Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft'));
  if (car) {
    if (keys.has('Space')) state.speed *= Math.exp(-dt*9);
    else if (input) {
      const braking = state.speed*input < -0.6;
      state.speed = keep(state.speed + dt*input*(braking?13:5.9),-5.5,20);
    } else state.speed *= Math.exp(-dt*1.2);
    const direction = Math.sign(state.speed);
    if (turn && direction) state.angle += dt*turn*direction*Math.min(1.95,Math.abs(state.speed)*.49);
    if(state.brakeAssist) {
      const limit=scene.traffic.safeSpeed(state);
      if(Math.abs(state.speed)>limit) {
        if(limit<.1&&input)message('正在让行，可倒车或等待前方通过',850);
        state.speed=direction*Math.max(limit,Math.abs(state.speed)-dt*13);
      }
    }
  } else {
    state.angle += dt*turn*2.55;
    state.speed = input*(input>0 && held('ShiftLeft','ShiftRight')?5.9:3.15);
  }
  if (Math.abs(state.speed) < .045 && Math.abs(side)<.045) return;
  const dx=(Math.sin(state.angle)*state.speed+Math.cos(state.angle)*side)*dt;
  const dz=(-Math.cos(state.angle)*state.speed+Math.sin(state.angle)*side)*dt;
  const x=state.x+dx, z=state.z+dz;
  if((!car||state.brakeAssist)&&scene.traffic.obstructs(state,x,z)) {
    if(car&&Math.abs(state.speed)>2)message('辅助制动已介入',1500);
    state.speed=0;
    return;
  }
  if (passable(x,z,state.mode,car)) {
    if(car)checkContact(x,z);
    state.x=x;
    state.z=z;
    return;
  }
  if (!car) {
    if (passable(x,state.z,2)) state.x=x;
    else if (passable(state.x,z,2)) state.z=z;
  } else {
    const road=nearestRoad(state.x,state.z,1,true);
    if (road) {
      const sx=(road.edge.b[0]-road.edge.a[0])/road.edge.length;
      const sz=(road.edge.b[1]-road.edge.a[1])/road.edge.length;
      const glide=dx*sx+dz*sz;
      const along=[state.x+sx*glide,state.z+sz*glide];
      if (Math.abs(glide)>.001 && passable(...along,1,true)) {
        checkContact(...along);
        [state.x,state.z]=along;
        // A shallow scrape loses lateral velocity, not half the speed per tick.
        const alignment=Math.abs(glide)/Math.hypot(dx,dz);
        state.speed*=Math.exp(-dt*(.24+8*(1-alignment)));
        return;
      }
    }
    state.speed*=.55;
  }
  if (!inside(x,z,world.extent)) message('已到老城试玩边界',1250);
}

function checkContact(x,z) {
  const incident=scene.traffic.impact.collide(state,x,z);
  if(incident) {
    if(!activeStudy){checkpoint.street=state.street;save();}
    message(incident+'。按 J 查看街头记录。',3600);
  }
}

function trace(ctx, points, project, closePath=false) {
  if (!points.length) return;
  ctx.moveTo(...project(points[0]));
  for (let i=1;i<points.length;i++) ctx.lineTo(...project(points[i]));
  if (closePath) ctx.closePath();
}

function paintGeo(canvas, center, scale, big) {
  const ctx=canvas.getContext('2d');
  const { width,height }=canvas;
  const project=([x,z])=>[(x-center[0])*scale+width/2,(z-center[1])*scale+height/2];
  const intersects=points=>{
    let box=mapBounds.get(points);
    if(!box) {
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for (const [x,z] of points) {
        left=Math.min(x,left); right=Math.max(x,right); top=Math.min(z,top); bottom=Math.max(z,bottom);
      }
      box=[left,right,top,bottom];
      mapBounds.set(points,box);
    }
    const [left,right,top,bottom]=box;
    return right>=center[0]-width/2/scale && left<=center[0]+width/2/scale &&
      bottom>=center[1]-height/2/scale && top<=center[1]+height/2/scale;
  };
  ctx.fillStyle='#242a26'; ctx.fillRect(0,0,width,height);
  ctx.beginPath(); trace(ctx,world.extent,project,true);
  ctx.fillStyle='#333b34'; ctx.fill();
  ctx.save(); ctx.clip();
  for (const [kind, rings] of world.surface) {
    if (!intersects(rings[0])) continue;
    ctx.beginPath();
    for (const ring of rings) trace(ctx,ring,project,kind!=='channel');
    if (kind==='channel') {
      ctx.strokeStyle='#5b8791';
      ctx.lineWidth=Math.max(.42,2*scale);
      ctx.stroke();
    } else {
      ctx.fillStyle=kind==='water'?'#526d76':'#475643';
      ctx.fill('evenodd');
    }
  }
  if (scale>.16) {
    for (const row of world.buildings) {
      const rings=row[6];
      if (!intersects(rings[0])) continue;
      ctx.beginPath();
      for (const ring of rings) trace(ctx,ring,project,true);
      ctx.fillStyle=row[4]==='unknown'?'#717c74':['photo','study'].includes(row[4])?'#8197a0':'#aa8e7c';
      ctx.fill('evenodd');
    }
  }
  for (const [,kind,,widthRoad,,mode,points,,layer] of world.roads) {
    if ((scale<.105 && !(mode&1)) || layer<0 || !intersects(points)) continue;
    ctx.beginPath();
    trace(ctx,points,project);
    ctx.strokeStyle=mode&1 ? (widthRoad>=8?'#9b9f8c':'#727d70') : '#858b78';
    ctx.lineWidth=Math.max((mode&1)?.6:.29,widthRoad*scale*.57);
    ctx.stroke();
  }
  if (currentRoute.length>1) {
    ctx.beginPath(); trace(ctx,currentRoute,project);
    ctx.lineWidth=big?2.55:2.65; ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.strokeStyle='#f0c17a'; ctx.stroke();
  }
  ctx.restore();
  if (big) {
    ctx.beginPath(); trace(ctx,world.extent,project,true);
    ctx.strokeStyle='#bdb9a0'; ctx.lineWidth=1; ctx.setLineDash([5,5]); ctx.stroke(); ctx.setLineDash([]);
    ctx.textAlign='center'; ctx.font='12px "Microsoft YaHei UI", sans-serif';
    for (const [name,pos] of Object.entries(world.landmarks)) {
      const [x,z]=project(pos);
      if (x<0||x>width||z<0||z>height) continue;
      ctx.strokeStyle='#222621'; ctx.lineWidth=3;
      ctx.fillStyle='#fbefd8';
      ctx.strokeText(name,x,z-4); ctx.fillText(name,x,z-4);
    }
    storeHits=[];
    if(scale>=.55) {
      const placed=[];
      ctx.font='600 13px "Microsoft YaHei UI",sans-serif';
      for(const shop of stores) {
        const [x,z]=project([shop.x,shop.z]);
        if(x<6||x>width-6||z<6||z>height-6)continue;
        ctx.beginPath();ctx.arc(x,z,3.1,0,Math.PI*2);
        ctx.fillStyle='#a3d8cb';ctx.fill();
        ctx.lineWidth=1;ctx.strokeStyle='#142523';ctx.stroke();
        const hit={x,z,shop};
        storeHits.push(hit);
        const w=ctx.measureText(shop.name).width;
        if(w>width-22)continue;
        const cx=keep(x,w/2+8,width-w/2-8);
        const cy=z<33?z+15:z-16;
        if(placed.some(p=>Math.abs(p.cx-cx)<(p.w+w)/2+13&&Math.abs(p.cy-cy)<21))continue;
        placed.push({cx,cy,w});
        hit.label={cx,cy,w};
        ctx.fillStyle='#19342ef5';
        ctx.fillRect(cx-w/2-5,cy-11,w+10,19);
        ctx.fillStyle='#d9f1e7';ctx.fillText(shop.name,cx,cy+3);
      }
    }
  }
  const target=currentTarget();
  if (target) {
    const [x,z]=project(target.position);
    ctx.save(); ctx.translate(x,z); ctx.rotate(Math.PI/4);
    ctx.fillStyle='#f1c180'; ctx.fillRect(-4,-4,8,8); ctx.restore();
  }
  const [x,z]=project([state.x,state.z]);
  ctx.save(); ctx.translate(x,z); ctx.rotate(state.angle);
  ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(5,5); ctx.lineTo(0,3); ctx.lineTo(-5,5); ctx.closePath();
  ctx.fillStyle='#eff5e7'; ctx.fill(); ctx.strokeStyle='#222621'; ctx.lineWidth=1.2; ctx.stroke();
  ctx.restore();
  if (big) {
    const metres=scale>.7?50:scale>.25?100:scale>.1?250:500;
    const size=metres*scale, y=height-15, left=15;
    ctx.strokeStyle='#eee6cf'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(left,y-4); ctx.lineTo(left,y); ctx.lineTo(left+size,y); ctx.lineTo(left+size,y-4); ctx.stroke();
    ctx.fillStyle='#f4eedc'; ctx.textAlign='left'; ctx.font='11px sans-serif';
    ctx.fillText(metres+' m',left,y-7);
  }
}

function drawMap() {
  if (!mapView) return;
  paintGeo(map,mapView.center,mapView.scale,true);
}

function fitMap() {
  const rect=map.getBoundingClientRect();
  map.width=Math.max(1,Math.round(rect.width));
  map.height=Math.max(1,Math.round(rect.height));
  const fit=Math.min(map.width/(extentBounds[2]-extentBounds[0]+900),map.height/(extentBounds[3]-extentBounds[1]+900));
  mapView={ center:[...overviewCenter],scale:fit,fit };
  drawMap();
}

function zoom(factor,point) {
  const before=mapView.scale, after=keep(before*factor,mapView.fit*.82,5.5);
  const [x,z]=point || [map.width/2,map.height/2];
  mapView.center[0]+=(x-map.width/2)*(1/before-1/after);
  mapView.center[1]+=(z-map.height/2)*(1/before-1/after);
  mapView.scale=after;
  drawMap();
}

function openMap() {
  if (!active || !dialogue.hidden || !pause.hidden || !surveyPanel.hidden || !journal.hidden) return;
  if (!panel.hidden) {
    close(panel);
    return;
  }
  show(panel,el('close-map'));
  fitMap();
}

function showPause() {
  if (!active || !dialogue.hidden) return;
  updateRepair();
  if (!panel.hidden) close(panel);
  else if (pause.hidden) show(pause,el('resume'));
  else close(pause);
}

function updateRepair() {
  const damage=state.dents||{};
  const sections=Object.entries({front:'车头',rear:'车尾',left:'左侧',right:'右侧'})
    .filter(([k])=>damage[k]>0).map(([k,name])=>name+' '+Math.round(damage[k]*100)+'%');
  el('condition').textContent=sections.length?'车身受损　'+sections.join('　'):'车身完好';
  el('repair').disabled=!sections.length||state.mode===3;
  el('assist').textContent='跟车辅助制动　'+(state.brakeAssist?'开':'关');
}

function updateHud() {
  const act=scenes[state.step], target=currentTarget();
  el('hud').classList.toggle('in-cabin',state.mode===3&&eyeLevel);
  const road=nearestRoad(state.x,state.z,state.mode===3?1:state.mode,true);
  el('road').textContent=road?.edge.name || nearestRoad(state.x,state.z,1)?.edge.name || '北京老城';
  const drivingSample=activeStudy&&!activeStudy.passenger;
  const walkingSample=activeStudy?.walking&&state.mode===2;
  el('chapter').textContent=walkingSample?'磁器口 · 街头互动':drivingSample?(activeStudy.merge?'珠市口 · 自由试驾':'磁器口 · 自由试驾'):act.chapter;
  el('objective').textContent=walkingSample?'靠近路人，按 G 互动':drivingSample?(activeStudy.merge?'沿珠市口东大街向东行驶':'自由探索崇文门外大街'):act.title;
  const d=targetDistance();
  el('to-target').textContent=target ? (d<=24 ? act.place+(state.mode===1?' · 停车按 F 下车':canTalk()?' · 按 E 互动':' · 还有 '+Math.ceil(d)+' m') :
    act.place+' · '+(d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m')) :
    walkingSample?'R 抢包　H 动手　J 查看记录':activeStudy?'试驾中暂停主线，可随时返回剧情。':
    state.step==='call'?(canTalk()?'按 E 接听，或点击下方来电。':'请先按空格停车，再按 E 接听。'):
      saveFailed?'当前进度未能保存':'主线已完成 · 按 J 查看结局';
  if(activeStudy?.queue) {
    el('chapter').textContent='珠市口 · 车辆碰撞试驾';
    el('objective').textContent=state.dents?'车辆受损，按 Esc 查看车况':'前方车辆正在排队';
    el('to-target').textContent=state.dents?'按 J 查看记录 · 可在暂停菜单重试':'W 加速　空格刹车　A / D 转向';
  }
  if(act.travel) {
    const {fraction,metres}=tripProgress(state);
    const captions=typeof act.captions==='function'?act.captions(state):act.captions;
    el('passenger-line').textContent=captions[Math.min(captions.length-1,Math.floor(fraction*captions.length))];
    el('to-target').textContent=act.place+' · 还有 '+metres+' m';
  } else if(act.onboard||act.phone) {
    el('to-target').textContent=canTalk()?'按 E 继续':'按空格停车后继续';
  } else if(state.step==='board'&&state.mode===2&&d<=18) {
    el('to-target').textContent=canTalk()?'按 F 或 E 坐上副驾':'靠近路边的银色车';
  } else if(state.step==='inspect'&&state.mode===2&&d<26) {
    el('to-target').textContent=canTalk()?'车窗编号 '+nearestVan(state).code+' · 按 E 核对':'沿路找到 042 号车，靠近车窗';
  }
  el('passenger-line').hidden=!act.travel;

  updateSpeed();
  el('unit').textContent=state.mode===2?'':'km/h';
  el('controls').textContent=state.mode===3?'周野驾驶　右键环顾　C 切换视角　J 任务':state.mode===1?'WASD 驾驶　Space 刹车　F 下车　C 视角':'WASD 步行　Shift 跑步　G 路人互动　F 上车　C 视角';
  const who=scene.traffic.interaction.near(state);
  const meet=el('meet');
  meet.hidden=!who;
  if(who)meet.firstChild.textContent=owns(state,who)?'归还手包 ':'和路人互动 ';
  const button=el('act'), possible=canTalk();
  button.hidden=!possible;
  if (possible && button.dataset.step!==state.step) {
    button.dataset.step=state.step;
    const key=document.createElement('kbd');
    key.textContent='E';
    button.replaceChildren(document.createTextNode(act.action+' '),key);
  }
  if (performance.now()>statusUntil) el('feedback').textContent='';
  if (!radarPose || Math.hypot(state.x-radarPose.x,state.z-radarPose.z)>1.2 ||
      Math.abs(state.angle-radarPose.angle)>.075 || radarPose.step!==state.step || radarPose.mode!==state.mode) {
    radarPose={...state};
    paintGeo(radar,[state.x,state.z],.88,false);
  }
}

function updateSpeed() {
  const current=state.mode===2?'步行':String(Math.round(Math.abs(state.speed)*3.6));
  const speedLabel=el('speed');
  if(speedLabel.textContent!==current)speedLabel.textContent=current;
}

function begin() {
  message('',0);
  scene.traffic.reset();
  if(activeStudy?.walking)scene.traffic.startOnFoot(state);
  if(activeStudy?.queue)scene.traffic.startQueue(state);
  if(state.mode===3)eyeLevel=true;
  draft=null;
  creator.hidden=true;
  intro.hidden=true;
  el('hud').hidden=false;
  active=true;
  setRoute(true);
  updateHud();
  save();
  el('view').focus();
  if(!activeStudy&&(isCall(state.step)||scenes[state.step].onboard)&&canTalk())openDialogue();
}

function sampleStart() {
  if(activeStudy?.passenger) {
    const role=activeStudy.state.role||{model:'f1',name:'陈晨'};
    const sample={...initialState(),step:'ride',role,decision:'ride',branch:'truth'};
    startTrip(sample);
    return sample;
  }
  const [x,z]=activeStudy?.queue?[745,1849.05]:activeStudy?.merge?[800,1852.55]:streetStudy.start;
  const angle=activeStudy?.queue?Math.atan2(169.1,8.5):activeStudy?.merge?1.46:streetStudy.angle;
  return {...initialState(),x,z,angle,carX:x,carZ:z,carAngle:angle,step:'done',role:state.role};
}

function setStudyControls(enabled) {
  const passenger=Boolean(activeStudy?.passenger);
  el('change-look').hidden=enabled;
  el('street-exit').hidden=!enabled;
  el('street-exit').textContent=passenger?'退出预览':'退出试驾';
  if(activeStudy?.walking)el('street-exit').textContent='退出体验';
  el('street-walk').hidden=!enabled||passenger;
  if(activeStudy?.merge)el('street-walk').hidden=true;
  el('from-study').hidden=!enabled||passenger;
  el('from-study').textContent=state.role&&activeStudy?.state.step!=='done'?'继续主线':'开始主线';
  el('edition').textContent=passenger?'副驾预览 · 独立体验':'北京老城 · 街景估绘，人车模拟';
  el('recover').textContent=passenger?'从头体验副驾行程':enabled?'回到样段起点':'返回最近的任务检查点';
  el('pause-home').textContent=enabled?'回到首页':'存档并回首页';
}

function enterStudy(passenger=false,merge=false,walking=false,queue=false) {
  activeStudy={state,checkpoint,passenger,merge,walking,queue};
  state=sampleStart();
  eyeLevel=false;
  orbit=0;
  setStudyControls(true);
  begin();
}

function leaveStudy() {
  if (!activeStudy) return;
  scene.traffic.reset();
  ({state,checkpoint}=activeStudy);
  activeStudy=null;
  active=false;
  eyeLevel=false;
  orbit=0;
  keys.clear();
  setStudyControls(false);
  el('hud').hidden=true;
  intro.hidden=false;
  el('start').focus();
}

function refreshMenu() {
  el('start').textContent=hasProgress?
    (state.role?(state.step==='done'?'继续自由探索':'继续主线')+' · '+state.role.name:'补建角色，继续存档'):
    '创建角色，开始主线';
  el('restart').hidden=!hasProgress;
  el('load-status').textContent=scenes[state.step].chapter+'　　J 查看任务　·　M 打开地图';
}

function backHome() {
  if(activeStudy){close(pause);leaveStudy();return;}
  if(!save()) {
    el('pause-home').textContent='存档失败，点击重试';
    return;
  }
  close(pause);
  active=false;
  state.speed=0;
  keys.clear();
  orbit=0;eyeLevel=false;
  el('hud').hidden=true;
  refreshMenu();
  intro.hidden=false;
  el('start').focus();
}

function displayChoices() {
  for(const b of creator.querySelectorAll('[data-sex]'))b.setAttribute('aria-pressed',String(b.dataset.sex===draft.sex));
  for(const b of creator.querySelectorAll('[data-style]')) {
    b.setAttribute('aria-pressed',String(b.dataset.style===draft.style));
    b.textContent=choices[draft.sex+b.dataset.style];
  }
}

function editRole(existing=false,editing=false) {
  draft=actorDraft(editing?state.role:null,existing,editing);
  el('role-title').textContent=editing?'人物造型':existing?'补建角色':'创建角色';
  el('role-note').textContent=existing?'保留已有任务和线索，选择你的角色。':
    '你在北京做车辆交接。今晚，报废车又上路了。';
  if(editing)el('role-note').textContent='调整造型后回到当前任务。';
  el('role-name').value=editing?state.role.name:'陈默';
  el('role-accept').textContent=editing?'保存造型':existing?'继续原有进度':'进入第一章';
  el('role-error').hidden=true;
  displayChoices();
  editorTab(editing?'outfit':'identity');
  intro.hidden=true;
  if(editing) {
    pause.hidden=true;
    el('hud').hidden=true;
  }
  show(creator,el('role-name'));
  if(!editing)el('role-name').select();
  else el('role-accept').focus();
}

function cancelRole(){
  const editing=draft.editing;
  draft=null;
  close(creator);
  if(editing){
    el('hud').hidden=false;
    show(pause,el('resume'));
    return;
  }
  intro.hidden=false;
  el('start').focus();
}

function startStory() {
  if(activeStudy)leaveStudy();
  if(hasProgress&&validRole(state.role))begin();
  else editRole(hasProgress);
}

function confirmRole(event) {
  event.preventDefault();
  if(!draft)return;
  const name=el('role-name').value.trim();
  const role={name,...draftModel(draft)};
  if(!validRole(role)) {
    editorTab('identity');
    el('role-error').hidden=false;
    el('role-error').textContent='请输入 1 至 10 个字符的角色姓名。';
    el('role-name').focus();
    return;
  }
  if(draft.editing) {
    state.role=role;
    checkpoint.role=role;
    draft=null;
    creator.hidden=true;
    el('hud').hidden=false;
    lastMovement=performance.now();
    if(save())message('造型已保存');
    el('view').focus();
    return;
  }
  if(!draft.existing&&hasProgress&&!confirm('开始新故事会替换当前存档。确定使用新角色重新开始吗？'))return;
  state=draft.existing?{...state,role,speed:0}:{...initialState(),role};
  checkpoint=draft.existing?{...checkpoint,role,speed:0}:{...state};
  eyeLevel=false; orbit=0;
  begin();
}

function openJournal() {
  if(!active||!pause.hidden||!dialogue.hidden||!panel.hidden)return;
  if(!journal.hidden) { close(journal);return; }
  const story=activeStudy?activeStudy.state:state;
  const quest=scenes[story.step];
  const steps=chapterLog(story);
  const index=story.step==='done'?steps.length:steps.findIndex(s=>s[0]===story.step);
  el('quest-heading').textContent=activeStudy?'试驾期间 · 主线任务':quest.chapter;
  el('quest-info').textContent=[story.role?.name,quest.title].filter(Boolean).join('　·　');
  const list=el('quest-steps');
  list.replaceChildren();
  steps.slice(0,index+1).forEach(([step,name,clue],i)=>{
    const item=document.createElement('li');
    if(i<index)item.textContent='已完成　'+name+'。'+clue;
    else {
      item.className='current';
      item.textContent='进行中　'+name+'。'+taskInstruction(step,quest);
    }
    list.append(item);
  });
  if(story.completed) {
    for(const detail of endingLines(story).slice(1)) {
      const p=document.createElement('p');
      p.textContent=detail;list.append(p);
    }
  }
  if(state.street) {
    const {item,events,reports,hits,taken}=state.street;
    const row=document.createElement('li');
    row.className='street-record';
    row.textContent='街头记录　人车碰撞 '+(state.street.crashes||0)+' 次 · 抢包 '+(taken||0)+' 次 · 动手 '+(hits||0)+' 次 · 旁人呼救 '+reports+' 次';
    row.textContent+='。车辆碰撞 '+(state.street.collisions||0)+' 次，后续连撞 '+(state.street.secondary||0)+' 次';
    if(item) {
      const dx=item.x-state.x,dz=item.z-state.z;
      const bearing=['北','东北','东','东南','南','西南','西','西北'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8];
      row.textContent+='。携带手包，失主在'+bearing+'侧约 '+Math.ceil(Math.hypot(dx,dz))+' 米，靠近后按 G 归还。';
    }
    list.append(row);
    for(const entry of events.slice(-4)) {
      const li=document.createElement('li');li.textContent=entry;list.append(li);
    }
  }
  el('quest-go').textContent=activeStudy?(story.step==='done'?'返回原存档':hasProgress?'继续主线':'创建角色，开始主线'):
    story.step==='done'?'继续探索':quest.travel?'继续乘车':isCall(story.step)||canTalk()?quest.action:'在地图上查看目标';
  show(journal,el('quest-go'));
  list.scrollTop=list.scrollHeight;
}

function pursueQuest() {
  close(journal);
  if(activeStudy) { startStory();return; }
  if(state.step==='done'||scenes[state.step].travel)return;
  if(canTalk()){openDialogue();return;}
  if(isCall(state.step)){message('按空格停车，再按 E 处理。');return;}
  openMap();
  const p=currentTarget().position;
  mapView.center=[(state.x+p[0])/2,(state.z+p[1])/2];
  mapView.scale=keep(Math.min(map.width/(Math.abs(state.x-p[0])+160),
    map.height/(Math.abs(state.z-p[1])+160)),mapView.fit,3.5);
  el('inspect').textContent=scenes[state.step].title+' · '+scenes[state.step].place;
  drawMap();
}

function setEvents() {
  window.addEventListener('pointerdown',enableAudio,{once:true});
  window.addEventListener('keydown',enableAudio,{once:true});
  el('repair').onclick=()=>{
    if(!state.dents||state.mode===3)return;
    delete state.dents;
    if(!activeStudy){delete checkpoint.dents;save();}
    updateRepair();close(pause);message('车身已修复');
  };
  el('assist').onclick=()=>{
    state.brakeAssist=!state.brakeAssist;
    if(!activeStudy){checkpoint.brakeAssist=state.brakeAssist;save();}
    updateRepair();
  };
  editorTab=setupTailor(()=>draft);
  el('role-name').oninvalid=()=>editorTab('identity');
  el('change-look').onclick=()=>editRole(true,true);
  el('start').onclick=startStory;
  el('role-form').onsubmit=confirmRole;
  el('role-cancel').onclick=cancelRole;
  el('pause-home').onclick=backHome;
  el('open-quests').onclick=openJournal;
  el('quest-close').onclick=()=>close(journal);
  el('quest-go').onclick=pursueQuest;
  el('from-study').onclick=()=>{if(activeStudy?.state.step==='done'){leaveStudy();editRole(false);}else startStory();};
  for(const b of creator.querySelectorAll('[data-sex]'))b.onclick=()=>{
    draft.sex=b.dataset.sex;
    displayChoices();
  };
  for(const b of creator.querySelectorAll('[data-style]'))b.onclick=()=>{
    draft.style=b.dataset.style;
    if(draft.matched)draft.clothes=appearance({model:draft.sex+draft.style}).clothes;
    displayChoices();
  };
  const zone=el('turn-zone');
  let dragStart=null;
  el('turn').onclick=()=>{draft.yaw+=Math.PI/2;};
  zone.onpointerdown=e=>{
    if(e.target!==zone)return;
    dragStart=e.clientX;
    zone.setPointerCapture(e.pointerId);
  };
  zone.onpointermove=e=>{
    if(dragStart===null||!draft)return;
    draft.yaw+=(e.clientX-dragStart)*.012;
    dragStart=e.clientX;
  };
  zone.onpointercancel=zone.onpointerup=()=>{dragStart=null;};
  el('street-start').onclick=()=>enterStudy();
  el('crash-start').disabled=false;
  el('crash-start').onclick=()=>enterStudy(false,true,false,true);
  el('people-start').disabled=false;
  el('people-start').onclick=()=>enterStudy(false,false,true);
  if(el('merge-start')) {
    el('merge-start').disabled=false;
    el('merge-start').onclick=()=>enterStudy(false,true);
  }
  el('passenger-start').onclick=()=>enterStudy(true);
  el('street-exit').onclick=leaveStudy;
  el('street-walk').onclick=()=>{
    if (!activeStudy) return;
    if(scene.traffic.interaction.action)return;
    if (state.mode===1) {
      state.carX=state.x; state.carZ=state.z; state.carAngle=state.angle; state.carY=0;
    }
    Object.assign(state,{x:1382.4,z:1658,angle:Math.PI-.13,mode:2,speed:0});
    orbit=0;
    eyeLevel=true;
    keys.clear();
    updateHud();
    el('view').focus();
  };
  el('restart').onclick=()=>editRole(false);
  el('act').onclick=openDialogue;
  el('meet').onclick=()=>meetPerson();
  for (const id of ['open-map','mini-button','close-map']) el(id).onclick=openMap;
  el('open-menu').onclick=showPause;
  el('resume').onclick=()=>close(pause);
  el('open-survey').onclick=()=>show(surveyPanel,el('survey-model'));
  el('survey-close').onclick=()=>close(surveyPanel);
  el('survey-form').onsubmit=async event=>{
    event.preventDefault();
    const input=el('survey-import'), status=el('survey-status');
    const model=el('survey-model').files[0], spec=el('survey-json').files[0];
    if (!model||!spec) return;
    input.disabled=true;
    status.textContent='正在读取模型并检查定位点……';
    try {
      const asset=await readSurvey(spec,model);
      scene.useSurvey(asset);
      surveyAsset={source:asset.source,captured:asset.captured,offset:asset.offset,bounds:asset.bounds};
      const label='实景导入 · '+asset.source+' · '+asset.captured+' · 配准差 '+asset.offset.toFixed(2)+' m';
      status.textContent=label+'。关闭面板后回到街上查看。';
      el('edition').textContent=label;
    } catch (error) {
      status.textContent=(error instanceof SyntaxError?'定位文件无法解析。':error.message)||'模型读取失败。';
    } finally {
      input.disabled=false;
    }
  };
  el('recover').onclick=()=>{
    scene.traffic.reset();
    state=activeStudy?sampleStart():{...checkpoint,speed:0,street:state.street,dents:state.dents,parking:state.parking};
    if(activeStudy?.walking)scene.traffic.startOnFoot(state);
    if(activeStudy?.queue)scene.traffic.startQueue(state);
    message('',0);
    eyeLevel=state.mode===3;
    orbit=0;
    setRoute(true);
    save();
    close(pause);
    message(activeStudy?'已回到样段起点':'已回到最近的任务检查点');
    updateHud();
  };
  el('view').tabIndex=-1;
  el('zoom-in').onclick=()=>zoom(1.45);
  el('zoom-out').onclick=()=>zoom(1/1.45);
  el('map-reset').onclick=fitMap;
  el('shops-near-me').onclick=()=>{
    mapView.center=[state.x,state.z];
    mapView.scale=Math.min(4,Math.max(1.45,map.height/215));
    el('inspect').textContent='点店名或绿色圆点，查看地图记录及日期。';
    drawMap();
  };
  map.addEventListener('wheel',event=>{
    event.preventDefault();
    zoom(event.deltaY<0?1.23:1/1.23,[event.offsetX,event.offsetY]);
  },{passive:false});
  map.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    drag={ x:event.offsetX,z:event.offsetY,center:[...mapView.center], moved:false };
    map.setPointerCapture(event.pointerId);
  });
  map.addEventListener('pointermove',event=>{
    if (!drag) return;
    const dx=event.offsetX-drag.x,dz=event.offsetY-drag.z;
    if (Math.hypot(dx,dz)>3) drag.moved=true;
    if (!drag.moved) return;
    mapView.center=[drag.center[0]-dx/mapView.scale,drag.center[1]-dz/mapView.scale]; drawMap();
  });
  map.addEventListener('pointerup',event=>{
    if (!drag) return;
    if (!drag.moved) {
      const shopHit=storeHits.find(({x,z})=>Math.hypot(event.offsetX-x,event.offsetY-z)<6) ||
        storeHits.find(({label})=>label&&Math.abs(event.offsetX-label.cx)<label.w/2+5&&Math.abs(event.offsetY-label.cy)<11);
      if(shopHit) {
        const s=shopHit.shop;
        const date=s.checked?'核对日期 '+s.checked:'地图记录编辑于 '+s.edited;
        const where=[s.street,s.number,s.level!=null?'楼层标记 '+s.level:null].filter(Boolean).join(' ');
        el('inspect').textContent=[s.name,where,'OSM 节点 '+s.id,date,'营业状态待核'].filter(Boolean).join(' · ');
        drag=null;
        return;
      }
      const p=[mapView.center[0]+(event.offsetX-map.width/2)/mapView.scale,
        mapView.center[1]+(event.offsetY-map.height/2)/mapView.scale];
      const b=buildingAt(...p);
      if (b) {
        const source={ tag:'OSM 高度标签',levels:'按 OSM 层数换算',survey:'补充测绘高度',
          external:'补充数据高度','external-levels':'按补充层数换算',photo:'街景估高 · 现状高度待核',
          study:'建模估高 · 现状高度待核' }[b[4]];
        const height=streetProfile(b[0])?.height??visualHeight(b);
        el('inspect').textContent=(b[1]||'建筑 '+b[0])+' · '+(source?b[3].toFixed(1)+' m · '+source:
          height?'场景估高约 '+height.toFixed(1)+' m · 未实测':'高度待核');
      } else el('inspect').textContent='此处没有可查询的建筑轮廓。';
    }
    drag=null;
  });
  map.addEventListener('pointercancel',()=>{drag=null;});
  const view=el('view');
  view.addEventListener('contextmenu',event=>event.preventDefault());
  view.addEventListener('pointerdown',event=>{
    if (event.button!==2) return;
    orbitDrag=event.clientX;
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener('pointermove',event=>{
    if (orbitDrag===null) return;
    orbit+=.007*(event.clientX-orbitDrag);
    orbitDrag=event.clientX;
  });
  const stopOrbit=()=>{orbitDrag=null;};
  view.addEventListener('pointerup',stopOrbit);
  view.addEventListener('pointercancel',stopOrbit);
  window.addEventListener('resize',()=>{if (!panel.hidden) fitMap();});
  window.addEventListener('keydown',event=>{
    if(draft) {
      if(event.code==='Escape'&&!event.isComposing)cancelRole();
      return;
    }
    if (!active || !controlKeys.has(event.code)) return;
    advanceControls(performance.now());
    if(!journal.hidden) {
      if(['KeyJ','Escape'].includes(event.code)&&!event.repeat)close(journal);
      return;
    }
    if(event.code==='KeyJ'&&!event.repeat) {openJournal();return;}
    if (!surveyPanel.hidden && event.code!=='Escape') return;
    if (event.code==='Space' && event.target instanceof HTMLButtonElement &&
      (!dialogue.hidden || !pause.hidden || !panel.hidden)) return;
    event.preventDefault();
    if (event.code==='Escape' && !event.repeat) {
      if (!surveyPanel.hidden) close(surveyPanel);
      else if (!dialogue.hidden) close(dialogue);
      else showPause();
      return;
    }
    if (event.code==='KeyM' && !event.repeat) {openMap(); return;}
    if (!pause.hidden || !panel.hidden || !dialogue.hidden) return;
    if (event.code==='KeyC' && !event.repeat) {
      eyeLevel=!eyeLevel;
      orbit=0;
      updateHud();
      return;
    }
    if(scene.traffic.interaction.action)return;
    if (event.code==='KeyE' && !event.repeat) {
      if(canTalk())openDialogue();
      else if(state.mode===2)meetPerson();
    }
    if(['KeyG','KeyH','KeyR'].includes(event.code)&&!event.repeat&&state.mode===2) {
      meetPerson(({KeyH:'hit',KeyR:'take'})[event.code]);
      return;
    }
    if (event.code==='KeyF' && !event.repeat) changeMode();
    keys.add(event.code);
  });
  window.addEventListener('keyup',event=>{
    if(!keys.has(event.code))return;
    advanceControls(performance.now());
    keys.delete(event.code);
  });
  window.addEventListener('blur',()=>{
    keys.clear();
    state.speed=0;
    lastMovement=performance.now();
  });
  window.addEventListener('pagehide',()=>{if (active) save();});
}

// Integrate until the actual input transition. A slow frame can otherwise lose
// most of a press or apply the next key retroactively to the previous frame.
let lastMovement=performance.now();
function advanceControls(now) {
  let remaining=keep((now-lastMovement)/1000,0,1.5);
  lastMovement=now;
  if(!active||draft||!panel.hidden||!pause.hidden||!dialogue.hidden||!journal.hidden||document.hidden)return;
  while(remaining>.000001) {
    const step=Math.min(remaining,state.mode===1?1/75:.035);
    move(step);
    const incident=scene.traffic.collision.step(state,step);
    if(incident) {
      thud(scene.traffic.collision.burst.power);
      message(incident+'　Esc 查看车况',2450);
      if(!activeStudy){checkpoint.street=state.street;save();}
    }
    remaining-=step;
  }
}

function tick() {
  const now=performance.now();
  const dt=keep((now-time)/1000,0,.3);
  time=now;
  advanceControls(now);
  if(draft) {
    scene.preview(draftModel(draft),draft.yaw,dt,draft.tab==='face');
    requestAnimationFrame(tick);
    return;
  }
  const ready=active&&panel.hidden&&pause.hidden&&dialogue.hidden&&journal.hidden;
  if (ready) {
    if (orbitDrag===null) orbit*=Math.exp(-dt*.7);
    if (now-lastCalcul>1100) {setRoute();lastCalcul=now;}
    if (now-lastSave>3500) {save();lastSave=now;}
  }
  if (active && now-lastHud>180) {
    updateHud();
    lastHud=now;
  }
  if(active)updateSpeed();
  if(active&&scenes[state.step].travel) {
    const text=scenes[state.step].place+' · 还有 '+tripProgress(state).metres+' m';
    if(el('to-target').textContent!==text)el('to-target').textContent=text;
  }
  if (panel.hidden) scene.frame(state,currentTarget(),dt,orbit,eyeLevel,{
    steer:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),
    braking:keys.has('Space')||((keys.has('KeyS')||keys.has('ArrowDown'))&&state.speed>0),
  });
  requestAnimationFrame(tick);
}

async function boot() {
  await loadStreetArt();
  prepareWorld();
  prepareStory();
  const previous=savedState();
  hasProgress=Boolean(previous);
  state=previous?.state || initialState();
  if(!validRole(state.role))delete state.role;
  checkpoint=previous?.checkpoint || {...state};
  checkpoint.role=state.role;
  scene=await buildScene(el('view'));
  scene.frame(state,currentTarget(),0,0);
  setEvents();
  el('start').disabled=false;
  el('street-start').disabled=false;
  el('passenger-start').disabled=false;
  refreshMenu();
  el('data-note').textContent='© OpenStreetMap contributors · Overture Maps · '+stores.length.toLocaleString('zh-CN')+' 个门店与服务点';
  if (world.observations) {
    const refs=world.observations;
    el('reference-label').textContent=refs.label+' · '+refs.road;
    el('reference-tilt').href=refs.references.tilt;
    el('reference-photo').href=refs.references.photo;
    el('street-references').hidden=false;
  }
  // Read-only diagnostics for offline acceptance checks.
  if (new URLSearchParams(location.search).has('diagnostics')) {
    window.inspectGame=()=>({
      state:{...state}, target:scenes[state.step].target, currentRoute:currentRoute.map(p=>[...p]), study:Boolean(activeStudy), eyeLevel,
      landmarks:{...world.landmarks}, heightCounts:{...world.heightCounts}, surveyAsset,
      neighbourhood:scene.stats(),stores:stores.length,traffic:scene.traffic.stats(state),
      visibleStores:storeHits.map(({x,z,shop})=>[x,z,shop.name]),
      checkpoints:Object.fromEntries(Object.entries(scenes).map(([key,s])=>[key,s.target?.position])),
    });
  }
  time=performance.now();
  lastMovement=time;
  requestAnimationFrame(tick);
}

setTimeout(async ()=>{
  try { await boot(); }
  catch (error) {
    console.error(error);
    el('load-status').textContent='三维场景启动失败。请用 Chrome 或 Edge 打开，并开启硬件加速。';
  }
},30);
