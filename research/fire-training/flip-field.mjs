import {T,R,V} from '../lab.mjs';
import {canalSite,iceLevel} from './canal-field.mjs';
import {railProps,railCarriage,pressurePlate} from './rail-props.mjs';

export const flipRail={x:15.02,y:.32,near:13.75,far:10.25};
export const flipNames={
  orb:'术式光球',slider:'铜滑块',weight:'石配重',railPlate:'轨端压板',slopePlate:'坡底压板',
  clasp:'试验冰扣',pin:'翻板冰销'
};
export const flipMovers=['slider','weight'];
export const flipPlates=['railPlate','slopePlate'];
export const flipIce=['clasp','pin'];
export const flipConnection='slider-weight';
export const flipConnectionName='滑块与配重的连接';
export const flipGoal='取回孤台上的样本，带回起岸。';
const island={x:17.18,z:5.12,width:3.24,depth:1.16,top:.055};
const bridge={x:16.33,z:8.44,y:.088,width:1.25,length:2.95,thickness:.126,raised:1.24};
const ramp={x:13.64,low:13.52,high:10.48,rise:.65};
export const flipSite={
  spawn:[16.85,.9,11.62],look:[16.63,.61,6.5],deckX:bridge.x,iceX:18.22,
  island:[island.x,island.z],
  sample:[17.58,.82,4.98],pin:[15.57,.30,8.48],clasp:[14.37,.73,8.85],
  weight:[ramp.x,.29,ramp.low],railPlate:[flipRail.x,.18,flipRail.far],slopePlate:[ramp.x+.63,.24,ramp.low-.49]
};

const validVector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
const within=(p,box)=>Math.abs(p.x-box.x)<box.width/2&&Math.abs(p.z-box.z)<box.depth/2;

function buildSampleIsland(props){
  const {parent,texture,box,fixed,casting,mesh,wood,trim,copper}=props;
  const stone=new T.MeshStandardMaterial({map:texture('quarried'),color:0xafa0af,roughness:.87});
  const islandBody=fixed(island.x,island.top-.24,island.z,island.width,.48,island.depth);
  for(let index=0;index<6;index++){
    const width=island.width/6;
    box(parent,stone,island.x-island.width/2+width*(index+.5),island.top-.23,island.z,width-.012,.46,island.depth);
    box(parent,stone,island.x-island.width/2+width*(index+.5),island.top-.035,island.z,width-.008,.07,island.depth+.038);
  }
  const landingZ=island.z+island.depth/2+.045;
  box(parent,stone,bridge.x,island.top-.065,landingZ,bridge.width+.13,.13,.33);
  const landing=fixed(bridge.x,island.top-.065,landingZ,bridge.width+.13,.13,.33);
  box(parent,stone,bridge.x,.018,bridge.z+.24,bridge.width+.12,.079,.48);
  fixed(bridge.x,.018,bridge.z+.24,bridge.width+.12,.079,.48);
  const [x,y,z]=flipSite.sample;
  casting(parent,copper,.66,.56,.11,x,.06,z);
  box(parent,wood,x,.38,z,.49,.48,.43);
  const pedestal=fixed(x,.36,z,.54,.61,.48);
  casting(parent,trim,.62,.53,.07,x,.61,z);
  const sample=new T.Group();parent.add(sample);sample.position.set(x,y,z);
  const crystal=mesh(new T.OctahedronGeometry(.16),new T.MeshStandardMaterial({
    color:0xd7a1fb,emissive:0x944bd1,emissiveIntensity:.64,roughness:.24
  }),sample,0,.014,0,.8,1.36,.8);
  crystal.rotation.z=.24;
  mesh(new T.CapsuleGeometry(.18,.19,4,20),new T.MeshPhysicalMaterial({
    color:0xe8ddf6,transparent:true,opacity:.17,roughness:.17,clearcoat:1,depthWrite:false
  }),sample,0,.016,0,1,1.04,1);
  return {islandBody,landing,pedestal,sample};
}

