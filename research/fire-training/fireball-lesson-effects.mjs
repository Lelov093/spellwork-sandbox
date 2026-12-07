import {T,V} from '../lab.mjs';

const cyan=0x9deefb,gold=0xffbc65;
const segments=96;

export function createLessonEffects(scene,texture,boundaryWeight=1,layer=0){
  function glow(color){
    return new T.Sprite(new T.SpriteMaterial({
      map:texture,color,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false
    }));
  }
  function ring(color,inner=.97,outer=1.03){
    return new T.Mesh(new T.RingGeometry(inner,outer,segments),new T.MeshBasicMaterial({
      color,side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false
    }));
  }
  const orb=new T.Group();
  const glass=new T.Mesh(new T.SphereGeometry(1,28,18),new T.MeshPhysicalMaterial({
    color:0xaad2ec,metalness:.17,roughness:.22,clearcoat:.85,transparent:true,opacity:.47,depthWrite:false
  }));
  const core=glow(cyan);orb.add(glass,core);orb.renderOrder=layer;scene.add(orb);
  const cool=new T.Color(0x9dd8f4),warm=new T.Color(0xffa33f);
  function showOrb(position,radius,heat=0,lit=false){
    orb.visible=!!position;
    if(!position)return;
    orb.position.copy(position);orb.scale.setScalar(radius);
    glass.material.color.copy(cool).lerp(warm,heat);
    core.material.color.setHex(lit?cyan:gold);
    core.material.opacity=lit?.83:.06+.92*heat;
    core.scale.setScalar(lit?2.9:1.55+2.7*heat);
  }
  const tether=new T.Line(new T.BufferGeometry().setFromPoints([V(),V()]),new T.LineBasicMaterial({
    color:0xffe6a2,transparent:true,opacity:.9,depthWrite:false
  }));
  tether.frustumCulled=false;tether.renderOrder=layer;scene.add(tether);
  function showTether(from,to,blocked){
    tether.visible=!!to;
    if(!to)return;
    const points=tether.geometry.attributes.position;
    points.setXYZ(0,from.x,from.y,from.z);points.setXYZ(1,to.x,to.y,to.z);points.needsUpdate=true;
    tether.material.color.setHex(blocked?0xffad66:0xffe6a2);
  }
  const aimRing=ring(cyan,.74,1);
  aimRing.scale.setScalar(.048);aimRing.renderOrder=8;
  aimRing.material.depthTest=false;scene.add(aimRing);
  const aimDot=glow(cyan);
  aimDot.scale.setScalar(.042);aimDot.material.depthTest=false;aimDot.renderOrder=9;scene.add(aimDot);
  function showAimPoint(point,view,blocked){
    aimRing.visible=aimDot.visible=!!point;
    if(!point)return;
    aimRing.position.copy(point);aimRing.quaternion.copy(view);
    aimDot.position.copy(point);
    const color=blocked?gold:cyan;
    aimRing.material.color.setHex(color);aimDot.material.color.setHex(color);
  }
  const dash=new T.Line(
    new T.BufferGeometry().setFromPoints(Array.from({length:segments+1},(_,i)=>{
      const arc=i*Math.PI*2/segments;return V(Math.cos(arc),0,-Math.sin(arc));
    })),
    new T.LineDashedMaterial({color:0xb5e1eb,dashSize:.105,gapSize:.075,transparent:true,opacity:.7,depthWrite:false})
  );
  dash.computeLineDistances();dash.renderOrder=layer;scene.add(dash);
  const halfStroke=.034*boundaryWeight;
  const trace=ring(cyan,1-halfStroke,1+halfStroke),ripple=ring(cyan,.87,1);
  for(const circle of [trace,ripple]){circle.rotation.x=-Math.PI/2;circle.renderOrder=layer;scene.add(circle);}
  const pen=glow(0xa4fafa);scene.add(pen);
  const dust=Array.from({length:7},()=>{const p=glow(cyan);scene.add(p);return p;});
  function drawBoundary(center,radius,progress,closedFor,color=cyan){
    trace.material.color.setHex(color);
    dash.visible=!!center&&progress<1;trace.visible=!!center&&progress>0;
    ripple.visible=!!center&&closedFor>=0&&closedFor<.58;
    pen.visible=!!center&&progress>0&&progress<1;
    for(const [i,p] of dust.entries()){
      p.visible=pen.visible&&progress>i*.014;
      if(!p.visible)continue;
      const a=(progress-i*.014)*Math.PI*2;
      p.position.copy(center).add(V(Math.cos(a)*radius,.022+i*.004,-Math.sin(a)*radius));
      p.scale.setScalar(.055-i*.005);p.material.opacity=.85-i*.09;
    }
    if(!center)return;
    dash.position.copy(center);dash.scale.setScalar(radius);
    trace.position.copy(center).add(V(0,.006,0));trace.scale.setScalar(radius);
    trace.geometry.setDrawRange(0,Math.max(0,Math.floor(progress*segments))*6);
    trace.material.opacity=progress===1?.85:.98;
    if(pen.visible){
      const arc=Math.PI*2*progress;pen.position.copy(center).add(V(Math.cos(arc)*radius,.035,-Math.sin(arc)*radius));
      pen.scale.setScalar(.205);pen.material.opacity=.98;
    }
    if(ripple.visible){
      ripple.position.copy(center).add(V(0,.012,0));ripple.scale.setScalar(radius*(1-.67*closedFor/.58));
      ripple.material.opacity=.81*(1-closedFor/.58);
    }
  }
  const motes=Array.from({length:10},()=>{const mote=glow(gold);scene.add(mote);return mote;});
  function stream(from,to,time,pulse=false){
    for(const [i,mote] of motes.entries()){
      const u=pulse?time*2.8-i*.05:(time*1.75+i/motes.length)%1;
      mote.visible=!!from&&u>=0&&u<=1;
      if(!mote.visible)continue;
      const round=Math.sin(Math.PI*u),angle=i*2.4+time*9;
      mote.position.copy(from).lerp(to,u).add(V(.067*Math.sin(angle)*round,.11*round,.06*Math.cos(angle)*round));
      mote.scale.setScalar(.045+.083*round);mote.material.opacity=.34+.63*round;
    }
  }
  const marks=[ring(cyan,.79,1),ring(cyan,.79,1)].map(mesh=>{
    scene.add(mesh);return {mesh,age:Infinity};
  });
  function hitMark(index,point,normal){
    const mark=marks[index];mark.age=0;
    mark.mesh.position.copy(point).addScaledVector(normal,.018);
    mark.mesh.quaternion.setFromUnitVectors(V(0,0,1),normal);
  }
  function updateMarks(dt){
    for(const mark of marks){
      mark.age+=dt;mark.mesh.visible=mark.age<1.12;
      if(mark.mesh.visible){
        mark.mesh.scale.setScalar(.066+.21*T.MathUtils.smoothstep(mark.age,0,.57));
        mark.mesh.material.opacity=.98*(1-T.MathUtils.smoothstep(mark.age,.37,1.12));
      }
    }
  }
  function reset(){
    showOrb(null);showTether(null,null);showAimPoint(null);drawBoundary(null,0,0,-1);stream(null,null,0);
    for(const mark of marks){mark.age=Infinity;mark.mesh.visible=false;}
  }
  reset();
  return {showOrb,showTether,showAimPoint,drawBoundary,stream,hitMark,updateMarks,reset};
}
