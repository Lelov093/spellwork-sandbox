export const phases={
  start:'按住',along:'沿途',release:'松手',arrival:'抵达施法区',closed:'界线闭合',delay:'延时后',
  enter:'进界',exit:'离界'
};

export const widths={narrow:{label:'窄 · 1.4 米',radius:.72},medium:{label:'中 · 2.2 米',radius:1.10},wide:{label:'宽 · 3.2 米',radius:1.60},span:{label:'渡渠 · 4.9 米',radius:2.45}};
export const strengths={gentle:{label:'柔和',factor:.62},steady:{label:'均衡',factor:1},strong:{label:'强效',factor:1.45}};
export const shapes={circle:'圆形',strip:'条带'};
export const timberPlanes={plane:'快速切面',drawnPlane:'画线切面'};
export const waits=[3,6,10];

export const cards={
  orb:{group:'显象',title:'动势·光球',label:'光球',hint:'在指向的水面上方聚出光球。',seal:'bolt'},
  field:{group:'显象',title:'场域·范围',label:'范围',hint:'给划界提供一个作用范围。',seal:'frostSpot'},
  boundary:{group:'界阈',title:'界阈·划界',label:'划界',hint:'为范围选形状和宽度。条带沿施法时的朝向展开。',needs:['field'],seal:'boundary'},
  tether:{group:'缘契',title:'缘契·牵引',label:'牵引',hint:'按住时用法杖牵动光球，松手确认终点。',needs:['orb'],seal:'tether'},
  bind:{group:'缘契',title:'缘契·系定',label:'系定',hint:'把已划定的范围系在光球上，让范围跟球走。',needs:['orb','boundary'],seal:'bind'},
  join:{group:'缘契',title:'缘契·结',label:'结',hint:'指认两端后放入「松手」。设下的连接绷紧时会在两件实物之间传力。',flip:true,seal:'join'},
  unlink:{group:'缘契',title:'缘契·断缘',label:'断缘',hint:'选择一条现场连接。在松手、越界或已设定的延时后解除它。',flip:true,seal:'unlink'},
  lash:{group:'缘契',title:'缘契·缚',label:'缚',hint:'在「松手」固定相邻实物的相对姿态。先让木件贴近支点。',timber:true,seal:'lash'},
  cleave:{group:'动势',title:'动势·切割',label:'切割',hint:'把切割放在「松手」，沿划界预览的截线切开木件。',timber:true,seal:'timber'},
  push:{group:'动势',title:'动势·推力',label:'推力',hint:'界线闭合后留下推送场，沿施法方向推动界内的铜滑块。',needs:['boundary'],seal:'bolt'},
  charge:{group:'流变',title:'流变·蓄热',label:'蓄热',hint:'按住时积蓄热量，供随后放热。',seal:'fireball'},
  cool:{group:'流变',title:'流变·降温',label:'降温',hint:'降低界内水面的温度，冻实后可以行走。',needs:['boundary'],thermal:true,seal:'freeze'},
  heat:{group:'流变',title:'流变·放热',label:'放热',hint:'释放已积蓄的热量，让界内的冰融开。',needs:['boundary','charge'],thermal:true,seal:'fireball'}
};

const timberCards=['boundary','tether','join','lash','unlink','cleave'];
export function cardAvailable(id,flip,timber){
  return timber?timberCards.includes(id):!cards[id].timber&&(!cards[id].flip||flip);
}

export function emptyDraft(){
  return {steps:Object.fromEntries(Object.keys(phases).map(phase=>[phase,[]])),wait:6};
}

export function makeStep(id,timber=false){
  if(timber&&id==='boundary')return {id,shape:'plane'};
  if(timber&&id==='tether')return {id,target:'aim'};
  if(id==='boundary')return {id,shape:'circle',width:'narrow'};
  if(cards[id].thermal)return {id,strength:'steady'};
  return {id};
}

// Older journals have six timing rows. Fill the two new rows on every saved recipe
// before comparing drafts, observations and sealed spells.
export function restoreRecipe(recipe){
  if(recipe?.steps)for(const phase of ['enter','exit'])recipe.steps[phase]??=[];
  return recipe;
}

export function validDraft(draft,flip=false,timber=false){
  if(!waits.includes(draft?.wait)||!draft.steps)return false;
  if(Object.keys(draft.steps).length!==Object.keys(phases).length)return false;
  if(draft.trigger&&!['orb','slider'].includes(draft.trigger))return false;
  return Object.keys(phases).every(phase=>{
    const steps=draft.steps[phase];
    return Array.isArray(steps)&&steps.every(step=>{
      if(!Object.hasOwn(cards,step?.id)||!cardAvailable(step.id,flip,timber))return false;
      if(timber){
        const id=value=>value===undefined||(typeof value==='string'&&value.length<=24);
        if(step.id==='boundary')return Object.hasOwn(timberPlanes,step.shape);
        if(step.id==='join'||step.id==='lash')return id(step.first)&&id(step.second);
        if(step.id==='unlink')return id(step.connection);
        return id(step.target);
      }
      if(step.id==='join')return [step.first,step.second].every(id=>!id||flipMovers.includes(id));
      if(step.id==='unlink')return !step.connection||step.connection===flipConnection;
      const targets=flip?['orb','slider','area','clasp','pin']:['orb','slider','area','clasp','spare'];
      if(step.target&&!targets.includes(step.target))return false;
      if(step.id==='boundary')return Object.hasOwn(widths,step.width)&&Object.hasOwn(shapes,step.shape);
      return !cards[step.id].thermal||Object.hasOwn(strengths,step.strength);
    });
  });
}

