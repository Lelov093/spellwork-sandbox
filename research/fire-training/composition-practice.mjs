import {T,V} from '../lab.mjs';
import {canalSite,iceLevel} from './canal-field.mjs';
import {createCompositionBook} from './composition-book.mjs';
import {cards,phases,recipeProblem,restoreRecipe,strengths,validDraft,waits,widths} from './composition-rules.mjs';
import {buildRailTrial,inArea,objectNames as railNames,rail as originalRail} from './rail-trial.mjs';
import {buildFlipBench,flipNames,flipSite,flipConnectionName,flipGoal} from './flip-field.mjs';
import {createPlateRules,plateEffects} from './flip-rules.mjs';
import {advanceToArea} from './fireball-delivery.mjs';
import {createLessonEffects} from './fireball-lesson-effects.mjs';

export const compositionSave='jianxing-study-composition-v1';
export const flipSave='jianxing-study-flip-v1';
const sampleEast=18.42;
export const compositionBankX=15.55;
export const compositionCost=3;
export const compositionRate=2.7;
const orbHeight=iceLevel+.245,trailInterval=.105,closureTime=.43;
const coldColor=0x9deefb,hotColor=0xffbc71;
const identificationOrder={
  plate:['slider','railPlate','clasp'],
  link:['slider','weight','slopePlate'],
  goal:[]
};
const $=id=>document.getElementById(id);
const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
const above=point=>V(point.x,orbHeight,point.z);

function readSave(saveKey){
  try{return JSON.parse(localStorage.getItem(saveKey))??{};}catch{return {};}
}

