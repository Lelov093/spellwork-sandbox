import {T,V} from '../lab.mjs';
import {flipNames,flipMovers,flipPlates,flipIce,flipConnection,flipConnectionName} from './flip-field.mjs';

export const plateEdges={down:'压下时',up:'抬起时'};
export const plateEffects={unlink:'断缘',heat:'放热',cool:'降温'};
export const ruleSlots=['1','2'];
export const emptyPlateRule=()=>({source:'',plate:'',edge:'',effect:'',target:'',slot:''});
export function flipTargetName(id){
  if(id===flipConnection)return flipConnectionName;
  if(id==='water')return '施法时圈定的水面';
  return flipNames[id]??'';
}

function targetValid(effect,target){
  if(effect==='unlink')return target===flipConnection;
  if(effect==='heat')return flipIce.includes(target);
  return effect==='cool'&&target==='water';
}

function complete(rule){
  return !!rule&&flipMovers.includes(rule.source)&&flipPlates.includes(rule.plate)
    &&Object.hasOwn(plateEdges,rule.edge)&&Object.hasOwn(plateEffects,rule.effect)
    &&targetValid(rule.effect,rule.target);
}

export function createPlateRules({bench,saved,changed,trigger}){
  const slots=new Map(),notes=Array.isArray(saved?.notes)?saved.notes.filter(note=>typeof note==='string').slice(-8):[];
  let draft={...emptyPlateRule()};
  for(const key of Object.keys(draft))if(typeof saved?.draft?.[key]==='string')draft[key]=saved.draft[key];
  for(const entry of Array.isArray(saved?.rules)?saved.rules:[]){
    if(!complete(entry)||!ruleSlots.includes(entry.slot))continue;
    if(!Array.isArray(entry.point)||entry.point.length!==3||!entry.point.every(Number.isFinite))continue;
    slots.set(entry.slot,{...entry,baseline:null,frames:0,
      heat:Number.isFinite(entry.heat)?T.MathUtils.clamp(entry.heat,0,1):0,
      count:Number.isSafeInteger(entry.count)&&entry.count>=0?entry.count:0,note:typeof entry.note==='string'?entry.note:''});
  }
  function problem(rule=draft){
    if(!complete(rule))return '选择触发物、压板、时机、操作和作用对象。';
    if(!bench.known.has(rule.source)||!bench.known.has(rule.plate))return '先在庭院指认触发物和压板。';
    if(rule.effect==='heat'&&!bench.known.has(rule.target))return '先在庭院指认受热的冰件。';
    if(rule.effect==='unlink'&&!flipMovers.every(id=>bench.known.has(id)))return '先指认滑块和配重。';
    if(!ruleSlots.includes(rule.slot)&&slots.size>=ruleSlots.length)return '请选择要替换的规则，或撤除其中一条。';
    return '';
  }
  function edit(key,value){
    draft[key]=value;
    if(key==='effect'&&!targetValid(value,draft.target))draft.target=value==='cool'?'water':'';
    changed();
  }
  function resetDraft(){draft=emptyPlateRule();changed();}
  function install(rule,heat,point){
    if(problem(rule))return false;
    const slot=ruleSlots.includes(rule.slot)?rule.slot:ruleSlots.find(id=>!slots.has(id));
    slots.set(slot,{...rule,slot,heat,point:point.toArray(),baseline:bench.pressedAt(rule.source,rule.plate),
      frames:0,count:0,note:''});
    draft={...rule,slot:''};changed();return true;
  }
  function step(){
    for(const entry of slots.values()){
      const down=bench.pressedAt(entry.source,entry.plate);
      if(entry.baseline===null){entry.baseline=down;continue;}
      if(down===entry.baseline){entry.frames=0;continue;}
      if(++entry.frames<2)continue;
      entry.frames=0;entry.baseline=down;
      if((entry.edge==='down')!==down)continue;
      const sceneNote=trigger(entry,V(...entry.point));
      const source=flipNames[entry.source],plate=flipNames[entry.plate];
      entry.note=(down?source+'压下'+plate:source+'离开'+plate+'，压板抬起')+' → '+sceneNote;
      entry.count++;
      notes.push(entry.note);if(notes.length>8)notes.shift();
      changed();
    }
  }
  const active=()=>ruleSlots.map(id=>slots.get(id)).filter(Boolean);
  return {
    problem,edit,resetDraft,install,step,active,notes,
    get draft(){return draft;},
    remove(slot){if(slots.delete(slot))changed();},
    clear(){slots.clear();draft.slot='';changed();},
    snapshot:()=>({
      draft,notes,rules:active().map(({baseline,frames,...rule})=>rule)
    })
  };
}
