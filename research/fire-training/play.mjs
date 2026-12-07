import {T,R,V,dt as physicsStep,createWorld,deliver} from '../lab.mjs';
import {IceField} from '../frostcourt/ice.mjs';
import {buildCourtyard,courtyardWall,glacierMaterial} from '../frostcourt/scenery.mjs';
import {FocusFire} from '../frostcourt/fire.mjs';
import {openSave} from '../frostcourt/save.mjs';
import {slot,newTraining,points,purchase,trainingTasks,highHeat} from './progress.mjs';
import {buildWorkshop,channel} from './workshop.mjs';
import {FanFlame} from './fan.mjs';
import {drawSeal} from './seals.mjs';
import {makeFeedback} from './feedback.mjs';
import {buildBeacon} from './beacon.mjs';
import {createFireEffects} from './fire-effects.mjs';
import {createFireWalls,wallCost} from './fire-wall.mjs';
import {ambient} from './combustion.mjs';
import {buildLift} from './lift.mjs';
import {archSite,archIce,buildIceArch} from './ice-arch.mjs';
import {glacierBrush,nearIce,findIceGuide,makeIceGuide,beginResidualMelt,graduationInlay,rehearseArchPassage} from './graduation.mjs';
import {createFieldMap} from './field-map.mjs';
import {WandView} from './wand-view.mjs';
import {createTrainingGuidance,glacierTask,taskPrerequisite,taskTracking} from './tasks.mjs';
import {createJournal} from './journal.mjs';
import {createFireballPractice} from './fireball-practice.mjs';
import {fireballSite} from './fireball-field.mjs';
import {createCanalPractice} from './canal-practice.mjs';
import {canalSite} from './canal-field.mjs';
import {createGameMenu,studyLessons} from './game-menu.mjs';
import {rememberStudy,studyHref} from './showcase-progress.mjs';
import {createStudyBook} from './study-book.mjs';
import {compositionSlots} from './composition-book.mjs';
import {compositionBankX,compositionCost,compositionRate,createCompositionPractice} from './composition-practice.mjs';
import {recipeSeal} from './composition-rules.mjs';
import {flipSite} from './flip-field.mjs';
import {createTimberPractice} from './timber-practice.mjs';
import {timberSite} from './timber-site.mjs';

