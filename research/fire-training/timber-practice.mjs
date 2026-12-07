import {T,V} from '../lab.mjs';
import {createCompositionBook} from './composition-book.mjs';
import {compositionCost} from './composition-practice.mjs';
import {createLessonEffects} from './fireball-lesson-effects.mjs';
import {createTimberField} from './timber-field.mjs';
import {timberGoal,timberSite} from './timber-site.mjs';

export const timberSave='jianxing-study-timber-v1';
const title='拆件与搭架';
const $=id=>document.getElementById(id);
const setText=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text;};
const clamp=T.MathUtils.clamp,rad=T.MathUtils.degToRad;
const minStroke=12;
function readSave(){
  try{return JSON.parse(localStorage.getItem(timberSave))??{};}catch{return {};}
}

export function createTimberPractice({scene,world,capsule,camera,texture,hint,cue,resume,relocate,equipSlot}){
  const saved=readSave(),photos={};
  for(const [id,photo] of Object.entries(saved.photos??{})){
    if(typeof photo==='string'&&photo.startsWith('data:image/jpeg;base64,')&&photo.length<50000)photos[id]=photo;
  }
  let dirty=false,warned=false,selected=null,held=null,identifying=false,locating=null,photoPending=null,result='';
  const bench=createTimberField({scene,world,capsule,saved:saved.bench??{},changed,cue});
  const effects=createLessonEffects(scene,texture);
  const strokeMark=$('timberCutStroke');
  const plane=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    color:0x54dfda,transparent:true,opacity:.21,side:T.DoubleSide,depthWrite:false,toneMapped:false
  }));
  const frame=new T.LineLoop(new T.BufferGeometry().setFromPoints([V(-.5,-.5),V(.5,-.5),V(.5,.5),V(-.5,.5)]),
    new T.LineBasicMaterial({color:0x92f3ed,toneMapped:false}));
  plane.add(frame);plane.visible=false;scene.add(plane);
  let lineBuffer=new T.BufferAttribute(new Float32Array(2400),3);
  const intersection=new T.LineSegments(new T.BufferGeometry().setAttribute('position',lineBuffer),
    new T.LineBasicMaterial({color:0xffdf93,depthTest:false,toneMapped:false}));
  intersection.visible=false;intersection.frustumCulled=false;intersection.renderOrder=5;scene.add(intersection);
  const ghost=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({
    color:0xebc47d,opacity:.32,transparent:true,depthWrite:false,toneMapped:false
  }));
  ghost.visible=false;scene.add(ghost);

  const book=createCompositionBook({
    saved,prepare,equip:equipSlot,changed,hint,bench,photos,objectNames:bench.names,
    timber:{exercise:restart,goalText},
    identify(id){resume();identifying=true;locating=id??null;hint('对准物体按 E 指认。按 J 返回手记。',6);}
  });

  function changed(){dirty=true;}
  function save(){
    if(!dirty)return;
    try{
      localStorage.setItem(timberSave,JSON.stringify({...book.snapshot(),photos,bench:bench.snapshot()}));
      dirty=false;
    }catch{
      if(!warned){warned=true;hint('本地研习存档未写入，请保留此页。');}
    }
  }
  function restart(exercise){
    cancel();locating=null;identifying=false;result='';
    if(exercise==='goal')selected=null;
    bench.reset(exercise);
    relocate(...timberSite.start[exercise].map(p=>V(...p)));
    book.refresh();save();
    if(exercise==='goal')resume();
    hint('',0);
  }
  function returnToStart(){
    if(bench.goal==='carrying'){hint('请把样本带回工坊入口。');return;}
    relocate(...timberSite.start[bench.exercise].map(p=>V(...p)));
  }
  function prepare(recipe,name){
    locating=null;identifying=false;result='';selected={recipe,name:name||'术式草稿',trial:true};resume();
  }
  function equip(slot){
    const found=book.readSlot(slot);
    if(!found)return false;
    locating=null;identifying=false;result='';selected={name:found.name,recipe:found.recipe,trial:false};cue('equip');return true;
  }
  function identify(forward){
    if(bench.take(feetCenter())){save();return;}
    const hit=bench.ray(camera.position,forward);
    if(!hit){hint('对准木件、碎块或支点，再按 E 指认。');return;}
    const {item}=hit;bench.identify(item);photoPending=item.id;
    if(locating===item.id)locating=null;
    result='已指认 · '+item.name;hint(result,2.5);cue('equip',hit.point);save();
  }
  function feetCenter(){return V().copy(capsule.parent().translation());}
  function goalText(){
    if(bench.goal==='done')return '样本已带回工坊入口。';
    if(bench.goal==='carrying')return '把样本带回工坊入口。';
    if(bench.goal==='open')return timberGoal;
    if(bench.exercise==='links')return '指认短板和木支架。试试「结」拉住板，再用「缚」把板接牢。';
    return '划出切面切开木梁，重新指认一块碎料，再试着把它搬开。';
  }
  function identificationGuide(){
    if(held)return null;
    let id=locating;
    if(!id&&bench.exercise!=='goal'){
      const uncut=bench.exercise==='cut'?['lesson',...[...bench.pieces.values()]
        .filter(item=>item.source==='lesson').map(item=>item.id),'iron']:['board','stand'];
      id=uncut.find(key=>bench.target(key)&&!bench.known.has(key));
    }
    const point=bench.target(id);
    return point?{point,label:bench.names[id]}:null;
  }
  function localPoint(item,point){
    return point.clone().sub(item.body.translation()).applyQuaternion(new T.Quaternion().copy(item.body.rotation()).invert());
  }
  function begin(forward,mana){
    if(identifying){identify(forward);return false;}
    if(mana<compositionCost+.5){hint('魔力不足，等魔力恢复。');return false;}
    if(!selected){hint('按 J 构筑术式，或用 5、6 选取已封装的术式。');return false;}
    const {steps}=selected.recipe;
    const cutting=steps.start.find(step=>step.id==='boundary'),tether=steps.start.find(step=>step.id==='tether');
    const hit=cutting||tether?bench.ray(camera.position,forward,9):null;
    if((cutting||tether)&&(!hit||!bench.pieces.has(hit.item.id))){
      hint(cutting?'把准星对准可试切的实物。':'对准已指认的可搬木件。');return false;
    }
    if(tether){
      const item=hit.item;
      if(!item.body.isDynamic()||!bench.known.has(item.id)||tether.target!=='aim'&&tether.target!==item.id){
        hint('对准术式所选的木件。新碎块要先按 E 指认。');return false;
      }
    }
    held={recipe:selected.recipe,trial:selected.trial,name:selected.name,cut:null,carry:null,pose:null};
    if(cutting){
      held.cut={item:hit.item,point:localPoint(hit.item,hit.point),angle:0,axis:hit.item.axis,
        stroke:cutting.shape==='drawnPlane'?new T.Vector2():null,plan:null};
      if(held.cut.stroke)hint('',0);
      refreshCut(forward);
    }
    if(tether){
      const {item,point}=hit;
      const start=V().copy(item.body.translation()),rotation=new T.Quaternion().copy(item.body.rotation());
      held.carry={item,local:localPoint(item,point),distance:camera.position.distanceTo(point),start,rotation,startRotation:rotation.clone(),desired:start.clone()};
      item.body.setGravityScale(0,true);
    }
    result='';return true;
  }
  function updateCarry(forward){
    const carry=held.carry;
    const {item,local,distance,rotation}=carry;
    carry.desired.copy(camera.position).addScaledVector(forward,distance).sub(local.clone().applyQuaternion(rotation));
    carry.desired.y=Math.max(.13,carry.desired.y);
    const lash=held.recipe.steps.release.find(step=>step.id==='lash');
    const ids=lash?[end(lash.first),end(lash.second)]:[];
    const other=ids.includes(item.id)?bench.pick(ids.find(id=>id!==item.id)):null;
    const pose=other?bench.seat(item,other,carry.desired):null;
    held.pose=pose;
    const goal=pose?.position??carry.desired,turn=pose?.rotation??rotation;
    const body=item.body;
    body.setLinvel(goal.clone().sub(body.translation()).multiplyScalar(11).clampLength(0,6),true);
    const diff=turn.clone().multiply(new T.Quaternion().copy(body.rotation()).invert());
    if(diff.w<0)diff.set(-diff.x,-diff.y,-diff.z,-diff.w);
    body.setAngvel(V(diff.x,diff.y,diff.z).multiplyScalar(18).clampLength(0,6),true);
  }
  function refreshCut(forward){
    const current=held.cut,{item,stroke}=current,q=item.body.rotation(),position=item.body.translation();
    const inverse=new T.Quaternion().copy(q).invert();
    let normal,tangent;
    if(stroke){
      const anchor=current.point.clone().applyQuaternion(q).add(position);
      drawStroke(stroke,anchor);
      if(stroke.lengthSq()<minStroke*minStroke){
        current.plan=null;plane.visible=intersection.visible=false;return;
      }
      tangent=V(stroke.x,-stroke.y,0).normalize().applyQuaternion(camera.quaternion);
      const eyeRay=anchor.sub(camera.position).normalize();
      normal=V().crossVectors(tangent,eyeRay).normalize().applyAxisAngle(tangent,rad(current.angle)).applyQuaternion(inverse);
    }else{
      const hit=bench.ray(camera.position,forward,9);
      if(!held.carry&&hit?.item===item)current.point=localPoint(item,hit.point);
      const axis=current.axis===0?V(1):V(0,0,1);
      normal=axis.applyAxisAngle(current.axis===0?V(0,0,1):V(1),rad(current.angle));
    }
    const offset=normal.dot(current.point),cache=current.plan;
    if(!cache||normal.distanceToSquared(cache.normal)>1e-12||Math.abs(offset-current.anchorOffset)>1e-6){
      current.plan=bench.previewSplit(item,normal,offset);current.anchorOffset=offset;
    }
    const plan=current.plan,n=plan.normal.clone().applyQuaternion(q);
    const center=item.bounds.getCenter(V());
    center.addScaledVector(plan.normal,plan.offset-plan.normal.dot(center));
    plane.position.copy(center.applyQuaternion(q).add(position));
    const reference=Math.abs(n.y)>.95?V(0,0,1):V(0,1,0);
    const right=tangent?tangent.addScaledVector(n,-tangent.dot(n)).normalize():V().crossVectors(reference,n).normalize();
    const up=V().crossVectors(n,right).normalize();
    plane.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,n));
    const localRight=right.applyQuaternion(inverse),localUp=up.applyQuaternion(inverse);
    const span=item.bounds.getSize(V());
    const extent=axis=>Math.abs(axis.x)*span.x+Math.abs(axis.y)*span.y+Math.abs(axis.z)*span.z;
    plane.scale.set(Math.max(.64,extent(localRight)+.24),Math.max(.64,extent(localUp)+.24),1);
    plane.material.color.setHex(plan.problem?0xdba566:0x54dfda);
    frame.material.color.setHex(plan.problem?0xffd0a2:0x92f3ed);
    plane.visible=true;
    if(plan.segments.length*2>lineBuffer.count){
      intersection.geometry.dispose();
      lineBuffer=new T.BufferAttribute(new Float32Array(plan.segments.length*6),3);
      intersection.geometry.setAttribute('position',lineBuffer);
    }
    let count=0;
    const point=V();
    for(const segment of plan.segments)for(const end of segment){
      point.copy(end).applyQuaternion(q).add(position);
      lineBuffer.setXYZ(count++,point.x,point.y,point.z);
    }
    lineBuffer.needsUpdate=true;intersection.geometry.setDrawRange(0,count);intersection.visible=count>0;
    intersection.material.color.setHex(plan.problem?0xffab77:0xffdf93);
  }
  function drawStroke(stroke,anchor){
    const ndc=anchor.clone().project(camera),length=stroke.length();
    strokeMark.hidden=length<1||Math.abs(ndc.z)>1;
    if(strokeMark.hidden)return;
    strokeMark.style.left=(ndc.x+1)*innerWidth/2+'px';
    strokeMark.style.top=(1-ndc.y)*innerHeight/2+'px';
    strokeMark.style.width=length+'px';
    strokeMark.style.transform='rotate('+Math.atan2(stroke.y,stroke.x)+'rad)';
  }
  function drawMotion(dx,dy){
    const stroke=held?.cut?.stroke;
    if(!stroke)return false;
    stroke.x=clamp(stroke.x+dx,-innerWidth*.49,innerWidth*.49);
    stroke.y=clamp(stroke.y+dy,-innerHeight*.49,innerHeight*.49);
    return true;
  }
  function adjustWheel(pixels){
    if(!held||pixels===0)return false;
    const direction=Math.sign(pixels);
    if(held.cut){
      const limit=held.cut.stroke?90:50;
      held.cut.angle=clamp(held.cut.angle+direction*5,-limit,limit);
    }
    else if(held.carry)held.carry.distance=clamp(held.carry.distance-direction*.31,1.22,7.2);
    else return false;
    return true;
  }
  function handleKey(event){
    if(!held)return false;
    if(held.cut&&!held.cut.stroke&&event.code==='KeyQ'){
      if(!event.repeat)held.cut.axis=held.cut.axis===0?2:0;
      return true;
    }
    const carry=held.carry;
    if(!carry)return false;
    if(event.code==='KeyQ'){
      if(!event.repeat)carry.rotation.premultiply(new T.Quaternion().setFromAxisAngle(V(0,1),rad(event.shiftKey?-15:15)));
    }else if(event.code==='KeyZ'||event.code==='KeyX'){
      const axis=carry.item.axis===0?V(0,0,1):V(1);
      carry.rotation.multiply(new T.Quaternion().setFromAxisAngle(axis,rad(event.code==='KeyZ'?-7.5:7.5)));
    }else return false;
    return true;
  }
  function end(id){return id==='grabbed'?held.carry?.item.id:id;}
  function finishCarry(){
    const item=held?.carry?.item;
    if(!item||!bench.pieces.has(item.id))return;
    item.body.setGravityScale(1,true);
    item.body.setLinvel(V(),true);item.body.setAngvel(V(),true);
    changed();
  }
  function release(forward){
    if(!held)return;
    if(held.cut&&!held.cut.stroke)refreshCut(forward);
    finishCarry();
    const changes=[],messages=[];
    let introComplete=false;
    const {carry,cut}=held;
    if(carry&&(carry.start.distanceTo(carry.item.body.translation())>.08||
      Math.abs(carry.startRotation.dot(new T.Quaternion().copy(carry.item.body.rotation())))<.998)){
      changes.push(carry.item.name+'已搬动。');
      introComplete=bench.exercise==='cut'&&carry.item.source==='lesson'&&carry.item.id!=='lesson';
    }
    for(const action of held.recipe.steps.release){
      let response;
      if(action.id==='cleave'){
        if(cut.stroke&&(!cut.plan||cut.stroke.lengthSq()<minStroke*minStroke))response='先拖出一条切线，看见截线后再松手。';
        else response=bench.pieces.has(cut.item.id)?bench.splitPart(cut.item,cut.plan):'原木件已经分离。';
        if(typeof response==='object')cue('break',plane.position);
      }else if(action.id==='join'||action.id==='lash'){
        response=bench.connect(end(action.first),end(action.second),action.id==='lash'?'fixed':'rope',carry?.desired);
      }else if(action.id==='unlink'){
        response=bench.removeLink(action.connection)?{note:'已断缘。'}:'这条连接已解除。';
      }
      if(typeof response==='string')messages.push(response);
      else if(response)changes.push(response.note);
    }
    result=[...changes,...messages].join(' ')||'松手后木件由现有支撑托住。';
    if(held.trial&&changes.length)book.observe(held.recipe,held.name,changes.join(' '));
    hint(held.trial&&changes.length?result+' 按 J 可封装。':result,4);
    held=null;save();
    return introComplete;
  }
  function cancel(){
    finishCarry();held=null;plane.visible=intersection.visible=ghost.visible=false;strokeMark.hidden=true;
  }
  function update({active,tip,forward,showGuide}){
    if(active&&held?.carry)updateCarry(forward);
    if(active&&held?.cut)refreshCut(forward);
    else{plane.visible=intersection.visible=false;strokeMark.hidden=true;}
    const carried=active&&held?.carry;
    const pose=active&&held?.pose;
    ghost.visible=!!pose;
    if(pose){
      ghost.geometry=carried.item.visual.geometry;
      ghost.position.copy(pose.position);ghost.quaternion.copy(pose.rotation);
    }
    const grip=carried?carried.local.clone().applyQuaternion(carried.item.body.rotation()).add(carried.item.body.translation()):null;
    effects.showTether(tip,grip,false);
    if(!showGuide)return;
    $('fireballHeatMeter').hidden=true;
    setText('fireballChapter','术式构筑与试练');setText('fireballTitle',title);
    setText('fireballInstruction',goalText());
    const hit=bench.ray(camera.position,forward);
    const cut=held?.cut;
    const readout=bench.canTake(feetCenter())?'E 取样':cut?
      cut.plan?'倾角 '+cut.angle+'°　'+(cut.plan.problem||'截线已就绪 · 松手切割'):'拖动鼠标画出切线。':
      pose?'已对齐接点 · 松手缚合':hit?
        hit.item.name+(bench.known.has(hit.item.id)?' · 已指认':' · E 指认'):result;
    setText('fireballReadout',readout);
  }
  function capturePhoto(canvas){
    const id=photoPending;photoPending=null;
    const point=id&&bench.target(id);
    if(!point)return;
    const distance=camera.position.distanceTo(point);
    const w=Math.min(canvas.width,canvas.height*.86/Math.max(.6,distance)),h=w*.55;
    const ndc=point.clone().project(camera),thumb=document.createElement('canvas');
    thumb.width=176;thumb.height=96;
    thumb.getContext('2d').drawImage(canvas,
      clamp((ndc.x+1)*canvas.width/2-w/2,0,canvas.width-w),
      clamp((1-ndc.y)*canvas.height/2-h/2,0,canvas.height-h),w,h,0,0,176,96);
    photos[id]=thumb.toDataURL('image/jpeg',.77);changed();
  }
  return {
    book,begin,release,cancel,equip,update,identify,identificationGuide,save,capturePhoto,returnToStart,adjustWheel,handleKey,drawMotion,
    unequip(){selected=null;},
    step(dt,position,grounded){bench.sync(position,grounded);},
    get start(){return bench.start;},get look(){return V(...timberSite.start[bench.exercise][1]);},
    get moving(){return bench.moving;},get learned(){return true;},get tethering(){return !!held?.carry;},get practicing(){return !!held;},
    get drawingCut(){return !!held?.cut?.stroke;},
    get spell(){return selected?.name??title;},
    get help(){
      if(held?.cut)return held.cut.stroke?'拖动画线 · 滚轮调倾角 · 右键取消':'移动准星选切点 · 滚轮调倾角 · Q 换切向';
      if(held?.carry)return '滚轮调距离 · Q 转向 · Z／X 调俯仰';
      if(selected?.recipe.steps.start.some(step=>step.shape==='drawnPlane'))return '瞄准木件，按住左键画线';
      return selected?'按住预览，松手施放':'J 构筑　·　E 指认　·　0 空手';
    },
    status:()=>({...book.status(),bench:bench.status(),selected:selected?.name,holding:!!held,result,
      preview:held?.cut?{angle:held.cut.angle,axis:held.cut.axis,item:held.cut.item.id,drawing:!!held.cut.stroke,
        section:held.cut.plan?{normal:held.cut.plan.normal.toArray(),offset:held.cut.plan.offset,segments:held.cut.plan.segments.length,
          problem:held.cut.plan.problem}:null}:null,
      carry:held?.carry?{id:held.carry.item.id,distance:held.carry.distance,desired:held.carry.desired.toArray(),
        grip:held.carry.local.clone().applyQuaternion(held.carry.rotation).toArray(),aligned:!!held.pose}:null})
  };
}