export function createCompositionPractice({canal,scene,world,capsule,iceMap,texture,camera,trace,effects,cue,hint,resume,equipSlot,flip=false,relocate}){
  const saveKey=flip?flipSave:compositionSave,{field}=canal,saved=readSave(saveKey);
  const objectNames=flip?flipNames:railNames;
  const view=createLessonEffects(scene,texture,.44,4);
  const strip=new T.LineLoop(new T.BufferGeometry(),new T.LineBasicMaterial({color:coldColor,transparent:true,opacity:.92,depthWrite:false}));
  strip.geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(64*3),3));
  strip.frustumCulled=false;strip.renderOrder=4;strip.visible=false;scene.add(strip);
  const runs=new Set();
  let selected=null,held=null,lastResult=null,dirty=false,saveWarning=false;
  let identifying=false,locatedObject=null,photoPending=null,flash=null,preparedRule=null,heldRule=null;
  const photos={};
  for(const id of Object.keys(objectNames)){
    const photo=saved.photos?.[id];
    if(typeof photo==='string'&&photo.startsWith('data:image/jpeg;base64,')&&photo.length<50000)photos[id]=photo;
  }
  const installations=new Set();
  const iceMaterial=new T.MeshPhysicalMaterial({color:0x91d8e9,map:iceMap,roughness:.20,clearcoat:1,metalness:.12});
  const benchOptions={scene,world,iceMaterial,saved:saved.bench,changed:markDirty,cue};
  const bench=flip?buildFlipBench({...benchOptions,field,capsule,effects}):buildRailTrial(benchOptions);
  const rail=flip?bench.rail:originalRail;
  const rules=flip?createPlateRules({bench,saved:saved.switches,changed:markDirty,trigger:triggerRule}):null;
  field.restoreWater(saved.water);
  let lastWaterRevision=field.waterRevision;
  const book=createCompositionBook({saved,prepare,equip:equipSlot,
    sample:(frozen,objectsOpen)=>replaceSample(frozen,flip?canalSite.east:objectsOpen?rail.x+2.35:sampleEast),
    changed:markDirty,hint,bench,photos,objectNames,
    flip:flip?{rules,prepare:prepareRule,exercise:resetFlip,goalText}:null,
    identify(target){
      resume();identifying=true;locatedObject=target??null;
      hint(flip?'用准星对准实物，按 E 指认。J 返回手记。':'用准星对准铜滑块或冰扣，按 E 指认。可连续指认，J 返回手记。',9);
    },
    prepareRoad(){
      replaceSample(false,rail.x+2.35);
      field.thermal('Frost',{center:V(compositionBankX,iceLevel,(rail.near+rail.far)/2),radius:.71,axis:V(0,0,-1),halfLength:2.1},.60,.32,()=>{
        markDirty();save();
      });
      hint('对照冰路位于轨道旁，返回庭院即可踏冰检验。');
    },
    resetBench(startGoal){
      for(const run of installations)uninstall(run);
      held=null;runs.clear();
      if(startGoal){replaceSample(false,rail.x+2.35);canal.returnToBank('south');}
      bench.reset(startGoal);
      lastResult=null;markDirty();save();
    }});

  function markDirty(){dirty=true;}

  function prepare(recipe,name){
    identifying=false;locatedObject=null;preparedRule=null;
    selected={recipe,name:name||'术式草稿',trial:true};
    lastResult=null;
    resume();
  }

  function equip(slot){
    const spell=book.readSlot(slot);
    if(!spell)return false;
    identifying=false;locatedObject=null;preparedRule=null;selected={recipe:spell.recipe,name:spell.name,trial:false};lastResult=null;cue('equip');
    return true;
  }

  function unequip(){selected=null;preparedRule=null;}

  function region(run){
    if(!run.area)return null;
    const anchor=run.binding==='slider'?bench.pos():run.orb;
    const center=run.binding&&anchor?V(anchor.x,iceLevel+.015,anchor.z):run.area.center;
    return {...run.area,center};
  }

  function newRun(spell,origin,forward){
    return {
      ...spell,origin,axis:V(forward.x,0,forward.z).normalize(),stage:'holding',time:0,heat:0,trailTime:0,
      pending:0,frozen:new Set(),melted:new Set(),lastEffect:-1,applied:0,waited:false,blocked:false
    };
  }

  const setup={
    orb:run=>{run.orb=above(run.origin);},
    field:run=>{run.field=run.origin.clone().setY(iceLevel+.015);},
    boundary:(run,step)=>{
      run.area={center:run.field,radius:widths[step.width].radius,axis:run.axis,halfLength:step.shape==='strip'?1.96:0};
    },
    tether:(run,step)=>{run.guided=step.target??'orb';},
    bind:(run,step)=>{run.binding=step.target??'orb';},
    charge:run=>{run.charging=true;}
  };

  function goalText(){
    if(bench.goal==='done')return '终题完成 · 样本已带回起岸。';
    if(bench.goal==='carrying')return '将样本带回起岸。';
    if(bench.goal==='open')return flipGoal;
    if(bench.exercise==='link')return '指认铜滑块和石配重，用「结」连接两端。观察配重上坡，再选择断缘的时机。';
    return '指认铜滑块、轨端压板和试验冰扣，比较压板的压下与抬起。';
  }

  function resetFlip(exercise){
    for(const run of installations)uninstall(run);
    runs.clear();held=null;heldRule=null;preparedRule=null;lastResult=null;flash=null;identifying=false;locatedObject=null;
    rules.clear();field.replaceSample(canalSite.east,false);bench.reset(exercise);
    relocate(V(...flipSite.spawn),V(...flipSite.look));
    if(exercise==='goal')resume();
    markDirty();save();
  }

  function prepareRule(rule){
    identifying=false;locatedObject=null;selected=null;lastResult=null;preparedRule=rule;
    resume();
    hint(rule.effect==='heat'?'按住左键蓄热，松手布下压板规则。':
      rule.effect==='cool'?'瞄准水面，点左键布下压板规则。':'点左键布下断缘规则。',6);
  }

  function beginRule(forward){
    const rule=preparedRule,plate=bench.point(rule.plate);
    if(plate.distanceTo(camera.position)>13){hint('靠近已指认的压板，再布下规则。');return false;}
    const point=rule.effect==='cool'?canal.aimWater(forward):plate;
    if(!point){hint('瞄准想降温的水面。');return false;}
    heldRule={rule,point:point.clone(),charge:0};
    cue('equip',plate);return true;
  }

  function triggerRule(rule,point){
    let note;
    if(rule.effect==='unlink')note=bench.disconnect()?'已断缘 · '+flipConnectionName:'连接已解除';
    else if(rule.effect==='heat'){
      const spent=Math.min(.86,rule.heat);
      rule.heat-=spent;
      note=spent>=.04?heatObject(rule.target,spent,bench.point(rule.plate)):'存热已用完';
    }else{
      const applied=field.cool(point,1.10,changed=>{
        if(changed.some(field.isFrozen))effects.burst(point,{count:12,size:.50,color:coldColor});
      });
      note=applied?'圈定水面开始降温':'当前范围没有水面';
      if(applied)flash={from:bench.point(rule.plate).clone(),to:point,time:0};
    }
    lastResult=objectNames[rule.plate]+(rule.edge==='down'?'压下':'抬起')+' · '+note;
    hint(lastResult,5);
    return note;
  }

  function begin(forward,mana){
    if(identifying){identify(forward);return false;}
    if(!selected&&!preparedRule){hint('按 J 从空白手记组装术式，或用 5、6 选择已封装术式。');return false;}
    if(mana<compositionCost+.5){hint('魔力不足，等魔力恢复');return false;}
    if(preparedRule)return beginRule(forward);
    const slider=selected.recipe.steps.start.some(step=>step.id==='tether'&&step.target==='slider');
    const hit=bench.aim(camera.position,forward,capsule);
    if(slider&&hit!=='slider'){hint('对准已指认的铜滑块，按住左键牵引。');return false;}
    const namedOnly=flip&&!selected.recipe.steps.start.some(step=>step.id==='boundary'||step.id==='orb')
      &&Object.values(selected.recipe.steps).some(steps=>steps.some(step=>cards[step.id].flip));
    const point=slider||hit==='slider'||namedOnly?bench.pos().clone().setY(iceLevel):canal.aimWater(forward);
    if(!point){hint('把准星指向能看清的水面或冰面');return false;}
    const run=newRun(selected,point,forward);
    for(const step of run.recipe.steps.start)setup[step.id](run,step);
    held=run;hint('',0);cue('equip',point);
    return true;
  }

  function heatObject(id,used,from){
    const changed=bench.heat(id,used*1.45),target=bench.point(id);
    if(!changed)return objectNames[id]+'已融尽';
    flash={from:from.clone(),to:target,time:0};
    effects.burst(target,{count:17,size:.45,color:hotColor});
    const melted=flip?changed.melted:bench.snapshot().ice[id]===0;
    if(melted&&flip)cue('break',target);
    return objectNames[id]+(melted?'受热融断':'受热');
  }

  function apply(run,phase){
    const area=region(run);
    const sustained=phase==='along';
    for(const step of run.recipe.steps[phase]){
      if(step.id==='push'){install(run,'push');continue;}
      if(step.id==='join'||step.id==='unlink'){
        if(step.id==='join'){
          const connected=bench.connect();
          run.eventNote=connected?'已建立'+flipConnectionName:flipConnectionName+'已存在';
          if(connected){run.applied++;cue('equip',bench.pos());}
        }else{
          const released=bench.disconnect();
          run.eventNote=released?'已断缘 · '+flipConnectionName:'连接已解除';
          if(released)run.applied++;
        }
        continue;
      }
      const heating=step.id==='heat',factor=strengths[step.strength].factor;
      let power;
      if(heating){
        // A carried field meters its stored heat by distance instead of paying
        // another full casting dose at each sample of the rail.
        const carried=sustained&&run.roles?.has('carry');
        const dose=carried?.022:sustained?.114:.84;
        const used=Math.min(run.heat,dose*factor);
        if(used<(carried?.004:.040))continue;
        run.heat-=used;
        power=used*(carried?.114/.022:1)*(sustained?1.38:.83);
        if((flip||phase==='enter'||phase==='exit')&&step.target&&step.target!=='area'){
          run.eventNote=heatObject(step.target,used,area.center.clone().setY(.28));
          run.applied++;
          continue;
        }
      }else{
        const spread=sustained?Math.min(1.05,.80/area.radius):1;
        power=(sustained?.123:.38)*factor*spread;
      }
      const duration=sustained?.18:heating?.57:1.06;
      const applied=field.thermal(heating?'Fire':'Frost',area,power,duration,changed=>{
        run.pending--;
        const changedCells=heating?run.melted:run.frozen;
        for(const id of changed)changedCells.add(id);
      },sustained?.04:.23);
      if(!applied)continue;
      run.pending++;run.applied++;
      if(!sustained||run.time-run.lastEffect>=.20){
        effects.burst(area.center,{count:sustained?4:15,size:sustained?.48:.86,color:heating?hotColor:coldColor});
        run.lastEffect=run.time;
      }
    }
  }

  function moveOrb(run,destination,dt){
    const result=advanceToArea(run.orb,destination,(run.stage==='holding'?7.6:11.5)*dt,trace,.012);
    run.obstructed=result==='blocked';
    if(result==='arrived')run.orb.copy(destination);
    return result;
  }

  function updateHeld(dt,point){
    const run=held;
    // Sample the swept path in simulation time, including on slow rendering frames.
    while(dt>1e-5){
      const step=Math.min(dt,trailInterval-run.trailTime);
      dt-=step;run.time+=step;run.trailTime+=step;
      if(run.charging)run.heat=Math.min(1,run.heat+step*1.65);
      if(run.guided==='orb'&&point)moveOrb(run,above(point),step);
      if(run.guided==='slider'&&point){
        run.guideZ=T.MathUtils.clamp(point.z,rail.far,rail.near);
        bench.guide(run.guideZ);
      }
      if(run.trailTime<trailInterval-1e-6)continue;
      run.trailTime=0;
      if((point||run.binding==='slider')&&!run.obstructed&&run.recipe.steps.along.length)apply(run,'along');
    }
  }

  function release(forward){
    if(heldRule){
      const {rule,charge,point}=heldRule;heldRule=null;
      if(rule.effect==='heat'&&charge<.045){hint('按住左键蓄热，再松手。');return;}
      if(rules.install(rule,charge,point)){preparedRule=null;lastResult='规则已布下 · 等待压板变化';hint(lastResult);}
      return;
    }
    if(!held)return;
    const run=held;held=null;
    apply(run,'release');
    if(run.guided==='slider'){
      bench.brake();run.eventNote='铜滑块已停在松手处';
      if(Math.abs(bench.pos().z-(run.guideZ??run.origin.z))<.12)apply(run,'arrival');
      else if(run.recipe.steps.arrival.length)run.eventNote+='，尚未抵达指向的位置';
    }
    if(run.binding==='slider'&&run.recipe.steps.along.length)install(run,'carry');
    if(run.recipe.steps.enter.length||run.recipe.steps.exit.length)install(run,'watch');
    const point=run.guided==='orb'?canal.aimWater(forward):null;
    if(point){
      run.destination=above(point);run.stage='travelling';
    }else{
      if(run.guided==='orb'&&run.recipe.steps.arrival.length){
        run.blocked=true;hint('松手时准星要留在水面上，才能确认抵达位置。');
      }
      closeBoundary(run);
    }
    runs.add(run);
  }

  function closeBoundary(run){
    run.stage=run.recipe.steps.closed.length?'closing':'settling';run.time=0;
  }

  function uninstall(run){
    installations.delete(run);
    for(const arrow of run.outline.children)arrow.dispose?.();
    scene.remove(run.outline);run.outline.geometry.dispose();run.outline.material.dispose();
    run.roles.clear();markDirty();
  }

  function install(run,role){
    for(const previous of installations){
      if(previous===run||!previous.roles.delete(role))continue;
      if(!previous.roles.size)uninstall(previous);
    }
    if(!installations.has(run)){
      run.roles=new Set();run.orbs=new WeakMap();
      const area=region(run),points=[];
      for(let i=0;i<96;i++){
        const angle=i*Math.PI/48,c=Math.cos(angle),s=Math.sin(angle);
        const axial=c*area.radius+Math.sign(c)*area.halfLength,lateral=s*area.radius;
        points.push(V(area.axis.x*axial-area.axis.z*lateral,0,area.axis.z*axial+area.axis.x*lateral));
      }
      const hot=run.recipe.steps.along.some(step=>step.id==='heat');
      run.outline=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),new T.LineBasicMaterial({
        color:role==='watch'?0xffdb93:hot?hotColor:coldColor,transparent:true,opacity:.95,depthWrite:false}));
      run.outline.position.copy(area.center);scene.add(run.outline);installations.add(run);
      run.inside=inArea(bench.pos(),area);run.lastTrailZ=bench.pos().z;
    }
    run.roles.add(role);markDirty();
    if(role==='push'&&!run.outline.children.length){
      const arrow=new T.ArrowHelper(run.area.axis,V(0,.028,0),Math.min(run.area.radius,.65),0xefba5c,.22,.19);
      run.outline.add(arrow);
    }
    run.eventNote=role==='push'?'推送场已布下，可松手离开':role==='carry'?'场域已系到铜滑块':
      '界线已布下，等待'+objectNames[run.recipe.trigger??'orb']+'越界';
  }

  function crossing(run,before,inside){
    if(before===inside)return;
    const phase=inside?'enter':'exit';
    if(!run.recipe.steps[phase].length)return;
    const source=objectNames[run.recipe.trigger??'orb'];
    run.eventNote=run.heat<.04&&run.recipe.steps[phase].some(step=>step.id==='heat')?'存热不足':'界内发生温度变化';
    apply(run,phase);run.triggered=true;
    lastResult=source+phases[phase]+' · '+run.eventNote;
    if(run.trial)book.observe(run.recipe,run.name,lastResult);
    hint(lastResult);markDirty();
  }

  function step(dt,position,grounded){
    bench.sync(position,grounded);
    rules?.step();
    for(const run of installations){
      const area=region(run),inside=inArea(bench.pos(),area);
      run.outline.position.copy(area.center);
      if(run.roles.has('push')&&inside&&held?.guided!=='slider')bench.shove(area.axis,10,dt);
      if(run.roles.has('watch')&&run.recipe.trigger==='slider')crossing(run,run.inside,inside);
      run.inside=inside;
      if(run.roles.has('carry')&&Math.abs(run.lastTrailZ-bench.pos().z)>=.09){
        apply(run,'along');run.lastTrailZ=bench.pos().z;markDirty();
      }
    }
  }

  function identify(forward){
    if(flip&&bench.take()){lastResult='已取到样本';hint(lastResult);save();return;}
    const id=bench.aim(camera.position,forward,capsule);
    if(!id){hint(flip?'对准滑块、配重、压板或冰件后再按 E。':'将准星对准轨上的铜滑块或对岸木架上的冰扣，再按 E。');return;}
    if(id===locatedObject)locatedObject=null;
    bench.identify(id);photoPending=id;book.refresh();save();cue('equip',bench.point(id));
    hint('已指认 · '+objectNames[id]+'　　可继续指认，按 J 回手记。');
  }

  function identificationGuide(){
    if(!flip){
      const id=locatedObject??(identifying?['slider','clasp','spare'].find(target=>!bench.known.has(target)):null);
      return id?{point:bench.point(id),label:objectNames[id]}:null;
    }
    const id=locatedObject??identificationOrder[bench.exercise].find(target=>!bench.known.has(target));
    const point=bench.locate(id);
    return point?{point,label:objectNames[id]}:null;
  }

  function capturePhoto(canvas){
    if(!photoPending)return;
    const id=photoPending;photoPending=null;
    const point=bench.point(id).clone(),distance=camera.position.distanceTo(point);
    const pxPerMeter=canvas.height/(2*Math.tan(T.MathUtils.degToRad(camera.fov/2))*distance);
    const width=Math.min(canvas.width,pxPerMeter*(id==='slider'?1.9:1.55)),height=width*.53;
    point.project(camera);
    const sx=T.MathUtils.clamp((point.x+1)*canvas.width/2-width/2,0,canvas.width-width);
    const sy=T.MathUtils.clamp((1-point.y)*canvas.height/2-height/2,0,canvas.height-height);
    const thumb=document.createElement('canvas');thumb.width=176;thumb.height=94;
    thumb.getContext('2d').drawImage(canvas,sx,sy,width,height,0,0,176,94);
    photos[id]=thumb.toDataURL('image/jpeg',.80);markDirty();
  }

  function finish(run){
    runs.delete(run);
    const changes=[];
    if(run.frozen.size)changes.push(`结成约 ${(run.frozen.size*field.cellArea).toFixed(1)} 平方米承重冰`);
    if(run.melted.size)changes.push(`融开约 ${(run.melted.size*field.cellArea).toFixed(1)} 平方米冰面`);
    if(run.blocked)changes.push('光球未能抵达');
    if(run.eventNote)changes.push(run.eventNote);
    const note=changes.join('，')||(run.applied?'术式已作用于水面，未形成新的承重冰或缺口':'施法完成，水面未改变');
    lastResult=note;
    if(run.trial&&(!run.roles?.has('watch')||run.triggered)&&(!run.blocked||run.applied))book.observe(run.recipe,run.name,note);
    if(changes.length&&!run.blocked)cue('charged',region(run)?.center);
    if(!run.blocked)hint(note+(run.trial?'　·　J 查看记录并封装':''));
  }

  function advanceRun(run,dt){
    run.time+=dt;
    switch(run.stage){
      case 'travelling':{
        const motion=moveOrb(run,run.destination,dt);
        if(motion==='travelling')return;
        if(motion==='arrived')apply(run,'arrival');
        else{run.blocked=true;hint('光球被挡住了，换个角度再试。');}
        closeBoundary(run);
        return;
      }
      case 'closing':
        if(run.time<closureTime)return;
        if(run.recipe.steps.closed.length)apply(run,'closed');
        run.stage='settling';
        return;
      case 'waiting':
        run.remaining-=dt;
        if(run.remaining>0)return;
        run.waited=true;run.stage='settling';markDirty();
        apply(run,'delay');
        return;
      case 'settling':
        if(run.pending)return;
        if(!run.waited&&run.recipe.steps.delay.length){
          run.stage='waiting';run.remaining=run.recipe.wait;markDirty();return;
        }
        finish(run);
    }
  }

  function drawStrip(area,progress){
    strip.visible=!!area?.halfLength;
    if(!strip.visible)return;
    const points=strip.geometry.attributes.position,{axis,center,radius,halfLength}=area;
    for(let i=0;i<points.count;i++){
      const angle=i*Math.PI*2/points.count,axial=Math.cos(angle),lateral=Math.sin(angle);
      const reach=axial*radius+(axial>=0?halfLength:-halfLength);
      points.setXYZ(i,center.x+axis.x*reach-axis.z*lateral*radius,center.y,center.z+axis.z*reach+axis.x*lateral*radius);
    }
    points.needsUpdate=true;strip.material.opacity=.43+.54*progress;
  }

  function update({active,dt,tip,forward,showGuide}){
    const guidingSlider=held?.guided==='slider';
    let point=held&&active?canal.aimWater(forward):null;
    if(guidingSlider&&active){
      // Follow the wand's intersection with the rail plane. The constrained
      // body stays on the rails while the player remains free to look around.
      const distance=(rail.y-camera.position.y)/forward.y;
      if(forward.y<-.02&&distance>0)point=camera.position.clone().addScaledVector(forward,Math.min(18,distance));
    }
    if(held&&active)updateHeld(dt,point);
    if(heldRule&&active&&heldRule.rule.effect==='heat')heldRule.charge=Math.min(1,heldRule.charge+dt*1.65);
    if(active)for(const run of runs)advanceRun(run,dt);
    if(active)for(const watcher of installations){
      if(!watcher.roles.has('watch')||watcher.recipe.trigger==='slider')continue;
      for(const moving of [held,...runs]){
        if(!moving?.orb)continue;
        const inside=inArea(moving.orb,region(watcher));
        crossing(watcher,watcher.orbs.get(moving)??false,inside);
        watcher.orbs.set(moving,inside);
      }
    }
    const live=held??[...runs].at(-1);
    const waiting=live?.stage==='waiting',orb=waiting?null:live?.orb,area=live&&region(live);
    const progress=live?.stage==='closing'?Math.min(1,live.time/closureTime):held&&!held.binding?0:1;
    view.showOrb(orb,.181,live?.heat??0,!live?.charging);
    view.showTether(tip,guidingSlider?bench.pos():orb&&live.guided?orb:null,live?.obstructed);
    view.showAimPoint(point&&!guidingSlider?above(point):null,camera.quaternion,live?.obstructed);
    const heatTrail=live?.recipe.steps.along.some(step=>step.id==='heat');
    view.drawBoundary(area?.halfLength?null:area?.center,area?.radius??0,progress,-1,heatTrail?hotColor:coldColor);
    strip.material.color.setHex(heatTrail?hotColor:coldColor);
    if(flash&&active)flash.time+=dt;
    if(flash?.time>.71)flash=null;
    view.stream(flash?.from,flash?.to,flash?.time??0);
    drawStrip(area,progress);
    if(!showGuide)return;
    const meter=$('fireballHeatMeter'),ruleCharge=heldRule?.rule.effect==='heat'?heldRule.charge:null;
    meter.hidden=ruleCharge===null&&(!live?.charging||waiting);
    if(!meter.hidden)meter.value=(ruleCharge??live.heat)*100;
    setText('fireballChapter','术式构筑与试练');
    setText('fireballTitle',flip?'水渠翻板试练':selected?.name??'自由构筑');
    if(flip){
      const readout=[];
      if(bench.goal==='done')readout.push('终题已完成');
      if(bench.canTake)readout.push('E 取样');
      if(bench.pressed)readout.push('轨端压板已压下');
      if(bench.pressedAt('weight','slopePlate'))readout.push('坡底压板已压下');
      const aimed=bench.aim(camera.position,forward,capsule);
      if(aimed)readout.push(objectNames[aimed]+(bench.known.has(aimed)?' · 已指认':' · E 指认'));
      if(ruleCharge!==null)readout.push('已蓄热 '+Math.round(ruleCharge*100)+'%');
      else if(lastResult)readout.push(lastResult);
      setText('fireballInstruction',bench.exercise==='goal'?goalText():identifying?'对准实物，按 E 指认。J 返回手记。':
        preparedRule?'将'+plateEffects[preparedRule.effect]+'布到压板规则。':selected?effectSummary(selected.recipe):goalText());
      setText('fireballReadout',readout.join('　'));
      return;
    }
    setText('fireballInstruction',identifying?'瞄准铜滑块或木架冰扣，按 E 指认，J 返回手记。':bench.goal==='open'?'让铜滑块留在压板上，并亲自过渠抵达对岸。':waiting?`下一步将在 ${Math.ceil(live.remaining)} 秒后触发。`:
      selected?effectSummary(selected.recipe):'按 J 打开空白手记。用西侧水样试放。');
    const aimed=bench.aim(camera.position,forward,capsule);
    setText('fireballReadout',[bench.goal==='done'?'终题已完成':'',bench.pressed?'压板已压下':'',
      aimed?objectNames[aimed]+(bench.known.has(aimed)?' · 已指认':' · E 指认'):'',
      live?.obstructed?'光球受阻':held&&held.charging?`已蓄热 ${Math.round(held.heat*100)}%`:lastResult].filter(Boolean).join('　'));
  }

  function effectSummary({steps,wait}){
    const effects=[];
    for(const phase of Object.keys(phases)){
      const labels=new Set(steps[phase].filter(step=>cards[step.id].thermal||cards[step.id].flip||step.id==='push').map(step=>cards[step.id].label));
      if(labels.size)effects.push(`${phase==='delay'?wait+' 秒后':phases[phase]}${[...labels].join('、')}`);
    }
    if(effects.length)return effects.join(' · ');
    if(steps.start.some(step=>step.id==='tether'&&step.target==='slider'))return '沿轨调整滑块位置，松手使它停稳。';
    return '试一试光球和范围怎样随法杖移动。';
  }

  function help(){
    if(preparedRule){
      if(preparedRule.effect==='heat')return '按住左键蓄热，松手布下规则。';
      return preparedRule.effect==='cool'?'瞄准水面，点左键布下规则。':'点左键布下压板规则。';
    }
    if(selected?.recipe.steps.start.some(step=>step.id==='tether'&&step.target==='slider'))return '对准滑块按住左键牵引，松手停稳。';
    if(!selected)return '按 J 打开空白手记。瞄准水面试放，按 5、6 调用已封装的术式。';
    if(selected.recipe.steps.start.some(step=>step.id==='tether'))return '按住左键，移动准星牵球；松手确认终点。';
    if(flip&&selected.recipe.steps.release.some(step=>cards[step.id].flip))return '松开左键执行已选连接操作。';
    return '瞄准水面按住左键划界，松手闭合。';
  }

  function replaceSample(frozen,endX=sampleEast){
    held=null;
    if(flip&&bench.exercise==='goal')return;
    bench.leaveGoal?.();
    for(const run of runs){
      const area=region(run);
      if(!area||area.center.x-area.radius-area.halfLength<=endX)runs.delete(run);
    }
    field.replaceSample(endX,frozen);lastResult=null;markDirty();save();
  }

  function save(){
    const delayed=[...runs].filter(run=>run.stage==='waiting').map(run=>{
      const area=region(run)??{center:run.origin,axis:run.axis};
      return {recipe:run.recipe,name:run.name,heat:run.heat,remaining:run.remaining,center:area.center.toArray(),axis:area.axis.toArray()};
    });
    if(!dirty&&field.waterRevision===lastWaterRevision&&!delayed.length)return;
    try{
      const placed=[...installations].map(run=>({
        recipe:run.recipe,name:run.name,origin:run.origin.toArray(),axis:run.axis.toArray(),heat:run.heat,
        roles:[...run.roles],inside:run.inside,trial:run.trial
      }));
      localStorage.setItem(saveKey,JSON.stringify({...book.snapshot(),water:field.snapshotWater(),bench:bench.snapshot(),photos,placed,delayed,
        ...(rules?{switches:rules.snapshot()}:{} )}));
      dirty=false;saveWarning=false;lastWaterRevision=field.waterRevision;
    }catch{
      if(!saveWarning){saveWarning=true;hint('研习档写入失败，本页仍可继续试验');}
    }
  }

  const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
  for(const entry of Array.isArray(saved.placed)?saved.placed:[]){
    if(!validDraft(restoreRecipe(entry?.recipe),flip)||recipeProblem(entry.recipe)||!vector(entry.origin)||!vector(entry.axis)||!Array.isArray(entry.roles))continue;
    const run=newRun({recipe:entry.recipe,name:entry.name,trial:!!entry.trial},V(...entry.origin),V(...entry.axis));
    for(const step of run.recipe.steps.start)setup[step.id](run,step);
    if(!run.area)continue;
    run.heat=T.MathUtils.clamp(Number(entry.heat)||0,0,1);
    for(const role of entry.roles)if(['carry','push','watch'].includes(role))install(run,role);
    run.inside=!!entry.inside;
  }
  for(const entry of Array.isArray(saved.delayed)?saved.delayed:[]){
    if(!validDraft(restoreRecipe(entry?.recipe),flip)||recipeProblem(entry.recipe)||!entry.recipe.steps.delay.length||!vector(entry.center)||!vector(entry.axis))continue;
    if((!flip&&!field.contains(entry.center[0],entry.center[2]))||!Number.isFinite(entry.remaining)||!Number.isFinite(entry.heat))continue;
    const run=newRun({recipe:entry.recipe,name:typeof entry.name==='string'?entry.name:'术式草稿',trial:false},V(...entry.center),V(...entry.axis));
    for(const step of run.recipe.steps.start)setup[step.id](run,step);
    run.stage='waiting';run.remaining=T.MathUtils.clamp(entry.remaining,0,waits.at(-1));run.heat=T.MathUtils.clamp(entry.heat,0,1);
    runs.add(run);
  }

  return {book,begin,release,equip,unequip,update,step,identify,identificationGuide,capturePhoto,save,
    resetReturn(){bench.returnToBank?.();},get start(){return bench.start;},get moving(){return !!bench.moving;},
    cancel(){if(held?.guided==='slider')bench.brake();held=null;heldRule=null;},
    get learned(){return true;},get tethering(){return !!held?.guided;},get practicing(){return !!held||!!heldRule;},
    get spell(){return preparedRule?'界阈·定阈':selected?selected.name+(selected.trial?' · 试放':''):(flip?'水渠翻板':'自由构筑');},get help(){return help();},
    status:(points=[])=>({...book.status(),selected:selected?.name,holding:!!held||!!heldRule,orb:held?.orb?.toArray(),
      result:lastResult,bench:bench.status(),fields:[...installations].map(run=>[...run.roles]),active:runs.size,delays:[...runs].filter(run=>run.stage==='waiting').map(run=>run.remaining),
      sample:points.map(([x,z])=>field.hasIce(x,z)),bounds:[canalSite.west,flip?canalSite.east:sampleEast],
      ...(rules?{switches:rules.snapshot()}:{} )})};
}
