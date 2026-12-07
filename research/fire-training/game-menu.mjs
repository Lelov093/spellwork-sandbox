import {drawSeal} from './seals.mjs';
import {slot} from './progress.mjs';

const modeNames={study:'术式构筑与试练',training:'火魔法专项训练'};
export const studyLessons={
  freeze:{label:'冻水过渠',spell:'冻结术',tip:'推荐第一站。写出冻结术，亲自踏上冻出的冰路。',asset:'shot-freeze.png'},
  timber:{label:'拆件与搭架',tip:'推荐第二站。自选切面、搬动碎料、搭出能落脚的通路。',asset:'shot-timber.png',persistent:true},
  fireball:{label:'火球术构筑',spell:'火球术',tip:'学习蓄热、划界和牵球，比较两次放热的时机。',asset:'shot-fireball.png'},
  compose:{label:'自由构筑',tip:'从空白手记实验沿途铺冰、延时融冰和水渠实物。',asset:'shot-compose.png',persistent:true},
  flip:{label:'水渠翻板',tip:'用压板配合结与断缘，让两条规则接力。',asset:'shot-flip.png',persistent:true}
};
const rehearsals={
  beacon:{label:'山口引航灯',asset:'shot-beacon.png'},
  lift:{label:'双炉升降台',asset:'shot-lift.png'},
  arch:{label:'冰封拱门',asset:'shot-arch.png'},
  graduation:{label:'融尽巨冰',asset:'shot-graduation.png'},
  spells:{label:'快速试用三种火法',asset:'shot-fireball.png'}
};
const entryChoices={continue:'继续训练',restart:'从头试练',single:'单项试练'};
const choice=(id,label,selected,icon='',current=false)=>`<button type="button" class="entrance-choice" data-choice="${id}" aria-pressed="${selected}"${current?' aria-current="true"':''}>${icon?`<canvas data-seal="${icon}" aria-hidden="true"></canvas>`:''}<span>${label}</span></button>`;
export function hasTrainingSave(){try{return !!localStorage.getItem(slot);}catch{return false;}}