function buildDrawbridge(props,landing,saved,changed,cue){
  const {parent,world,box,mesh,casting,steel,trim,wood}=props;
  const pivot=V(bridge.x,bridge.y,bridge.z),axis=V(1);
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setAngularDamping(.62).setCcdEnabled(true)
    .setAdditionalSolverIterations(8));
  const collider=world.createCollider(R.ColliderDesc.cuboid(bridge.width/2,bridge.thickness/2,bridge.length/2)
    .setDensity(1.2).setFriction(.8),body);
  const axle=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...pivot.toArray()));
  const hinge=world.createImpulseJoint(R.JointData.revolute(V(),V(0,0,bridge.length/2),axis),axle,body,true);
  hinge.setContactsEnabled(false);
  const planks=new T.Group();parent.add(planks);
  for(let index=0;index<7;index++){
    const size=bridge.width/7,material=wood.clone();
    material.color.multiplyScalar(.88+index%3*.054);
    box(planks,material,-bridge.width/2+(index+.5)*size,0,0,size-.006,bridge.thickness,bridge.length);
  }
  for(const z of [-1.25,-.45,.38,1.23]){
    box(planks,steel,0,bridge.thickness/2+.002,z,bridge.width+.026,.018,.103);
    for(const x of [-.51,-.13,.13,.51])mesh(new T.CylinderGeometry(.019,.022,.016,8),trim,planks,x,bridge.thickness/2+.02,z);
  }
  mesh(new T.CylinderGeometry(.093,.093,bridge.width+.21,20),steel,parent,...pivot.toArray()).rotation.z=Math.PI/2;
  for(const side of [-1,1])casting(parent,steel,.20,.38,.048,bridge.x+side*.68,0,bridge.z+.06);
  let phase,lastAngle,lastSpeed,contacts=0;
  function pose(angle,speed=0){
    const q=new T.Quaternion().setFromAxisAngle(axis,angle);
    body.setTranslation(V(0,0,-bridge.length/2).applyQuaternion(q).add(pivot),true);
    body.setRotation(q,true);body.setLinvel(V(),true);body.setAngvel(V(speed,0,0),true);
    planks.position.copy(body.translation());planks.quaternion.copy(q);
    lastAngle=angle;lastSpeed=speed;
  }
  const orientation=()=>2*Math.atan2(body.rotation().x,body.rotation().w);
  function reset(){
    phase='raised';contacts=0;body.setBodyType(R.RigidBodyType.Fixed,true);pose(bridge.raised);
  }
  function free(){
    if(phase!=='raised')return;
    phase='lowering';body.setBodyType(R.RigidBodyType.Dynamic,true);changed();
  }
  function seat(){
    phase='down';
    // The board is supported at both ends once seated. Treat it as static
    // footing so the character controller can step onto its edge.
    body.setBodyType(R.RigidBodyType.Fixed,true);
  }
  reset();
  if(saved&&Number.isFinite(saved.angle)){
    if(saved.phase==='lowering'||saved.phase==='down'){
      const speed=Number.isFinite(saved.speed)?T.MathUtils.clamp(saved.speed,-3,3):0;
      free();pose(T.MathUtils.clamp(saved.angle,-.07,bridge.raised),speed);
      if(saved.phase==='down')seat();
    }
  }
  function sync(){
    planks.position.copy(body.translation());planks.quaternion.copy(body.rotation());
    const angle=orientation(),speed=body.angvel().x;
    if(Math.abs(angle-lastAngle)>.001||Math.abs(speed-lastSpeed)>.016){lastAngle=angle;lastSpeed=speed;changed();}
    if(phase!=='lowering')return;
    let supported=false;
    world.contactPair(collider,landing,manifold=>{supported||=manifold.numSolverContacts()>0;});
    contacts=supported&&Math.abs(speed)<.095?contacts+1:0;
    if(contacts>=12){seat();cue('dock',planks.position);changed();}
  }
  return {collider,reset,free,sync,get phase(){return phase;},snapshot:()=>({phase,angle:orientation(),speed:body.angvel().x})};
}

