import { endingLines } from './campaign.js';

export function chapterLog(s) {
  const steps=[
    ['call','接听值班民警的来电','交接单上有你的签名，车却再次上路。'],
  ];
  if(s.step==='receipt'||s.evidence==='receipt')steps.push(['receipt','取回交接单原件','原件在手，钥匙暂由周野保管。']);
  steps.push(['yard','在交接点找到林冉',s.branch==='truth'?'已取得林冉的钥匙照片。':'找代驾许成核对当晚的情况。']);
  if(s.branch==='guarded')steps.push(['witness','向夜班代驾许成打听司机','许成记得司机曾向店员借过手机。']);
  steps.push(['shop','问便利店店员借机记录','司机当晚拨打了你的号码。'],
    ['friend','见周野，问清事发经过',s.decision==='tell'?'你决定先告诉林冉实情。':'你答应坐上周野的车。']);
  if(s.decision==='tell')steps.push(['phoneLin','联系林冉','收到 00:46 的急诊缴费凭条。']);
  steps.push(
    ['board','坐上周野的副驾','两人从崇文门东大街出发。'],
    ['ride','重走事故路段','抵达周野记忆中的路口。'],
    ['crossing','追问事故经过',s.question==='key'?'你决定追查黄签钥匙。':'已核对 00:31 的事故时间。'],
    ['detour','重走送医路线','抵达急诊接送点。'],
    ['arrival','核对送医时间','周野等到家属抵达才走。'],
    ['slip','查看派车单','与银车同批的 7B 车辆是 042 号。'],
    ['warn','请领队先暂停发车','全队在集合点等待。'],
    ['inspect','找到 042 号车','已核对车窗编号，司机交回钥匙。'],
    ['coach','安排替换车辆',s.rescue==='dispatch'?'领用两辆备用车。':'联系熟人借调客车。']
  );
  if(s.rescue==='dispatch')steps.push(['dispatch','分配乘客座位','每车五名队员和一位教练。']);
  steps.push(['handoff','核对名单，让团队出发','收到 042 的停发回执。'],
    ['archive','找出原始签收联','复写联写着你的名字。']);
  const visits={
    family:['family','向林冉说明情况','她已经收到复印件。'],
    partner:['partner','请周野一同作证','周野答应一同登记。'],
    workers:['workers','联系车队工友','另外两辆同批车也已停发。'],
  };
  if(s.confidant)steps.push(visits[s.confidant]);
  steps.push(['statement','提交交接记录',s.responsibility==='full'?'如实写明了空单情况。':'个人说明等待补交。'],
    ['outcome','查看三天后的回音',s.completed?endingLines(s)[0]:'']);
  return steps;
}

export function taskInstruction(step,scene) {
  if(scene.travel)return '周野驾驶中。右键拖动观察沿路，按 C 切换视角。';
  if(scene.onboard)return '按 E 和周野交谈。';
  if(step==='call'||scene.phone)return '停车后按 E 处理。';
  if(step==='board')return '走到周野车旁，按 F 或 E 坐上副驾。';
  if(step==='inspect')return '下车后沿路查看三辆车，走近车窗按 E 核对 042 号。';
  if(scene.target?.prop)return '停车按 F 下车，靠近后按 E 调查。';
  return '沿金色路线前往，停车按 F 下车，靠近后按 E 交谈。';
}
