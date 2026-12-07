import {R,T,V} from '../lab.mjs';
import {fireballSite} from './fireball-field.mjs';
import {createLessonEffects} from './fireball-lesson-effects.mjs';

const stages=['heat','boundary','tether','shoot'];
const titles=['流变 · 蓄热与放热','界阈 · 描线划界','缘契 · 牵球入座','流变 · 射出'];
const laws=['流变','界阈','缘契','流变'];
const radius=.13;
const minTetherRange=.65,maxTetherRange=5.8;
const followRate=28,maxCarrySpeed=4;
const {clamp,smoothstep}=T.MathUtils;
const cm=n=>Math.round(n*100)+' cm';

export function createFireballLessons({scene,world,field,camera,playerCollider,texture,effects,cue,hint,redraw,record,warm,site=fireballSite}){
  const {spawn,benchZ,benchTop,benchWidth,benchDepth}=site;
  const seatY=benchTop+.047+radius+.004;
  const visuals=createLessonEffects(scene,texture);
  const [left,right]=field.samples,[cupA,cupB]=field.cups;
  const hearth=field.hearth.center.clone().add(V(0,.40,0));
  const start=V(cupA.center.x,seatY,cupA.center.z),rest=V(cupB.center.x,seatY,cupB.center.z);
  const orb=start.clone(),sphere=new R.Ball(radius),identity=new T.Quaternion();
  const grabDir=V(),grabEye=V(),landingFrom=V(),motion=V(),direction=V(),normal=V();
  const tetherPoint=V();
  const hits=new Set();
  let lesson=0,done=false,held=false,heat=0,pulse=null,boundary=null,lastResult='';
  let tetherMode='pickup',blockedBy=null,contacts=0,landingAge=0,aimChanged=false,tetherRange=0;

  function stage(){return stages[lesson];}
  function tethering(){return stage()==='tether'&&held;}
  function aimPoint(){
    switch(stage()){
      case 'heat':return hearth;
      case 'boundary':return left.base.clone().add(V(0,.16,0));
      case 'tether':return start;
      case 'shoot':return field.targets[0].center;
      default:return field.far.center;
    }
  }
  function reset(){
    done=held=false;heat=0;pulse=boundary=null;lastResult='';
    tetherMode='pickup';blockedBy=null;contacts=0;landingAge=0;aimChanged=false;tetherRange=0;
    orb.copy(start);hits.clear();visuals.reset();
    field.hearth.light.visible=false;
    for(const cup of field.cups)cup.light.visible=false;
    field.showLesson(stage());
  }
  function complete(){
    if(done)return;
    done=true;record(laws[lesson]);cue('charged');hint('练习完成　·　E 继续');
  }
  function planePoint(forward,y){
    if(forward.y>=-.025)return null;
    const distance=(y-camera.position.y)/forward.y;
    return distance>=.1&&distance<=5.8?camera.position.clone().addScaledVector(forward,distance):null;
  }
  function aimedAt(forward,point,tolerance){
    const delta=point.clone().sub(camera.position),distance=delta.length();
    return distance<4.8&&delta.dot(forward)>0&&delta.cross(forward).length()<tolerance;
  }
  function onTable(point,inset){
    point.x=clamp(point.x,spawn[0]-benchWidth/2+inset,spawn[0]+benchWidth/2-inset);
    point.z=clamp(point.z,benchZ-benchDepth/2+inset,benchZ+benchDepth/2-inset);
    return point;
  }
  function inside(sample){
    if(!boundary)return false;
    const dx=Math.abs(sample.base.x-boundary.center.x)+sample.size.x/2;
    const dz=Math.abs(sample.base.z-boundary.center.z)+sample.size.z/2;
    return Math.hypot(dx,dz)<=boundary.radius;
  }
  function press(hit,forward){
    if(done){hint('按 E 继续');return false;}
    switch(stage()){
      case 'heat':
        if(pulse)return false;
        if(!aimedAt(forward,hearth,.29)){hint('对准托座上方的光球');return false;}
        break;
      case 'boundary':{
        if(pulse||boundary?.drawing&&boundary.progress<1)return false;
        if(lastResult){hint('按 R 换回冰样，再重画边界');return false;}
        const sample=field.samples.includes(hit?.target)?hit.target:null;
        const point=sample?.base.clone()??planePoint(forward,benchTop);
        if(!point||Math.abs(point.x-spawn[0])>benchWidth/2||Math.abs(point.z-benchZ)>benchDepth/2){
          hint('将准星移到试验台上');return false;
        }
        const center=onTable(point,.34);center.y=benchTop+.009;
        const maxRadius=Math.min(benchWidth/2-Math.abs(center.x-spawn[0]),benchDepth/2-Math.abs(center.z-benchZ))-.015;
        boundary={center,radius:Math.min(maxRadius,.55),maxRadius,progress:0,drawing:false,closedFor:-1};
        grabDir.copy(forward);grabEye.copy(camera.position);
        break;
      }
      case 'tether':
        if(tetherMode!=='pickup'||!aimedAt(forward,orb,.27)){hint('对准 A 容器里的光球再牵起');return false;}
        tetherPoint.copy(orb);
        tetherRange=clamp(camera.position.distanceTo(orb),minTetherRange,maxTetherRange);
        grabDir.copy(forward);grabEye.copy(camera.position);
        blockedBy=null;aimChanged=false;
        tetherMode='carrying';cue('equip',orb);
        break;
    }
    held=true;return true;
  }
  function release(){
    if(!held)return null;
    held=false;
    if(stage()==='boundary')boundary.drawing=true;
    if(stage()==='tether'){
      if(overB()){
        tetherMode='landing';landingAge=0;landingFrom.copy(orb);
      }else{
        tetherMode='returning';landingAge=0;landingFrom.copy(orb);
        hint('球需要在 B 的开口上方松手');
      }
    }
    if(stage()==='shoot')return {spent:true,practice:true,impact:landShot};
    return null;
  }
  function cancel(){
    if(!held)return;
    held=false;
    if(stage()==='boundary'&&boundary&&!boundary.drawing)boundary=null;
    if(stage()==='tether'){
      tetherMode='returning';landingAge=0;landingFrom.copy(orb);
    }
  }
  function heatPulse(origin,receivers,power){
    pulse={origin:origin.clone(),receivers:receivers.map(sample=>({sample,loss:sample.loss})),power,age:0,arrived:false};
    cue('ignite',origin);
  }
  function action(){
    if(done){lesson++;return true;}
    if(held||pulse)return false;
    if(stage()==='heat'){
      if(heat<.08){hint('先按住左键，让球内积蓄热量');return false;}
      const power=heat;heat=0;
      heatPulse(hearth,[right],power);
    }
    if(stage()==='boundary'){
      if(boundary?.progress!==1){hint('画好边界，等亮线闭合后再放热');return false;}
      if(lastResult)return false;
      const receivers=field.samples.filter(inside);
      heatPulse(boundary.center.clone().add(V(0,.33,0)),receivers,1);
      if(!receivers.length)effects.burst(boundary.center,{count:9,size:.48,color:0xffcd78});
    }
    return false;
  }
  function pulseStep(dt){
    pulse.age+=dt;
    if(pulse.age>=.40){
      for(const {sample,loss} of pulse.receivers){
        const needed=pulse.power*(stage()==='heat'?.36:.31);
        sample.setLoss(loss+needed*smoothstep(pulse.age,.4,.99));
        if(!pulse.arrived)warm(sample,pulse.power);
      }
      pulse.arrived=true;
    }
    if(pulse.age<.99)return;
    const power=pulse.power;
    pulse=null;redraw();
    if(stage()==='heat'){
      if(power>=.999&&right.loss>=.25)complete();
      else lastResult='球已放热。再蓄满一次，观察热量和融冰的关系。';
    }else if(left.loss>.25&&right.loss===0)complete();
    else lastResult='检查界内外。按 R 恢复冰样，再把整块左冰圈进去。';
  }
  function boundaryStep(dt,forward){
    if(!boundary)return;
    if(held&&(grabDir.dot(forward)<.99999||grabEye.distanceTo(camera.position)>.028)){
      const edge=planePoint(forward,benchTop);
      if(edge)boundary.radius=clamp(edge.distanceTo(boundary.center),.27,boundary.maxRadius);
    }
    if(!boundary.drawing)return;
    if(boundary.progress<1){
      boundary.progress=Math.min(1,boundary.progress+dt/.96);
      if(boundary.progress===1){
        boundary.closedFor=0;
        const join=boundary.center.clone().add(V(boundary.radius,.01,0));
        effects.burst(join,{count:13,size:.53,color:0xa6f6ff});cue('charged',join);
      }
    }else boundary.closedFor+=dt;
  }
  function overB(){
    return orb.y>=rest.y-.016&&orb.y<=rest.y+.54&&Math.hypot(orb.x-rest.x,orb.z-rest.z)<=.257-radius;
  }
  function adjustTetherRange(scroll){
    tetherRange=clamp(tetherRange-clamp(scroll*.002,-.34,.34),minTetherRange,maxTetherRange);
    aimChanged=true;
  }
  function sweepTether(displacement){
    const distance=displacement.length();
    if(distance<.0001)return null;
    direction.copy(displacement).multiplyScalar(1/distance);
    const hit=world.castShape(orb,identity,direction,sphere,0,distance,false,
      R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,playerCollider);
    const travel=hit?Math.max(0,hit.time_of_impact-.004):distance;
    orb.addScaledVector(direction,travel);
    displacement.addScaledVector(direction,-travel);
    return hit;
  }
  function moveTether(dt,forward){
    if(tetherMode==='landing'||tetherMode==='returning'){
      landingAge=Math.min(.31,landingAge+dt);
      const target=tetherMode==='landing'?rest:start;
      orb.copy(landingFrom).lerp(target,smoothstep(landingAge,0,.31));
      if(landingAge>=.31){
        tetherMode=target===rest?'seated':'pickup';
        if(tetherMode==='seated'){effects.burst(cupB.light.position,{count:10,size:.52,color:0xffe2a5});complete();}
      }
      return;
    }
    if(!held)return;
    aimChanged||=grabDir.distanceToSquared(forward)>.000001||grabEye.distanceToSquared(camera.position)>.000225;
    if(aimChanged)tetherPoint.copy(camera.position).addScaledVector(forward,tetherRange);
    motion.copy(tetherPoint).sub(orb).multiplyScalar(1-Math.exp(-followRate*dt));
    motion.clampLength(0,maxCarrySpeed*dt);
    const hit=sweepTether(motion);
    const collider=hit?.collider??null;
    if(collider&&collider.handle!==blockedBy?.handle){
      if(collider.handle===field.pillar.handle)contacts++;
      effects.burst(orb.clone().addScaledVector(direction,radius),{count:8,size:.36,color:0xffbc72});
      cue('dock',orb);
    }
    blockedBy=collider;
    if(hit){
      // The untravelled motion can still carry the ball along the face it hit.
      normal.copy(hit.normal1).normalize();
      motion.addScaledVector(normal,-motion.dot(normal));
      sweepTether(motion);
    }
  }
  function landShot(hit){
    if(stage()!=='shoot'||done)return;
    const index=field.targets.indexOf(hit?.target);
    if(index<0){hint('瞄准两块圆靶，松手射出练习球',2.1);return;}
    hits.add(index);
    visuals.hitMark(index,hit.point,hit.normal);
    effects.burst(hit.point.clone().addScaledVector(hit.normal,.045),{normal:hit.normal,count:11,size:.73,color:0xaeedff});
    cue('pinUp',hit.point);
    hint(field.targets[index].label+'命中　'+hits.size+' / '+field.targets.length,1.6);
    if(hits.size===field.targets.length)complete();
  }
  function draw({active,dt,clock,tip,forward}){
    if(!stage())return;
    if(active){
      if(stage()==='heat'&&held&&!pulse&&aimedAt(forward,hearth,.34)){
        const before=heat;heat=Math.min(1,heat+dt/1.62);
        if(before<1&&heat===1)cue('charged',hearth);
      }
      if(stage()==='boundary')boundaryStep(dt,forward);
      if(stage()==='tether')moveTether(dt,forward);
      if(pulse)pulseStep(dt);
      visuals.updateMarks(dt);
    }
    visuals.showOrb(stage()==='heat'?hearth:stage()==='tether'?orb:null,
      stage()==='heat'?.20:radius,heat,stage()==='tether');
    visuals.showTether(tip,stage()==='tether'&&held?orb:null,!!blockedBy);
    visuals.showAimPoint(tethering()?tetherPoint:null,camera.quaternion,!!blockedBy);
    field.hearth.light.visible=stage()==='heat'&&heat>.35;
    cupB.light.visible=stage()==='tether'&&(tetherMode==='seated'||held&&overB());
    if(stage()==='boundary'&&boundary)visuals.drawBoundary(boundary.center,boundary.radius,boundary.progress,boundary.closedFor);
    else visuals.drawBoundary(null,0,0,-1);
    const receiver=pulse?.receivers[0]?.sample;
    if(receiver)visuals.stream(pulse.origin,receiver.center,pulse.age,true);
    else if(stage()==='heat'&&held&&heat<1)visuals.stream(tip,hearth,clock);
    else visuals.stream(null,null,0);
  }
  function instruction(){
    if(done)return lesson===stages.length-1?'近靶和远靶均已命中。按 E 结束练习。':'任务已完成。按 E 继续。';
    switch(stage()){
      case 'heat':
        if(pulse)return '热量离开光球，正在融化冰样。';
        if(heat===1)return '储热已满。松开左键保留热量，再按 E 放热。';
        return lastResult||'对准光球，按住左键把热蓄进球里。松手保留，按 E 放热。';
      case 'boundary':
        if(lastResult)return lastResult;
        if(pulse)return '观察界内与界外两块冰样。';
        if(boundary?.progress===1)return '界已闭合。按 E 放热，目标是融左冰、留右冰。';
        if(boundary?.drawing)return '亮线正在沿边缘闭合。';
        if(held)return '移动准星调整半径，圈住整块左冰后松手。';
        return '在台面按住左键定圆心，划界圈住左冰，留住右冰。';
      case 'tether':
        if(tetherMode==='landing')return '光球正在落入 B。';
        if(held&&overB())return 'B 的杯口亮了，松手让它接住光球。';
        if(held&&blockedBy){
          if(field.cups.some(cup=>cup.collider.handle===blockedBy.handle))return '光球碰到杯沿了。抬杖将它提到杯口上方。';
          if(blockedBy.handle===field.pillar.handle)return '光球碰到了石柱。转杖绕过柱侧，或抬杖越过柱顶。';
          return '光球碰到了实物。调整方向，让它移动到开阔处。';
        }
        if(held)return '抬杖升高，压杖降低，滚轮调整远近。把光球送到 B 的杯口上方。';
        return '对准 A 里的光球，按住左键，抬杖把球提起来。';
      case 'shoot':
        return '瞄准圆靶，按下再松开左键射出冷球。分别命中一近一远。';
    }
  }
  function readout(){
    if(stage()==='heat')return '储热 '+Math.round(heat*100)+'%　·　冰样 '+cm(right.size.y-right.loss);
    if(stage()==='boundary'){
      const size=boundary?'半径 '+cm(boundary.radius)+'　·　':'';
      return size+field.samples.map(s=>s.label+' '+cm(s.size.y-s.loss)+(inside(s)?'（界内）':'')).join('　·　');
    }
    if(stage()==='tether'){
      if(tetherMode==='seated')return '球已落稳在 B';
      if(held)return '牵连中　·　距离 '+tetherRange.toFixed(1)+' m';
      return 'A → B';
    }
    return '近靶 '+(hits.has(0)?'已中':'待中')+'　·　远靶 '+(hits.has(1)?'已中':'待中')+'　·　'+hits.size+' / 2';
  }
  return {
    aimPoint,reset,press,release,cancel,action,draw,instruction,readout,adjustTetherRange,
    get tethering(){return tethering();},
    get stage(){return stage();},
    get title(){return titles[lesson];},
    get chapter(){return '母律练习　'+(lesson+1)+' / '+stages.length;},
    get held(){return held;},
    get heatMeter(){return stage()==='heat'?Math.round(heat*100):null;},
    get help(){
      if(done)return 'E 继续　·　R 重练';
      if(stage()==='heat'||stage()==='boundary')return '左键 操作　·　E 放热';
      return stage()==='tether'?'左键 牵引　·　滚轮 调距离':'瞄准　·　松手射出';
    },
    status:()=>({lesson,lessonDone:done,lessonStage:stage()??null,heat,heatSource:hearth.toArray(),pulse:!!pulse,
      boundary:boundary&&{center:boundary.center.toArray(),radius:boundary.radius,progress:boundary.progress},
      orb:orb.toArray(),tetherPoint:tethering()?tetherPoint.toArray():null,
      cups:field.cups.map(c=>c.center.toArray()),tetherRange,blocked:!!blockedBy,
      pillarBlocked:blockedBy?.handle===field.pillar.handle,contacts,tetherMode,hits:[...hits]})
  };
}
