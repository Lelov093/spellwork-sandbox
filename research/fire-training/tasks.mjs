import {V} from '../lab.mjs';
import {trainingTasks} from './progress.mjs';

export const glacierTask={id:'glacier',title:'融尽巨冰',label:'巨冰'};

export function taskTracking(state){
  const next=trainingTasks.find(task=>!task.done(state));
  const tracked=state.trackedTask===null?null:trainingTasks.find(task=>task.id===state.trackedTask&&!task.done(state))??next;
  return {next,tracked};
}

export function taskPrerequisite(task,next){
  return next&&trainingTasks.indexOf(next)<trainingTasks.indexOf(task)?next:null;
}

export function createTrainingGuidance({state,yard,beacon,lift,arch}){
  const cartMark=V(),cartOffset=V(0,1.18,0),crossing=V(yard.line,.65,yard.cart.translation().z);
  const claspMark=V(),claspOffset=V(0,.22,0),glacierMark=V(5.1,2,-7.75);
  const points={
    chest:()=>yard.chestAt,
    cart:()=>cartMark.copy(yard.cart.translation()).add(cartOffset),
    beacon:()=>beacon.aimMark,
    lift:()=>lift.mark,
    arch:()=>arch.mark,
    glacier:()=>glacierMark
  };
  const places=[...trainingTasks,glacierTask].map(task=>({...task,point:points[task.id]}));

  function step(task,eye,archBlock){
    const point=points[task.id]();
    const distance=Math.hypot(eye.x-point.x,eye.z-point.z);
    const at=(status,instruction,position=point,label=task.label)=>({status,instruction,point:position,label});

    switch(task.id){
      case 'chest': {
        if(yard.chestReady()){
          const reachable=eye.distanceTo(yard.chestAt)<3.1;
          return at('取出木匣',reachable?'按 E 取出木匣':'靠近石台，按 E 取出木匣');
        }
        if(distance>5)return at('前往目标','前往木匣所在的石台');
        const left=yard.targets.get('claspL'),right=yard.targets.get('claspR');
        const clasp=left.collider?left:right,opened=Number(!left.collider)+Number(!right.collider);
        return {...at('融开冰扣',`按住左键，融开剩下的冰扣（${opened}/2）`,claspMark.copy(clasp.center).add(claspOffset),clasp.label),target:clasp};
      }
      case 'cart':
        if(yard.rolling)return at('等待运料车','沿轨道观察运料车越过白线',crossing,'轨道白线');
        if(distance>5)return at('前往目标','前往石台后方的运料轨道');
        return at('解冻运料车','融断粗冰颈，或融开两只冰脚');
      case 'beacon': {
        if(beacon.lit)return at('等待火势稳定','主柴已起火，收手观察灯焰');
        const {tinder,kindlingL,kindlingR}=state.fuels;
        if(kindlingL?.burning||kindlingR?.burning)return at('引燃主柴','让细柴把火传到主柴，也可继续给主柴加热');
        if(tinder?.burning)return at('引燃细柴','让引火絮点燃旁边的细柴');
        if(distance>11)return at('前往目标','前往沟边，找到对岸的山口引航灯');
        return at('点燃引火絮','瞄准灯盆前沿的引火絮，可隔沟投火弹或沿石板道走近');
      }
      case 'lift': {
        if(state.lift.phase==='rising')return at('等待运送','双销已抬，等待运料车升到上层');
        const left=lift.meter(0).raised,right=lift.meter(1).raised;
        if(left&&right)return at('等待配重接手','双销已抬，等待运料车就位');
        if(left||right){
          const cold=lift.targets.get(left?'furnaceR':'furnaceL');
          return at('抬起另一根锁销',left?'趁左炉还有余温，给右炉加热':'趁右炉还有余温，给左炉加热',cold.center,cold.label);
        }
        if(distance>7)return at('前往目标','前往运料轨道末端的双炉升降台');
        return at('点热双炉','给左右两个受热盘加热，让两根锁销同时抬起');
      }
      case 'arch':
        if(archBlock)return at('清理门沿','融开挡路的冰沿，再亲自穿过拱门',archBlock,'挡路的冰沿');
        if(distance>6)return at('前往目标','沿庭院东侧前往冰封拱门');
        return at('打通门洞','融出能通行的门洞，再亲自走到观测台');
    }
  }

  return {places,step,glacierMark};
}
