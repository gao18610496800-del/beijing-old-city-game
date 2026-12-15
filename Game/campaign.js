import { distance, getRoute, nearestRoad } from './map.js';

const third='第三章　你坐副驾';
const fourth='第四章　别让下一辆车出门';
const fifth='第五章　交车之前';
export const vans=[
  {position:[1375.5,1234],code:'024',colour:0x426c93},
  {position:[1376,1246],code:'042',colour:0xd9dfda},
  {position:[1376.5,1258],code:'204',colour:0x68716d},
];
export const departure=[1870,975];
const stop=[1500,937];
const arrival=[1389,1150];
const person=(x,z,actor)=>({position:[x,z],person:true,actor});
const prop=(x,z,type)=>({position:[x,z],prop:true,type});
const intro=(state)=>state.decision==='tell'?'林冉已经知道昨晚是谁开的车。她发来一张缴费凭条，时间是 00:46。':
  '你答应先听周野说完。今早，他借了一辆车，停在昨天约好的路边。';
const trips=new Map();
function trip(start,end) {
  const points=getRoute(start,end,1);
  if(points.length<2)throw Error('找不到剧情行车路线');
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+distance(points[i-1],points[i]));
  return {points,lengths,total:lengths.at(-1)};
}

export function prepareCampaign() {
  trips.set('ride',trip(departure,stop));
  trips.set('detour',trip(stop,arrival));
  return {
    phoneLin:{
      chapter:third,title:'先把周野的答复告诉林冉',place:'电话 · 林冉',phone:true,action:'拨给林冉',speaker:'林冉',
      lines:['“我知道了。你先别替他解释。”','她把急诊凭条发了过来。时间是 00:46，比最初接到通知的时间早了十几分钟。'],
      choices:[{text:'带着凭条去见周野',next:'board',set:{shared:true}}],
    },
    board:{
      chapter:third,title:'找到周野的车，坐上副驾',place:'崇文门东大街 · 路边',action:'坐上副驾',speaker:'周野',
      target:{position:departure,vehicle:true},
      lines:s=>[intro(s),'“昨晚我从这里开出去。你坐右边，我带你看看我怎么走的。”','车队同事会把你的车送到急诊接送点。沿路可按住右键环顾，按 C 切换视角。'],
      choices:[{text:'上车，重走昨晚的路线',next:'ride'}],
    },
    ride:{
      chapter:third,title:'坐在副驾，和周野重走事故路段',place:'崇文门东大街',travel:true,
      target:{position:stop},next:'crossing',
      captions:['周野　昨晚出发前，我拿到了一把贴着黄签的钥匙。','周野　老板说，先把车挪出去，再把手里的单子补齐。','周野　过了前面那个路口，我听到了一声响。'],
    },
    crossing:{
      chapter:third,title:'核对事故发生后的时间',place:'周野的车里 · 路口',onboard:true,action:'追问周野',speaker:'周野',
      lines:s=>['“00:31，我撞到了人。救护车还在路上，他一直在流血。我拦了辆车，跟司机一块儿把他送去了急诊。”',
        s.shared?'你打开林冉的缴费凭条。十五分钟，刚好够赶到医院。':'周野递过手机。未接通的那一通电话保留着当晚的时间，00:34。'],
      choices:[
        {text:'问他怎么知道急诊入口',next:'detour',set:{question:'time'}},
        {text:'追问那把带黄签的钥匙',next:'detour',set:{question:'key'}},
      ],
    },
    detour:{
      chapter:third,title:'跟随周野抵达急诊接送点',place:'送医路线',travel:true,
      target:{position:arrival},next:'arrival',
      captions:s=>[s.question==='time'?'周野　我跑过这附近的夜班。那天主路不好拐，得从前面绕回来。':'周野　车队把报废车也编进了临时车表，每把钥匙都绑黄签。',
        '周野　我在车上给你打了电话。你没接，我就借了店员的手机。','周野　那晚我在走廊等到他姐姐过来，才走。','周野　我还瞒了你一件事。还有一辆车今天要去接人。'],
    },
    arrival:{
      chapter:third,title:'让周野交出出车记录',place:'急诊接送点 · 车内',onboard:true,action:'核对行程',speaker:'周野',
      lines:s=>['“那辆银车我后来交回去了。是谁又开走的，我得查交班记录。”',
        s.question==='key'?'周野翻出一张钥匙柜照片，编号 042 的钩子上也挂着黄签。':'周野给你看了候诊记录。他在 00:46 办好手续，一直等到 01:18 才走。',
        '“还有一张派车单在值班台。那辆车跟银车是同一批。”'],
      choices:[{text:'下车，去值班台查派车单',next:'slip',set:{hospital:true}}],
    },
    slip:{
      chapter:third,title:'翻查急诊接送点的值班记录',place:'崇文门外大街 · 临时值班台',
      action:'查找同批派车单',target:prop(1381,1160,'file'),speaker:'当晚交班记录',
      lines:['00:46　周野为伤者办理急诊手续。01:18　家属到场。','银车交接批次为 7B。下面两张派车单里，哪张的批次与它一致？'],
      choices:[
        {text:'024 号 · 批次 7D · 送货',retry:'单号相似，但批次对不上。再看一遍交接批次。'},
        {text:'042 号 · 批次 7B · 青少年球队接送',next:'warn',set:{batch:'042'}},
      ],
    },
    warn:{
      chapter:fourth,title:'马上联系领队，暂停发车',place:'来电 · 接送车队',phone:true,
      action:'通知球队领队',speaker:'球队领队 · 方教练',
      lines:s=>['“队员还在集合，三辆车都停在外面。哪一辆不能开？”',
        s.branch==='truth'?'林冉把你发给她的底单转给了领队。对方答应先让队员留在集合点。':'许成刚好在附近接单。他让你把编号发来，愿意在车场帮忙认车。'],
      choices:[{text:'发去 7B 底单，请三辆车先停发',next:'inspect',set:{held:true}}],
    },
    inspect:{
      chapter:fourth,title:'在三辆接送车中找到 042 号',place:'球队集合点 · 车窗有编号',
      target:{position:vans[1].position,lot:true},action:'核对车窗编号',speaker:'接送车核验',
      lines:s=>['你在车窗里看见了编号 '+nearestVan(s).code+'。','值班台派车单写着：批次 7B，车辆 042。'],
      choices:s=>nearestVan(s).code==='042'?
        [{text:'核对一致，通知司机交回钥匙',next:'coach',set:{stopped:true}}]:
        [{text:'继续找 042 号车',retry:'编号不符。靠近另一辆接送车，再按 E 核对。',dismiss:true}],
    },
    coach:{
      chapter:fourth,title:'向方教练确认替换车辆',place:'球队集合点 · 领队',
      target:person(1383,1269,'m3'),action:'协调接送',speaker:'方教练',
      lines:s=>['“钥匙交了，孩子们都在这儿。现在还有十个人没车坐。”',
        s.branch==='guarded'?'许成联系上了另一位司机，可以从附近调一辆 12 座客车过来。':
        '林冉愿意帮忙联系一辆 12 座客车。队里的调度员也有两辆 6 座备用车。'],
      choices:s=>[
        {text:s.branch==='guarded'?'请许成调来 12 座客车':'请林冉联系 12 座客车',next:'handoff',set:{rescue:'contact'}},
        {text:'亲自去调度台签领两辆备用车',next:'dispatch',set:{rescue:'dispatch'}},
      ],
    },
    dispatch:{
      chapter:fourth,title:'去调度台安排十名队员的座位',place:'崇文门外大街 · 调度台',target:prop(1383,1328,'dispatch'),
      action:'调配备用车辆',speaker:'调度员 · 配车确认',
      lines:['甲、乙两辆备用车各有六个乘客座位。十位队员和两位教练一起走，每辆车必须有一位教练。'],
      choices:[
        {text:'甲车六名队员，乙车四名队员和两位教练',retry:'甲车缺少随车教练，请重新分配。'},
        {text:'每车五名队员和一位教练',next:'handoff',set:{seats:true}},
      ],
    },
    handoff:{
      chapter:fourth,title:'回到集合点核对替换车和人数',place:'球队集合点 · 方教练',target:person(1383,1269,'m3'),
      action:'核对乘车名单',speaker:'方教练',
      lines:s=>[s.rescue==='contact'?'一辆 12 座客车按约到场。两位教练和十名队员已清点完毕。':'两辆备用车已到场。每辆车有五名队员和一名教练。',
        '“042 的调车人签的是周野。上面那张空单还有你的章。”方教练把派车回执递给你。'],
      choices:[{text:'让替换车出发，带上回执',next:'archive',set:{teamSafe:true}}],
    },
    archive:{
      chapter:fifth,title:'找出周野留下的签收联',place:'崇文门外大街 · 车队档案柜',
      target:prop(1383,1450,'archive'),action:'打开档案柜',speaker:'原件与复写联',
      lines:s=>['复写联上清楚地印着你的名字：'+s.role.name+'。你想起来了。为了赶下一单，你把几张空白交接单盖好章留在了厂里。',
        '周野承认他收钱签过交接单，还把银车交给了另一个夜班司机。你清晨看见的那道凹痕，和原件上的描述一致。',
        '归档前，你决定先向谁讲清楚？'],
      choices:[
        {text:'先去见林冉，把两张单都给她看',next:'family',set:{confidant:'family'}},
        {text:'先找周野，要求他一起说明经过',next:'partner',set:{confidant:'partner'}},
        {text:'先给工友看派车单，追查剩余车辆',next:'workers',set:{confidant:'workers'}},
      ],
    },
    family:{
      chapter:fifth,title:'和林冉当面核对材料',place:'临时接待处 · 林冉',target:person(1380,1495,'f2'),
      action:'交给林冉复印件',speaker:'林冉',
      lines:s=>[s.shared?'“你说过有消息就告诉我。这回，你说到做到了。”':'“直到现在我才明白，你们两个都在那张单子上。”',
        '她把钥匙照片和医院凭条放在一起。“我弟弟想知道，明天还有没有别的车会出事。”'],
      choices:[{text:'带齐材料去登记',next:'statement'}],
    },
    partner:{
      chapter:fifth,title:'在路边找到周野',place:'车队等候区 · 周野',target:person(1382,1542,'m1'),
      action:'和周野谈一谈',speaker:'周野',
      lines:s=>['“我知道自己该签什么。你也得把留空单那天的事讲清楚。”',
        s.question==='key'?'周野交出钥匙柜照片的原件，答应陪你在笔录上逐项核对。':'他把那笔收款记录翻出来，告诉你他会自己去解释。'],
      choices:[{text:'约好一起去登记',next:'statement'}],
    },
    workers:{
      chapter:fifth,title:'把同批车的情况告诉工友',place:'车队等候区 · 调度员',target:person(1382,1580,'m4'),
      action:'核查剩余派车单',speaker:'调度员',
      lines:['工友把车表从墙上摘下来。那一栏里还有两辆车，下一趟是明早。','“这两辆也先停掉。你把复写联带走，我把原始排班表封存。”'],
      choices:[{text:'带上排班表复印件',next:'statement'}],
    },
    statement:{
      chapter:fifth,title:'交回原件，写下最后一份说明',place:'接待点 · 材料登记台',target:prop(1382,1610,'record'),
      action:'登记原件和证词',speaker:'情况说明 · 最后一次选择',
      lines:s=>['桌上放着银车交接存根、急诊时间记录和 042 的停发回执。'+
        (s.confidant==='partner'?'周野在门口等你。':s.confidant==='workers'?'工友的排班表也附在了后面。':'林冉已经签收了复印件。'),
        '经手人　'+s.role.name+'。你要怎么填写关于自己的那一栏？'],
      choices:[
        {text:'写明我留过盖章空单，连同原件一起交回',next:'outcome',set:{responsibility:'full'}},
        {text:'先交车辆记录，个人说明申请补交',next:'outcome',set:{responsibility:'pending'}},
      ],
    },
    outcome:{
      chapter:fifth,title:'查看结局',phone:true,place:'三天后',action:'查看回音',speaker:'交车之后',
      lines:endingLines,
      choices:[{text:'结束主线，继续自由探索',next:'done',set:{completed:true}}],
    },
    done:{chapter:'五章已完成',title:'自由探索北京老城',place:'自由探索',target:null,action:''},
  };
}