export function buildFlipBench({scene,world,field,capsule,iceMaterial,saved={},changed,cue,effects}){
  saved??={};
  const group=new T.Group();scene.add(group);
  const props=railProps(group,world),{box,mesh,fixed,trim,copper,steel,wood,texture}=props;
  const handles=new Map(),positions=new Map();
  const carriage=railCarriage(props,flipRail,{z:saved.z,speed:saved.speed},true);
  handles.set(carriage.collider.handle,'slider');
  const platform=buildSampleIsland(props),deck=buildDrawbridge(props,platform.landing,saved.deck,changed,cue);
  const slopeAngle=Math.atan2(ramp.rise,ramp.low-ramp.high);
  const slopeLength=Math.hypot(ramp.rise,ramp.low-ramp.high);
  const slopeGroup=new T.Group();group.add(slopeGroup);
  slopeGroup.position.set(ramp.x,.07+ramp.rise/2,(ramp.low+ramp.high)/2);
  slopeGroup.rotation.x=slopeAngle;
  box(slopeGroup,wood,0,-.06,0,.73,.115,slopeLength);
  for(const side of [-1,1])box(slopeGroup,wood,side*.39,.083,0,.092,.28,slopeLength+.08);
  for(const z of [-1.27,-.10,1.25])box(slopeGroup,steel,0,-.14,z,.86,.17,.10);
  const slopeRotation=new T.Quaternion().setFromAxisAngle(V(1),slopeAngle);
  const slopeCenter=V(0,-.059,0).applyQuaternion(slopeRotation).add(slopeGroup.position);
  world.createCollider(R.ColliderDesc.cuboid(.39,.059,slopeLength/2).setTranslation(...slopeCenter.toArray())
    .setRotation(slopeRotation).setFriction(.07));
  const bottom=V(...flipSite.weight);
  for(const [z,height] of [[ramp.low+.26,.28],[ramp.high-.20,.98]]){
    box(group,wood,ramp.x,height/2,z,.86,height,.14);
    fixed(ramp.x,height/2,z,.80,height,.14);
  }
  for(const [z,height] of [[ramp.high+.30,.58],[ramp.high+1.36,.33]])for(const side of [-1,1]){
    box(group,wood,ramp.x+side*.30,height/2,z,.13,height,.15);
    box(group,steel,ramp.x+side*.30,.04,z,.22,.08,.23);
  }
  const weightMaterial=new T.MeshStandardMaterial({map:texture('quarried'),color:0x666476,roughness:.92});
  const weightVisual=new T.Group();group.add(weightVisual);
  props.casting(weightVisual,weightMaterial,.50,.48,.30,0,-.16,0);
  const weightEye=V(.245,.035,-.10);
  mesh(new T.TorusGeometry(.055,.016,8,24),trim,weightVisual,...weightEye.toArray()).rotation.y=Math.PI/2;
  const loadWeight=validVector(saved.weight?.position)&&Math.abs(saved.weight.position[0]-ramp.x)<.09
    &&saved.weight.position[1]>.12&&saved.weight.position[1]<1.5
    &&saved.weight.position[2]>ramp.high-.05&&saved.weight.position[2]<ramp.low+.22;
  const startWeight=loadWeight?V(...saved.weight.position):bottom;
  const weight=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...startWeight.toArray())
    .setRotation(slopeRotation).enabledTranslations(false,true,true).lockRotations().setLinearDamping(.44).setCcdEnabled(true));
  if(loadWeight&&validVector(saved.weight.speed)){
    weight.setLinvel(V(...saved.weight.speed).clampScalar(-3.8,3.8),true);
  }
  const weightCollider=world.createCollider(R.ColliderDesc.roundCuboid(.226,.141,.231,.019).setDensity(1.5).setFriction(.08),weight);
  handles.set(weightCollider.handle,'weight');weightVisual.position.copy(startWeight);weightVisual.quaternion.copy(slopeRotation);
  const plates={
    railPlate:pressurePlate(props,{x:flipRail.x,z:flipRail.far,sensorAt:V(flipRail.x,flipRail.y,flipRail.far-.12),recognize:true}),
    slopePlate:pressurePlate(props,{x:ramp.x,z:ramp.low,radius:.41,height:.091,sensorAt:V(ramp.x,.26,ramp.low+.015),
      half:V(.32,.19,.113),recognize:true,indicator:V(...flipSite.slopePlate)})
  };
  for(const [id,plate] of Object.entries(plates)){
    for(const collider of plate.colliders)handles.set(collider.handle,id);
    positions.set(id,plate.at);
  }

  const [cx,cy,cz]=flipSite.clasp;
  for(const side of [-1,1]){
    box(group,wood,cx+side*.33,.46,cz-.14,.125,.92,.15);
    fixed(cx+side*.33,.46,cz-.14,.12,.92,.15);
  }
  box(group,wood,cx,.68,cz-.14,.70,.12,.15);
  box(group,copper,cx,.70,cz-.066,.39,.071,.09);
  const [px,py,pz]=flipSite.pin;
  box(group,copper,px,.166,pz,.16,.32,.28);
  mesh(new T.TorusGeometry(.104,.029,12,28),trim,group,px,py,pz+.071);
  const parts=new Map();
  for(const id of flipIce){
    const at=V(...flipSite[id]),radius=id==='pin'?.105:.14;
    const visual=new T.Group();group.add(visual);visual.position.copy(at);
    const shaft=mesh(new T.CylinderGeometry(radius*.86,radius,.31,12),iceMaterial,visual,0,0,0);
    shaft.rotation.x=Math.PI/2;
    mesh(new T.IcosahedronGeometry(radius*1.02,1),iceMaterial,visual,.022,.007,.115,1.16,.86,.98);
    parts.set(id,{at,radius,visual,collider:null,health:1});
    positions.set(id,at);
  }
  function setIce(id,value){
    const part=parts.get(id),scale=.54+.46*value;
    part.health=value;part.visual.visible=value>0;part.visual.scale.setScalar(scale);
    if(value===0){
      if(part.collider){
        handles.delete(part.collider.handle);world.removeCollider(part.collider,true);part.collider=null;
      }
      if(id==='pin')deck.free();
      return;
    }
    const shape=new R.Cuboid((part.radius+.034)*scale,(part.radius+.025)*scale,.17*scale);
    if(part.collider)part.collider.setShape(shape);
    else{
      part.collider=world.createCollider(new R.ColliderDesc(shape).setTranslation(...part.at.toArray()));
      handles.set(part.collider.handle,id);
    }
  }
  for(const id of flipIce)setIce(id,Number.isFinite(saved.ice?.[id])?T.MathUtils.clamp(saved.ice[id],0,1):1);

  const known=new Set(Array.isArray(saved.known)?saved.known.filter(id=>Object.hasOwn(flipNames,id)&&id!=='orb'):[]);
  const wire=new T.Group();wire.visible=false;group.add(wire);
  const cableGeometry=new T.CylinderGeometry(1,1,1,10);
  const cableColor=new T.MeshBasicMaterial({color:0xffdd90,toneMapped:false});
  const cableOutline=new T.MeshBasicMaterial({color:0x37221b,side:T.BackSide,toneMapped:false});
  const segments=Array.from({length:2},()=>{
    const segment=new T.Mesh(cableGeometry,cableColor),outline=new T.Mesh(cableGeometry,cableOutline);
    outline.scale.set(1.45,1,1.45);segment.add(outline);wire.add(segment);
    return segment;
  });
  const cableUp=V(0,1,0),cableDirection=V(),cableMiddle=V();
  let connection=null;
  function endPoints(){
    return [carriage.eye.clone().add(carriage.body.translation()),weightEye.clone().applyQuaternion(slopeRotation).add(weight.translation())];
  }
  function drawCableSegment(segment,from,to){
    const direction=cableDirection.subVectors(to,from),length=direction.length();
    segment.position.copy(from).lerp(to,.5);
    segment.scale.set(.021,length+.008,.021);
    segment.quaternion.setFromUnitVectors(cableUp,direction.normalize());
  }
  function connect(length){
    if(connection)return false;
    if(!Number.isFinite(length)){
      const [a,b]=endPoints();
      length=Math.max(1.16,a.distanceTo(b)+.07);
    }
    const joint=world.createImpulseJoint(R.JointData.rope(length,carriage.eye,weightEye),carriage.body,weight,true);
    connection={joint,length};wire.visible=true;changed();return true;
  }
  function disconnect(fx=true){
    if(!connection)return false;
    world.removeImpulseJoint(connection.joint,true);connection=null;wire.visible=false;
    if(fx){
      const [a,b]=endPoints(),mid=a.lerp(b,.5);
      effects.burst(mid,{count:10,size:.46,color:0xffc778});cue('line',mid);
    }
    changed();return true;
  }
  if(Number.isFinite(saved.connection?.length)&&saved.connection.length>=.65&&saved.connection.length<=8)connect(saved.connection.length);

  let exercise=['plate','link','goal'].includes(saved.exercise)?saved.exercise:'plate';
  let goal=exercise==='goal'&&['open','carrying','done'].includes(saved.goal)?saved.goal:exercise==='goal'?'open':'idle';
  const savedRoute=value=>value==='wood'||value==='ice'?value:null;
  let lastFooting=null,route=savedRoute(saved.route);
  let approachRoute=savedRoute(saved.approachRoute)??route,returnRoute=savedRoute(saved.returnRoute);
  let safe=validVector(saved.position)&&saved.position[0]>10&&saved.position[0]<21&&saved.position[2]>4.28&&saved.position[2]<14.4
    &&saved.position[1]>.72&&saved.position[1]<2.5?V(...saved.position):V(...flipSite.spawn);
  let onIsland=false,returnSegment=goal==='carrying'&&saved.returnSegment===true,weightRaised=false;
  let lastPositions=[carriage.pos().clone(),V().copy(startWeight)];
  const movers={slider:carriage.collider,weight:weightCollider};
  function point(id){
    if(id==='slider')return carriage.pos();
    if(id==='weight')return weightVisual.position;
    return positions.get(id);
  }
  function locate(id){return parts.get(id)?.health===0?null:point(id);}
  function pressed(source,plate){
    return !!movers[source]&&!!plates[plate]&&world.intersectionPair(plates[plate].sensor,movers[source]);
  }
  function aim(origin,forward,exclude){
    const hit=world.castRay(new R.Ray(origin,forward),13,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,exclude);
    return hit&&handles.get(hit.collider.handle);
  }
  function updateTravel(position,grounded){
    onIsland=false;lastFooting=null;
    const inGap=position.z<canalSite.south-.22&&position.z>island.z+island.depth/2+.15
      &&position.x>canalSite.west&&position.x<canalSite.east;
    if(goal==='carrying'){
      const continued=position.y>=.67&&(inGap||returnSegment);
      if(continued!==returnSegment){returnSegment=continued;changed();}
    }
    if(!grounded)return;
    if(position.x>10&&position.x<21&&position.z>4.29&&position.z<14.35&&safe.distanceToSquared(position)>.015){
      safe=V().copy(position);changed();
    }
    if(exercise!=='goal')return;
    const below=world.castRay(new R.Ray(position,V(0,-1,0)),1.14,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,capsule);
    const handle=below?.collider.handle;
    onIsland=within(position,island)&&(handle===platform.islandBody.handle||handle===platform.landing.handle||handle===platform.pedestal.handle);
    if(inGap){
      if(handle===deck.collider.handle)lastFooting='wood';
      else if(field.handles.get(handle)===field.ice)lastFooting='ice';
      if(lastFooting){
        if(goal==='open')approachRoute=lastFooting;
        if(goal==='carrying'){returnRoute=lastFooting;returnSegment=true;}
      }
    }else if(goal==='carrying'&&position.z>canalSite.south+.16&&returnSegment){
      goal='done';returnSegment=false;changed();cue('charged',V().copy(position));
    }
  }
  function sync(position,grounded){
    carriage.sync();weightVisual.position.copy(weight.translation());deck.sync();
    for(const [index,body] of [carriage.pos(),weightVisual.position].entries()){
      if(lastPositions[index].distanceToSquared(body)>.000004){lastPositions[index].copy(body);changed();}
    }
    for(const [id,plate] of Object.entries(plates)){
      const down=flipMovers.some(source=>pressed(source,id));
      if(plate.pressed===down)continue;
      plate.setPressed(down);cue(down?'pinDown':'pinUp',plate.at);changed();
    }
    if(connection){
      const [a,b]=endPoints(),distance=a.distanceTo(b);
      cableMiddle.copy(a).lerp(b,.5);
      cableMiddle.y-=Math.min(.12,Math.max(0,connection.length-distance)*.27);
      drawCableSegment(segments[0],a,cableMiddle);
      drawCableSegment(segments[1],cableMiddle,b);
      cableColor.color.setHex(distance>connection.length-.035?0xffe3a0:0xf3bc70);
      if(weightVisual.position.z<ramp.low-.48)weightRaised=true;
    }
    platform.sample.visible=goal!=='carrying'&&goal!=='done';
    updateTravel(position,grounded);
  }
  function take(){
    if(goal!=='open'||!onIsland||safe.distanceTo(V(...flipSite.sample))>1.55)return false;
    goal='carrying';route=approachRoute;returnRoute=null;returnSegment=false;
    platform.sample.visible=false;cue('equip',V(...flipSite.sample));changed();return true;
  }
  function reset(next=exercise){
    disconnect(false);carriage.reset();
    weight.setTranslation(bottom,true);weight.setLinvel(V(),true);weightVisual.position.copy(bottom);
    deck.reset();
    for(const id of flipIce)setIce(id,1);
    exercise=next;goal=next==='goal'?'open':'idle';returnSegment=false;weightRaised=false;
    route=returnRoute=approachRoute=null;safe=V(...flipSite.spawn);onIsland=false;
    platform.sample.visible=true;changed();
  }
  function snapshot(){
    return {z:carriage.body.translation().z,speed:carriage.body.linvel().z,
      weight:{position:weightVisual.position.toArray(),speed:V().copy(weight.linvel()).toArray()},
      deck:deck.snapshot(),ice:Object.fromEntries([...parts].map(([id,part])=>[id,part.health])),
      connection:connection?{length:connection.length}:null,known:[...known],exercise,goal,
      route,approachRoute,returnRoute,returnSegment,position:safe.toArray()};
  }
  return {
    rail:flipRail,known,aim,point,locate,sync,reset,take,pressedAt:pressed,connect,disconnect,snapshot,
    pos:carriage.pos,guide:carriage.guide,brake:carriage.brake,shove:carriage.shove,
    get pressed(){return plates.railPlate.pressed;},get connected(){return !!connection;},
    get moving(){return deck.phase==='lowering'||Math.abs(weight.linvel().z)>.04;},
    get goal(){return goal;},get exercise(){return exercise;},get canTake(){return onIsland&&goal==='open';},
    get start(){return safe.clone();},
    returnToBank(){if(returnSegment){returnSegment=false;changed();}},
    identify(id){if(id&&!known.has(id)){known.add(id);changed();}},
    heat(id,amount){
      const part=parts.get(id);
      if(!part?.health)return null;
      setIce(id,Math.max(0,part.health-amount));changed();
      return {melted:part.health===0};
    },
    status:()=>({...snapshot(),pressed:Object.fromEntries(Object.entries(plates).map(([id,plate])=>[id,plate.pressed])),
      weightRaised,footing:lastFooting,onIsland,pinCollider:!!parts.get('pin').collider})
  };
}
