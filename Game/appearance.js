import * as THREE from 'three';

export const features = {
  '轮廓':{width:'脸宽',length:'脸长',temples:'额头宽度',cheeks:'颧骨位置',jaw:'下颌宽度',chin:'下巴长度',projection:'下巴前后'},
  '眉眼':{brow:'眉骨高低',spacing:'眼距',eyeWidth:'眼睛宽度',eyeHeight:'眼睛高度',tilt:'眼尾倾角',depth:'眼窝深浅'},
  '鼻唇':{bridge:'鼻梁高度',nose:'鼻尖前后',nostrils:'鼻翼宽度',mouth:'嘴宽',lip:'嘴唇厚度',lipY:'嘴唇位置'}
};
export const wardrobe={
  m:{
    top:['运动夹克','休闲西装','连帽卫衣','短袖上衣'],
    pants:['直筒长裤','牛仔长裤','休闲长裤','水洗牛仔裤'],
    shoes:['跑鞋','皮鞋','便鞋','板鞋'],
  },
  f:{
    top:['束腰外套','短西装','短袖上衣','长西装'],
    pants:['修身牛仔裤','直筒牛仔裤','水洗长裤','休闲西裤'],
    shoes:['长靴','高跟鞋','短靴','便鞋'],
  }
};

const faceFields=Object.values(features).flatMap(list=>Object.keys(list));
const wardrobeParts=['top','pants','shoes'];
export function appearance(role) {
  const model=role.model;
  const face={};
  for(const key of faceFields)face[key]=Math.max(-100,Math.min(100,Number(role.face?.[key])||0));
  const clothes={};
  for(const part of wardrobeParts) {
    const index=role.clothes?.[part];
    clothes[part]=[1,2,3,4].includes(index)?index:Number(model[1]);
    const shade=role.clothes?.[part+'Color'];
    clothes[part+'Color']=/^#[0-9a-f]{6}$/i.test(shade)?shade:'';
  }
  return {model,face,clothes};
}

function sculpt(position,source,base,mask,female,face) {
  const p=Object.fromEntries(faceFields.map(key=>[key,face[key]/100]));
  const bump=(a,b)=>Math.exp(-a*a-b*b);
  const eyeY=female?161.21:168.6;
  for(let i=0;i<mask.length;i++) {
    if(!mask[i])continue;
    const index=i*3;
    const x=source[index], y=source[index+2], z=-source[index+1];
    const side=Math.sign(x),X=Math.abs(x), Y=y-eyeY, Z=z-(female?2.94:9.4);
    const front=THREE.MathUtils.smoothstep(Z,-6.6,-1.15);
    const weight=front*THREE.MathUtils.smoothstep(Y,-16,-10)*(1-THREE.MathUtils.smoothstep(Y,6,12));
    const eye=X-(female?3:3.19);
    const eyeFall=bump(eye/2.55,Y/1.9);
    const lipY=Y+(female?6.78:7.48);
    const lips=bump(X/3.5,lipY/1.38);
    const chin=bump(X/3.9,(Y+10)/2.6);
    const nose=bump(X/1.72,(Y+3.18)/1.57);
    let dx=.116*x*p.width+side*.76*p.temples*bump((X-6)/3,(Y-3)/3);
    dx+=side*.97*p.jaw*bump((X-5.9)/3.8,(Y+7.5)/3.4);
    dx+=side*(.64*p.spacing+eye*.38*p.eyeWidth)*eyeFall;
    dx+=.44*x*p.nostrils*nose+.32*x*p.mouth*lips;
    let dy=Y*.085*p.length+.79*p.cheeks*bump((X-4.7)/2.3,(Y+3.3)/2);
    dy+=.88*p.brow*bump(eye/2.35,(Y-2)/.97);
    dy+=eyeFall*(Y*.46*p.eyeHeight+eye*.31*p.tilt);
    dy+=lips*(lipY*.55*p.lip+.71*p.lipY)-chin*1.11*p.chin;
    let dz=.71*p.bridge*bump(X/1.3,(Y+.9)/2.6)+1.17*p.nose*nose;
    dz+=.6*p.depth*eyeFall+.8*p.projection*chin;
    position.setXYZ(i,x+dx*weight,-z-dz*weight,y+dy*weight);
  }
  position.needsUpdate=true;
}

// FBX garments share a bind pose within each body family. Texture islands
// distinguish hands, legs and boots where their vertical extents overlap.
function partsFor(mesh) {
  const g=mesh.geometry;
  const {position,uv}=g.attributes;
  const parent=Array.from({length:position.count/3},(_,i)=>i);
  function root(i) {
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
    return i;
  }
  const connected=new Map();
  const body=[];
  const parts={head:[],top:[],pants:[],shoes:[],opacity:[],hands:[]};
  for (const group of g.groups) {
    const name=mesh.material[group.materialIndex].name;
    for(let i=group.start;i<group.start+group.count;i+=3) {
      if(!name.endsWith('_body')) {
        parts[name.endsWith('_head')?'head':'opacity'].push(i);
        continue;
      }
      body.push(i);
      for(let j=i;j<i+3;j++) {
        const key=Math.round(uv.getX(j)*1000)+','+Math.round(uv.getY(j)*1000);
        const found=connected.get(key);
        if(found!==undefined)parent[root(i/3)]=root(found);
        else connected.set(key,i/3);
      }
    }
  }
  const islands=new Map();
  for (const i of body) {
    const key=root(i/3);
    if(!islands.has(key))islands.set(key,{faces:[],low:Infinity,high:-Infinity,outer:0});
    const island=islands.get(key);
    island.faces.push(i);
    for(let j=i;j<i+3;j++) {
      island.low=Math.min(island.low,position.getZ(j));
      island.high=Math.max(island.high,position.getZ(j));
      island.outer=Math.max(island.outer,Math.abs(position.getX(j)));
    }
  }
  for(const {faces,low,high,outer} of islands.values()) {
    let id='top';
    if(high<35)id='shoes';
    else if(low<65||high<88&&outer<32)id='pants';
    else if(outer>48&&low<98&&high<137)id='hands';
    parts[id].push(...faces);
  }
  return parts;
}

