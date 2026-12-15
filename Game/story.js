import { geo, nearestRoad, passable } from './map.js';
import { prepareCampaign } from './campaign.js';

export const scenes = {};

function marker(lon, lat, person = false) {
  const position = geo(lon, lat);
  const road = nearestRoad(...position, 1);
  if (!road || road.d > 75) return { position, person };
  if (!person) return { position: road.point, person };
  const { a, b, length, width } = road.edge;
  const n = [(b[1]-a[1])/length, (a[0]-b[0])/length];
  for (const side of [1, -1]) {
    const offset = width/2 + 1.25;
    const p = [road.point[0]+n[0]*offset*side, road.point[1]+n[1]*offset*side];
    if (passable(...p, 2)) return { position:p, person };
  }
  return { position: road.point, person };
}

export function prepareStory() {
  const points = {
    start: marker(116.4051,39.8912),
    receipt: {position:[1376.6,1858.8],prop:true},
    yard: {position:[1382.4,1862.2],person:true},
    witness: marker(116.4147,39.8963,true),
    shop: {position:[1572,1165],person:true},
    friend: {position:[1870,967],person:true},
  };
  return Object.assign(scenes, {
    call: {
      chapter:'第一章　我签的字', title:'接听值班民警的电话', place:'手机来电',
      target:points.start, speaker:'来电 · 值班民警', action:'接听电话',
      lines:[
        '“一辆银色轿车昨晚在崇文门附近撞了人。查到的报废交接单是你签的。你今天带原件来一趟。”',
        '你盯着后视镜。几分钟前，一辆车从这里开过。它右后门那个坑，和三天前你拖走的银色轿车一模一样。'
      ],
      choices:[{ text:'去交接点找原件', next:'receipt' }]
    },
    receipt: {
      chapter:'第一章　我签的字', title:'在交接点的桌上找到报废单', place:'珠市口东大街 · 交接点',
      target:points.receipt, speaker:'车辆报废交接单', action:'翻看交接单',
      lines:[
        '车辆特征　银色轿车，右后门凹陷。',
        '你翻开文件夹，交接单的存根还在。接收人一栏是空的，签名栏上方却多了一行小字。',
        '“钥匙暂由周野保管。”'
      ],
      choices:[{ text:'收好原件，去找林冉', next:'yard', evidence:'receipt' }]
    },
    yard: {
      chapter:'第一章　我签的字', title:'和交接点旁的林冉交谈', place:'珠市口东大街 · 交接点',
      target:points.yard, speaker:'伤者家属 · 林冉', action:'和林冉交谈',
      lines:[
        '值班室没锁，发小周野的杯子还在桌上。门口等着一个女人，手里攥着弟弟的急诊缴费单。',
        '“签交接单的是你？医院说有人把我弟弟背进来。那个人落了一把车钥匙，跟事故录像里那辆车是同一个牌子。”'
      ],
      choices:[
        { text:'如实说我见过那辆车，问她要钥匙照片', next:'shop', choice:'truth' },
        { text:'先去问目击者，等查清再告诉她', next:'witness', choice:'guarded' }
      ]
    },
    witness: {
      chapter:'第二章　找一个夜班的人', title:'找刚下夜班的代驾', place:'国瑞西路 · 路边等候区',
      target:points.witness, speaker:'代驾 · 许成', action:'向许成打听司机',
      lines:[
        '“我看见他从驾驶座出来。他去敲对面便利店的门，借了手机。你去看看，那边的值班小哥还在。”',
        '许成手机响了。他先接了那单生意，转身时又补了一句：“那人手上沾了血，一直在说对不起。”'
      ],
      choices:[{ text:'去便利店找借手机的人', next:'shop' }]
    },
    shop: {
      chapter:'第二章　找一个夜班的人', title:'查便利店那晚的借机记录', place:'国瑞西路 · 便利店外',
      target:points.shop, speaker:'便利店夜班店员', action:'和店员核对时间',
      lines: branch => branch==='truth' ? [
        '你把林冉发来的钥匙照片给店员看。黄色扎带是这家店的，他记得司机把借来的手机和钥匙一起还了回来。',
        '店员让你看了那时打出去的唯一一通电话。屏幕上是你的号码。那天夜里，你把这通电话当成推销挂掉了。'
      ] : [
        '你报出许成看到的时间，店员翻出当班交接记录，记着有人借手机叫过救护车。',
        '上下还有一通未接的拨号。你认出来，那是你用了十年的号码。'
      ],
      choices:[{ text:'打给周野，约他见面', next:'friend' }]
    },
    friend: {
      chapter:'第二章　找一个夜班的人', title:'到约定地点见周野', place:'崇文门东大街 · 约见点',
      target:points.friend, speaker:'发小 · 周野', action:'当面问周野',
      lines:[
        '周野隔着副驾驶的玻璃站了一会。“昨晚车是我开的。我借店里的手机给你打过电话。”',
        '“你要知道我为什么把车开出来，明早坐我车。我带你走一遍昨晚走过的地方。”'
      ],
      choices:[
        { text:'答应坐他的车，先听完整经过', next:'board', decision:'ride' },
        { text:'告诉他我会先把实情转告林冉', next:'phoneLin', decision:'tell' }
      ]
    },
    ...prepareCampaign(),
  });
}
