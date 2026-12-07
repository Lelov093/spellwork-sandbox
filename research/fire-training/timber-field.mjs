import {T,R,V,materials} from '../lab.mjs';
import {closed,measure,sectionCut,triangles} from '../mesh-cut.mjs';
import {buildTimberSite,timberSite,workshopPoint,workshopTimber} from './timber-site.mjs';

const unitY=V(0,1,0),identity=new T.Quaternion();
const stages=['cut','links','goal'],maxPieces=26;
const vector=(v,n=3)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const centerOf=item=>V().copy(item.body.translation());
const rotationOf=item=>new T.Quaternion().copy(item.body.rotation());
const fromLocal=(item,p)=>p.clone().applyQuaternion(item.body.rotation()).add(item.body.translation());
const toLocal=(item,p)=>p.clone().sub(item.body.translation()).applyQuaternion(rotationOf(item).invert());
const namesFor=pair=>pair.map(item=>item.name).join('／');

function endGrain(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#d9af7b';ctx.fillRect(0,0,128,128);
  for(let r=6;r<175;r+=5){
    ctx.beginPath();
    ctx.ellipse(-17,105,r,r*.71,.22,0,Math.PI*2);
    ctx.strokeStyle=r%3===0?'#82563157':'#f3d4a56c';ctx.lineWidth=r%3===0?1.2:.8;ctx.stroke();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=5;
  return map;
}

function geometryOf(faces,axis){
  const positions=[],uv=[],geo=new T.BufferGeometry();
  for(const cap of [false,true]){
    const start=positions.length/3;
    for(const face of faces){
      if(face.cap!==cap)continue;
      const normal=face.p[1].clone().sub(face.p[0]).cross(face.p[2].clone().sub(face.p[0]));
      const side=Math.abs(normal.y)>Math.abs(axis===0?normal.z:normal.x);
      const horizontal=Math.abs(normal.y)>Math.max(Math.abs(normal.x),Math.abs(normal.z));
      for(const p of face.p){
        positions.push(...p.toArray());
        const across=side?(axis===0?p.z:p.x):p.y;
        const sectionU=Math.abs(normal.x)>Math.abs(normal.z)&&!horizontal?p.z:p.x;
        const sectionV=horizontal?p.z:p.y;
        uv.push(cap ? .5+sectionU*1.5 : .5+p.getComponent(axis)*.48,cap ? .5+sectionV*1.5 : .5+across*2.2);
      }
    }
    geo.addGroup(start,positions.length/3-start,Number(cap));
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();geo.computeBoundingBox();
  return geo;
}

export function createTimberField({scene,world,capsule,saved={},changed,cue}){
  const group=new T.Group();scene.add(group);
  const {props,sample,braces,surfaces}=buildTimberSite(group,world);
  const cutFace=new T.MeshStandardMaterial({color:0xf5e3c4,map:endGrain(),roughness:.82});
  const pieces=new Map(),colliders=new Map(),links=new Map(),known=new Set();
  const names=Object.fromEntries([...Object.entries(workshopTimber),...braces].map(([id,item])=>[id,item.name]));
  for(const item of braces.values())colliders.set(item.collider.handle,item);
  let sequence=0,exercise=stages.includes(saved.exercise)?saved.exercise:'cut';
  let goal='idle',route=null,returnRoute=null,footing=null,onTerrace=false;
  let safe=V(...timberSite.start[exercise][0]);
  const ropeGeo=new T.CylinderGeometry(.016,.016,1,9);
  const glow=new T.MeshBasicMaterial({color:0xffd389,toneMapped:false});
  const shadow=new T.MeshBasicMaterial({color:0x6d4528,toneMapped:false,side:T.BackSide});
  const clipGeo=new T.BoxGeometry(.050,.020,1);
  const clipTurn=new T.Quaternion().setFromAxisAngle(unitY,-Math.PI/2);

  function preparePart(record,faces){
    const shape=R.ColliderDesc.convexHull(new Float32Array(faces.flatMap(face=>face.p.flatMap(p=>p.toArray()))));
    if(!shape)return null;
    return {...record,faces,shape,geometry:geometryOf(faces,record.axis)};
  }
  function addPart(spec){
    const {id,name,kind,faces,axis,geometry,position,rotation,pin,fixed,source}=spec;
    const body=world.createRigidBody((fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic())
      .setTranslation(...position).setRotation(new T.Quaternion(...rotation))
      .setLinearDamping(.30).setAngularDamping(.62).setCcdEnabled(!fixed));
    const collider=world.createCollider(spec.shape.setDensity(materials[kind].density).setFriction(.86),body);
    if(vector(spec.velocity))body.setLinvel(V(...spec.velocity),true);
    if(vector(spec.spin))body.setAngvel(V(...spec.spin),true);
    const visual=new T.Mesh(geometry,kind==='metal'?[props.steel,props.steel]:[props.wood,cutFace]);
    visual.castShadow=visual.receiveShadow=true;group.add(visual);
    const item={id,name,kind,faces,axis,body,collider,visual,fixed,source,pin,bounds:geometry.boundingBox};
    names[id]=name;pieces.set(id,item);colliders.set(collider.handle,item);
    syncItem(item);
    return item;
  }
  function syncItem(item){
    item.visual.position.copy(item.body.translation());item.visual.quaternion.copy(item.body.rotation());
  }
  function dropPart(item){
    colliders.delete(item.collider.handle);pieces.delete(item.id);
    world.removeRigidBody(item.body);group.remove(item.visual);item.visual.geometry.dispose();
  }
  function addStock(){
    for(const [id,def] of Object.entries(workshopTimber)){
      const record={id,name:def.name,kind:def.kind??'wood',fixed:!!def.fixed,pin:def.pin??null,source:id,
        axis:def.size[0]>=def.size[2]?0:2,position:def.position,rotation:[0,0,0,1]};
      addPart(preparePart(record,triangles(new T.BoxGeometry(...def.size))));
    }
  }
  function pick(id){return pieces.get(id)??braces.get(id);}
  function ray(origin,direction,range=13){
    const hit=world.castRay(new R.Ray(origin,direction),range,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,capsule);
    const item=colliders.get(hit?.collider.handle);
    return item?{item,point:origin.clone().addScaledVector(direction,hit.timeOfImpact)}:null;
  }
  function target(id){
    const item=pick(id);
    return item?.eye??(item?centerOf(item):null);
  }
  function identify(item){
    if(!known.has(item.id)){known.add(item.id);changed();}
  }
  function nameCut(id){return names[id]?names[id]+'（已分离）':'已离场实物';}

  function previewSplit(item,normal,offset){
    const resistant=item.kind!=='wood'?'这把切割术的强度不足以切开'+item.name+'。':'';
    let section;
    try{section=sectionCut(item.faces,normal,offset);}
    catch{return {normal,offset,segments:[],problem:resistant||'这个切面无法留出完整断面。'};}
    const measured=section.parts.map(measure);
    const problem=resistant||(pieces.size>=maxPieces?'场内碎块已达上限。可复位当前练习。':
      measured.length!==2?'切面尚未穿过整块木料。':measured.some(({volume})=>volume<.012)?'切下的木料太薄。':'');
    return {...section,normal,measured,problem};
  }

  function splitPart(item,cut){
    if(cut.problem)return cut.problem;
    if(pieces.size>=maxPieces)return '场内碎块已达上限。可复位当前练习。';
    const {parts,normal,offset,measured}=cut;
    const attached=[...links.values()].filter(link=>link.first===item.id||link.second===item.id);
    const q=rotationOf(item),offsets=[];
    const specs=parts.map((faces,index)=>{
      const {center}=measured[index];
      offsets.push(center);
      const pin=item.pin?V(...item.pin):null;
      const retained=pin&&Math.sign(pin.dot(normal)-offset)===Math.sign(center.dot(normal)-offset)
        &&Math.abs(pin.dot(normal)-offset)>.025;
      const position=fromLocal(item,center);
      const n=normal.clone().applyQuaternion(q).multiplyScalar(index===0?-.09:.09);
      const localFaces=faces.map(face=>({cap:face.cap,p:face.p.map(p=>p.clone().sub(center))}));
      return preparePart({
        id:'part-'+(sequence+index+1),name:names[item.source]+' · '+(sequence+index+1),
        kind:item.kind,source:item.source,axis:item.axis,fixed:!!retained,pin:retained?pin.sub(center).toArray():null,
        position:position.toArray(),rotation:q.toArray(),velocity:V().copy(item.body.linvel()).add(n).toArray(),
        spin:V().copy(item.body.angvel()).toArray()
      },localFaces);
    });
    if(specs.some(spec=>!spec)){
      for(const spec of specs)spec?.geometry.dispose();
      return '切下的木料太薄，调整切面留出完整的碎块。';
    }
    const survivors=[];
    for(const link of attached){
      const end=link.first===item.id?'first':'second',key=end==='first'?'a':'b',anchor=V(...link[key]);
      const side=anchor.dot(normal)-offset;
      if(Math.abs(side)>.03){
        const index=offsets.findIndex(center=>Math.sign(center.dot(normal)-offset)===Math.sign(side));
        if(index>=0)survivors.push({...link,[end]:specs[index].id,[key]:anchor.sub(offsets[index]).toArray()});
      }
      removeLink(link.id);
    }
    dropPart(item);known.delete(item.id);sequence+=2;
    for(const spec of specs)addPart(spec);
    for(const descriptor of survivors)addLink(descriptor);
    changed();
    return {note:item.name+'已切开，留下两块可重新指认的木料。',parts:specs.map(spec=>spec.id)};
  }

  function closest(item,p){
    return V().copy(item.collider.projectPoint(p,false).point);
  }
  function mountPose(board,fixture){
    if(board?.fixed||board?.kind!=='wood'||!fixture?.mount)return null;
    const {bounds,axis}=board,size=bounds.getSize(V()),length=size.getComponent(axis);
    const across=axis===0?size.z:size.x;
    if(fixture.mount==='ledge'){
      if(length<4.04||length>5.50||across<.78||size.y>.37)return null;
      const pitch=Math.asin((timberSite.seatTop[1]-(timberSite.padTop+size.y-.012))/length);
      const rotation=new T.Quaternion().setFromAxisAngle(V(1),pitch);
      const contact=bounds.getCenter(V());
      contact.y=bounds.max.y;contact.setComponent(axis,bounds.min.getComponent(axis));
      if(axis===0)rotation.multiply(new T.Quaternion().setFromAxisAngle(unitY,-Math.PI/2));
      const position=V(...timberSite.seatTop).sub(contact.applyQuaternion(rotation));
      return {position,rotation};
    }
    if(length<.63||length>2.25||size.y>.39||across>.87)return null;
    const rotation=new T.Quaternion().setFromAxisAngle(unitY,axis===0?0:Math.PI/2);
    const contact=bounds.getCenter(V());
    contact.y=bounds.max.y;contact.setComponent(axis,bounds.max.getComponent(axis));
    const position=workshopPoint(4.520,.915,5.14).sub(contact.applyQuaternion(rotation));
    return {position,rotation};
  }
  function seat(board,fixture,wanted){
    const pose=mountPose(board,fixture);
    if(!pose||pose.position.distanceTo(wanted)>.68||pose.position.distanceTo(centerOf(board))>.91)return null;
    const obstruction=world.intersectionWithShape(pose.position,pose.rotation,board.collider.shape,
      R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,board.collider,board.body,c=>c.handle===capsule.handle||pieces.has(colliders.get(c.handle)?.id));
    return obstruction?null:pose;
  }

  function linkVisual(kind){
    if(kind==='rope'){
      const rope=new T.Mesh(ropeGeo,glow),edge=new T.Mesh(ropeGeo,shadow);
      edge.scale.set(1.33,1,1.33);rope.add(edge);group.add(rope);return rope;
    }
    const clamp=new T.Group();
    for(const sign of [-1,1]){
      const bar=new T.Mesh(clipGeo,glow);bar.position.x=sign*.055;clamp.add(bar);
    }
    group.add(clamp);return clamp;
  }
  function addLink(data){
    const a=pick(data.first),b=pick(data.second);
    if(!a||!b||a===b||a.fixed&&b.fixed||links.has(data.id))return;
    if(!a.body.isDynamic()&&!b.body.isDynamic())return;
    const p=V(...data.a),q=V(...data.b);
    const joint=world.createImpulseJoint(data.kind==='rope'?R.JointData.rope(data.length,p,q):
      R.JointData.fixed(p,new T.Quaternion(...data.frame),q,identity),a.body,b.body,true);
    if(data.kind==='fixed')joint.setContactsEnabled(false);
    const link={...data,joint,visual:linkVisual(data.kind)};
    links.set(data.id,link);syncLink(link);
    return link;
  }
  function syncLink(link){
    const first=pick(link.first),second=pick(link.second);
    const a=fromLocal(first,V(...link.a)),b=fromLocal(second,V(...link.b));
    link.visual.position.copy(a).lerp(b,.5);
    if(link.kind==='fixed'){
      const board=first.bounds?first:second,axis=board.axis,across=axis===0?2:0;
      const {min,max}=board.bounds,mark=toLocal(board,link.visual.position);
      const inset=Math.min(.145,(max.getComponent(axis)-min.getComponent(axis))*.26);
      mark.setComponent(axis,T.MathUtils.clamp(mark.getComponent(axis),min.getComponent(axis)+inset,max.getComponent(axis)-inset));
      mark.setComponent(across,(min.getComponent(across)+max.getComponent(across))*.5);
      mark.y=max.y+.012;
      link.visual.position.copy(fromLocal(board,mark));
      link.visual.quaternion.copy(board.body.rotation());
      if(axis===2)link.visual.quaternion.multiply(clipTurn);
      link.visual.scale.z=(max.getComponent(across)-min.getComponent(across))*.96;
      return;
    }
    const delta=b.sub(a);
    link.visual.scale.y=Math.max(.003,delta.length());
    link.visual.quaternion.setFromUnitVectors(unitY,delta.normalize());
  }
  function removeLink(id){
    const link=links.get(id);
    if(!link)return false;
    world.removeImpulseJoint(link.joint,true);group.remove(link.visual);links.delete(id);
    pick(link.first)?.body.wakeUp();pick(link.second)?.body.wakeUp();
    changed();return true;
  }
  function connect(first,second,kind,wanted){
    const a=pick(first),b=pick(second);
    if(!a||!b||a===b||!known.has(first)||!known.has(second))return '请重新指认并选择可用的两端。';
    if(!a.body.isDynamic()&&!b.body.isDynamic())return '至少一端需要是可搬动的木件。';
    if([...links.values()].some(link=>[first,second].every(id=>id===link.first||id===link.second)))return '两端已经相连。先断开原有连接。';
    let start,end;
    if(kind==='fixed'){
      const board=a.mount?b:a,fixture=a.mount?a:b;
      const pose=seat(board,fixture,wanted??centerOf(board));
      if(pose){
        board.body.setTranslation(pose.position,true);board.body.setRotation(pose.rotation,true);
        board.body.setLinvel(V(),true);board.body.setAngvel(V(),true);
        world.propagateModifiedBodyPositionsToColliders();syncItem(board);
      }
      start=closest(a,centerOf(b));end=closest(b,start);start=closest(a,end);
      if(!pose&&start.distanceTo(end)>.17)return '缚需要两件实物贴近。让木件靠近接点，再松手。';
      start.lerp(end,.5);end=start;
    }else{
      start=a.eye??closest(a,b.eye??centerOf(b));
      end=b.eye??closest(b,start);
      if(start.distanceTo(end)>4.2)return '两端太远，先把木件牵近。';
    }
    const label=(kind==='fixed'?'缚':'结')+' · '+namesFor([a,b]);
    const data={id:'link-'+(++sequence),first,second,kind,label,a:toLocal(a,start).toArray(),b:toLocal(b,end).toArray(),
      length:Math.max(.32,start.distanceTo(end)+.11),frame:rotationOf(a).invert().multiply(rotationOf(b)).toArray()};
    if(!addLink(data))return '无法在这两端建立连接。';
    cue('line',start);changed();return {note:label+'已建立。',id:data.id};
  }

  function reset(next){
    for(const id of links.keys())removeLink(id);
    for(const item of pieces.values())dropPart(item);
    for(const id of known)if(!braces.has(id)&&!Object.hasOwn(workshopTimber,id))known.delete(id);
    exercise=next;goal=next==='goal'?'open':'idle';
    route=returnRoute=footing=null;onTerrace=false;
    safe=V(...timberSite.start[next][0]);sample.visible=true;
    addStock();changed();
  }
  function restore(){
    if(!Array.isArray(saved.pieces)||saved.pieces.length<5||saved.pieces.length>maxPieces)return false;
    const prepared=[],ids=new Set();
    for(const item of saved.pieces){
      if(!item||typeof item.id!=='string'||typeof item.name!=='string'||ids.has(item.id)||braces.has(item.id)
        ||!Object.hasOwn(workshopTimber,item.source)||!['wood','metal'].includes(item.kind)||![0,2].includes(item.axis)
        ||!vector(item.position)||!vector(item.rotation,4)||item.pin&&!vector(item.pin)
        ||!Array.isArray(item.faces)||item.faces.length>400
        ||!item.faces.every(face=>vector(face,10)))break;
      const faces=item.faces.map(row=>({cap:!!row[0],p:[1,4,7].map(at=>V(...row.slice(at,at+3)))}));
      if(!closed(faces)||measure(faces).volume<.011)break;
      const part=preparePart(item,faces);
      if(!part)break;
      prepared.push(part);ids.add(part.id);
    }
    if(prepared.length!==saved.pieces.length){
      for(const item of prepared)item.geometry.dispose();
      return false;
    }
    for(const part of prepared)addPart(part);
    if(Number.isSafeInteger(saved.sequence)&&saved.sequence>=0)sequence=saved.sequence;
    if(saved.names&&typeof saved.names==='object')for(const [id,name] of Object.entries(saved.names)){
      if(/^part-\d+$/.test(id)&&typeof name==='string'&&!Object.hasOwn(names,id))names[id]=name;
    }
    if(Array.isArray(saved.known))for(const id of saved.known)if(pick(id))known.add(id);
    if(Array.isArray(saved.links))for(const data of saved.links){
      if(typeof data?.id==='string'&&typeof data.label==='string'&&['fixed','rope'].includes(data.kind)
        &&vector(data.a)&&vector(data.b)&&vector(data.frame,4)&&Number.isFinite(data.length)&&data.length>0)addLink(data);
    }
    if(vector(saved.safe))safe=V(...saved.safe);
    if(exercise==='goal')goal=['open','carrying','done'].includes(saved.goal)?saved.goal:'open';
    route=saved.route??null;returnRoute=saved.returnRoute??null;
    return true;
  }
  if(!restore()){
    reset(exercise);
    if(Array.isArray(saved.known))for(const id of saved.known)if(pick(id))known.add(id);
  }
  function sync(position,grounded){
    for(const item of pieces.values()){
      if(item.visual.position.distanceToSquared(item.body.translation())>1e-7||
        Math.abs(item.visual.quaternion.dot(rotationOf(item)))<.9999998)changed();
      syncItem(item);
    }
    for(const link of links.values())syncLink(link);
    if(Math.abs(position.x-timberSite.origin[0])<6.2&&position.z>-22.3&&position.z<-8.4&&position.y>.65
      &&safe.distanceToSquared(position)>.009){safe=V().copy(position);changed();}
    const hit=grounded?world.castRay(new R.Ray(position,V(0,-1,0)),.98,true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,capsule):null;
    footing=surfaces.get(hit?.collider.handle)??colliders.get(hit?.collider.handle)?.id??null;
    onTerrace=footing==='terrace';
    if(goal==='open'||goal==='carrying'){
      let path=null;
      if(footing==='ramp'&&position.y>1.02)path='opened';
      else if(position.y>1.3&&pieces.has(footing)&&position.z<timberSite.waitingZ
        &&position.z>timberSite.edgeZ-.15&&Math.abs(position.x-timberSite.deckX)<1.35)path='built';
      if(path){
        if(goal==='open'&&route!==path){route=path;changed();}
        if(goal==='carrying'&&returnRoute!==path){returnRoute=path;changed();}
      }
    }
    if(goal==='carrying'&&grounded&&Math.abs(position.x-timberSite.origin[0])<1.52&&position.z>-10.62&&position.z<-8.45){
      goal='done';cue('charged',V().copy(position));changed();
    }
    sample.visible=goal!=='carrying'&&goal!=='done';
  }
  function canTake(position){
    return goal==='open'&&onTerrace&&V().copy(position).distanceTo(V(...timberSite.sample))<1.36;
  }
  function take(position){
    if(!canTake(position))return false;
    goal='carrying';sample.visible=false;cue('equip',V(...timberSite.sample));changed();
    return true;
  }
  function snapshot(){
    return {
      exercise,goal,route,returnRoute,safe:safe.toArray(),sequence,names:{...names},known:[...known],
      pieces:[...pieces.values()].map(item=>({
        id:item.id,name:item.name,kind:item.kind,source:item.source,axis:item.axis,fixed:item.fixed,pin:item.pin,
        position:centerOf(item).toArray(),rotation:rotationOf(item).toArray(),
        velocity:V().copy(item.body.linvel()).toArray(),spin:V().copy(item.body.angvel()).toArray(),
        faces:item.faces.map(face=>[Number(face.cap),...face.p.flatMap(p=>p.toArray())])
      })),
      links:[...links.values()].map(({joint,visual,...data})=>data)
    };
  }
  function status(){
    return {exercise,goal,route,returnRoute,footing,onTerrace,known:[...known],
      joints:[...links.values()].map(({id,first,second,kind})=>({id,first,second,kind})),
      pieces:Object.fromEntries([...pieces].map(([id,item])=>[id,{
        name:item.name,source:item.source,position:centerOf(item).toArray(),rotation:rotationOf(item).toArray(),
        fixed:item.fixed,cutFaces:item.faces.filter(face=>face.cap).length,size:item.bounds.getSize(V()).toArray(),
        volume:measure(item.faces).volume
      }]))
    };
  }
  return {pick,names,nameCut,known,ray,target,identify,previewSplit,splitPart,connect,removeLink,seat,reset,sync,canTake,take,
    mountPose,snapshot,status,braces,pieces,links,get exercise(){return exercise;},get goal(){return goal;},
    get start(){return safe.clone();},get moving(){return [...pieces.values()].some(item=>!item.fixed&&!item.body.isSleeping());}};
}
