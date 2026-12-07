import {createRecipeDrag} from './recipe-drag.mjs';

const $=id=>document.getElementById(id);

export function createSpellBook({phases,operations,recipeProblem,observationLabel,title,slot,ready,tryCast,packageCast,
  unavailable=()=>'',shared=false}){
  const draft=Object.fromEntries(Object.keys(phases).map(phase=>[phase,[]]));
  const learned=new Set(),observations=new Map();
  const palette=$('fireballOperations'),rows=$('fireballRules'),trial=$('tryFireball'),pack=$('packageFireball');
  let selected=null,revision=0,tested=-1,packaged=-1;
  const drag=createRecipeDrag(rows,(id,phase,hit)=>move(id,phase,hit.closest('[data-operation]')?.dataset.operation));

  function card(id,placed=false){
    const op=operations[id],button=document.createElement('button');
    button.type='button';button.className='operation';button.dataset.operation=id;
    button.textContent=placed?op.label:op.law+' · '+op.label;
    button.disabled=!learned.has(op.law);
    button.setAttribute('aria-pressed',String(selected===id));
    button.onclick=()=>{
      selected=selected===id?null:id;
      for(const control of $('constructionPage').querySelectorAll('[data-operation]')){
        control.setAttribute('aria-pressed',String(control.dataset.operation===selected));
      }
    };
    if(!button.disabled)drag.bind(button,id);
    return button;
  }

  function move(id,phase,before){
    if(!Object.hasOwn(operations,id)||!learned.has(operations[id].law)||id===before)return;
    const proposed=structuredClone(draft);
    for(const key of Object.keys(phases))proposed[key]=proposed[key].filter(item=>item!==id);
    const list=proposed[phase],position=list.indexOf(before);
    list.splice(position<0?list.length:position,0,id);
    if(Object.keys(phases).some(key=>proposed[key].join()!==draft[key].join())){
      Object.assign(draft,proposed);revision++;
    }
    selected=null;refresh();
    rows.querySelector('[data-phase="'+phase+'"] [data-operation="'+id+'"]')?.focus({preventScroll:true});
  }

  function refresh(){
    drag.cancel();
    $('recipeTitle').textContent=title+(shared&&packaged===revision?'':'草稿');
    trial.onclick=()=>{if(!unavailable()&&!recipeProblem(draft))tryCast(structuredClone(draft),revision);};
    pack.onclick=()=>{
      if(tested!==revision||unavailable()||recipeProblem(draft))return;
      packaged=revision;packageCast(structuredClone(draft));
    };
    palette.replaceChildren();
    for(const law of ['界阈','缘契','流变'].filter(law=>Object.values(operations).some(op=>op.law===law))){
      const group=document.createElement('section'),title=document.createElement('h4');
      group.className='operation-group';title.textContent=law;group.append(title);
      for(const [id,op] of Object.entries(operations))if(op.law===law)group.append(card(id));
      palette.append(group);
    }
    rows.replaceChildren();
    for(const [phase,label] of Object.entries(phases)){
      const row=document.createElement('div'),name=document.createElement('button'),list=document.createElement('div');
      row.className='rule-row';row.dataset.phase=phase;
      name.type='button';name.className='rule-phase';name.textContent=label;
      name.setAttribute('aria-label','放入'+label);name.onclick=()=>move(selected,phase);
      list.className='rule-operations';
      list.onclick=event=>{
        if(event.target.closest('button'))return;
        move(selected,phase);
      };
      for(const id of draft[phase]){
        const entry=document.createElement('div'),remove=document.createElement('button');
        entry.className='rule-entry';remove.type='button';remove.className='remove-operation';remove.textContent='移除';
        remove.setAttribute('aria-label','移除'+operations[id].label);
        remove.onclick=()=>{
          draft[phase]=draft[phase].filter(item=>item!==id);
          if(selected===id)selected=null;
          revision++;refresh();rows.querySelector('[data-phase="'+phase+'"] .rule-phase').focus({preventScroll:true});
        };
        entry.append(card(id,true),remove);list.append(entry);
      }
      row.append(name,list);rows.append(row);
    }
    const problem=unavailable()||recipeProblem(draft),verified=tested===revision;
    trial.disabled=!!problem;pack.disabled=!!problem||!verified;
    pack.textContent=(packaged===revision?'已封装到 ':'封装到 ')+slot+' 号槽';
    const verifiedText=packaged===revision?(shared?'已试放 · 已封装到 '+slot+' 号槽':'试放成功。'):
      verified?'试放成功，可封装到 '+slot+' 号槽。':ready;
    $('fireballRecipeStatus').textContent=problem||verifiedText;
    const results=$('fireballObservations');results.hidden=observations.size===0;results.replaceChildren();
    for(const [label,summary] of observations){
      const entry=document.createElement('p'),name=document.createElement('strong');
      name.textContent=label;entry.append(name,'　'+summary);results.append(entry);
    }
  }

  return {
    refresh,
    learn(law){learned.add(law);},
    observe(recipe,version,summary){
      observations.set(observationLabel(recipe),summary);
      if(version===revision)tested=revision;
    },
    get verified(){return tested===revision;},
    get sealed(){return packaged>=0;},
    status:()=>({learned:[...learned],draft:structuredClone(draft),tested:tested===revision})
  };
}