export function nearestVan(s) {
  return vans.reduce((best,v)=>distance([s.x,s.z],v.position)<distance([s.x,s.z],best.position)?v:best,vans[0]);
}

export function endingLines(s) {
  const frank=s.responsibility==='full';
  const title=!frank?'未写完的那一页':({family:'那通回电',partner:'两个人的签名',workers:'最后一趟车'})[s.confidant];
  const recipient={
    family:'林冉发来一条消息。弟弟能下地走路了，她把两份单据都收进了病历袋。',
    partner:'周野把收款记录和钥匙柜照片一并交了上去，你们在登记处各签了一次名。',
    workers:'工友按排班表找齐了剩余车辆。两台车都在发车前停了下来。',
  }[s.confidant];
  return ['结局 · '+title,recipient,
    s.rescue==='contact'?(s.branch==='guarded'?'许成':'林冉')+'帮忙调来的客车把全队准时送到赛场。':
      '两辆备用车顺利到达。方教练发来一张全队的赛后合影。',
    frank?'你交出了空单的经手记录，暂时停下了手里的运输工作，配合复核。那本空单终于清点完了。':
      '车队暂停了同批车辆的派遣。你的个人说明仍待补交，第二次问询通知已经送到。'];
}

export function tripRoute(state) {
  if(!trips.has(state.step))return [];
  const path=trips.get(state.step);
  return [[state.x,state.z],...path.points.slice((state.segment||0)+1)];
}
export function startTrip(s) {
  const path=trips.get(s.step);
  s.mode=3;
  s.speed=0;s.tripDistance=0;s.segment=0;
  [s.x,s.z]=path.points[0];
  const end=path.points.find(p=>distance(p,path.points[0])>.5);
  s.angle=Math.atan2(end[0]-s.x,s.z-end[1]);
}
export function travel(s,dt) {
  const path=trips.get(s.step);
  const remaining=path.total-s.tripDistance;
  s.speed=Math.min(14.5,s.speed+dt*5,Math.sqrt(Math.max(0,remaining*9)));
  s.tripDistance=Math.min(path.total,s.tripDistance+Math.max(.28,s.speed)*dt);
  let k=s.segment;
  while(k+2<path.points.length&&path.lengths[k+1]<=s.tripDistance)k++;
  s.segment=k;
  const a=path.points[k],b=path.points[k+1];
  const amount=(s.tripDistance-path.lengths[k])/Math.max(.001,path.lengths[k+1]-path.lengths[k]);
  s.x=a[0]+(b[0]-a[0])*amount;
  s.z=a[1]+(b[1]-a[1])*amount;
  const heading=Math.atan2(b[0]-a[0],a[1]-b[1]);
  const difference=Math.atan2(Math.sin(heading-s.angle),Math.cos(heading-s.angle));
  s.angle+=difference*(1-Math.exp(-dt*14));
  return s.tripDistance>=path.total-.01;
}
export function tripProgress(state) {
  const total=trips.get(state.step).total;
  return {fraction:state.tripDistance/total,metres:Math.ceil(total-state.tripDistance)};
}
export function disembark(s) {
  s.x=1385.2;s.z=1151;s.angle=-2.6;s.mode=2;s.speed=0;
  const road=nearestRoad(1389,1140,1);
  [s.carX,s.carZ]=road.point;
  s.carY=0;s.carAngle=Math.PI-.04;
  delete s.segment;delete s.tripDistance;
}
