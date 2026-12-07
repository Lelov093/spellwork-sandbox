import {T,V} from '../lab.mjs';
import {buildCanal,canalSite,iceLevel,waterLevel} from './canal-field.mjs';
import {createFireballDelivery} from './fireball-delivery.mjs';
import {createLessonEffects} from './fireball-lesson-effects.mjs';
import {arrivedFireball,executePhase,operations as fireballOperations} from './fireball-rules.mjs';
import {drawSeal} from './seals.mjs';
import {createSpellBook} from './spell-book.mjs';

const $=id=>document.getElementById(id);
const {north,south,x,spawn}=canalSite;
const phases={release:'松手',closed:'界线闭合'};
const operations={area:fireballOperations.area,cool:{law:'流变',label:'降温'}};
const recipeProblem=recipe=>recipe.release.join()!=='area'?'在「松手」放入圈定施法区。':
  recipe.closed.join()!=='cool'?'在「界线闭合」放入降温。':'';
const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value;};

export function createCanalPractice({scene,world,sky,iceMap,texture,camera,trace,effects,cue,hint,resume,relocate,redraw,shared=false}){
  const field=buildCanal(scene,world,sky,iceMap);
  const visuals=createLessonEffects(scene,texture,.30),delivery=createFireballDelivery(scene,trace);
  const fireSlot=$('fireballSlot'),iceSlot=$('freezeSlot');
  const chapter=$('fireballChapter'),title=$('fireballTitle'),instruction=$('fireballInstruction'),readout=$('fireballReadout');
  if(!shared){drawSeal(fireSlot.querySelector('canvas'),'fireball');drawSeal(iceSlot.querySelector('canvas'),'freeze');}
  const path=new Set(),broken=new Set(),steam=[];
  const grabDir=V(),grabEye=V();
  const firstLook=V(x,waterLevel,6.51);
  let stage='learn',equipped='freeze',prepared=null,packaged=null,domain=null,held=false;
  let lastBank='south',repairFrom=null,repairWalk=false,submergedFor=0,falls=0,lastDelivery=null,meltedCount=0,bankX=x;

  const book=createSpellBook({phases,operations,recipeProblem,observationLabel:()=>'冻结术',title:'冻结术',slot:4,shared,
    unavailable:()=>shared&&stage==='learn'?'先到水渠完成划界与降温练习。':'',
    ready:'到水渠试放。划界闭合后，观察界内水面结冰。',
    tryCast(recipe,revision){prepared={recipe,revision};equipped='freeze';syncSlots();resume();},
    packageCast(recipe){
      packaged=recipe;equip('freeze');
      if(stage==='build')stage='cross';
      resume();hint('冻结术已封装到 4 号槽');
    }
  });
  book.learn('界阈');
  $('fireballGuide').hidden=false;
  if(!shared){fireSlot.onclick=()=>equip('fireball');iceSlot.onclick=()=>equip('freeze');}

  function syncSlots(){
    if(shared)return;
    fireSlot.hidden=iceSlot.hidden=!packaged;
    fireSlot.setAttribute('aria-pressed',String(!!packaged&&equipped==='fireball'));
    iceSlot.setAttribute('aria-pressed',String(!!packaged&&equipped==='freeze'));
  }
  function equip(spell){
    if(!packaged)return;
    cancel();equipped=spell;
    if(spell==='freeze')prepared={recipe:packaged,revision:null};
    syncSlots();cue('equip');
  }
  function planePoint(forward,y){
    if(forward.y>=-.024)return null;
    const distance=(y-camera.position.y)/forward.y;
    return distance>.1&&distance<13?camera.position.clone().addScaledVector(forward,distance):null;
  }
  function areaObstructed(point,forward){
    const obstacle=trace(camera.position,forward,camera.position.distanceTo(point)-.10);
    return !!obstacle&&obstacle.target!==field.ice;
  }
  function aimWater(forward){
    const point=planePoint(forward,iceLevel);
    return point&&field.contains(point.x,point.z)&&!areaObstructed(point,forward)?point:null;
  }
  function begin(forward,mana){
    if(equipped==='fireball'){
      if(mana>=8)return true;
      hint('魔力不足，等魔力恢复');return false;
    }
    if(stage!=='learn'&&!prepared){hint('按 J 构筑冻结术，点击「试放」');return false;}
    if(domain?.busy||domain?.drawing&&domain.progress<1){hint('等这一次施法完成');return false;}
    const point=planePoint(forward,iceLevel);
    if(!point||!field.contains(point.x,point.z)){hint('先将准星指向水面或冰面');return false;}
    if(areaObstructed(point,forward)){hint('施法区被岸边的物件挡住了');return false;}
    point.y=iceLevel+.004;
    const lesson=stage==='learn';
    domain={center:point,radius:lesson?.68:1.10,maxRadius:lesson?1.04:2.70,progress:0,closedFor:-1,
      drawing:false,busy:false,resized:false,cast:lesson?null:prepared};
    grabDir.copy(forward);grabEye.copy(camera.position);held=true;
    return true;
  }
  function resizeBoundary(forward){
    if(!domain.resized&&grabDir.dot(forward)>.99999&&grabEye.distanceToSquared(camera.position)<.0007)return;
    const edge=planePoint(forward,iceLevel);
    if(edge){
      domain.radius=T.MathUtils.clamp(Math.hypot(edge.x-domain.center.x,edge.z-domain.center.z),.47,domain.maxRadius);
      domain.resized=true;
    }
  }
  function releaseBoundary(forward){
    if(!held)return;
    resizeBoundary(forward);held=false;
    if(domain.cast)executePhase(domain.cast.recipe,'release',{area:()=>{domain.drawing=true;}});
    else domain.drawing=true;
  }
  function cancel(){if(held){held=false;domain=null;}}

  function cool(area){
    area.busy=field.cool(area.center,area.radius,changed=>{
      area.busy=false;
      const frozen=changed.filter(field.isFrozen);
      if(!frozen.length){hint('这片水面已结冰。换一个有水的落点再试');return;}
      if(!area.cast){
        book.learn('流变');stage='build';$('bookButton').hidden=false;hint('习得降温　·　J 打开研究手记');
      }else if(area.cast.revision!==null){
        book.observe(area.cast.recipe,area.cast.revision,'界内水面结成承重冰。可用火球加热同一片冰。');
        if(stage==='build'&&book.verified)hint('试放成功　·　J 返回手记封装');
      }
      if(stage==='repair'&&frozen.some(id=>broken.has(id))){
        stage='return';hint('踩过新补的冰，走到另一岸');
      }
      effects.burst(area.center,{count:11,size:.50,color:0xb9f0ff});cue('charged',area.center);redraw();
    });
    if(area.busy)effects.burst(area.center,{count:14,size:.75,color:0xa5e9ff});
  }

  function action(){
    if(stage==='learn'){
      if(domain?.progress!==1){hint('等亮线闭合，再按 E 降温');return;}
      if(!domain.busy)cool(domain);
      return;
    }
    if(stage==='collect'){
      const sample=field.sampleAt;
      if(lastBank!=='north'||Math.hypot(camera.position.x-sample.x,camera.position.z-sample.z)>1.75){hint('走到对岸木匣旁再取样');return;}
      stage='melt';cue('dock',sample);effects.burst(sample,{count:14,size:.62,color:0xffdc99});
      hint('已取回样本　·　转身瞄准刚才走过的冰路中段');
      return true;
    }
  }
  function receiveHeat(strength,point,bank=lastBank){
    if(!field.contains(point.x,point.z)||Math.abs(point.y-iceLevel)>.70)return false;
    const vapour=new T.Sprite(new T.SpriteMaterial({map:texture,color:0xdaeaf3,transparent:true,opacity:.59,depthWrite:false}));
    vapour.position.set(point.x,iceLevel+.16,point.z);vapour.scale.setScalar(.48);scene.add(vapour);
    steam.push({vapour,age:0});
    return field.melt(point,strength,changed=>{
      const melted=changed.filter(id=>!field.isFrozen(id));meltedCount+=melted.length;
      if(melted.length)redraw();
      if(!['melt','repair','return'].includes(stage))return;
      if(!melted.some(id=>path.has(id))){
        hint(melted.length?'瞄准刚才踩过的冰路中段，融出缺口':'瞄准承重冰面，蓄足热量再松手');return;
      }
      if(stage==='melt')repairFrom=bank;
      for(const id of melted)broken.add(id);
      stage='repair';repairWalk=false;hint('缺口露出水面了　·　按 4 补冻');
    });
  }
  function releaseFireball(power,tip,direction,center,normal){
    const bank=lastBank;
    const bolt=delivery.launch(arrivedFireball,power,tip,direction,center,normal,{
      emit(strength,_phase,point){
        effects.burst(point,{count:19,size:1.16,color:0xffbc79});
        if(!receiveHeat(strength,point,bank))hint('让火球抵达水渠的冰面');
      },
      blocked(){hint('热球途中受阻，换一个能直视冰面的角度');}
    });
    lastDelivery=bolt.report;
    return bolt;
  }

  function returnToBank(bank=lastBank){
    lastBank=bank;
    cancel();submergedFor=0;repairWalk=false;
    if(stage==='cross')path.clear();
    const position=V(bankX,spawn[1],lastBank==='south'?spawn[2]:north-.49);
    const target=V(bankX,waterLevel,lastBank==='south'?firstLook.z:(north+south)/2);
    relocate(position,target);
  }
  function step(dt,position,grounded){
    const id=field.indexAt(position.x,position.z),foot=position.y-.84;
    if(id>=0&&foot<waterLevel-.22){
      submergedFor+=dt;
      if(submergedFor>.29){falls++;returnToBank();hint('这里仍是水面，已返回岸边');return;}
    }else submergedFor=0;
    const repairing=stage==='repair'||stage==='return';
    if(id<0&&position.z>north&&position.z<south){
      if(stage==='cross')path.clear();
      if(repairing)repairWalk=false;
    }
    if(!grounded)return;
    if(id>=0&&Math.abs(foot-iceLevel)<.075&&field.hasIce(position.x,position.z)){
      if(stage==='cross')path.add(id);
      if(repairing&&broken.has(id))repairWalk=true;
    }
    const bank=position.z<north-.20?'north':position.z>south+.20?'south':null;
    if(!bank)return;
    lastBank=bank;
    if(stage==='cross'){
      if(bank==='south')path.clear();
      else if(path.size){stage='collect';cue('charged');}
    }
    if(repairing){
      if(bank===repairFrom)repairWalk=false;
      else if(repairWalk){stage='done';cue('charged');hint('试练完成　·　亲自走通了补冻后的冰路');}
    }
  }
  function guidance(){
    if(held)return ['界阈 · 圈定水面','移动准星调整圈的大小，松手开始描线。'];
    if(domain?.drawing&&domain.progress<1)return ['界阈 · 描线闭合','亮线沿水面描过一圈。'];
    if(domain?.busy)return ['流变 · 降温','观察圈内的水结霜，逐渐冻成能踩的冰。'];
    switch(stage){
      case 'learn':return domain?.progress===1?['流变 · 降温','界线已闭合。按 E 降温，观察水变成冰。']:
        ['界阈 · 圈定水面','瞄准水面按住左键定圆心，移动准星调整大小，松手闭合。'];
      case 'build':return ['构筑冻结术',book.verified?'试放成功。按 J 回手记，封装到 4 号槽。':
        prepared?'在有水的位置画一个圈，界线闭合后会自动降温。':'按 J 打开研究手记，从空白草稿构筑冻结术。'];
      case 'cross':return ['铺出冰路','在水面中间圈出能连到两岸的范围。冰结实后，沿冰路走到对岸。'];
      case 'collect':return ['取回样本','走到对岸的木匣旁，按 E 取样。'];
      case 'melt':return ['火球术 · 融开一段','转身，按 3 切换火球术。瞄准冰路中段蓄热，松手融出缺口。'];
      case 'repair':return ['冻结术 · 补冻','按 4 切换冻结术，圈住露出的水面，让新冰接上两边。'];
      case 'return':return ['走过补好的冰路','踏过缺口处新结的冰，走到另一岸。露水的位置还可以继续补冻。'];
      case 'done':return ['冻水过渠 · 完成','你已走过补冻后的冰路。可以继续实验。'];
    }
  }
  function update({active,dt,clock,forward,showGuide=true}){
    if(active&&domain){
      if(held)resizeBoundary(forward);
      else if(domain.drawing&&domain.progress<1){
        domain.progress=Math.min(1,domain.progress+dt/.83);
        if(domain.progress===1){
          domain.closedFor=0;
          const join=domain.center.clone().add(V(domain.radius,0,0));
          effects.burst(join,{count:12,size:.49,color:0xacf3ff});cue('charged',join);
          if(domain.cast)executePhase(domain.cast.recipe,'closed',{cool:()=>cool(domain)});
        }
      }else if(domain.closedFor>=0)domain.closedFor+=dt;
    }
    const mark=domain&&(held||domain.progress<1||domain.busy||stage==='learn'||domain.closedFor<1.85)?domain:null;
    visuals.drawBoundary(mark?.center,mark?.radius??0,mark?.progress??0,mark?.closedFor??-1);
    for(let i=steam.length-1;i>=0;i--){
      const puff=steam[i];puff.age+=active?dt:0;
      puff.vapour.position.y+=active?dt*.39:0;puff.vapour.scale.setScalar(.48+puff.age*.80);
      puff.vapour.material.opacity=.59*(1-Math.min(1,puff.age/.91));
      if(puff.age>=.91){scene.remove(puff.vapour);puff.vapour.material.dispose();steam.splice(i,1);}
    }
    field.draw(clock);
    if(!showGuide)return;
    const [heading,help]=guidance();
    $('fireballHeatMeter').hidden=true;
    setText(chapter,'冻水过渠');setText(title,heading);setText(instruction,help);
    setText(readout,field.status().frozenCount?'浅蓝为冰面，深蓝为仍可流动的水面。':'');
  }
  syncSlots();
  return {book,field,handles:field.handles,aimWater,begin,releaseBoundary,releaseFireball,receiveHeat,cancel,action,equip,update,step,returnToBank,
    setBankX(value=x){bankX=value;},
    updateSupport:field.step,firstLook,
    clearDeliveries:delivery.clear,
    get packaged(){return packaged;},
    get learned(){return stage!=='learn';},get usingBall(){return equipped==='fireball';},get practicing(){return held;},
    get spell(){return equipped==='fireball'?'火球术':stage==='learn'?'母律练习':prepared&&prepared.revision!==null?'冻结术 · 试放':'冻结术';},
    get help(){return equipped==='fireball'?'按住蓄热，瞄准冰面后松手':'按住圈定水面，松手闭合';},
    status:()=>({...field.status(),...book.status(),stage,equipped,packaged,falls,lastBank,repairWalk,lastDelivery,meltedCount,
      sample:field.sampleAt.toArray(),broken:[...broken].map(id=>field.pointAt(id).toArray()),
      boundary:domain&&{center:domain.center.toArray(),radius:domain.radius,progress:domain.progress,busy:domain.busy}})};
}
