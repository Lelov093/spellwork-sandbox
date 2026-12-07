import {cards,cardAvailable,emptyDraft,makeStep,phases,recipeProblem,restoreRecipe,shapes,strengths,timberPlanes,validDraft,waits,widths} from './composition-rules.mjs';
import {objectNames as railNames} from './rail-trial.mjs';
import {flipMovers,flipIce,flipConnection,flipConnectionName} from './flip-field.mjs';
import {createFlipRuleBook} from './flip-book.mjs';
import {createRecipeDrag} from './recipe-drag.mjs';
import {drawSeal} from './seals.mjs';

const $=id=>document.getElementById(id);
export const compositionSlots=['5','6'];
const recipeKey=recipe=>JSON.stringify(recipe);
const choiceLabels=values=>Object.fromEntries(Object.entries(values).map(([id,value])=>[id,value.label]));

function button(text,className){
  const node=document.createElement('button');
  node.type='button';node.textContent=text;
  if(className)node.className=className;
  return node;
}

function addIcon(control,seal){
  const icon=document.createElement('canvas');icon.setAttribute('aria-hidden','true');
  drawSeal(icon,seal);control.prepend(icon);
}

function selectControl(label,options,value,onChange){
  const control=document.createElement('select');
  control.setAttribute('aria-label',label);
  for(const [id,text] of Object.entries(options))control.add(new Option(text,id,id===String(value),id===String(value)));
  control.onchange=()=>onChange(control.value);
  return control;
}