export function recipeProblem(draft,known,timber=false){
  if(timber)return timberProblem(draft,known);
  const {steps}=draft;
  if(!Object.values(steps).some(row=>row.length))return '先从左页选一张显象卡，放到「按住」。';
  const prepared=new Set();
  for(const [phase,label] of Object.entries(phases)){
    if(!steps[phase].length)continue;
    if(phase==='arrival'&&!prepared.has('tether'))return '「抵达施法区」需要先用缘契牵引光球。';
    if(phase==='closed'&&!prepared.has('boundary'))return '先划界，才能在界线闭合时触发操作。';
    for(const step of steps[phase]){
      const {id,target}=step;
      const card=cards[id];
      const event=phase==='enter'||phase==='exit';
      if(event&&!prepared.has('boundary'))return '进界与离界需要先划界。';
      if(id==='join'||id==='unlink'){
        if(id==='join'){
          if(phase!=='release')return '把「结」放入「松手」。';
          if(!step.first||!step.second||step.first===step.second)return '为「结」选择两个不同的挂点。';
          if(known&&(!known.has(step.first)||!known.has(step.second)))return '先去庭院指认两个挂点。';
        }else{
          if(!['release','enter','exit','delay','closed'].includes(phase))return '选择断缘的时机，例如「松手」或「进界」。';
          if(!step.connection)return '选择要解除的连接。';
        }
        prepared.add(id);
        continue;
      }
      if(id==='push'){
        if(phase!=='closed')return '将推力放入「界线闭合」，让推送场留在原处。';
        if(!prepared.has('boundary'))return '先用范围和划界确定推送场。';
        continue;
      }
      if(card.thermal&&phase==='start')return `将「${card.label}」放入「沿途」或稍后的时机。`;
      if(!card.thermal&&phase!=='start')return `将「${card.label}」放入「按住」，才能在${label}前准备好。`;
      const missing=card.needs?.find(need=>!(need==='orb'&&target==='slider')&&!prepared.has(need));
      if(missing)return `「${card.label}」需要前面已有「${cards[missing].label}」。`;
      if(!card.thermal&&prepared.has(id))return `同一份术式已有「${card.label}」，调整它的位置即可。`;
      prepared.add(id);
    }
  }
  if(!['orb','boundary','tether','join','unlink'].some(id=>prepared.has(id)))return '放入「光球」，或放入「范围」后划界。';
  return '';
}

function timberProblem({steps},known){
  if(!steps.start.length&&!steps.release.length)return '先选卡片，放到「按住」或「松手」。';
  if(Object.entries(steps).some(([phase,row])=>!['start','release'].includes(phase)&&row.length))return '工坊使用「按住」和「松手」两个时机。';
  const initial=steps.start.map(step=>step.id);
  if(initial.some(id=>!['boundary','tether'].includes(id))||new Set(initial).size!==initial.length)return '「按住」可各放一张划界和牵引。';
  if(initial.includes('boundary')&&!steps.release.some(step=>step.id==='cleave'))return '切面闭合后需要「松手」切割。';
  const tether=steps.start.find(step=>step.id==='tether');
  if(known&&tether&&tether.target!=='aim'&&!known.has(tether.target))return '重新指认要牵引的木件，或选择「准星下的已指认木件」。';
  for(const step of steps.release){
    if(step.id==='cleave'){
      if(!initial.includes('boundary'))return '先在「按住」划出切面。';
    }else if(step.id==='join'||step.id==='lash'){
      const ends=[step.first,step.second];
      if(ends.some(id=>!id)||step.first===step.second)return '为连接选两个不同的实物。';
      if(ends.includes('grabbed')&&!tether)return '「正在牵引的木件」需要先放入牵引。';
      if(known&&ends.some(id=>id!=='grabbed'&&!known.has(id)))return '连接端已离场或尚未指认。请重选。';
    }else if(step.id==='unlink'){
      if(!step.connection)return '为断缘选择现场连接。';
    }else return '切割和连接操作放入「松手」。';
  }
  return '';
}

export function recipeSeal({steps}){
  if(steps.release.some(step=>step.id==='lash'))return 'flip';
  if(Object.values(steps).flat().some(step=>step.id==='heat'))return 'fireball';
  if(steps.along.some(step=>step.id==='cool'))return 'frostTrail';
  if(Object.values(steps).flat().some(step=>step.id==='cool'))return 'frostSpot';
  return 'compose';
}
import {flipConnection,flipMovers} from './flip-field.mjs';