const $=id=>document.getElementById(id),canvas=$('scene');
const names={basic:'基础火焰',fan:'扇形火焰',bolt:'蓄力火弹',wall:'火墙',split:'分裂火弹',focus:'聚束火焰'};
const spellKeys=Object.keys(names);
const flightMagic={duration:14,takeoff:1.35,climb:5.1,descent:3.8,landing:2.7,speed:4.25,ceiling:18.4};
const jump={speed:4.55,buffer:.12,grace:.085};
const minBoltCharge=.25/1.2;
function setText(node,value){if(node.textContent!==value)node.textContent=value;}
const entry=new URLSearchParams(location.search),trial=entry.get('rehearsal');
const studyStart=entry.get('study'),study=Object.hasOwn(studyLessons,studyStart);
const recommended=entry.get('guide')==='1'&&['freeze','timber'].includes(studyStart);
const flipStudy=studyStart==='flip',timberStudy=studyStart==='timber';
const compositionCourse=timberStudy?'timber':flipStudy?'flip':'compose';
const unifiedEntry=study||entry.get('entry')==='training';
const spellTrial=trial==='spells',beaconTrial=trial==='beacon',liftTrial=trial==='lift',archTrial=trial==='arch';
const graduationTrial=trial==='graduation',fireballTrial=trial==='fireball',canalTrial=trial==='canal';
const rehearsal=study||trial==='1'||spellTrial||beaconTrial||liftTrial||archTrial||graduationTrial||fireballTrial||canalTrial;
async function play(){
  await R.init();
  let state=newTraining(),db,prior=[];
  try{if(!rehearsal){const stored=localStorage.getItem(slot);if(stored)Object.assign(state,JSON.parse(stored));
    db=await openSave(slot);prior=await db.load();}}
  catch{$('storage').textContent='本地存储不可用，进度可能无法保留';}
  if(beaconTrial||liftTrial||archTrial||graduationTrial)Object.assign(state,{chest:true,cart:true,cartX:5.86,melt:{claspL:14,claspR:22,neck:62,footL:19,footR:19}});
  if(liftTrial||archTrial||graduationTrial){
    state.beacon=true;
    state.fuels={tinder:{heat:48,burning:true},kindlingL:{heat:60,burning:true},kindlingR:{heat:60,burning:true},logs:{heat:91,burning:true}};
    state.ignitionOrder=['tinder','kindlingL','kindlingR','logs'];
  }
  if(archTrial||graduationTrial)state.lift={phase:'docked',progress:1,heat:[0,0],pins:[true,true]};
  if(graduationTrial)state.arch=true;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  const scene=new T.Scene(),world=createWorld(),camera=new T.PerspectiveCamera(61,1,.045,180);
  const fireballRoom=study||fireballTrial,canalRoom=study||canalTrial;
  const lessonSite=study?{...fireballSite,spawn:[17,.9,17.6],benchZ:14.45,farZ:10.05}:fireballSite;
  buildCourtyard(scene,world,canalRoom?canalSite:channel,(x,z,w,d)=>
    (Math.abs(x-archSite.x)<2.3+w/2&&z>archSite.casting[2]-1.6-d/2&&z<archSite.z+3.9+d/2)||
    (fireballRoom&&Math.abs(x-lessonSite.spawn[0])<3.5+w/2&&z>lessonSite.farZ-2-d/2&&z<lessonSite.spawn[2]+1+d/2)||
    (canalRoom&&x>canalSite.west-w/2&&x<canalSite.east+w/2&&z>canalSite.north-1.8-d/2&&z<canalSite.south+1.6+d/2)||
    (timberStudy&&Math.abs(x-timberSite.origin[0])<6.2+w/2&&z>-23-d/2&&z<-8+d/2));
  const iceMat=glacierMaterial({iceGuide:true}),ice=new IceField(scene,world,iceMat,prior,archIce,{floor:-.12,deferred:true});
  const drawIceGuide=makeIceGuide(ice);
  if(graduationTrial){
    rehearseArchPassage(ice);ice.pending.clear();
  }
  const showInlay=graduationInlay(scene);showInlay(state.graduated);
  const jointMat=glacierMaterial({detailScale:7,smallJoint:1,shared:iceMat.uniforms});
  jointMat.transparent=true;
  const env=iceMat.uniforms.sky.value.clone();env.mapping=T.EquirectangularReflectionMapping;env.needsUpdate=true;
  scene.environment=env;scene.environmentIntensity=.60;
  const lift=buildLift(scene,world,state);
  const arch=buildIceArch(scene,world);
  const yard=buildWorkshop(scene,world,state,jointMat,lift.deck),fire=new FocusFire(scene);
  const fan=new FanFlame(scene),boltRange=42;
  const feedback=makeFeedback(scene,camera,()=>fire.audio);
  const effects=createFireEffects(scene);
  const beacon=buildBeacon(scene,world,state,effects,target=>{
    if(!target.id.startsWith('practice'))state.ignitionOrder.push(target.id);
    effects.burst(target.center);feedback.cue('ignite',target.center);
  },flipStudy?18.2:undefined);
  const walls=createFireWalls(scene,effects,trace,warm);
  const guidance=createTrainingGuidance({state,yard,beacon,lift,arch});
  const fieldMap=createFieldMap(guidance.places);
  const atArch=state.lift.phase==='docked';
  const spawn=canalTrial||study&&studyStart!=='fireball'?canalSite.spawn:fireballRoom?lessonSite.spawn:state.arch?archSite.terrace:atArch?archSite.approach:state.beacon?[5.58,.9,18.40]:state.cart?[5.05,.9,11.64]:state.chest?[-3.65,.9,12.45]:[-3.50,.9,16.05];
  const player=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(...spawn));
  const capsule=world.createCollider(R.ColliderDesc.capsule(.52,.32),player);
  const control=world.createCharacterController(.022);control.setMaxSlopeClimbAngle(.76);groundMovement(timberStudy);
  const keys=new Set(),has=id=>state.bought.includes(id)||(spellTrial&&(id==='fan'||id==='bolt'));
  const capacity=()=>has('capacityII')?72:has('capacity')?56:40,rate=()=>has('efficient')?6.4:8;
  const chargeLimit=()=>has('quickCharge')?.8:1.2;
  const flameRange=()=>boost()>1?highHeat.reach:(state.tool==='fan'?4:4.5)+(has('longFlame')?1.5:0);
  const caster=()=>studySpell==='empty'?null:chosenCast??construction;
  const projectileTool=()=>construction?!!caster()?.usingBall:state.tool==='bolt'||state.tool==='split';
  let mana=capacity(),yaw=state.arch?1.57:state.beacon?0:state.cart?-1.57:state.chest?-.24:-.45,
    pitch=state.beacon?.04:state.cart?-.007:state.chest?-.16:-.21,mode='menu',down=false,drag=false;
  let charge=0,exhausted=false,gravity=0,elapsed=0,last=performance.now(),acc=0,lastSave=0,heatTime=0,trail=0,entered=false;
  let aim=null,shotCount=0,dirty=false,writing=Promise.resolve(),hintUntil=0,shadowTime=0,steadyFire=0;
  let heatUntil=0,nextHeatEffect=0,heatedTarget;
  let heatCycle=0,savedArch=state.arch;
  let flight=null;
  let jumpBuffer=0,groundGrace=0,grounded=false;
  let archBlock=null,archBlockUntil=0;
  let iceGuide=null,findUntil=0,nextFind=0,residualMelt=null,finishingGraduation=false,graduationRetry=0;
  const boost=()=>heatCycle>highHeat.recharge?highHeat.multiplier:1;
  const remainingPercent=()=>ice.cleared?0:Math.max(.1,Math.ceil(ice.remaining*1000/ice.initial)/10);
  const dir=V(),tip=V(),shots=[],geo=new T.IcosahedronGeometry(1,2);
  const wand=$('wand'),wandView=new WandView(wand);
  const core=new T.ShaderMaterial({uniforms:{clock:{value:0}},vertexShader:`
    varying vec3 n;varying vec3 v;
    void main(){n=normal;vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}`,
    fragmentShader:`uniform float clock;varying vec3 n;varying vec3 v;
    void main(){float wave=.5+.5*sin(7.*n.x+5.*n.y-clock*8.+1.4*sin(n.z*6.+clock*5.));
    float glow=.56*pow(abs(v.z),.68)+.44*wave;
    gl_FragColor=vec4(mix(vec3(1.,.32,.06),vec3(1.,.96,.66),smoothstep(.12,.88,glow)),1.);}`});
  const tail=new T.MeshBasicMaterial({color:0xffab4e,transparent:true,opacity:.65,depthWrite:false});
  const boltAura=new T.SpriteMaterial({map:fire.impact.material.map,color:0xff9a38,opacity:.7,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  const chargeGlow=new T.Sprite(boltAura.clone());
  chargeGlow.visible=false;chargeGlow.renderOrder=5;scene.add(chargeGlow);
  const cooledCore=fireballRoom?new T.MeshBasicMaterial({color:0xbceafa,transparent:true,opacity:.27}):null;
  const practiceCore=fireballRoom?new T.MeshBasicMaterial({color:0xc2f4ff}):null;
  const practiceTail=fireballRoom?tail.clone():null,practiceAura=fireballRoom?boltAura.clone():null;
  if(practiceTail){practiceTail.color.setHex(0x8bdcf7);practiceAura.color.setHex(0x83daf5);}
  const sampleMaterial=fireballRoom?glacierMaterial({detailScale:4.5,smallJoint:.58,shared:iceMat.uniforms}):null;
  if(sampleMaterial)sampleMaterial.transparent=true;
  const fireball=fireballRoom?createFireballPractice({
    scene,world,material:sampleMaterial,fire,effects,camera,playerCollider:capsule,trace,cue:feedback.cue,hint,restart:restartFireball,
    site:lessonSite,shared:study,heatWater:study?(power,point)=>canal.receiveHeat(power,point):undefined,
    resume:()=>resumeSpell('fireball'),
    redraw:()=>{renderer.shadowMap.needsUpdate=true;}
  }):null;
  const canal=canalRoom?createCanalPractice({scene,world,sky:iceMat.uniforms.sky.value,iceMap:iceMat.uniforms.map.value,texture:fire.impact.material.map,
    camera,trace,effects,cue:feedback.cue,hint,resume:()=>resumeSpell('freeze'),relocate:relocateCanal,shared:study,
    redraw:()=>{renderer.shadowMap.needsUpdate=true;}
  }):null;
  const composition=study?(timberStudy?createTimberPractice:createCompositionPractice)({canal,scene,world,capsule,iceMap:iceMat.uniforms.map.value,texture:fire.impact.material.map,camera,trace,effects,cue:feedback.cue,hint,
    flip:flipStudy,relocate:placePractice,resume:()=>resumeSpell(compositionCourse),
    equipSlot(id){
      if(course!==compositionCourse)selectCourse(compositionCourse,false);
      equipStudy(id);screen('play');hint('术式已封装到 '+id+' 号槽');
    }
  }):null;
  const courses={fireball,freeze:canal,[compositionCourse]:composition};
  let course=study?studyStart:null,construction=study?courses[course]:fireball??canal;
  let chosenCast=null,studySpell=null,bookOrigin='menu',awaitingClick=false;
  let milestoneShown=false,timberMilestoneAt=null;
  const studyBook=study?createStudyBook(Object.fromEntries(Object.entries(courses).map(([id,practice])=>[id,practice.book])),course):null;
  const journal=createJournal({state,knows:has,buy:buyUpgrade,track:trackTask,describeStep:taskStep,construction:studyBook??construction?.book});
  const entrance=$('gameEntrance'),hotbar=$('hotbar');
  const picker=unifiedEntry?createGameMenu(entrance,{
    onBack:async()=>{await save();location.href='./menu.html';},
    async onStart(mode,choice,book,objects){
      if(study){
        if(!Object.hasOwn(courses,choice)){
          await save();
          location.href=studyHref(choice,{book,objects});return;
        }
        if(book){
          if(objects)composition.book.showObjects();
          studyBook.select(choice);screen('book');return;
        }
        selectCourse(choice);screen('play');return;
      }
      if(book){screen('book');return;}
      if(choice===(trial??'continue')){screen('play');return;}
      await save();
      const path='./index.html?entry=training';
      location.href=choice==='continue'?path:path+'&rehearsal='+choice;
    }
  }):null;
  if(construction){
    $('game').classList.add('fireball-rehearsal');
    $('trainingLocation').querySelector('span').textContent=study?'研习庭院':canal?'冻水过渠':'火球术试练';
    $('trainingKeys').hidden=true;$(canal?'canalKeys':'fireballKeys').hidden=false;
    const route=$(canal?'canalTrial':'fireballTrial');route.textContent='返回火专项';route.href='./index.html';
    if(canal){
      $('game').classList.add('canal-rehearsal');$('practiceReset').textContent='返回岸边';
      document.title='冻水过渠 · 魔法沙盒';
    }
  }
  if(study){
    $('game').classList.add('study-session');document.title=studyLessons[course].label+' · 魔法沙盒';
    if(flipStudy){
      $('game').classList.add('flip-study');
    }
    if(timberStudy){
      $('game').classList.add('timber-study');
    }
    $('studyEmptySlot').hidden=false;
    $('studyEmptySlot').onclick=()=>equipStudy('empty');
    for(const [id,node] of [['fireball',$('fireballSlot')],['freeze',$('freezeSlot')]]){
      drawSeal(node.querySelector('canvas'),id);node.onclick=()=>equipStudy(id);
    }
    for(const id of compositionSlots)$('composeSlot'+id).onclick=()=>equipStudy(id);
  }

  function selectCourse(next,equipSaved=true){
    const moved=course!==next;
    stop();course=next;construction=courses[next];
    document.title=studyLessons[next].label+' · 魔法沙盒';
    chosenCast=studySpell=null;
    studyBook.select(next);
    canal.setBankX(studyBankX(next));
    if(timberStudy)groundMovement(next==='timber');
    if(moved){
      if(next==='fireball')placePractice(V(...lessonSite.spawn),fireball.aimPoint());
      else if(next==='flip')placePractice(composition.start??V(...flipSite.spawn),V(...flipSite.look));
      else if(next==='timber')placePractice(composition.start,composition.look);
      else canal.returnToBank();
    }
    if(equipSaved&&construction.packaged)equipStudy(next);
    setText($('practiceReset'),next==='fireball'?'复位练习和站位':next==='timber'?'返回工坊入口':'返回岸边');
  }
  function equipStudy(id,preview=false){
    if(id==='empty'){
      stop();chosenCast=null;studySpell=id;
      composition.unequip();syncStudyBar();return;
    }
    if(id===compositionCourse||compositionSlots.includes(id)){
      if(!preview&&!composition.book.readSlot(id)){hint('先在手记试放，再封装到这个槽位');return;}
      stop();studySpell=preview?null:id;chosenCast=composition;
      if(!preview)composition.equip(id);
      syncStudyBar();return;
    }
    const spell=courses[id];
    if(!preview&&!spell.packaged&&(id==='freeze'||!canal.packaged)){hint('完成试放并装入法术栏后即可使用');return;}
    stop();studySpell=id;
    chosenCast=id==='fireball'&&!fireball.packaged&&!preview?canal:spell;
    if(!preview){if(chosenCast===canal)canal.equip(id);else fireball.equip();}
    syncStudyBar();
  }
  function syncStudyBar(){
    const flame=$('fireballSlot'),frost=$('freezeSlot');
    $('studyEmptySlot').setAttribute('aria-pressed',String(studySpell==='empty'));
    wand.hidden=mode!=='play'||studySpell==='empty';
    flame.hidden=!fireball.packaged&&!canal.packaged;frost.hidden=!canal.packaged;
    flame.setAttribute('aria-pressed',String(studySpell==='fireball'&&!flame.hidden));
    frost.setAttribute('aria-pressed',String(studySpell==='freeze'&&!frost.hidden));
    flame.title=fireball.packaged?'火球术':'火球术 · 练习配方';
    for(const id of compositionSlots){
      const node=$('composeSlot'+id),saved=composition.book.readSlot(id);
      node.hidden=!saved;node.setAttribute('aria-pressed',String(studySpell===id&&!!saved));
      if(!saved||node.dataset.spell===saved.id)continue;
      drawSeal(node.querySelector('canvas'),recipeSeal(saved.recipe));
      setText(node.querySelector('span'),saved.name);node.title=saved.name;node.dataset.spell=saved.id;
    }
  }
  function resumeSpell(id){
    if(study){
      if(course!==id)selectCourse(id,false);
      equipStudy(id,true);
    }
    screen('play');
  }
  function hint(msg,seconds=4){$('hint').textContent=msg;hintUntil=elapsed+seconds;}
  function saveProgress(){
    if(!dirty)return;
    try{localStorage.setItem(slot,JSON.stringify(state));dirty=false;savedArch=state.arch;}
    catch{hint('训练进度写入失败，请保留本页');}
  }
  function save(){
    if(rehearsal){composition?.save();dirty=false;ice.pending.clear();return;}
    const waitForIce=db&&state.arch&&!savedArch;
    if(!waitForIce)saveProgress();
    if(db&&ice.pending.size){
      const ids=[...ice.pending],blocks=ids.map(k=>ice.snapshot(k));ice.pending.clear();
      writing=writing.then(()=>db.write(blocks)).catch(()=>{ids.forEach(k=>ice.pending.add(k));hint('冰体存档写入失败，将重试');});
    }
    // Commit ice-related achievements after their terrain changes reach the save.
    if(waitForIce)return writing.then(()=>{if(!ice.pending.size)saveProgress();});
    return writing;
  }
  function taskStep(task){
    return guidance.step(task,camera.position,elapsed<archBlockUntil?archBlock:null);
  }
  function taskFocus(){
    const {next,tracked}=taskTracking(state);
    const prerequisite=tracked?taskPrerequisite(tracked,next):null;
    const current=prerequisite??tracked;
    return {next,tracked,prerequisite,current,step:current?taskStep(current):null};
  }
  function glacierStatus(){
    if(state.graduated)return '火魔法专项已结业';
    if(!state.arch)return '可提前融冰 · 过拱门后结业';
    if(ice.cleared)return '巨冰已融尽，正在记录结业';
    if(residualMelt)return '余热正在融化全部残冰';
    if(flight?.remaining>0)return '悬停后瞄准高处冰面施法';
    return has('highHeat')?'按 F 飞行，按 Q 开启高热':'按 F 飞行，或按 J 研习高热';
  }
  function trackTask(id){
    state.trackedTask=id;dirty=true;save();
  }
  function buyUpgrade(upgrade){
    const before=capacity();
    if(!purchase(state,upgrade.id))return false;
    mana+=capacity()-before;dirty=true;save();toolbar();feedback.cue('equip');
    hint('已习得'+upgrade.title);
    return true;
  }
  function toolbar(){
    if(study){syncStudyBar();return;}
    if(construction)return;
    $('balance').textContent=points(state)+' 可用点';
    $('highHeatStatus').hidden=!has('highHeat');
    $('flightStatus').hidden=!state.arch;
    for(const [index,id] of spellKeys.entries()){
      let button=document.getElementById('tool-'+id);
      if(!button){
        button=document.createElement('button');button.className='seal';button.id='tool-'+id;
        const icon=document.createElement('canvas'),key=document.createElement('kbd'),label=document.createElement('span');
        icon.setAttribute('aria-hidden','true');drawSeal(icon,id);key.textContent=index+1;button.append(icon,key,label);
        button.onclick=()=>{if(mode==='play')equip(id);};$('hotbar').append(button);
      }
      button.disabled=id!=='basic'&&!has(id);button.setAttribute('aria-pressed',String(id===state.tool));
      button.hidden=(id==='split'||id==='focus')&&state.lift.phase!=='docked';
      button.lastChild.textContent=names[id];
      button.title=names[id]+(button.disabled?' · 在手记中学习':' · '+(index+1));button.setAttribute('aria-label',button.title);
    }
  }
  function updateBook(){
    const entries=[state.chest?'已取出木匣　＋3 点':'石台上的两枚冰扣连接着木匣。'];
    if(state.cart)entries.push('运料车已越过白线　＋4 点');
    if(state.pulley)entries.push('观察　·　滑轮解冻后，配重落下。');
    if(state.beacon){
      entries.push('重燃山口引航灯　＋5 点');
      const recorded=[...new Set(state.ignitionOrder.map(id=>beacon.targets.get(id)?.label).filter(Boolean))];
      if(recorded.length)entries.push('起火顺序　·　'+recorded.join(' → '));
      else entries.push('观察　·　收手后，主柴仍在自行燃烧。');
    }
    if(state.lift.phase==='docked')entries.push('运料车已升到上层货台　＋5 点','观察　·　停止施法后，受热盘的余温还能托住锁销片刻。');
    if(state.arch)entries.push('穿过冰封拱门　＋6 点','习得飞行魔法。F 起飞，空格上升，C 下降，松键悬停。再次按 F 或到时缓降。');
    if(state.graduated)entries.unshift('火魔法专项已结业 · 巨冰全部融尽');
    else if(state.arch)entries.unshift('结业 · 融尽巨冰　剩余 '+remainingPercent().toFixed(1)+'%');
    journal.refreshResearch(entries);
  }
  function stop(){fan.mesh.visible=false;down=false;charge=0;exhausted=false;heatTime=0;fire.stop();iceMat.uniforms.heat.value=0;caster()?.cancel();}
  function studyBankX(id){
    if(id==='flip')return flipSite.spawn[0];
    if(id==='compose')return compositionBankX;
  }
  function relocateCanal(position,target){
    if(flipStudy)composition?.resetReturn();
    placePractice(position,target);
  }
  function placePractice(position,target){
    stop();keys.clear();jumpBuffer=groundGrace=gravity=0;grounded=false;
    player.setTranslation(position,true);player.setNextKinematicTranslation(position);
    yaw=Math.atan2(position.x-target.x,position.z-target.z);
    pitch=Math.atan2(target.y-position.y-.76,Math.hypot(position.x-target.x,position.z-target.z));
  }
  function restartFireball(target){
    for(const shot of shots)scene.remove(shot.o);
    shots.length=0;mana=capacity();acc=0;
    if(study)canal.clearDeliveries();
    placePractice(V(...lessonSite.spawn),target);
    world.step();pose();aim=trace(camera.position,dir,boltRange);
  }
  function screen(next,bookPage='research',lockPointer=true){
    if(next==='book'&&construction){
      if(!study&&!construction.learned){hint('完成母律练习后打开手记');return;}
      bookPage='construction';
    }
    const openingBook=mode!=='book';
    if(next==='book'&&openingBook)bookOrigin=mode;
    mode=next;keys.clear();jumpBuffer=0;drag=false;stop();walls.preview(null);save();
    $('menu').hidden=next!=='menu'||!!picker;entrance.hidden=next!=='menu'||!picker;
    $('journal').hidden=next!=='book';$('fieldUi').hidden=next!=='play';
    $('showcaseStep').hidden=next!=='milestone';
    $('fieldMap').hidden=next!=='map';$('bookButton').hidden=next!=='play'||!!construction&&!study&&!construction.learned;
    $('back').hidden=unifiedEntry;$('journalReturn').hidden=!unifiedEntry;
    if(study&&next==='book')$('journal').append(hotbar);
    else if(study&&hotbar.parentElement!==$('fieldUi'))$('fieldUi').append(hotbar);
    toolbar();
    $('trainingLocation').hidden=next==='map';
    if(!study)wand.hidden=next==='book'||next==='map'||next==='menu'&&!!picker;
    $('reticle').hidden=next!=='play';
    if(next==='book'){if(!construction)updateBook();journal.show(bookPage,openingBook);}
    if(next==='map'){showFieldMap();$('mapBack').focus({preventScroll:true});}
    if(next==='play'){
      entered=true;canvas.focus();
      if(study)rememberStudy(course,recommended&&course==='timber');
      awaitingClick=!lockPointer;
      if(lockPointer){fire.enableAudio();lockWand();}
      else hint(recommended?'点击画面控制视角　·　WASD 移动':'点击画面控制视角　·　Esc 返回菜单');
    }
    else if(document.pointerLockElement===canvas)document.exitPointerLock();
    if(next==='menu'){
      if(picker){picker.show(study?'study':'training',study?course:trial);return;}
      $('menuTitle').textContent=canal?'冻水过渠':fireball?'火球术构筑':entered?'训练暂停':'初火练习';
      const {next:task}=taskTracking(state);
      $('enter').textContent=entered?'继续训练':construction?'开始练习':'进入庭院';
      $('intro').textContent=canal?'在水渠学习划界与降温，构筑冻结术。铺冰走到对岸，再试试火球融出的缺口能否补上。':
        fireball?'从光球蓄热开始，完成划界、牵球和打靶，再把学会的操作拼成火球术。':task?taskStep(task).instruction:glacierStatus();
      $('replay').hidden=rehearsal||!(state.chest||Object.keys(state.melt).length);
    }
  }
  function showMilestone(lesson){
    if(!recommended||studyStart!==lesson||course!==lesson||milestoneShown)return;
    milestoneShown=true;
    const freeze=lesson==='freeze',next=$('showcaseStepNext'),stay=$('showcaseStepStay'),explore=$('showcaseStepExplore');
    setText($('showcaseStepTitle'),freeze?'已走过冰路并取样':'已切开木梁并搬动碎料');
    setText($('showcaseStepText'),freeze?
      '下一站到工坊尝试切割与搭架。留在水渠也可以融开一段冰路，再补冻走过去。':
      '切口、碎料和手记会保存在这个浏览器。再次打开游戏时选「继续 · 拆件与搭架」即可回来。');
    setText(next,freeze?'继续到拆件与搭架':'回主菜单');
    setText(stay,freeze?'留在水渠试融冰':'继续在工坊试法');
    explore.hidden=!freeze;
    explore.onclick=()=>{location.href=studyHref('compose');};
    stay.onclick=()=>screen('play');
    next.onclick=()=>{location.href=freeze?studyHref('timber',{guide:true}):'./menu.html';};
    if(freeze)rememberStudy('timber',true);
    screen('milestone');next.focus({preventScroll:true});
  }
  function lockWand(){
    if(document.pointerLockElement!==canvas)canvas.requestPointerLock()?.catch(()=>{
      if(mode!=='play'||document.pointerLockElement===canvas)return;
      awaitingClick=true;hint('点击画面接回鼠标视角，也可右键拖动或用方向键转向');
    });
  }
  function closeBook(lockPointer=true){screen(bookOrigin,'research',lockPointer);}
  $('bookButton').onclick=()=>screen('book');
  $('tasksButton').onclick=()=>screen('book','tasks');
  $('mapButton').onclick=()=>screen('map');
  $('spellTrial').hidden=spellTrial;
  $('beaconTrial').hidden=beaconTrial;
  $('liftTrial').hidden=liftTrial;
  $('archTrial').hidden=archTrial;
  $('graduationTrial').hidden=graduationTrial;
  if(rehearsal)$('storage').textContent=canal?'独立冻水过渠试练 · 进度保留在本页':fireball?'独立火球术试练 · 进度保留在本页':graduationTrial?'结业试练 · 前五项已结算，手记有 23 点可分配':archTrial?'拱门试练 · 前四项已结算，手记有 17 点可分配':liftTrial?'双炉试练 · 前三项已结算，手记有 12 点可分配':
    beaconTrial?'引航灯试练 · 前两项已结算，可在手记分配 7 点成长点':
    spellTrial?'临时试法 · 1 基础火焰　2 扇形火焰　3 蓄力火弹':'从头试练 · 本次练习不写入训练存档';
  $('enter').onclick=$('mapBack').onclick=()=>screen('play');
  $('back').onclick=$('journalReturn').onclick=()=>closeBook();
  document.addEventListener('pointerlockchange',()=>{
    if(mode!=='play')return;
    if(document.pointerLockElement===canvas)awaitingClick=false;
    else if(!awaitingClick)screen('menu');
  });
  addEventListener('blur',()=>{if(mode==='play')screen('menu');});
  addEventListener('pagehide',save);
  const drawingCut=()=>timberStudy&&caster()===composition&&composition.drawingCut;
  function look(dx,dy){
    yaw-=dx*.00215;pitch=T.MathUtils.clamp(pitch-dy*.00215,-1.47,1.47);
  }
  addEventListener('mousemove',e=>{
    if(mode!=='play')return;
    if(drawingCut()){composition.drawMotion(e.movementX,e.movementY);return;}
    if(caster()?.tethering||drag||document.pointerLockElement===canvas)look(e.movementX,e.movementY);
  });
  if(fireball)canvas.addEventListener('wheel',e=>{
    if(mode!=='play'||e.ctrlKey)return;
    const pixelScale=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1;
    const pixels=e.deltaY*pixelScale,practice=caster();
    if(timberStudy&&practice===composition&&composition.adjustWheel(pixels))e.preventDefault();
    else if(practice===fireball&&fireball.tethering){e.preventDefault();fireball.adjustTetherRange(pixels);}
  },{passive:false});
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onmousedown=e=>{if(mode!=='play')return;
    if(e.button===2){
      if(drawingCut()){stop();hint('已取消画线。',1.5);return;}
      drag=true;
    }
    if(e.button!==0)return;
    if(awaitingClick&&!document.pointerLockElement){awaitingClick=false;hint('',0);fire.enableAudio();lockWand();return;}
    if(construction){
      const practice=caster();
      if(!practice)return;
      if(practice===composition){
        pose();down=composition.begin(dir,mana);
        if(down)mana-=compositionCost;
      }else if(practice===canal){pose();down=canal.begin(dir,mana);}
      else down=fireball.begin(aim,dir,mana);
      charge=0;return;
    }
    if(state.tool==='wall'){
      if(mana<wallCost){hint('火墙需要 '+wallCost+' 点魔力');return;}
      if(!walls.cast(has('wallDuration')?7:4,boost())){hint('将准星指向近处平地，放下火墙');return;}
      mana-=wallCost;feedback.cue('ignite',aim?.point);return;
    }
    if(mana<(projectileTool()?8:1)){hint('魔力不足，松手恢复');return;}down=true;charge=0;};
  function equip(id){if(id!=='basic'&&!has(id)){hint('可在研究手记中学习'+names[id]);return;}if(id===state.tool)return;
    stop();state.tool=id;dirty=true;save();toolbar();feedback.cue('equip');hint('已切换　'+names[id],1.4);}
  function groundMovement(timber=false){
    control.enableSnapToGround(.24);
    control.enableAutostep(timber ? .24 : .18,.22,timber);
  }
  function toggleFlight(){
    if(flight){flight.remaining=0;return;}
    const riseTo=Math.min(player.translation().y+flightMagic.takeoff,flightMagic.ceiling);
    flight={remaining:flightMagic.duration,riseTo};
    jumpBuffer=groundGrace=0;grounded=false;
    control.disableSnapToGround();control.disableAutostep();
    feedback.cue('flight');
  }
  function flightLift(height){
    flight.remaining=Math.max(0,flight.remaining-physicsStep);
    if(flight.remaining===0)return -flightMagic.landing*physicsStep;
    const ascend=keys.has('Space'),descend=keys.has('KeyC');
    if(ascend||descend)flight.riseTo=null;
    if(descend&&!ascend)return -flightMagic.descent*physicsStep;
    const ceiling=ascend&&!descend?flightMagic.ceiling:flight.riseTo??height;
    const rise=T.MathUtils.clamp(ceiling-height,0,flightMagic.climb*physicsStep);
    if(flight.riseTo!==null&&rise<.001)flight.riseTo=null;
    return rise;
  }
  addEventListener('keydown',e=>{
    if(e.repeat&&['KeyJ','KeyT','KeyM','KeyE','KeyQ','KeyR','KeyF','Escape','Digit0','Numpad0'].includes(e.code))return;
    if(mode==='book'&&e.target?.matches?.('input,select,textarea')&&e.code!=='Escape')return;
    if(mode==='milestone'){
      if(e.code==='Escape'){e.preventDefault();screen('play','research',false);}
      return;
    }
    if(construction&&(e.code==='KeyT'||e.code==='KeyM'))return;
    if((e.code==='KeyJ'||e.code==='KeyT')&&(mode!=='menu'||entered)){
      const page=construction?'construction':e.code==='KeyJ'?'research':'tasks';
      if(mode==='book'&&journal.page===page)closeBook();else screen('book',page);
      return;
    }
    if(e.code==='KeyM'&&(mode==='map'||mode==='play'||mode==='book')){screen(mode==='map'?'play':'map');return;}
    if(mode==='book'&&e.code==='Escape'){
      // Escape can release a new pointer lock. Reacquire it on the next courtyard click.
      e.preventDefault();closeBook(false);return;
    }
    if(mode==='map'&&e.code==='Escape'){screen('play');return;}
    if(study&&(mode==='play'||mode==='book')&&(e.code==='Digit0'||e.code==='Numpad0')&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      e.preventDefault();equipStudy('empty');return;
    }
    if(mode!=='play')return;
    if(e.code==='Escape'){screen('menu');return;}
    if(timberStudy&&caster()===composition&&composition.handleKey(e)){e.preventDefault();return;}
    if(study&&(e.code==='Digit3'||e.code==='Digit4')){equipStudy(e.code==='Digit3'?'fireball':'freeze');return;}
    if(study&&(e.code==='Digit5'||e.code==='Digit6')){equipStudy(e.code.at(-1));return;}
    if(composition&&construction===composition&&e.code==='KeyR'){
      if(timberStudy)composition.returnToStart();else canal.returnToBank();return;
    }
    if(composition&&construction===composition&&e.code==='KeyE'){pose();composition.identify(dir);return;}
    if(construction&&construction===canal){
      if(e.code==='KeyE'){if(canal.action())showMilestone('freeze');return;}
      if(e.code==='KeyR'){canal.returnToBank();return;}
      if(e.code==='Digit3'||e.code==='Digit4'){stop();canal.equip(e.code==='Digit3'?'fireball':'freeze');return;}
    }
    if(construction&&construction===fireball){
      if(e.code==='KeyE'){fireball.lessonAction();$('bookButton').hidden=!study&&!fireball.learned;return;}
      if(e.code==='KeyR'){fireball.reset();return;}
      if(e.code==='Digit3'){fireball.equip();return;}
    }
    if(e.code==='Space'){
      e.preventDefault();keys.add(e.code);
      if(!e.repeat&&!flight)jumpBuffer=jump.buffer;
      return;
    }
    if(e.code==='KeyF'&&state.arch){toggleFlight();return;}
    if(e.code==='KeyQ'&&has('highHeat')){
      if(heatCycle>0){hint(boost()>1?'高热施法正在生效':'高热施法正在恢复');return;}
      heatCycle=highHeat.duration+highHeat.recharge;feedback.cue('highHeat');hint('高热施法　·　'+highHeat.duration+' 秒');return;
    }
    if(e.code==='KeyR'&&!state.graduated&&state.arch&&!residualMelt){findUntil=elapsed+12;nextFind=0;return;}
    if(e.code==='KeyE'&&!state.chest&&yard.chestReady()&&camera.position.distanceTo(yard.chestAt)<3.1){
      state.chest=true;yard.takeChest();dirty=true;save();renderer.shadowMap.needsUpdate=true;toolbar();feedback.earned('已取出木匣',3);return;
    }
    if(e.code==='KeyE'&&aim?.target?.id.startsWith('practice')&&aim.dist<2.4){
      beacon.resetPractice(aim.target);dirty=true;save();hint('已换上试火木柴');return;
    }
    const id=/^Digit[1-6]$/.test(e.code)?spellKeys[Number(e.code.at(-1))-1]:null;
    if(id){if(!construction)equip(id);return;}
    keys.add(e.code);if(e.code.startsWith('Arrow'))e.preventDefault();
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  function pose(){const p=player.translation();camera.position.set(p.x,p.y+.76,p.z);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld();camera.getWorldDirection(dir);}
  function trace(from,direction,range){
    const h=world.castRayAndGetNormal(new R.Ray(from,direction),range,true,undefined,undefined,capsule);
    if(!h)return null;
    const sample=fireball?.handles.get(h.collider.handle)??canal?.handles.get(h.collider.handle);
    return {target:sample??yard.handles.get(h.collider.handle)??beacon.handles.get(h.collider.handle)??lift.handles.get(h.collider.handle),sample:!!sample,ice:ice.handles.has(h.collider.handle),dist:h.timeOfImpact,
      point:from.clone().addScaledVector(direction,h.timeOfImpact),normal:V().copy(h.normal)};
  }
  const guideRay=V();
  function broadContact(hit,range){
    if(hit?.ice||hit?.target||!iceGuide?.visible||elapsed>=findUntil)return hit;
    guideRay.copy(iceGuide.point).sub(camera.position);
    const along=dir.dot(guideRay),length=guideRay.length();
    if(along<=0||length>range||guideRay.lengthSq()-along*along>.38**2)return hit;
    const contact=trace(camera.position,guideRay.multiplyScalar(1/length),length+.12);
    return contact?.ice?contact:hit;
  }
  function warm(hit,direction,energy,{impact=null,spell='basic',boost=1,spread=1}={}){
    if(!hit||(!hit.target&&!hit.ice&&!(boost>1&&nearIce(ice,hit.point))))return;
    const heated=deliver('Fire',{type:'material'},{heat:()=>{
      const impulse=impact?impact.share*impact.power**1.4*boost:0;
      energy*=boost;
      if(hit.target?.material==='receiver'){
        const changed=lift.heat(hit.target,impact?96*impulse:energy*2.65);
        if(changed)dirty=true;
        return changed;
      }
      if(hit.target?.material==='wood'){
        const changed=beacon.heat(hit.target,impact?72*impulse:energy*3);
        if(changed)dirty=true;
        return changed;
      }
      if(hit.target){
        const t=hit.target,marks=jointMat.uniforms.trail.value;marks[trail++%marks.length].set(...hit.point.toArray(),elapsed);
        const sealed=!state.pulley,before=state.melt[t.id]??0;
        const hotImpact=impact&&boost>1?{...impact,share:impact.share*boost}:impact;
        const broken=yard.heat(t,spell==='focus'?energy*1.65:energy,hit.point,hotImpact);dirty=true;
        if(sealed&&state.pulley)hint('滑轮已解冻，配重落下');
        if(broken){feedback.fracture(hit.point,t.id.startsWith('clasp')?.77:.03);renderer.shadowMap.needsUpdate=true;
          hint(t.id==='seal'?'滑轮已解冻，配重落下':t.label+'已融断');}
        return !!impact||broken||(state.melt[t.id]??0)>before;
      }
      const changed=impact?ice.impact(hit.point,direction,impact.power,impact.share,boost,boost>1):
        ice.melt(hit.point,direction,energy/20,glacierBrush(spell,boost,energy/20,spread));
      const marks=iceMat.uniforms.trail.value;marks[trail++%marks.length].set(...hit.point.toArray(),elapsed);
      return changed;
    }});
    if(!heated)return;
    heatedTarget=hit.target??'ice';heatUntil=elapsed+(impact?.30:.15);
    if(elapsed>=nextHeatEffect){
      const onIce=!hit.target?.material;
      effects.burst(hit.point.clone().addScaledVector(hit.normal,.065),{
        normal:hit.normal,count:impact?8:4,size:impact?.95:.58,color:onIce?0xffe0a0:0xffb567
      });
      nextHeatEffect=elapsed+.22;
    }
  }
  const plumes=[],smokeMaterial=new T.SpriteMaterial({map:fire.impact.material.map,transparent:true,depthWrite:false,color:0xc7edf4});
  function splash(hit,direction,power,share,boost){
    let surface=hit;
    // If a previous shot exposed the backing, the hot splash can still reach the
    // visible lip of the hole. Each sample checks the first obstacle along its own ray.
    if(!hit.target&&!hit.ice){
      const side=V(1,0,0).applyQuaternion(camera.quaternion),up=V().crossVectors(side,direction).normalize();
      const origin=hit.point.clone().addScaledVector(direction,-.57);
      for(const radius of [.14,.28,.42]){
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,d=direction.clone().multiplyScalar(.57).addScaledVector(side,radius*Math.cos(a)).addScaledVector(up,radius*Math.sin(a)).normalize();
          const h=trace(origin,d,.77);
          if(h?.target&&!h.target.material&&h.point.distanceTo(hit.point)<.47){surface=h;break;}
        }
        if(surface!==hit)break;
      }
    }
    if(!surface.target&&!surface.ice&&!(boost>1&&nearIce(ice,surface.point))){
      effects.burst(surface.point.clone().addScaledVector(surface.normal,.035));return;
    }
    warm(surface,direction,0,{impact:{inward:direction,power,share},boost});
    if(surface.target?.material)return;
    const puff=new T.Sprite(smokeMaterial.clone());puff.position.copy(surface.point).addScaledVector(surface.normal,.06);
    puff.scale.setScalar(.15);scene.add(puff);plumes.push({puff,time:0,size:boost>1?2.85:surface.ice?1.15:.49});
    renderer.shadowMap.needsUpdate=true;
  }
  function shotDirection(target){
    const end=target?.point??camera.position.clone().addScaledVector(dir,boltRange);
    return end.clone().sub(tip).normalize();
  }
  function firebolt(){
    const power=charge/chargeLimit();
    if(power<minBoltCharge){hint('再蓄力片刻，松开发射');return;}
    mana-=8;
    if(construction){
      // Use the release-time view, even if the mouse moved since the last rendered frame.
      const wandPoint=camera.worldToLocal(tip.clone());
      pose();
      const target=trace(camera.position,dir,boltRange),depth=Math.min(.55,(target?.dist??4)*.45);
      tip.copy(wandPoint).multiplyScalar(depth/-wandPoint.z).applyMatrix4(camera.matrixWorld);
      const center=target?.point??camera.position.clone().addScaledVector(dir,boltRange);
      const forward=center.clone().sub(tip).normalize();
      const normal=target?.normal??forward.clone().negate();
      const bolt=caster()===canal?canal.releaseFireball(power,tip,forward,center,normal):fireball.release(power,tip,forward,center,normal);
      if(!bolt){mana+=8;return;}
      launchBolt(forward,power,1,1,bolt);
      shotCount++;wandView.release(power);
      return;
    }
    // Ray to reticle from the camera, then converge from the wand on the same world-space point.
    const shotBoost=boost(),target=shotBoost>1?broadContact(aim,boltRange):aim;
    const forward=shotDirection(target);
    const lateral=V(1,0,0).applyQuaternion(camera.quaternion);
    lateral.addScaledVector(forward,-lateral.dot(forward)).normalize();
    const split=state.tool==='split',share=split?.32:1;
    for(const angle of split?[-.163,0,.163]:[0]){
      const direction=forward.clone().multiplyScalar(Math.cos(angle)).addScaledVector(lateral,Math.sin(angle));
      launchBolt(direction,power,share,shotBoost);
    }
    shotCount++;
    wandView.release(power);
  }
  function launchBolt(direction,power,share,shotBoost,cast){
    const size=Math.sqrt(share*shotBoost),o=new T.Group();
    const ball=new T.Mesh(geo,cast?.practice?practiceCore:cast?.spent?cooledCore:core);
    ball.scale.setScalar((.10+power*.066)*size);
    o.add(ball);
    if(!cast?.spent||cast.practice){
      const ember=new T.Mesh(geo,cast?.practice?practiceTail:tail);
      ember.scale.set(.054*size,.052*size,.14*size);
      ember.position.set(.032,.016,.14).multiplyScalar(size);o.add(ember);
      const aura=new T.Sprite(cast?.practice?practiceAura:boltAura);aura.scale.setScalar(.68*size);o.add(aura);
    }
    o.position.copy(tip);o.quaternion.setFromUnitVectors(V(0,0,-1),direction);scene.add(o);
    shots.push({o,direction,distance:0,power,share,boost:shotBoost,cast});
  }
  addEventListener('mouseup',e=>{if(e.button===2)drag=false;if(e.button!==0)return;
    if(mode==='play'&&down){
      if(composition&&caster()===composition){
        pose();
        if(composition.release(dir)&&timberStudy&&recommended&&!milestoneShown)timberMilestoneAt=elapsed+1.25;
      }
      else if(projectileTool())firebolt();
      else if(canal&&caster()===canal){pose();canal.releaseBoundary(dir);}
      else if(fireball){
        const forward=shotDirection(aim),shot=fireball.release(0,tip,forward);
        if(shot){launchBolt(forward,.57,1,1,shot);shotCount++;wandView.release(.57);}
      }
    }
    stop();save();});
  function projectiles(dt){
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i];
      if(s.cast?.advance){
        if(s.cast.advance(s.o.position,dt*12))continue;
      }else{
        const len=Math.min(boltRange-s.distance,dt*12);
        const h=trace(s.o.position,s.direction,len);s.distance+=len;
        if(!h&&s.distance<boltRange){s.o.position.addScaledVector(s.direction,len);continue;}
        if(s.cast)s.cast.impact(h);else if(h)splash(h,s.direction,s.power,s.share,s.boost);
      }
      scene.remove(s.o);shots.splice(i,1);
    }
  }
  function step(){
    canal?.updateSupport(physicsStep);
    const priorPhase=state.lift.phase,movingLift=lift.advance(physicsStep,yard.cart,feedback.cue);
    if(movingLift.changed)dirty=true;
    if(priorPhase!==state.lift.phase){save();hint('双销到位　·　配重接手');}
    const speed=flight?flightMagic.speed:keys.has('ShiftLeft')||keys.has('ShiftRight')?5.1:3.35;
    const drawing=drawingCut();
    let x=+keys.has('KeyD')-+keys.has('KeyA'),z=+keys.has('KeyS')-+keys.has('KeyW');
    if(drawing)x=z=0;
    const len=Math.max(1,Math.hypot(x,z));x*=speed*physicsStep/len;z*=speed*physicsStep/len;
    if(!drawing)look((+keys.has('ArrowRight')-+keys.has('ArrowLeft'))*10,(+keys.has('ArrowDown')-+keys.has('ArrowUp'))*8);
    const jumping=!drawing&&!flight&&jumpBuffer>0&&groundGrace>0;
    jumpBuffer=Math.max(0,jumpBuffer-physicsStep);
    if(jumping)jumpBuffer=groundGrace=0;
    gravity=jumping?jump.speed:Math.max(-11,gravity-11*physicsStep);
    const p=player.translation();
    const ground=movingLift.delta>0?world.castRay(new R.Ray(V(p.x,p.y-.77,p.z),V(0,-1,0)),.15,true,undefined,undefined,capsule):null;
    const riding=ground?.collider.parent()?.handle===lift.deck.body.handle;
    const movement={x:x*Math.cos(yaw)+z*Math.sin(yaw),y:riding&&gravity<=0?movingLift.delta:gravity*physicsStep,z:z*Math.cos(yaw)-x*Math.sin(yaw)};
    if(flight){
      const limit=courtyardWall-.85;
      movement.x=T.MathUtils.clamp(p.x+movement.x,-limit,limit)-p.x;
      movement.z=T.MathUtils.clamp(p.z+movement.z,-limit,limit)-p.z;
      movement.y=flightLift(p.y);
    }
    control.computeColliderMovement(capsule,movement);
    const m=control.computedMovement();
    if(state.lift.phase==='docked'&&!state.arch&&movement.z<-.012&&m.z>movement.z*.62&&
       Math.abs(p.x-archSite.x)<1.6&&p.z<archSite.z+archSite.entry+.65&&p.z>archSite.z+archSite.exit){
      for(let i=0;i<control.numComputedCollisions();i++){
        const collision=control.computedCollision(i);
        if(!collision||!ice.handles.has(collision.collider?.handle))continue;
        archBlock=V().copy(collision.witness1);archBlockUntil=elapsed+2.8;break;
      }
    }
    // Ignore sub-millimetre contact corrections along a level floor while standing still.
    const touchingGround=control.computedGrounded();
    if(!x&&!z&&touchingGround&&Math.hypot(m.x,m.z)<.001){m.x=0;m.z=0;}
    player.setNextKinematicTranslation({x:p.x+m.x,y:p.y+m.y,z:p.z+m.z});
    world.step();
    if(flight&&movement.y<0&&touchingGround){flight=null;groundMovement();}
    grounded=!flight&&gravity<=0&&(riding||touchingGround);
    composition?.step(physicsStep,player.translation(),grounded);
    if(grounded)gravity=-.6;
    else if(!flight&&gravity>0&&m.y<.001)gravity=0;
    groundGrace=grounded?jump.grace:Math.max(0,groundGrace-physicsStep);
    canal?.step(physicsStep,player.translation(),grounded);
    const old=state.cartX,wasRolling=yard.rolling;yard.update();if(Math.abs(state.cartX-old)>.00001)dirty=true;
    if(!wasRolling&&yard.rolling){feedback.cue('release',V(old,1,9.2));hint('冰连接已断　·　运料车开始下滑');}
    if(old<yard.line&&state.cartX>=yard.line){feedback.crossing();hint('运料车越过白线');}
    if(state.chest&&!state.cart&&yard.rolling&&state.cartX>=yard.line){state.cart=true;dirty=true;save();toolbar();feedback.earned('已释放运料车',4,.7);}
    if(lift.arrived(yard.cart)){
      dirty=true;save();toolbar();feedback.cue('dock',V().copy(yard.cart.translation()));
      renderer.shadowMap.needsUpdate=true;
      feedback.earned('运料车已送达上层',5,.3);
    }
    if(state.lift.phase==='docked'&&!state.arch&&arch.pass(p,player.translation())){
      state.arch=true;dirty=true;save();toolbar();feedback.cue('arch',arch.crossing);hint('习得飞行魔法　·　按 F 起飞');
      feedback.earned('已穿过冰封拱门',6,.2);
    }
    if(beacon.step(1/60))dirty=true;
    if(!state.beacon&&beacon.lit){
      steadyFire=down?0:steadyFire+1/60;
      if(state.cart&&steadyFire>=.75){
        state.beacon=true;dirty=true;save();toolbar();
        feedback.earned('已重燃山口引航灯',5);
      }
    }
  }
  function resize(){
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();fieldMap.resize(camera.aspect);
    wandView.resize(innerWidth,innerHeight);
    if(mode==='map')showFieldMap();
  }
  resize();addEventListener('resize',resize);
  const marker=$('beaconMarker'),markPosition=V(),right=V(),guidanceHud=$('guidanceHud');
  let hudBounds;
  const measureHud=()=>{hudBounds=guidanceHud.getBoundingClientRect();};
  new ResizeObserver(measureHud).observe(guidanceHud);addEventListener('resize',measureHud);
  const iceMeters=document.querySelectorAll('[data-ice-meter]'),icePercents=document.querySelectorAll('[data-ice-percent]');
  const iceStatuses=document.querySelectorAll('[data-ice-status]'),iceGuideKey=$('iceGuideKey');
  let previousPercent=-1;
  const gaugeFields=[$('leftFurnace'),$('rightFurnace')];
  function updateFurnaces(focus){
    const shown=focus.current?.id==='lift';
    $('furnaceReadout').hidden=!shown;if(!shown)return;
    for(const [i,el] of gaugeFields.entries()){
      const meter=lift.meter(i);el.classList.toggle('latched',meter.raised);
      el.style.setProperty('--heat',meter.percent+'%');
      el.lastElementChild.textContent=meter.raised?(state.lift.phase==='rising'?'已锁定':'余温 '+meter.seconds.toFixed(1)+'秒'):meter.percent+'%';
    }
  }
  function guideGoal(focus){
    if(focus.current)return {id:focus.current.id,...focus.step};
    if(!state.arch||state.graduated||residualMelt||ice.cleared)return null;
    const casting=!flight&&camera.position.distanceTo(arch.castingMark)>3.3;
    return {id:glacierTask.id,point:casting?arch.castingMark:guidance.glacierMark,label:casting?'高处施法位':glacierTask.label};
  }
  function showFieldMap(){
    const focus=taskFocus(),goal=guideGoal(focus);
    const discovered=new Set(trainingTasks.filter(task=>task.done(state)||task===focus.next).map(task=>task.id));
    discovered.add(glacierTask.id);
    const title=focus.tracked?.title??(goal?.id===glacierTask.id?glacierTask.title:focus.next?'未追踪任务':'庭院自由练习');
    const caption=focus.prerequisite?title+' · 先完成「'+focus.prerequisite.title+'」':title;
    fieldMap.show({goal,caption,discovered},camera.position,yaw);
  }
  function locateGoal(focus,range){
    marker.hidden=true;
    const tracking=mode==='play'&&state.arch&&!state.graduated&&!residualMelt&&!ice.cleared&&elapsed<findUntil;
    if(!tracking)iceGuide=null;
    else if(elapsed>=nextFind){
      iceGuide=findIceGuide(ice,camera,trace,projectileTool()?boltRange:has('highHeat')?highHeat.reach:flameRange());
      nextFind=elapsed+.36;
    }
    drawIceGuide(iceGuide,elapsed);
    if(mode!=='play')return;
    const objective=tracking?{point:iceGuide?.point,label:iceGuide?.visible?'残冰':'换角度找残冰'}:guideGoal(focus);
    if(!objective||objective.target&&aim?.target===objective.target&&aim.dist<=range)return;
    const {point:goal,label}=objective;
    if(!goal)return;
    drawGuideMarker(goal,label,tracking?1:0);
  }
  function drawGuideMarker(goal,label,precision,object=false){
    markPosition.copy(goal).project(camera);
    const outOfView=Math.abs(markPosition.x)>.89||Math.abs(markPosition.y)>.85||Math.abs(markPosition.z)>1;
    let bearing;
    if(outOfView){
      markPosition.copy(goal).applyMatrix4(camera.matrixWorldInverse);
      markPosition.x*=camera.projectionMatrix.elements[0];markPosition.y*=camera.projectionMatrix.elements[5];
      if(Math.hypot(markPosition.x,markPosition.y)<.001)markPosition.x=1;
      const scale=Math.max(Math.abs(markPosition.x)/.86,Math.abs(markPosition.y)/.79);
      markPosition.x/=scale;markPosition.y/=scale;
      bearing=Math.atan2(-markPosition.y,markPosition.x);
    }
    const x=(.5+.5*markPosition.x)*innerWidth,y=(.5-.5*markPosition.y)*innerHeight;
    let markerX=x,markerY=y;
    const labelHalfWidth=label.length*6+25,markerHeight=42;
    if(hudBounds?.width&&x-labelHalfWidth<hudBounds.right&&y>=hudBounds.top&&y-markerHeight<hudBounds.bottom){
      const rightEdge=hudBounds.right+labelHalfWidth+6,bottomEdge=hudBounds.bottom+markerHeight+6;
      if(rightEdge-x<bottomEdge-y)markerX=rightEdge;else markerY=bottomEdge;
      bearing??=Math.atan2(y-markerY,x-markerX);
    }
    if(bearing!==undefined)marker.style.setProperty('--bearing',bearing+'rad');
    marker.hidden=false;
    marker.classList.toggle('edge',bearing!==undefined);
    marker.classList.toggle('object-marker',object);
    marker.style.left=markerX+'px';
    marker.style.top=markerY+'px';
    setText(marker.lastChild,label+'　'+camera.position.distanceTo(goal).toFixed(precision)+' m');
  }
  function meltResidualIce(dt){
    if(!state.arch||state.graduated||!ice.remaining)return;
    residualMelt??=beginResidualMelt(ice);
    if(!residualMelt)return;
    residualMelt.elapsed+=dt;
    if(residualMelt.elapsed<.12)return;
    ice.erodeSamples(residualMelt.samples,residualMelt.rate*residualMelt.elapsed);
    residualMelt.elapsed=0;
  }
  function finishGraduation(){
    if(finishingGraduation||elapsed<graduationRetry)return;
    finishingGraduation=true;
    Promise.resolve(save()).then(()=>{
      if(db&&ice.pending.size){graduationRetry=elapsed+.7;return;}
      state.graduated=true;residualMelt=null;dirty=true;
      save();showInlay(true);renderer.shadowMap.needsUpdate=true;
      if(mode==='book'){updateBook();if(journal.page==='tasks')journal.refreshTasks();}
      feedback.graduated();
    }).finally(()=>{finishingGraduation=false;});
  }
  function updateGraduation(){
    if(mode==='play'&&state.arch&&!state.graduated&&ice.cleared)finishGraduation();
    iceGuideKey.hidden=!state.arch||state.graduated||!!residualMelt||ice.cleared;
    const melted=100-remainingPercent();
    if(previousPercent!==melted){
      for(const meter of iceMeters)meter.value=melted;
      for(const percent of icePercents)setText(percent,melted===100?'100%':melted.toFixed(1)+'%');
      previousPercent=melted;
    }
    const status=glacierStatus();
    for(const text of iceStatuses)setText(text,status);
  }
  function frame(now){
    const dt=Math.min(.12,Math.max(0,(now-last)/1000));last=now;elapsed+=dt;
    if(mode==='play'&&course==='timber'&&!down&&timberMilestoneAt!==null&&
      (elapsed>=timberMilestoneAt||!composition.moving)){
      timberMilestoneAt=null;showMilestone('timber');
    }
    const active=mode==='play',practice=caster(),powered=projectileTool(),charging=active&&down&&powered;
    if(active){heatCycle=Math.max(0,heatCycle-dt);acc+=dt;while(acc>=physicsStep){step();acc-=physicsStep;}}
    if(charging){
      const limit=chargeLimit(),before=charge;
      charge=Math.min(limit,charge+dt);
      if(before<limit&&charge>=limit)feedback.cue('charged');
    }
    pose();aim=trace(camera.position,dir,boltRange);
    const depth=Math.min(.55,(aim?.dist??4)*.45),chargeRatio=charging?charge/chargeLimit():0;
    const channeling=active&&down&&!powered&&!exhausted&&!construction;
    wandView.update(camera,tip,depth,dt,elapsed,{active,grounded,channeling:channeling||active&&practice?.practicing,charge:chargeRatio,yaw,pitch});
    const range=flameRange(),direct=aim&&aim.dist<=range?aim:null,usingWall=state.tool==='wall',focus=state.tool==='focus';
    const castBoost=boost(),hit=down&&castBoost>1?broadContact(direct,range):direct;
    jointMat.uniforms.clock.value=iceMat.uniforms.clock.value=core.uniforms.clock.value=elapsed;
    jointMat.uniforms.heat.value=0;
    iceMat.uniforms.wideHeat.value=0;
    jointMat.uniforms.heatFalloff.value=iceMat.uniforms.heatFalloff.value=focus?10:5;
    if(active){
      if(channeling){
        const used=Math.min(dt,mana/rate());mana=Math.max(0,mana-used*rate());heatTime+=used;
        const end=hit?.point??camera.position.clone().addScaledVector(dir,range);
        const hot=castBoost>1,iceContact=hit&&(hit.ice||(hot&&!hit.target&&nearIce(ice,hit.point)));
        if(state.tool==='fan'){
          fire.beam.visible=fire.impact.visible=false;fire.volume(.036);
          fan.draw(tip,end,V(1,0,0).applyQuaternion(camera.quaternion),V(0,1,0).applyQuaternion(camera.quaternion),range,elapsed,trace);
        }else{
          fire.uniforms.spread.value=focus?0:.017;
          const strength=focus?(hot?.43:.10):(hot?1.85:1);
          fire.show(tip,end,iceContact||hit?.target?hit.normal:null,elapsed,strength,{wet:!hit?.target?.material,focused:focus,boost:castBoost});
        }
        if(heatTime>=1/15||mana===0){
          const energy=heatTime*20*(has('strength')?1.25:1);
          const spell=state.tool;
          if(spell==='fan')fan.heat(energy,(h,d,e)=>warm(h,d,e,{spell,boost:castBoost}),hot?2.4:.72);
          else warm(hit,dir,energy,{spell,boost:castBoost});
          heatTime=0;
        }
        if(hit?.target&&!hit.target.material){jointMat.uniforms.spot.value.copy(hit.point);jointMat.uniforms.heat.value=1;}
        iceMat.uniforms.spot.value.copy(end);iceMat.uniforms.heat.value=iceContact?(focus?1.7:1)*castBoost:0;
        if(iceContact&&hot)iceMat.uniforms.wideHeat.value=focus?2.1:3.36;
        if(mana<.001){exhausted=true;fire.stop();iceMat.uniforms.heat.value=0;hint('魔力耗尽，松手恢复');}
      }else if(down&&composition&&practice===composition){
        mana=Math.max(0,mana-dt*compositionRate);
        if(mana===0){
          if(!drawingCut())composition.release(dir);
          stop();hint('魔力耗尽，松手恢复');
        }
      }else if(!down)mana=Math.min(capacity(),mana+dt*(has('recovery')?8:5));
      projectiles(dt);walls.update(dt);meltResidualIce(dt);
    }
    const iceChanged=ice.flush(state.arch?8:Infinity);if(!construction)updateGraduation();
    right.set(1,0,0).applyQuaternion(camera.quaternion);walls.preview(mode==='play'&&usingWall?aim:null,right);
    if(!down||exhausted||state.tool!=='fan')fan.mesh.visible=false;
    for(let i=plumes.length-1;i>=0;i--){
      const p=plumes[i];p.time+=dt;p.puff.position.y+=dt*.45;
      p.puff.scale.setScalar(.12+p.size*p.time);p.puff.material.opacity=Math.max(0,.76-p.time*1.15);
      if(p.time>.67){scene.remove(p.puff);p.puff.material.dispose();plumes.splice(i,1);}
    }
    const target=aim?.target,reticle=$('reticle');
    const aimedMaterial=target??(aim?.ice?'ice':null);
    const outOfRange=!construction&&aimedMaterial&&!usingWall&&!powered&&aim.dist>range;
    const heating=!!aimedMaterial&&aimedMaterial===heatedTarget&&elapsed<heatUntil;
    chargeGlow.visible=charging&&chargeRatio>0;
    if(chargeGlow.visible){
      chargeGlow.position.copy(tip);
      chargeGlow.scale.setScalar(depth*(.085+chargeRatio*.18));
      chargeGlow.material.opacity=.35+chargeRatio*.50;
    }
    let label='';
    if(charging){
      const percent=Math.round(chargeRatio*100);
      label=chargeRatio>=1?'蓄力完成　·　松开发射':'蓄力 '+percent+'%　·　'+(chargeRatio>=minBoltCharge?'可松开发射':'继续按住');
    }
    else if(construction)label=aim?.sample?target.label:'';
    else if(usingWall)label=walls.placeable?'左键　放置火墙':'瞄准近处平地';
    else if(target?.material==='receiver'){
      const meter=lift.meter(target.index);
      label=target.label+'　'+(meter.raised?'锁销已抬':meter.percent+'% 热量');
    }
    else if(target?.material==='wood'){
      const percent=Math.round(100*(target.state.heat-ambient)/(target.ignition-ambient));
      label=target.label+'　'+(target.state.burning?'燃烧中':Math.max(0,percent)+'% 引燃');
      if(target.id.startsWith('practice')&&target.state.burning&&aim.dist<2.4)label+='　·　E 更换木柴';
    }else if(target)label=target.label+'　'+Math.round(100*(1-(state.melt[target.id]||0)/target.total))+'%';
    else if(!state.chest&&yard.chestReady()&&camera.position.distanceTo(yard.chestAt)<3.1)label='E　取出木匣';
    else if(aim?.ice)label='巨冰　·　'+aim.dist.toFixed(1)+' m';
    if(!charging&&outOfRange)label+='　·　超出射程';
    else if(!charging&&heating)label+='　·　受热中';
    setText($('aim'),label);
    reticle.classList.toggle('hot',usingWall?walls.placeable:!!aimedMaterial&&!outOfRange);
    reticle.classList.toggle('far',!!outOfRange);
    reticle.classList.toggle('heating',heating);
    reticle.classList.toggle('charging',charging);
    reticle.classList.toggle('charged',charging&&chargeRatio>=1);
    reticle.classList.toggle('drawing-cut',active&&drawingCut());
    if(charging)reticle.style.setProperty('--charge',chargeRatio*100+'%');
    if(construction){
      const show=composition&&practice===composition?composition:construction;
      fireball?.update({active:active&&practice===fireball,dt,clock:elapsed,tip,forward:dir,showGuide:show===fireball});
      canal?.update({active,dt,clock:elapsed,forward:dir,showGuide:show===canal});
      composition?.update({active,dt,tip,forward:dir,showGuide:show===composition});
      const guide=active&&show===composition&&composition.identificationGuide();
      if(guide)drawGuideMarker(guide.point,guide.label,1,true);
      else marker.hidden=true;
    }else{
      const mission=taskFocus();
      $('assignment').hidden=!mission.tracked;
      if(mission.tracked){
        setText($('lessonStatus'),mission.prerequisite?'先完成 · '+mission.prerequisite.title:mission.step.status);
        setText($('questTitle'),mission.tracked.title);setText($('quest'),mission.step.instruction);
      }
      updateFurnaces(mission);locateGoal(mission,range);
    }
    const empty=studySpell==='empty';
    setText($('spell'),empty?'空手':practice?.spell??names[state.tool]);
    setText($('castHelp'),empty?'3–6 切换已封装术式':practice?.help??(usingWall?'瞄准地面放置':powered?'按住蓄力，松手发射 · '+boltRange+' m':'按住施法 · '+range+' m'));
    $('fill').style.width=(mana/capacity()*100)+'%';setText($('meter'),Math.floor(mana)+' / '+capacity()+'　魔力');
    wand.style.filter=castBoost>1?'drop-shadow(0 0 13px #ff8a4b)':charge>0?'drop-shadow(0 0 '+charge*9+'px #ffac51)':flight?'drop-shadow(0 0 7px #8bdfec)':'';
    if(has('highHeat')){
      $('highHeatStatus').classList.toggle('active',castBoost>1);
      $('heatTimer').textContent=castBoost>1?'生效 '+Math.ceil(heatCycle-highHeat.recharge)+' 秒':heatCycle>0?'恢复 '+Math.ceil(heatCycle)+' 秒':'就绪';
    }
    if(state.arch){
      $('flightStatus').classList.toggle('active',!!flight);
      $('flightTimer').textContent=flight?(flight.remaining>0?Math.ceil(flight.remaining)+' 秒':'缓降中'):'就绪';
      $('flightControls').hidden=!(flight?.remaining>0);
    }
    if(elapsed>hintUntil)$('hint').textContent='';
    if(elapsed-lastSave>.7){save();lastSave=elapsed;}
    if(mode==='play'&&(iceChanged||down||composition?.moving||Math.abs(yard.cart.linvel().x)>.02||state.lift.phase==='rising')&&elapsed-shadowTime>.23){renderer.shadowMap.needsUpdate=true;shadowTime=elapsed;}
    lift.draw(dt,elapsed);arch.light(state.arch,elapsed);beacon.draw(elapsed);effects.draw(elapsed,mode==='play'?dt:0);
    feedback.update(dt,yard);fire.updateWater(elapsed);renderer.render(scene,mode==='map'?fieldMap.camera:camera);
    composition?.capturePhoto(canvas);requestAnimationFrame(frame);
  }
  if(study){
    canal.setBankX(studyBankX(course));
    if(course==='fireball')placePractice(V(...lessonSite.spawn),fireball.aimPoint());
    else if(course==='flip')placePractice(composition.start??V(...flipSite.spawn),V(...flipSite.look));
    else if(course==='timber')placePractice(composition.start??V(...timberSite.start.cut[0]),composition.look);
    else canal.returnToBank();
    setText($('practiceReset'),course==='fireball'?'复位练习和站位':course==='timber'?'返回工坊入口':'返回岸边');
    world.step();pose();
  }else if(fireball)restartFireball(fireball.aimPoint());
  else{if(canal)placePractice(V(...canalSite.spawn),canal.firstLook);world.step();pose();}
  if(studyStart==='compose'&&entry.get('objects')==='1')composition.book.showObjects();
  $('enter').disabled=false;
  if(unifiedEntry)screen(entry.get('book')==='1'?'book':'play','research',false);else screen('menu');
  function onScreen(point){
    const ndc=point.clone().project(camera);return [(ndc.x+1)*innerWidth/2,(1-ndc.y)*innerHeight/2];
  }
  function wandEffect(){
    if(chargeGlow.visible)return onScreen(chargeGlow.position);
    if(fan.mesh.visible)return onScreen(V().fromBufferAttribute(fan.positions,0));
    if(fire.beam.visible)return onScreen(fire.uniforms.start.value);
    return null;
  }
  window.trainingStatus=(offsets=[],waterProbes=[])=>({state:structuredClone(state),mode,mana,capacity:capacity(),heatCycle,boost:boost(),archBlock:archBlock?.toArray(),meshTime:ice.meshTime,points:points(state),yaw,pitch,eye:camera.position.toArray(),shotCount,
    wandTip:onScreen(tip),wandEffect:wandEffect(),
    iceLeft:ice.remaining,iceTotal:ice.initial,iceParts:ice.parts.size,iceColliders:ice.handles.size,
    foundIce:iceGuide?.point.toArray(),iceGuideVisible:!!iceGuide?.visible,residualHeat:!!residualMelt,flightSeconds:flight?.remaining??null,grounded,
    profile:offsets.map(x=>trace(camera.position.clone().addScaledVector(V(1,0,0).applyQuaternion(camera.quaternion),x),dir,boltRange)?.dist??null),
    hitDistance:aim?.dist,hitPoint:aim?.point.toArray(),iceEdits:ice.rebuilds,aim:aim?.target?.id??(aim?.ice?'ice':null),rolling:yard.rolling,ready:yard.chestReady(),charge,
    chargeLimit:chargeLimit(),flameRange:flameRange(),walls:walls.active,canPlaceWall:walls.placeable,lit:beacon.lit,waterDrops:fire.water.length,
    deckHeight:lift.height,cartY:yard.cart.translation().y,onDeck:lift.loaded(yard.cart),projectiles:shots.length,wallRemaining:walls.remaining,
    cues:[...feedback.events],fireball:fireball?.status(),canal:canal?.status(),composition:composition?.status(waterProbes),study:study?{course,spell:studySpell}:null,
    targets:Object.fromEntries([...yard.targets,...beacon.targets,...lift.targets].map(([k,t])=>[k,t.center.toArray()]))});
  requestAnimationFrame(frame);
}
async function start(){
  if(rehearsal||!navigator.locks){await play();return;}
  await navigator.locks.request(slot,{ifAvailable:true},async lock=>{
    if(!lock){$('enter').textContent='已有训练窗口';$('intro').textContent='请返回已打开的训练窗口，或关闭它后刷新本页。';return;}
    await play();await new Promise(()=>{});
  });
}
start().catch(error=>{
  console.error(error);
  $('enter').textContent='庭院未能加载';
  $('intro').textContent='请用支持 WebGL 2 的 Chrome 或 Edge 打开，再刷新重试。';
  const back=document.createElement('a');back.href='./menu.html';back.textContent='返回主菜单';
  $('intro').append('　',back);
});