export function createGameMenu(root,{onMode,onStart,onBack,titleItems=modeNames,onTitle=onMode,saved=hasTrainingSave()}){
  let mode='title',selection=Object.keys(titleItems)[0],lesson='freeze',training='continue',rehearsal='beacon';
  const thumbnail=record=>`<img class="entrance-thumbnail" src="./menu-assets/${record.asset}" alt="${record.label}实机画面">`;
  const back=()=>{if(mode!=='title')onBack();};
  const start=(book=false)=>{
    if(mode==='title'){onTitle(selection);return;}
    const selectedTraining=training==='single'?rehearsal:training==='restart'?'1':training;
    onStart(mode,mode==='study'?lesson:book?'continue':selectedTraining,book);
  };
  const footer=()=>`<footer class="entrance-keys">
    ${mode==='title'?'':`<button data-menu-action="back" type="button"><kbd>Esc</kbd> 返回</button>`}
    <button data-menu-action="confirm" type="button"><kbd>Enter</kbd> 确认</button>
    ${mode==='title'?'':`<button data-menu-action="book" type="button"><kbd>J</kbd> 研究手记</button>`}
  </footer>`;

  function render(restoreFocus){
    root.dataset.mode=mode;
    if(mode==='title'){
      root.innerHTML=`<div class="entrance-title">
        <header><h1>魔法沙盒</h1></header>
        <div class="entrance-panel entrance-title-options" aria-label="玩法入口">${Object.entries(titleItems).map(([id,label])=>choice(id,label,id===selection)).join('')}</div>
        ${footer()}
      </div>`;
    }else if(mode==='study'){
      const spell=studyLessons[lesson];
      root.innerHTML=`<section class="entrance-panel entrance-mode" aria-labelledby="entranceHeading">
        <h1 id="entranceHeading">${modeNames.study}</h1>
        <div class="entrance-mode-body entrance-study-body">
          <div class="entrance-list" aria-label="研习术式">${Object.entries(studyLessons).map(([id,record])=>choice(id,record.label,id===lesson,id)).join('')}</div>
          <div class="entrance-detail"><h2>${spell.label}</h2><p>${spell.tip}</p>${thumbnail(spell)}
            <small class="entrance-save">${spell.persistent?'自动保存手记与场景':'本次研习进度保留在当前页面，刷新后重开'}</small>
            ${lesson==='compose'?'<button class="entrance-secondary" data-menu-action="objects" type="button">进入实物构筑</button>':''}
            <button class="entrance-start" data-menu-action="confirm" type="button">进入试练</button>
          </div>
        </div>
      </section>${footer()}`;
    }else{
      const single=training==='single';
      const description=training==='continue'?(saved?'继续原训练存档，回到观星庭院。':'从木匣融冰开始，开启火魔法专项训练。'):'从初火练习走完专项流程。';
      root.innerHTML=`<section class="entrance-panel entrance-mode" aria-labelledby="entranceHeading">
        <h1 id="entranceHeading">${modeNames.training}</h1>
        <div class="entrance-mode-body entrance-training-body">
          <div class="entrance-list" aria-label="训练方式">${Object.entries(entryChoices).map(([id,label])=>choice(id,id==='continue'&&!saved?'进入训练':label,!single&&id===training,'',single&&id==='single')).join('')}</div>
          <div class="entrance-detail">
            ${single?`<div class="entrance-rehearsals"><div class="entrance-list" aria-label="单项试练">${Object.entries(rehearsals).map(([id,record])=>choice(id,record.label,id===rehearsal)).join('')}</div>${thumbnail(rehearsals[rehearsal])}</div>`:
              `<p>${description}</p>${thumbnail(rehearsals[training==='continue'?'graduation':'arch'])}`}
            <small class="entrance-save">${training==='continue'?'训练进度在本浏览器自动保存':'本次试练刷新后重开'}</small>
            <button class="entrance-start" data-menu-action="confirm" type="button">${training==='continue'?(saved?'继续训练':'进入训练'):'进入试练'}</button>
          </div>
        </div>
      </section>${footer()}`;
    }
    for(const icon of root.querySelectorAll('canvas[data-seal]'))drawSeal(icon,icon.dataset.seal);
    if(restoreFocus)focusChoice(restoreFocus);
  }

  function focusChoice(id){root.querySelector('[data-choice="'+id+'"]')?.focus({preventScroll:true});}
  function selectedId(){return mode==='title'?selection:mode==='study'?lesson:training==='single'?rehearsal:training;}
  function pick(id,activate){
    if(mode==='title'){
      selection=id;
      if(activate)onTitle(id);else render(id);
    }else if(mode==='study'){
      lesson=id;render(id);
    }else{
      if(Object.hasOwn(entryChoices,id))training=id;
      else rehearsal=id;
      render(id);
    }
  }

  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.choice)pick(button.dataset.choice,true);
    else if(button.dataset.menuAction==='back')back();
    else if(button.dataset.menuAction==='confirm')start();
    else if(button.dataset.menuAction==='book')start(true);
    else if(button.dataset.menuAction==='objects')onStart('study','compose',true,true);
  });
  document.addEventListener('keydown',event=>{
    if(root.hidden||event.ctrlKey||event.metaKey||event.altKey)return;
    const key=event.key;
    if(!['Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','j','J'].includes(key))return;
    if(key==='Escape'&&mode==='title'||key.toLowerCase()==='j'&&mode==='title')return;
    event.preventDefault();event.stopPropagation();
    if(event.repeat&&(key==='Enter'||key==='Escape'||key.toLowerCase()==='j'))return;
    if(key==='Escape'){back();return;}
    if(key.toLowerCase()==='j'){start(true);return;}
    const button=document.activeElement?.closest('button');
    if(key==='Enter'){
      if(root.contains(button)&&button.dataset.menuAction)button.click();else start();
      return;
    }
    const at=button?.dataset.choice??selectedId();
    if(mode==='training'&&key==='ArrowRight'&&Object.hasOwn(entryChoices,at)){training='single';render(rehearsal);return;}
    if(mode==='training'&&key==='ArrowLeft'&&Object.hasOwn(rehearsals,at)){focusChoice('single');return;}
    const group=mode==='title'?titleItems:mode==='study'?studyLessons:Object.hasOwn(entryChoices,at)?entryChoices:rehearsals;
    const ids=Object.keys(group),delta=key==='ArrowUp'||key==='ArrowLeft'?-1:1;
    pick(ids[(ids.indexOf(at)+delta+ids.length)%ids.length],false);
  });
  return {show(next,selected=lesson){
    mode=Object.hasOwn(modeNames,next)?next:'title';
    if(mode!=='title'&&Object.hasOwn(titleItems,mode))selection=mode;
    if(mode==='study'&&Object.hasOwn(studyLessons,selected))lesson=selected;
    if(mode==='training'&&Object.hasOwn(rehearsals,selected)){training='single';rehearsal=selected;}
    if(mode==='training'&&selected==='1')training='restart';
    render(selectedId());
  }};
}