export function createCompositionBook({saved,prepare,equip,sample,changed,hint,bench,photos,identify,resetBench,prepareRoad,flip,timber,objectNames=railNames}){
  const palette=$('freeOperations'),rows=$('composeRules'),name=$('composeName'),slotControl=$('composeSlotChoice');
  const tryButton=$('composeTry'),sealButton=$('composeSeal'),library=$('composeLibrary');
  const cleanRecipe=recipe=>validDraft(restoreRecipe(recipe),!!flip,!!timber)&&!recipeProblem(recipe,undefined,!!timber);
  const draftProblem=()=>recipeProblem(draft,flip||timber?bench.known:undefined,!!timber);
  const spells=(Array.isArray(saved.spells)?saved.spells:[]).filter(spell=>
    typeof spell?.id==='string'&&typeof spell.name==='string'&&spell.name.trim()&&cleanRecipe(spell.recipe));
  const observations=(Array.isArray(saved.observations)?saved.observations:[]).filter(item=>
    typeof item?.note==='string'&&cleanRecipe(item.recipe)).slice(-6);
  const slots=Object.fromEntries(compositionSlots.map(slot=>[slot,saved.slots?.[slot]??null]));
  let draft=validDraft(restoreRecipe(saved.draft),!!flip,!!timber)?saved.draft:emptyDraft();
  let objectsOpen=saved.objectsOpen??!!(flip||timber);
  const ruleBook=flip?createFlipRuleBook({rules:flip.rules,bench,photos,prepare:flip.prepare}):null;
  let rulesOpen=!!flip&&!!saved.rulesOpen;
  let selection=null;
  const drag=createRecipeDrag(rows,(item,phase,hit)=>{
    const at=hit.closest('[data-compose-index]');
    place(item,phase,at?Number(at.dataset.composeIndex):undefined);
  });
  name.value=typeof saved.name==='string'?saved.name.slice(0,16):'';
  slotControl.value=compositionSlots.find(slot=>!slots[slot])??compositionSlots[0];
  name.oninput=changed;
  if(!flip&&!timber){
    const locate=$('flipLocateObject');
    for(const id of ['slider','clasp','spare'])locate.add(new Option(objectNames[id],id));
    locate.hidden=false;
    locate.onchange=()=>{const id=locate.value;locate.value='';if(id)identify(id);};
  }

  for(const group of ['显象','界阈','缘契','动势','流变']){
    const section=document.createElement('section'),title=document.createElement('h4');
    section.className='operation-group';section.dataset.group=group;title.textContent=group;section.append(title);
    for(const [id,card] of Object.entries(cards))if(card.group===group&&cardAvailable(id,!!flip,!!timber))section.append(operation(id));
    if(flip&&group==='界阈'){
      const threshold=button('界阈·定阈','operation compose-operation');
      addIcon(threshold,'threshold');
      threshold.onclick=()=>openRules(true);section.append(threshold);
    }
    if(section.children.length>1)palette.append(section);
  }

  function cardHint(id){
    if(timber&&id==='boundary')return '选快速切面或画线切面，放入「按住」预览截线。';
    if(timber&&id==='tether')return '按住牵引已指认的木件。滚轮调距离，Q 转向，Z／X 调俯仰。';
    if(timber&&id==='unlink')return '选择已布连接，松手解除。木件会受重力和现有支撑影响。';
    return cards[id].hint;
  }

  function updateSelection(){
    for(const node of [...palette.querySelectorAll('[data-card]'),...rows.querySelectorAll('[data-card]')]){
      const active=selection?.id===node.dataset.card&&selection.phase===node.dataset.source&&
        String(selection.index??'')===(node.dataset.index??'');
      node.setAttribute('aria-pressed',String(active));
    }
    $('composeCardHint').textContent=selection?cardHint(selection.id):'把卡片拖到对应的时机行，也可选中后点击时机。';
  }

  function operation(id,phase,index){
    const card=cards[id],control=button(phase?card.label:card.title,'operation compose-operation');
    control.dataset.card=id;control.title=cardHint(id);
    if(phase){control.dataset.source=phase;control.dataset.index=index;}
    else if(card.seal)addIcon(control,card.seal);
    const item={id,phase,index};
    control.onclick=()=>{
      if(rulesOpen&&phase===undefined)openRules(false);
      const same=selection?.id===id&&selection.phase===phase&&selection.index===index;
      selection=same?null:item;
      updateSelection();
    };
    drag.bind(control,item);
    return control;
  }

  function place(item,phase,index=draft.steps[phase].length){
    if(!item)return;
    if(item.phase===phase&&item.index===index)return;
    const step=item.phase?draft.steps[item.phase].splice(item.index,1)[0]:makeStep(item.id,!!timber);
    if(!step)return;
    if(item.phase===phase&&item.index<index)index--;
    draft.steps[phase].splice(index,0,step);
    selection=null;
    changed();refresh();
    rows.querySelector(`[data-phase="${phase}"] [data-index="${index}"]`)?.focus({preventScroll:true});
  }

  function updateStatus(){
    const problem=draftProblem(),key=recipeKey(draft);
    const result=[...observations,...spells].some(item=>recipeKey(item.recipe)===key);
    $('composeStatus').textContent=problem||(result?'已记录这次试放，可以命名并封装。':'可以试放。观察庭院变化后，回手记封装。');
    tryButton.disabled=!!problem;sealButton.disabled=!!problem||!result;
  }

  function settings(step,phase){
    const update=key=>value=>{step[key]=value;changed();updateStatus();};
    if(timber){
      const identified=Object.fromEntries([...bench.known].map(id=>[id,objectNames[id]]));
      function ref(label,key,options){
        const value=step[key]??'';
        if(value&&!Object.hasOwn(options,value))options[value]=key==='connection'?'原连接已解除':bench.nameCut(value);
        return selectControl(label,options,value,update(key));
      }
      if(step.id==='boundary')return [selectControl('切面方式',timberPlanes,step.shape,update('shape'))];
      if(step.id==='tether')return [ref('牵引对象','target',{aim:'准星下的已指认木件',
        ...Object.fromEntries(Object.entries(identified).filter(([id])=>bench.pieces.get(id)?.body.isDynamic()))})];
      if(step.id==='join'||step.id==='lash'){
        const ends={'':'选择实物',grabbed:'正在牵引的木件',...identified};
        return [ref('连接第一端','first',{...ends}),ref('连接第二端','second',{...ends})];
      }
      if(step.id==='unlink')return [ref('断缘对象','connection',{'':'选择连接',
        ...Object.fromEntries([...bench.links].map(([id,link])=>[id,link.label]))})];
      return [];
    }
    if(step.id==='join'){
      const ends={'':'选挂点',...Object.fromEntries(flipMovers.filter(id=>bench.known.has(id)).map(id=>[id,objectNames[id]]))};
      return [selectControl('连接第一端',ends,step.first??'',update('first')),
        selectControl('连接第二端',ends,step.second??'',update('second'))];
    }
    if(step.id==='unlink'){
      const links={'':'选连接'};
      if(flipMovers.every(id=>bench.known.has(id)))links[flipConnection]=flipConnectionName;
      return [selectControl('断缘对象',links,step.connection??'',update('connection'))];
    }
    if(step.id==='boundary')return [
      selectControl('范围形状',shapes,step.shape,update('shape')),
      selectControl('范围宽度',choiceLabels(widths),step.width,update('width'))
    ];
    const options=cards[step.id].thermal?[selectControl('温度变化强度',choiceLabels(strengths),step.strength,update('strength'))]:[];
    if(objectsOpen&&['tether','bind'].includes(step.id)){
      const targets={orb:objectNames.orb};
      if(bench.known.has('slider'))targets.slider=objectNames.slider;
      options.push(selectControl(cards[step.id].label+'对象',targets,step.target??'orb',update('target')));
    }
    if(step.id==='heat'&&(flip||['enter','exit'].includes(phase))){
      const targets={area:'界内冰面'};
      for(const id of bench.known)if((flip?flipIce:['clasp','spare']).includes(id))targets[id]=objectNames[id];
      options.push(selectControl('放热作用对象',targets,step.target??'area',update('target')));
    }
    return options;
  }

  function renderRow(phase,label){
    const row=document.createElement('div'),boundary=button(label,'rule-phase'),list=document.createElement('div');
    row.className='rule-row compose-row';row.dataset.phase=phase;
    boundary.setAttribute('aria-label','放入'+label);boundary.onclick=()=>place(selection,phase);
    list.className='rule-operations';
    list.onclick=event=>{if(event.target===list)place(selection,phase);};
    for(const [index,step] of draft.steps[phase].entries()){
      const entry=document.createElement('div'),top=document.createElement('div'),options=settings(step,phase);
      const remove=button('×','compose-remove');
      entry.className='compose-step';entry.dataset.composeIndex=index;
      remove.setAttribute('aria-label','移除'+cards[step.id].label);
      remove.onclick=()=>{
        draft.steps[phase].splice(index,1);selection=null;changed();refresh();
        rows.querySelector(`[data-phase="${phase}"] .rule-phase`)?.focus({preventScroll:true});
      };
      top.append(operation(step.id,phase,index),remove);entry.append(top);
      if(options.length){
        const controls=document.createElement('div');controls.className='compose-settings';
        controls.append(...options);entry.append(controls);
      }
      list.append(entry);
    }
    if(phase==='delay'&&draft.steps.delay.length){
      list.append(selectControl('等待秒数',Object.fromEntries(waits.map(seconds=>[seconds,seconds+' 秒'])),draft.wait,value=>{
        draft.wait=Number(value);changed();updateStatus();
      }));
    }
    row.append(boundary,list);return row;
  }

  function readSlot(slot){return spells.find(spell=>spell.id===slots[slot]);}

  function refresh(){
    drag.cancel();
    $('composeBench').hidden=!objectsOpen;$('composeObjects').setAttribute('aria-expanded',String(objectsOpen));
    palette.querySelector('[data-group="动势"]').hidden=!timber&&!objectsOpen;
    const refs=$('composeRefs');refs.replaceChildren();
    for(const id of bench.known){
      const ref=document.createElement('span');ref.className='identified-object';
      if(photos[id]){const photo=new Image();photo.src=photos[id];photo.alt='';ref.append(photo);}
      ref.append(objectNames[id]);refs.append(ref);
    }
    if(!bench.known.size)refs.textContent='尚未指认实物';
    const trigger=$('composeTrigger');
    trigger.replaceChildren(new Option(objectNames.orb,'orb'));
    if(bench.known.has('slider'))trigger.add(new Option(objectNames.slider,'slider'));
    trigger.value=draft.trigger??'orb';
    $('composeGoalText').textContent=bench.goal==='idle'?'指认后，在牵引、系定或越界放热卡上选择对象。':
      (bench.goal==='done'?'终题已完成　':'终题　')+'让铜滑块留在压板上，并亲自过渠抵达对岸。';
    $('composeQuestions').hidden=bench.goal==='open';
    $('freeLessonNotes').hidden=objectsOpen||bench.goal==='open';
    const resetNote=$('composeResetNote');
    resetNote.hidden=['open','carrying'].includes(bench.goal);
    resetNote.textContent=timber?'终题恢复完整木件并清除场内连接，保留手记与法术栏。':
      flip?'终题从清水和完整机关起步，保留手记与法术栏。':
        '终题恢复清水、滑块和冰扣，清除布下的场，保留手记与法术栏。';
    $('composeHeading').textContent=Object.values(draft.steps).some(list=>list.length)?'术式草稿':'空白手记';
    if(flip)refreshFlip();
    if(timber)refreshTimber();
    rows.replaceChildren(...Object.entries(phases).filter(([phase])=>timber?['start','release'].includes(phase):
      objectsOpen||!['enter','exit'].includes(phase)||draft.steps[phase].length)
      .map(([phase,label])=>renderRow(phase,label)));
    library.replaceChildren(new Option('载入已封装术式',''),...spells.map(spell=>new Option(spell.name,spell.id)));
    library.disabled=!spells.length;
    for(const option of slotControl.options){
      const stored=readSlot(option.value);
      option.textContent=stored?`${option.value} 号槽 · ${stored.name}`:`${option.value} 号槽`;
    }
    const history=$('composeHistory'),list=history.querySelector('ul');
    history.hidden=!observations.length;list.replaceChildren();
    for(const entry of observations.slice().reverse()){
      const item=document.createElement('li'),recall=button('载入这次试放');
      recall.onclick=()=>load(entry.recipe,entry.name);
      item.append(entry.note,recall);list.append(item);
    }
    updateSelection();updateStatus();
  }

  function load(recipe,label=''){
    draft=structuredClone(recipe);name.value=label;selection=null;changed();refresh();
  }

  function openRules(value){
    rulesOpen=value;objectsOpen=true;changed();refresh();
  }
  function refreshFlip(){
    $('flipRuleView').hidden=false;$('flipExercises').hidden=false;
    $('flipRuleView').setAttribute('aria-pressed',String(rulesOpen));
    $('flipRuleView').textContent=rulesOpen?'返回术式草稿':`已布规则 · ${flip.rules.active().length}/2`;
    $('freeRecipe').classList.toggle('flip-rule-view',rulesOpen);
    $('flipRulesPanel').hidden=!rulesOpen;
    $('composeGoalText').textContent=flip.goalText();
    $('freeRecipe').querySelector('.compose-samples').hidden=bench.exercise==='goal';
    for(const option of $('flipLocateObject').options){
      if(option.value)option.disabled=!bench.locate(option.value);
    }
    for(const control of $('flipExercises').querySelectorAll('button')){
      control.setAttribute('aria-pressed',String(control.dataset.flipExercise===bench.exercise));
    }
    if(rulesOpen){$('composeHeading').textContent='已布规则';ruleBook.refresh();}
  }

  function refreshTimber(){
    $('composeGoalText').textContent=timber.goalText();
    const locate=$('flipLocateObject');
    locate.replaceChildren(new Option('定位实物',''),...[...bench.pieces.keys(),...bench.braces.keys()]
      .map(id=>new Option(objectNames[id],id)));
    const exercises=$('timberExercises');
    for(const control of exercises.querySelectorAll('button'))control.setAttribute('aria-pressed',String(control.dataset.timberExercise===bench.exercise));
    $('timberConnections').textContent=[...bench.links.values()].map(link=>link.label).join('　');
  }

  if(flip){
    $('flipRuleView').onclick=()=>openRules(!rulesOpen);
    const locate=$('flipLocateObject');
    for(const [id,label] of Object.entries(objectNames)){
      if(id!=='orb')locate.add(new Option(label,id));
    }
    locate.hidden=false;
    locate.onchange=()=>{
      const id=locate.value;
      locate.value='';
      if(id)identify(id);
    };
    for(const control of $('flipExercises').querySelectorAll('button')){
      control.onclick=()=>{flip.exercise(control.dataset.flipExercise);refresh();};
    }
  }
  if(timber){
    const locate=$('flipLocateObject');locate.hidden=false;
    locate.onchange=()=>{const id=locate.value;locate.value='';if(id)identify(id);};
    const exercises=$('timberExercises');exercises.hidden=false;
    for(const control of exercises.querySelectorAll('button')){
      control.onclick=()=>{timber.exercise(control.dataset.timberExercise);refresh();};
    }
  }
  $('composeObjects').onclick=()=>{objectsOpen=!objectsOpen;changed();refresh();};
  $('composeIdentify').onclick=()=>identify();
  $('composeTrigger').onchange=event=>{draft.trigger=event.target.value;changed();updateStatus();};
  $('composeResetRail').onclick=()=>{resetBench(false);refresh();};
  $('composeRoad').onclick=()=>{prepareRoad();refresh();};
  $('composeGoal').onclick=()=>{resetBench(true);refresh();};

  $('composeNew').onclick=()=>load(emptyDraft());
  function replaceSample(frozen){
    sample(frozen,objectsOpen);
    refresh();
    $('composeSampleStatus').textContent=frozen?'已换整冰':'已换清水';
  }
  $('composeWater').onclick=()=>replaceSample(false);
  $('composeIce').onclick=()=>replaceSample(true);
  library.onchange=()=>{
    const spell=spells.find(item=>item.id===library.value);
    if(spell)load(spell.recipe,spell.name);
  };
  tryButton.onclick=()=>{if(!draftProblem())prepare(structuredClone(draft),name.value.trim());};
  sealButton.onclick=()=>{
    if(sealButton.disabled)return;
    const label=name.value.trim();
    if(!label){hint('给术式取个名字后再封装');name.focus();return;}
    const key=recipeKey(draft),slot=slotControl.value;
    let spell=spells.find(item=>item.name===label&&recipeKey(item.recipe)===key);
    if(!spell){spell={id:crypto.randomUUID(),name:label,recipe:structuredClone(draft)};spells.push(spell);}
    slots[slot]=spell.id;
    slotControl.value=compositionSlots.find(open=>!readSlot(open))??slot;
    changed();equip(slot);
  };

  return {
    refresh,readSlot,get sealed(){return spells.length>0;},
    showObjects(){if(!objectsOpen){objectsOpen=true;changed();}},
    observe(recipe,label,note){
      const index=observations.findIndex(item=>recipeKey(item.recipe)===recipeKey(recipe));
      if(index>=0)observations.splice(index,1);
      observations.push({recipe,name:label,note});
      if(observations.length>6)observations.shift();
      changed();
    },
    snapshot:()=>({draft,name:name.value,spells,slots,observations,objectsOpen,...(flip?{rulesOpen}:{})}),
    status:()=>({draft,slots:Object.fromEntries(compositionSlots.map(slot=>[slot,readSlot(slot)??null])),observations})
  };
}
