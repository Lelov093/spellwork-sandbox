import {availableUpgrades,canPurchase,points,trainingTasks,upgradeCategories,upgrades} from './progress.mjs';
import {taskPrerequisite,taskTracking} from './tasks.mjs';

const $=id=>document.getElementById(id);

export function createJournal({state,knows,buy,track,describeStep,construction}){
  const tabs={research:$('researchTab'),tasks:$('tasksTab')};
  const panels={research:$('researchPage'),tasks:$('tasksPage')};
  if(construction){
    tabs.construction=$('constructionTab');tabs.construction.hidden=false;
    panels.construction=$('constructionPage');tabs.research.hidden=tabs.tasks.hidden=true;
  }
  const trackButton=$('trackTask');
  let page='research',viewedTask=null;
  const choices=new Map();

  for(const category of upgradeCategories){
    const card=document.createElement('section'),heading=document.createElement('h3');
    card.className='skill-card';card.dataset.category=category.id;
    heading.textContent=category.title;card.append(heading);
    for(const u of upgrades.filter(upgrade=>upgrade.category===category.id)){
      const button=document.createElement('button'),row=document.createElement('span');
      const title=document.createElement('strong'),amount=document.createElement('b');
      const note=document.createElement('small'),requirement=document.createElement('small');
      button.type='button';button.dataset.id=u.id;
      row.className='skill-row';title.textContent=u.title;note.textContent=u.note;
      requirement.className='skill-condition';row.append(title,amount);button.append(row,note,requirement);
      button.onclick=()=>{
        if(!buy(u))return;
        refreshResearch();
        if(document.activeElement===document.body){
          (card.querySelector('button:enabled')??tabs.research).focus({preventScroll:true});
        }
      };
      card.append(button);choices.set(u.id,{button,amount,requirement});
    }
    $('choices').append(card);
  }

  const taskRows=trainingTasks.map(task=>{
    const item=document.createElement('li'),button=document.createElement('button');
    const label=document.createElement('strong'),status=document.createElement('small');
    label.textContent=task.title;button.type='button';button.dataset.task=task.id;
    button.onclick=()=>{viewedTask=task;refreshTasks();};
    button.append(label,status);item.append(button);$('taskList').append(item);
    return {task,button,status};
  });

  function refreshResearch(entries){
    const balance=points(state),available=new Set(availableUpgrades(state));
    $('points').textContent='可用成长点 '+balance;
    if(entries){
      const paragraphs=entries.map(entry=>{const p=document.createElement('p');p.textContent=entry;return p;});
      $('record').replaceChildren(...paragraphs);
    }
    for(const u of upgrades){
      const {button,amount,requirement}=choices.get(u.id),known=knows(u.id),open=available.has(u);
      let reason='';
      if(!known){
        if(!open)reason='完成「'+trainingTasks[u.stage-1].title+'」后开放';
        else if(u.requires&&!knows(u.requires))reason='需先研习「'+upgrades.find(item=>item.id===u.requires).title+'」';
        else if(balance<u.cost)reason='还差 '+(u.cost-balance)+' 点';
      }
      button.disabled=known||!open||!canPurchase(state,u);
      button.dataset.state=known?'learned':open?'open':'locked';
      amount.textContent=known?(state.bought.includes(u.id)?'已习得':'试用中'):u.cost+' 点';
      requirement.textContent=reason;requirement.hidden=!reason;
    }
  }

  function refreshTasks(){
    const {next,tracked}=taskTracking(state);
    viewedTask??=tracked??next??trainingTasks[0];
    const completed=trainingTasks.filter(task=>task.done(state)).length;
    $('taskCount').textContent=completed+' / '+trainingTasks.length+' 已完成';
    for(const {task,button,status} of taskRows){
      const locked=taskPrerequisite(task,next),done=task.done(state);
      status.textContent=done?'已完成':task===tracked?(locked?'待解锁 · 追踪中':'追踪中'):locked?'待解锁':'可进行';
      button.dataset.state=done?'done':locked?'locked':'open';
      button.classList.toggle('tracked',task===tracked);
      if(task===viewedTask)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
    }

    const done=viewedTask.done(state),required=taskPrerequisite(viewedTask,next);
    $('taskDetailTitle').textContent=viewedTask.title;
    $('taskDetailState').textContent=done?'已完成':required?'待解锁':'可进行';
    $('taskPlace').textContent=viewedTask.label;
    $('taskReward').textContent=viewedTask.reward+' 成长点';
    trackButton.hidden=$('taskNext').hidden=done;
    if(done)return;
    const step=describeStep(required??viewedTask);
    $('taskStepTitle').textContent=required?'先完成「'+required.title+'」':step.status;
    $('taskStep').textContent=step.instruction;
    trackButton.textContent=tracked===viewedTask?'取消追踪':required?'提前追踪':'追踪任务';
    trackButton.classList.toggle('subtle',tracked===viewedTask);
  }

  trackButton.onclick=()=>{
    if(viewedTask.done(state))return;
    track(taskTracking(state).tracked===viewedTask?null:viewedTask.id);
    refreshTasks();
  };

  function show(view,selectTracked=false){
    page=view;
    for(const key of Object.keys(tabs)){
      const selected=key===view;
      tabs[key].setAttribute('aria-selected',String(selected));tabs[key].tabIndex=selected?0:-1;
      panels[key].hidden=!selected;
    }
    if(view==='tasks'){
      if(selectTracked)viewedTask=null;
      refreshTasks();
    }
    if(view==='construction')construction.refresh();
    tabs[view].focus({preventScroll:true});
  }

  for(const [key,tab] of Object.entries(tabs)){
    tab.onclick=()=>show(key);
    tab.onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      if(construction)return;
      show(event.key==='Home'?'research':event.key==='End'?'tasks':key==='research'?'tasks':'research');
    };
  }
  $('journal').addEventListener('keydown',event=>{
    if(event.key!=='Tab')return;
    const buttons=[...$('journal').querySelectorAll('button:enabled')].filter(button=>button.tabIndex>=0&&button.getClientRects().length);
    const end=event.shiftKey?buttons.at(0):buttons.at(-1);
    if(document.activeElement===end){
      event.preventDefault();(event.shiftKey?buttons.at(-1):buttons.at(0)).focus();
    }
  });

  return {show,refreshResearch,refreshTasks,get page(){return page;}};
}
