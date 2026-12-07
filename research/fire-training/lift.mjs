import {T,R,V} from '../lab.mjs';
import {coolHeat} from '../heat-transfer.mjs';
import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {batch} from './props.mjs';

const maxHeat=96,openHeat=55,closeHeat=30,loss=.18;
export const liftTrack={start:4.62,end:7.2,z:9.2,rise:2.6};
const liftTime=3.5;

export function buildLift(scene,world,state){
  const travel=state.lift,{start,end,z,rise}=liftTrack,mid=(start+end)/2;
  const deck=new T.Group(),frame=new T.Group();scene.add(deck,frame);
  const targets=new Map(),handles=new Map(),gauges=[],ropes=[],weights=[];
  const heightAt=p=>rise*p*p*(3-2*p);
  const h0=heightAt(travel.progress);
  const platform=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,h0,0));
  deck.position.y=h0;
  const loader=new T.TextureLoader(),boxes=new Map();
  function finish(file,color,roughness,metalness=0){
    const map=loader.load(new URL('./'+file+'.png',import.meta.url).href);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.MeshStandardMaterial({map,color,roughness,metalness});
  }
  const stone=finish('bench-stone',0xffe8ce,.86);
  const wood=finish('timber',0xf0d9c3,.77);
  const iron=finish('metal-finish',0x52637b,.49,.46);
  const brass=finish('metal-finish',0xeebd80,.46,.5);
  const dark=new T.MeshStandardMaterial({color:0x302935,roughness:.81});
  function mesh(group,geometry,paint,x,y,pz){
    const part=new T.Mesh(geometry,paint);part.position.set(x,y,pz);
    part.castShadow=part.receiveShadow=true;group.add(part);return part;
  }
  function block(group,paint,x,y,pz,w,h,d,edge=.022){
    const key=[w,h,d,edge].join('/');
    if(!boxes.has(key))boxes.set(key,new RoundedBoxGeometry(w,h,d,2,edge));
    return mesh(group,boxes.get(key),paint,x,y,pz);
  }
  function solid(x,y,pz,w,h,d,body){
    return world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,pz),body);
  }
  function pillar(x,pz){
    block(frame,stone,x,.157,pz,.51,.31,.47,.045);
    block(frame,iron,x,2.42,pz,.24,4.51,.23,.02);
    for(const y of [.36,2.53,4.52])block(frame,brass,x,y,pz,.32,.12,.31,.017);
    solid(x,2.31,pz,.31,4.62,.34);
  }
  // Set the first posts back from the track entrance to keep the approach clear.
  const firstPost=start+.36,lastPost=end+.09,ropeX=firstPost+.21;
  for(const [i,pz] of [z-1.26,z+1.26].entries()){
    pillar(firstPost,pz);pillar(lastPost,pz);
    block(frame,wood,(firstPost+lastPost)/2,4.57,pz,lastPost-firstPost+.33,.27,.26,.048);
    for(const x of [ropeX,end-.19]){
      const wheel=mesh(frame,new T.CylinderGeometry(.235,.235,.112,24),brass,x,4.35,pz);
      wheel.rotation.x=Math.PI/2;
    }
    const weight=block(scene,stone,firstPost,0,pz+.22*(i?1:-1),.41,.49,.34,.06);
    const strap=block(weight,brass,0,.02,0,.46,.08,.38,.012);
    strap.castShadow=false;weights.push(weight);
    const rope=block(scene,dark,ropeX,0,pz,.034,1,.034,.006);
    ropes.push(rope);
    block(deck,brass,mid,.055,z+(i?1:-1)*1.071,end-start,.11,.095,.018);
    solid(mid,.052,z+(i?1:-1)*.878,end-start,.104,.42,platform);
    for(let row=0;row<12;row++){
      const x=start+(row+.5)*(end-start)/12;
      block(deck,wood,x,.06,z+(i?1:-1)*.878,.195,.086,.44,.009);
    }
  }
  // A fixed landing aligns with the moving deck at the upper stop.
  block(frame,iron,mid,4.65,z,.29,.19,2.79);
  block(frame,stone,7.86,rise-.05,z,1.22,.29,2.58,.036);
  solid(7.86,rise-.05,z,1.22,.29,2.58);
  for(const side of [-1,1]){
    block(frame,wood,7.95,rise+.8,z+side*1.25,1.2,.09,.10);
    block(frame,iron,8.29,rise+.46,z+side*1.25,.10,.91,.11);
  }
  block(frame,iron,8.45,rise+.64,z,.084,.13,2.56);
  solid(8.45,rise+.52,z,.12,.87,2.55);
  for(const offset of [-.52,.52])block(frame,iron,7.82,rise+.115,z+offset,1.2,.048,.083);
  block(frame,stone,mid,4.77,z+1.41,.99,.245,.17,.023);
  const sigil=new T.OctahedronGeometry(.139);
  mesh(frame,sigil,brass,mid,4.78,z+1.506);

  function furnace(index,x,pz){
    const name=index?'右炉':'左炉',group=new T.Group();group.position.set(x,0,pz);frame.add(group);
    function ring(y,r,tube,paint){
      const piece=mesh(group,new T.TorusGeometry(r,tube,9,44),paint,0,y,0);
      piece.rotation.x=-Math.PI/2;return piece;
    }
    function cylinder(y,rTop,rBottom,h,paint){
      return mesh(group,new T.CylinderGeometry(rTop,rBottom,h,16),paint,0,y,0);
    }
    cylinder(.079,.56,.59,.158,stone);
    cylinder(.202,.49,.41,.22,iron);
    cylinder(.332,.51,.46,.08,brass);
    const hot=new T.MeshStandardMaterial({color:0x613c39,metalness:.43,roughness:.44});
    cylinder(.386,.436,.434,.045,hot);
    ring(.406,.458,.036,brass);
    ring(.416,.268,.017,iron);
    for(let i=0;i<12;i++){
      const angle=i*Math.PI/6;
      const rivet=mesh(group,new T.SphereGeometry(.023,8,5),brass,Math.cos(angle)*.491,.391,Math.sin(angle)*.491);
      rivet.scale.y=.66;
    }
    const lock=new T.Group();lock.position.set(index?.60:-.60,0,-.18);group.add(lock);
    block(lock,iron,0,.37,0,.155,.71,.17,.016);
    const pin=block(lock,brass,0,.49,0,.091,.74,.084,.016);
    const jewel=new T.MeshBasicMaterial({color:0x513944});
    const indicator=mesh(lock,sigil,jewel,0,.93,0);indicator.scale.setScalar(.50);
    const smallLight=new T.PointLight(0xfa702b,0,2.15,2);group.add(smallLight);smallLight.position.set(0,.56,.04);
    const collider=world.createCollider(R.ColliderDesc.cylinder(.16,.49).setTranslation(x,.249,pz));
    // The brass rail behind each pan also shows a flat spot at which to anchor a wall.
    for(const dx of [-.35,.35])block(group,brass,dx,.016,.67,.39,.012,.035,.003);
    const t={id:index?'furnaceR':'furnaceL',index,label:name+'受热盘',center:V(x,.38,pz),material:'receiver'};
    handles.set(collider.handle,t);targets.set(t.id,t);gauges.push({hot,smallLight,pin,indicator,jewel});
    batch(group);return t;
  }
  const left=furnace(0,2.76,15.72),right=furnace(1,8.73,15.72);
  // A seam in the paving leads from the controls to the load platform.
  for(let i=0;i<18;i++){
    const k=i/17;
    block(frame,i%3?stone:brass,mid-.50*k,.016,15.08-4.42*k,.16,.026,.32,.008);
  }
  batch(frame);

  function loaded(cart){
    const p=cart.translation();
    const localY=p.y-platform.translation().y;
    return p.x>=start+.90&&p.x<=end-.90&&Math.abs(p.z-z)<.07&&localY>.18&&localY<.55;
  }
  function heat(target,energy){
    if(energy<=0)return false;
    const index=target.index,previous=travel.heat[index];
    travel.heat[index]=Math.min(maxHeat,previous+energy);
    return travel.heat[index]!==previous;
  }
  function advance(dt,cart,cue){
    let changed=false;
    for(let i=0;i<travel.heat.length;i++){
      const before=travel.heat[i],after=coolHeat(before,0,loss,dt);
      travel.heat[i]=after<.02?0:after;
      if(travel.heat[i]!==before)changed=true;
      if(travel.phase!=='waiting')continue;
      const up=travel.pins[i]?after>closeHeat:after>=openHeat;
      if(up!==travel.pins[i]){
        travel.pins[i]=up;changed=true;
        cue(up?'pinUp':'pinDown',i?right.center:left.center);
      }
    }
    if(travel.phase==='waiting'){
      if(state.beacon&&travel.pins.every(Boolean)&&loaded(cart)&&Math.abs(cart.linvel().x)<.18){
        travel.phase='rising';changed=true;cue('hoist',V(mid,1,z));
      }
    }
    let delta=0;
    if(travel.phase==='rising'&&travel.progress<1){
      travel.progress=Math.min(1,travel.progress+dt/liftTime);
      const next=heightAt(travel.progress);
      delta=next-platform.translation().y;
      platform.setNextKinematicTranslation(V(0,next,0));changed=true;
    }
    return {delta,changed};
  }
  function arrived(cart){
    if(travel.phase!=='rising'||travel.progress<1||platform.translation().y<rise-.006||!loaded(cart))return false;
    travel.phase='docked';return true;
  }
  const coldColor=new T.Color(0x613c39),warmColor=new T.Color(0xf78d38);
  function draw(dt,time){
    const height=platform.translation().y;deck.position.y=height;
    for(let i=0;i<2;i++){
      const gauge=gauges[i],level=travel.heat[i]/maxHeat;
      const held=travel.pins[i]||travel.phase!=='waiting';
      gauge.hot.color.copy(coldColor).lerp(warmColor,level);
      gauge.hot.emissive.setHex(0xff7024);gauge.hot.emissiveIntensity=level*level*.88;
      gauge.smallLight.intensity=level*level*(3.25+.35*Math.sin(time*4+i));
      gauge.pin.position.y=T.MathUtils.damp(gauge.pin.position.y,.49+(held?.36:.13*level),11,dt);
      gauge.indicator.position.y=gauge.pin.position.y+.44;
      gauge.jewel.color.setHex(held?0xffd189:0x66424a);
      weights[i].position.y=3.77-height;
      ropes[i].scale.y=4.34-(.15+height);
      ropes[i].position.y=4.34-ropes[i].scale.y*.5;
    }
  }
  return {
    targets,handles,heat,advance,arrived,draw,loaded,
    deck:{group:deck,body:platform},mark:V(mid,4.92,z+1.41),
    get height(){return platform.translation().y;},
    meter(i){
      const heat=travel.heat[i],raised=travel.pins[i];
      return {percent:Math.round(100*heat/maxHeat),raised,seconds:raised?Math.max(0,Math.log(heat/closeHeat)/loss):0};
    }
  };
}
