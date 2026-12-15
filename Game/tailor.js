import { appearance,features,wardrobe } from './appearance.js';

const get=id=>document.getElementById(id);
const button=(label,click)=>{
  const b=document.createElement('button');
  b.type='button';
  b.textContent=label;
  b.onclick=click;
  return b;
};
const parts={top:'上衣',pants:'下装',shoes:'鞋子'};
const palette=['#202c37','#667e88','#70402c','#963e40','#587059','#c7bda8','#f0ede4'];

export function setupTailor(getDraft) {
  function setTab(tab) {
    const draft=getDraft();
    draft.tab=tab;
    for(const control of document.querySelectorAll('[data-editor]')) {
      const target=control.dataset.editor;
      control.setAttribute('aria-pressed',target===tab);
      get(target+'-pane').hidden=target!==tab;
    }
    document.querySelector('.editor-scroll').scrollTop=0;
    if(tab==='face') {
      draft.yaw=0;
      showFace(draft.area||'轮廓');
    }
    if(tab==='outfit')dressMenu();
  }
  function showFace(area) {
    const draft=getDraft();
    draft.area=area;
    get('regions').replaceChildren(...Object.keys(features).map(label=>{
      const b=button(label,()=>showFace(label));
      b.setAttribute('aria-pressed',label===area);
      return b;
    }));
    get('sculpt').replaceChildren(...Object.entries(features[area]).map(([key,label])=>{
      const row=document.createElement('label');
      row.className='slider-row';
      const slider=document.createElement('input');
      slider.type='range';slider.min='-100';slider.max='100';slider.step='1';
      slider.dataset.feature=key;
      slider.setAttribute('aria-label',label);
      slider.value=draft.face[key];
      const value=document.createElement('output');
      value.textContent=slider.value;
      slider.oninput=()=>{
        draft.face[key]=Number(slider.value);
        value.textContent=slider.value;
      };
      slider.ondblclick=()=>{slider.value='0';slider.oninput();};
      row.append(label,slider,value);
      return row;
    }));
  }
  function dressMenu() {
    const draft=getDraft();
    const {clothes}=draft;
    get('garments').replaceChildren(...Object.entries(parts).map(([part,label])=>{
      const line=document.createElement('fieldset');
      const legend=document.createElement('legend');
      legend.textContent=label;
      const row=document.createElement('div');
      row.className='selector clothing-row';
      const tones=document.createElement('div');
      tones.className='tones';
      const tone=part+'Color';
      const chooseColor=hex=>{
        clothes[tone]=hex;
        for(const b of tones.querySelectorAll('button'))b.setAttribute('aria-pressed',b.dataset.colour===hex);
        picker.value=hex||'#526174';
      };
      wardrobe[draft.sex][part].forEach((name,i)=>{
        const b=button(name,()=>{
          draft.matched=false;
          clothes[part]=i+1;
          for(const choice of row.children)choice.setAttribute('aria-pressed',choice===b);
        });
        b.dataset.piece=part+(i+1);
        b.setAttribute('aria-pressed',clothes[part]===i+1);
        row.append(b);
      });
      const picker=document.createElement('input');
      picker.type='color';
      picker.setAttribute('aria-label',label+'自选颜色');
      picker.oninput=()=>{draft.matched=false;chooseColor(picker.value);};
      for(const hex of ['',...palette]) {
        const b=button(hex?'':'原色',()=>{draft.matched=false;chooseColor(hex);});
        b.dataset.colour=hex;
        b.setAttribute('aria-label',label+(hex||'原色'));
        if(hex)b.style.backgroundColor=hex;
        tones.append(b);
      }
      tones.append(picker);chooseColor(clothes[tone]);
      line.append(legend,row,tones);
      return line;
    }));
  }
  for(const b of document.querySelectorAll('[data-editor]'))b.onclick=()=>setTab(b.dataset.editor);
  get('face-reset').onclick=()=>{
    const d=getDraft();d.face=appearance({model:d.sex+d.style}).face;
    showFace(d.area);
  };
  get('clothes-reset').onclick=()=>{
    const d=getDraft();d.clothes=appearance({model:d.sex+d.style}).clothes;
    dressMenu();
  };
  return setTab;
}

export function actorDraft(role,existing,editing) {
  const look=appearance(role||{model:'m1'});
  return {sex:look.model[0],style:look.model[1],yaw:-.2,existing,editing,
    tab:'identity',face:look.face,clothes:look.clothes,matched:!role};
}

export function draftModel(draft) {
  return {model:draft.sex+draft.style,face:draft.face,clothes:draft.clothes};
}
