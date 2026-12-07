import {flipNames,flipMovers,flipPlates,flipIce,flipConnection,flipConnectionName} from './flip-field.mjs';
import {plateEdges,plateEffects,flipTargetName,ruleSlots} from './flip-rules.mjs';

const $=id=>document.getElementById(id);
function labeled(ids,known){
  return Object.fromEntries(ids.filter(id=>known.has(id)).map(id=>[id,flipNames[id]]));
}

export function createFlipRuleBook({rules,bench,prepare,photos}){
  const fields={
    source:$('flipRuleSource'),plate:$('flipRulePlate'),edge:$('flipRuleEdge'),
    effect:$('flipRuleEffect'),target:$('flipRuleTarget'),slot:$('flipRuleSlot')
  };
  for(const [key,select] of Object.entries(fields)){
    select.onchange=()=>{rules.edit(key,select.value);refresh();};
  }
  $('flipRuleNew').onclick=()=>{rules.resetDraft();refresh();fields.source.focus();};
  $('flipRuleForm').onsubmit=event=>{
    event.preventDefault();
    if(!rules.problem())prepare({...rules.draft});
  };

  function refresh(){
    const live=rules.active();
    const selection={
      source:labeled(flipMovers,bench.known),plate:labeled(flipPlates,bench.known),
      edge:plateEdges,effect:plateEffects,
      target:ruleTargets(),slot:Object.fromEntries(ruleSlots.map(id=>[
        id,live.some(rule=>rule.slot===id)?'替换规则 '+id:'规则 '+id
      ]))
    };
    for(const [key,select] of Object.entries(fields)){
      const placeholder=key==='slot'?'使用空位':'请选择';
      select.replaceChildren(new Option(placeholder,''),...Object.entries(selection[key]).map(([id,label])=>new Option(label,id)));
      select.value=rules.draft[key] in selection[key]?rules.draft[key]:'';
    }
    const problem=rules.problem(),copy=rules.draft.effect==='heat'?'回庭院蓄热后松手，压板随后按所选时机触发。':
      rules.draft.effect==='cool'?'回庭院瞄准要降温的水面，松手布下规则。':
      '回庭院点左键布下规则。连接可在之后重新系上。';
    $('flipRuleStatus').textContent=problem||copy;
    $('flipRuleTry').disabled=!!problem;
    $('flipActiveRules').replaceChildren(...live.map(renderRule));
    const history=$('flipRuleHistory');
    history.hidden=!rules.notes.length;
    history.querySelector('ol').replaceChildren(...[...rules.notes].reverse().map(note=>{
      const item=document.createElement('li');item.textContent=note;return item;
    }));
  }

  function ruleTargets(){
    switch(rules.draft.effect){
      case 'unlink':return flipMovers.every(id=>bench.known.has(id))?{[flipConnection]:flipConnectionName}:{};
      case 'heat':return labeled(flipIce,bench.known);
      case 'cool':return {water:flipTargetName('water')};
      default:return {};
    }
  }

  function renderRule(rule){
    const node=document.createElement('article'),header=document.createElement('header'),status=document.createElement('small');
    node.className='flip-rule-card';node.dataset.ruleSlot=rule.slot;
    status.textContent=rule.effect==='heat'&&rule.heat<.04?'热量已用完':rule.count?'已触发 '+rule.count+' 次':'等待触发';
    const remove=document.createElement('button');
    remove.type='button';remove.textContent='撤除';remove.setAttribute('aria-label','撤除规则 '+rule.slot);
    remove.onclick=()=>{rules.remove(rule.slot);refresh();};
    header.append(status,remove);node.append(header);
    const summary=document.createElement('p');
    summary.className='flip-rule-summary';
    summary.textContent=`${flipNames[rule.source]}在${flipNames[rule.plate]}${plateEdges[rule.edge]}，${plateEffects[rule.effect]}作用于${flipTargetName(rule.target)}。`;
    node.append(summary);
    const terms=document.createElement('div');terms.className='flip-rule-terms';
    for(const [heading,label,imageId] of [
      ['触发物',flipNames[rule.source],rule.source],['压板',flipNames[rule.plate],rule.plate],
      ['时机',plateEdges[rule.edge]],['操作',plateEffects[rule.effect]],
      ['作用对象',flipTargetName(rule.target),rule.target]
    ]){
      const cell=document.createElement('div'),name=document.createElement('span'),value=document.createElement('b');
      name.textContent=heading;value.textContent=label;
      if(photos[imageId]){
        const image=new Image();image.alt='';image.src=photos[imageId];value.prepend(image);
      }
      cell.append(name,value);terms.append(cell);
    }
    node.append(terms);return node;
  }
  return {refresh};
}
