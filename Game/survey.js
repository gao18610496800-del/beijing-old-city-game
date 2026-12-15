import { Box3, Group, LoadingManager, Plane, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { distance, geo, inside, world } from './map.js';

function validPoint(p,size) {
  return Array.isArray(p)&&p.length===size&&p.every(Number.isFinite);
}

export async function readSurvey(manifestFile, modelFile) {
  const spec=JSON.parse(await manifestFile.text());
  if (spec.schema!==1 || spec.crs!=='EPSG:4326' || spec.modelUnits!=='m') {
    throw Error('定位文件需使用版本 1、WGS84 坐标和米制模型。');
  }
  if (!spec.source?.trim() || !/^\d{4}-\d\d-\d\d$/.test(spec.captured)) {
    throw Error('定位文件缺少采集日期或数据来源。');
  }
  if (!Array.isArray(spec.points) || spec.points.length<3 ||
      spec.points.some(p=>!validPoint(p.modelXZ,2)||!validPoint(p.lonLat,2))) {
    throw Error('至少需要三个模型与实地的对应点。');
  }
  if (!validPoint(spec.bounds,4) || !Number.isFinite(spec.groundY)) {
    throw Error('缺少有效的测区边界或当地路面基准高程。');
  }
  const [west,south,east,north]=spec.bounds;
  const nw=geo(west,north), se=geo(east,south);
  if (west>=east || south>=north || distance(nw,se)<12 ||
      !inside((nw[0]+se[0])/2,(nw[1]+se[1])/2,world.extent)) {
    throw Error('测区边界须覆盖北京老城内的一段实际街区。');
  }
  const [a,b,c]=spec.points;
  const p=geo(...a.lonLat), q=geo(...b.lonLat);
  const modelDelta=[b.modelXZ[0]-a.modelXZ[0],b.modelXZ[1]-a.modelXZ[1]];
  const span=Math.hypot(...modelDelta), expected=distance(p,q);
  if (span<12 || Math.abs(span-expected)>Math.max(1,expected*.025)) {
    throw Error('前两个定位点的比例不符合实地距离，检查坐标系和模型单位。');
  }
  const dot=(c.modelXZ[0]-a.modelXZ[0])*modelDelta[1]-(c.modelXZ[1]-a.modelXZ[1])*modelDelta[0];
  if (Math.abs(dot)/span<5) throw Error('第三个定位点应离前两个点的连线至少 5 米。');
  const theta=Math.atan2(q[1]-p[1],q[0]-p[0])-Math.atan2(modelDelta[1],modelDelta[0]);
  const cos=Math.cos(theta), sin=Math.sin(theta);
  const transform=([x,z])=>[x*cos-z*sin,x*sin+z*cos];
  const origin=transform(a.modelXZ).map((v,i)=>p[i]-v);
  const offset=Math.max(...spec.points.map(point=>distance(
    transform(point.modelXZ).map((v,i)=>v+origin[i]),geo(...point.lonLat)
  )));
  if (offset>2) throw Error('控制点对齐误差 '+offset.toFixed(1)+' 米，超过试玩配置的 2 米上限。');
  const raw=await modelFile.arrayBuffer();
  if (raw.byteLength<20 || new DataView(raw).getUint32(0,true)!==0x46546c67) {
    throw Error('请选择带内嵌贴图的 .glb 文件。');
  }
  const manager=new LoadingManager();
  manager.setURLModifier(url=>{
    if (url.startsWith('blob:')||url.startsWith('data:')) return url;
    throw Error('模型引用了外部文件。请把贴图和模型合并导出为一个 GLB。');
  });
  const { scene:model }=await new GLTFLoader(manager).parseAsync(raw,'');
  let textureCount=0;
  model.traverse(o=>{
    if (!o.isMesh) return;
    const materials=Array.isArray(o.material)?o.material:[o.material];
    textureCount+=materials.filter(m=>m?.map).length;
  });
  if (!textureCount) throw Error('模型没有内嵌的外观贴图。');
  const group=new Group();
  group.position.set(origin[0],-spec.groundY,origin[1]);
  group.rotation.y=-theta;
  group.add(model);
  group.updateMatrixWorld(true);
  const box=new Box3().setFromObject(group);
  if (box.isEmpty() || box.min.x>nw[0]+5 || box.min.z>nw[1]+5 ||
      box.max.x<se[0]-5 || box.max.z<se[1]-5 || box.min.y>3 || box.max.y<-3) {
    throw Error('模型包围范围与测区或路面基准不符。');
  }
  const planes=[
    new Plane(new Vector3(-1,0,0),nw[0]),new Plane(new Vector3(1,0,0),-se[0]),
    new Plane(new Vector3(0,0,-1),nw[1]),new Plane(new Vector3(0,0,1),-se[1]),
  ];
  return {group,planes,offset,source:spec.source,captured:spec.captured,bounds:spec.bounds};
}

export function disposeSurvey(group) {
  const geometries=new Set(), materials=new Set(), textures=new Set();
  group.traverse(o=>{
    if (!o.isMesh) return;
    geometries.add(o.geometry);
    for (const material of Array.isArray(o.material)?o.material:[o.material]) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  for (const set of [geometries,materials,textures]) for (const value of set) value.dispose();
}