export function prepareGarments(sources) {
  for(const src of sources.values()) {
    src.mesh=src.group.children.find(o=>o.isSkinnedMesh);
    src.parts=partsFor(src.mesh);
  }
}

function dyedMaterial(original,hex) {
  if(!hex)return original;
  const m=original.clone();
  const colour=new THREE.Color(hex);
  // Keep the folds of the original cloth while replacing its dye, including
  // red or dark cloth that multiplying by another colour cannot recolour.
  m.onBeforeCompile=shader=>{
    shader.uniforms.fabricTint={value:colour};
    shader.fragmentShader='uniform vec3 fabricTint;\n'+shader.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\nfloat weave=dot(diffuseColor.rgb,vec3(.28,.57,.15));diffuseColor.rgb=fabricTint*(.22+1.42*sqrt(weave))+vec3(.025*weave);');
  };
  m.customProgramCacheKey=()=> 'fabric-recolour-v1';
  m.userData.dyed=true;
  return m;
}

export function dress(mesh,sources,look) {
  const {model,clothes}=look;
  const outfit=Object.fromEntries(wardrobeParts.map(part=>[part,model[0]+clothes[part]]));
  const pieces=[
    ['head',model],['opacity',model],['top',outfit.top],['hands',outfit.top],
    ['pants',outfit.pants],['shoes',outfit.shoes],
  ];
  const geom=new THREE.BufferGeometry();
  const raw={position:[],normal:[],uv:[],skinIndex:[],skinWeight:[]};
  const materials=[],faceMask=[];
  const female=model.startsWith('f');
  const boneIds=new Map(mesh.skeleton.bones.map((b,i)=>[b.name,i]));
  const seam=outfit.top!==outfit.pants;
  const ankle=outfit.pants!==outfit.shoes;
  const waist=female?95:94;
  const cuff=female && clothes.shoes===1?32.2:8.2;
  for(const [part,key] of pieces) {
    const src=sources.get(key);
    const srcMesh=src.mesh;
    const faces=src.parts[part];
    const attr=srcMesh.geometry.attributes;
    const materialId=part==='head'||part==='opacity'?part:'body';
    const sourceMaterial=srcMesh.material.find(m=>m.name.endsWith('_'+materialId));
    if(!faces.length||!sourceMaterial)continue;
    const remap=srcMesh.skeleton.bones.map(b=>boneIds.get(b.name)??0);
    const start=raw.position.length/3;
    const material=dyedMaterial(sourceMaterial,clothes[part+'Color']);
    geom.addGroup(start,faces.length*3,materials.length);
    materials.push(material);
    for(const first of faces)for(let v=first;v<first+3;v++) {
      let x=attr.position.getX(v),z=attr.position.getY(v),h=attr.position.getZ(v);
      if(part==='pants') {
        const boot=female&&clothes.pants===1;
        if(ankle) {
          const startZ=boot?32.2:clothes.pants===2&&female?8:4;
          const t=THREE.MathUtils.clamp((h-startZ)/(60-startZ),0,1);
          if(h<60)h=cuff-2.4+t*(60-cuff+2.4);
        }
        if(seam && h>75) {
          const top=clothes.pants===1&&!female?92.5:clothes.pants===3?95:101;
          const range=THREE.MathUtils.clamp((h-75)/(top-75),0,1);
          h=75+(waist+7-75)*range;
          const fade=THREE.MathUtils.smoothstep(h,waist-2,waist+7);
          x*=1-.26*fade;
          z*=1-.26*fade;
        }
      }
      if(part==='shoes'&&ankle && !(female&&clothes.shoes===1)) {
        const original=Math.max(9,female&&clothes.shoes===3?13:11);
        h*=10.5/original;
      }
      raw.position.push(x,z,h);
      raw.normal.push(attr.normal.getX(v),attr.normal.getY(v),attr.normal.getZ(v));
      raw.uv.push(attr.uv.getX(v),attr.uv.getY(v));
      for(let j=0;j<4;j++) {
        raw.skinIndex.push(remap[attr.skinIndex.array[v*4+j]]||0);
        raw.skinWeight.push(attr.skinWeight.array[v*4+j]);
      }
      faceMask.push(part==='head'||part==='opacity');
    }
  }
  for(const [attr,data] of Object.entries(raw)) {
    const size=attr==='uv'?2:attr.startsWith('skin')?4:3;
    const Attribute=attr==='skinIndex'?THREE.Uint16BufferAttribute:THREE.Float32BufferAttribute;
    geom.setAttribute(attr,new Attribute(data,size));
  }
  mesh.geometry=geom;
  mesh.material=materials;
  const source=Float32Array.from(raw.position);
  return face=>{
    sculpt(geom.attributes.position,source,model,faceMask,female,face);
    geom.computeBoundingSphere();
  };
}
