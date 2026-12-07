import {T,R,V} from '../lab.mjs';

import {fitProps} from './props.mjs';
import {frozenJoint} from './frozen-joint.mjs';
import {chestCoat,wagonCoat,pulleyCoat} from './ice-coats.mjs';
import {liftTrack} from './lift.mjs';

export const channel={west:8.28,east:12.32,north:6.25,south:12.15};
export function buildWorkshop(scene,world,state,jointMaterial,deck) {
  const chest=new T.Group(), wagon=new T.Group();
  scene.add(chest,wagon);
  const wood=[0x6f4235,0x86523d,0x74463a], brass=0xbd945c, iron=0x454657, stone=0xb8a8ab;
  const box=new T.BoxGeometry(), sphere=new T.IcosahedronGeometry(1,1), disc=new T.CylinderGeometry(1,1,1,20);
  const materials=new Map();
  const grain=document.createElement('canvas');grain.width=256;grain.height=96;
  const brush=grain.getContext('2d');brush.fillStyle='#f2e7d2';brush.fillRect(0,0,256,96);
  for(let i=0;i<85;i++){
    const y=(i*37)%96;brush.strokeStyle=i%3?'#95745a50':'#fff4dc85';brush.beginPath();
    brush.moveTo(0,y);brush.bezierCurveTo(80,y+Math.sin(i)*6,135,y-Math.cos(i)*7,256,y);brush.stroke();
  }
  const woodMap=new T.CanvasTexture(grain);woodMap.colorSpace=T.SRGBColorSpace;
  const loader=new T.TextureLoader();
  const stoneMap=loader.load(new URL('./bench-stone.png',import.meta.url).href);
  stoneMap.colorSpace=T.SRGBColorSpace;stoneMap.anisotropy=8;
  function part(group,geo,color,x,y,z,w,h,d) {
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,map:wood.includes(color)?woodMap:color===stone?stoneMap:null,roughness:color===brass?.39:.76,metalness:color===brass?.48:.04}));
    const o=new T.Mesh(geo,materials.get(color));o.position.set(x,y,z);o.scale.set(w,h,d);
    o.castShadow=o.receiveShadow=true;group.add(o);return o;
  }
  const board=(group,...args)=>part(group,box,...args);
  function fixed(x,y,z,w,h,d,angle=0,friction=.65,body) {
    const q=new T.Quaternion().setFromAxisAngle(V(0,0,1),angle);
    return world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation(q).setFriction(friction),body);
  }
  function block(color,x,y,z,w,h,d) {
    board(scene,color,x,y,z,w,h,d);return fixed(x,y,z,w,h,d);
  }
  const cx=-2.4, cz=13.8;
  fixed(cx,.66,cz,2.65,.20,1.42);
  for(const s of [-1,1])fixed(cx+s*.85,.28,cz,.38,.56,.95);
  chest.position.set(cx,.77,cz);
  const wheels=fitProps(chest,wagon,scene);
  const chestHull=[];
  for(const x of [-.64,.64]){
    for(const z of [-.39,.39])chestHull.push(x,0,z);
    for(let i=0;i<=12;i++){const a=i*Math.PI/12;chestHull.push(x,.51+.39*Math.sin(a),.39*Math.cos(a));}
  }
  let chestCollider=state.chest?null:world.createCollider(R.ColliderDesc.convexHull(new Float32Array(chestHull)).setTranslation(cx,.77,cz));
  function takeChest(){chest.visible=false;if(chestCollider){world.removeCollider(chestCollider,true);chestCollider=null;}}
  if(state.chest)takeChest();

  const start=-2.8,zRail=liftTrack.z,slope=.062,railY=x=>.65-(x-start)*slope,axleY=railY(start)+.22;
  const angle=-Math.atan(slope),mid=1.15,length=12.1;
  // An inclined Rapier contact and constrained axle give the wagon one downhill degree of freedom.
  for(const [from,to,group,body] of [[mid-length/2,liftTrack.start,scene,undefined],
    [liftTrack.start,liftTrack.end,deck.group,deck.body]]){
    const center=(from+to)/2,span=(to-from)/Math.cos(angle);
    fixed(center,railY(center)-.10,zRail,span,.20,1.28,angle,0,body);
    for(const s of [-1,1])for(const [dy,h,d] of [[-.025,.05,.095],[-.065,.045,.048],[-.096,.025,.123]]){
      board(group,iron,center,railY(center)+dy,zRail+s*.52,span,h,d).rotation.z=angle;
    }
  }
  const bedPositions=[],bedUV=[],bedIndex=[],widths=[-1.04,-.70,-.53,.53,.70,1.04],levels=[0,.83,1,1,.83,0];
  for(let i=0;i<=24;i++){
    const x=mid-length*.5+i*length/24;
    for(let j=0;j<widths.length;j++){
      bedPositions.push(x,.012+Math.max(0,railY(x)-.18)*levels[j],zRail+widths[j]);
      bedUV.push(x*1.7,widths[j]*1.7);
      if(i<24&&j<5){const k=i*6+j;bedIndex.push(k,k+1,k+6,k+1,k+7,k+6);}
    }
  }
  const bedGeo=new T.BufferGeometry();bedGeo.setAttribute('position',new T.Float32BufferAttribute(bedPositions,3));bedGeo.setAttribute('uv',new T.Float32BufferAttribute(bedUV,2));bedGeo.setIndex(bedIndex);bedGeo.computeVertexNormals();
  stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping;
  const bed=new T.Mesh(bedGeo,new T.MeshStandardMaterial({map:stoneMap,color:0xa9a1a7,roughness:.92}));bed.receiveShadow=true;scene.add(bed);
  // Broken ballast and snow bank the rail as it descends to the unloading platform.
  const ballast=new T.InstancedMesh(new T.DodecahedronGeometry(1),new T.MeshStandardMaterial({roughness:.94}),540);
  let seed=451;const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const tr=new T.Object3D();
  for(let i=0;i<ballast.count;i++){
    const x=-4.83+noise()*12.1,edge=noise(),side=i%2?1:-1;
    const height=railY(x)-.17;
    const z=.56+.45*edge,h=z<=.70?1-(z-.53):.83*(1-(z-.70)/.34);
    tr.position.set(x,Math.max(.012,height*h)+.016,zRail+side*z);
    tr.scale.set(.038+noise()*.066,.014+noise()*.028,.032+noise()*.06);
    tr.rotation.set(noise()*.5,noise()*5,noise()*.5);tr.updateMatrix();ballast.setMatrixAt(i,tr.matrix);
    ballast.setColorAt(i,new T.Color().setHSL(.68+noise()*.07,.07,.14+noise()*.22+(i%9===0?.23:0)));
  }
  ballast.receiveShadow=true;scene.add(ballast);
  for(let x=-4.65;x<7.16;x+=.50){
    const group=x>=liftTrack.start?deck.group:scene;
    board(group,wood[1],x,railY(x)-.15,zRail,.19,.13,1.52).rotation.z=angle;
  }
  board(scene,0xf2dec1,3.35,railY(3.35)-.095,zRail,.15,.042,1.52).rotation.z=angle;
  board(deck.group,wood[0],6.85,.39,zRail,.19,.78,1.58);
  fixed(6.85,.39,zRail,.19,.78,1.58,0,.65,deck.body);
  board(scene,0xfdf2d7,3.35,.023,zRail, .19,.045,2.85);
  for(const s of [-1,1])board(scene,0xfff1cf,3.35,.22,zRail+s*1.23,.13,.44,.13);
  const initialX=T.MathUtils.clamp(state.cartX,start,6.05);
  const deckHeight=initialX>=liftTrack.start+.90?deck.body.translation().y:0;
  const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(initialX,railY(initialX)+.22+deckHeight,zRail)
    .enabledTranslations(true,true,false).lockRotations().setLinearDamping(.08));
  world.createCollider(R.ColliderDesc.cuboid(.77,.15,.48).setFriction(0).setRestitution(0).setDensity(3),body);
  world.createCollider(R.ColliderDesc.cuboid(.90,.30,.51).setTranslation(0,.43,0).setDensity(.2),body);
  // Shallow water between two stone banks. Both banks stay traversable from the ends.
  board(scene,0x679eaa,10.3,-.40,zRail,4.05,.08,5.9);
  for(const x of [8.22,12.38])board(scene,stone,x,-.30,zRail,.15,.7,6.1);
  for(const z of [6.25,12.15])board(scene,stone,10.3,-.32,z,4.05,.66,.12);
  // Submerged steps let the player climb out at either end.
  for(const sign of [-1,1])for(let i=0;i<4;i++)block(stone,10.3,-.61+i*.15,zRail+sign*(1.65+i*.38),1.65,.33,.42);
  for(let i=0;i<8;i++)board(scene,0x9fc4ca,9+(i%3)*.85,-.355,7+i*.63,.44,.008,.032);
  const px=13.2,pz=zRail;
  // Face the drum toward the firing bank so the timber posts frame the impact.
  const frame=new T.Group();frame.position.set(px,0,pz);frame.rotation.y=-1.29;scene.add(frame);frame.updateMatrixWorld();
  function timber(x,y,w,h,d,color){
    board(frame,color,x,y,0,w,h,d);const p=frame.localToWorld(V(x,y,0));
    world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(p.x,p.y,p.z).setRotation(frame.quaternion));
  }
  for(const x of [-.62,.62])timber(x,1.05,.15,2.1,.21,wood[0]);
  timber(0,2.04,1.54,.2,.23,wood[1]);
  const pulley=part(frame,disc,brass,0,1.53,0,.36,.17,.36);pulley.rotation.x=Math.PI/2;
  world.createCollider(R.ColliderDesc.cylinder(.085,.36).setTranslation(px,1.53,pz).setRotation(frame.quaternion.clone().multiply(pulley.quaternion)));
  board(frame,iron,0,1.78,0,.07,.45,.08);
  const weight=board(frame,brass,.33,1.16,0,.18,.26,.18);

  const targets=new Map(), handles=new Map();
  function anchor(id,label,a,b,radius,total,coat){
    const t=frozenJoint(scene,world,jointMaterial,state,{id,label,a,b,radius,total,coat});
    targets.set(id,t);if(t.collider)handles.set(t.collider.handle,t);
    return t;
  }
  anchor('claspL','左侧冰扣',V(cx-.46,.84,cz+.32),V(cx-.85,.79,cz+.58),.14,14,chestCoat(cx,.77,cz,-1));
  anchor('claspR','右侧冰扣',V(cx+.45,.91,cz+.31),V(cx+.86,.79,cz+.58),.17,22,chestCoat(cx,.77,cz,1));
  const joint=V(start,.49,zRail+.87);
  const neckIntegrity=62,coatIntegrity=62;
  // In earlier saves the ice on the bin and axle used the ice neck's damage record.
  if(state.melt.wagonCoat===undefined){
    state.melt.wagonCoat=(state.melt.neck??0)*coatIntegrity/neckIntegrity;
    if(state.scars?.neck)state.scars.wagonCoat=structuredClone(state.scars.neck);
    if(state.craters?.neck)state.craters.wagonCoat=structuredClone(state.craters.neck);
  }
  const neck=anchor('neck','承重冰颈',V(start,1.10,zRail+.50),joint,.245,neckIntegrity);
  const wagonIce=anchor('wagonCoat','车身覆冰',V(start,axleY+.53,zRail),null,.245,coatIntegrity,wagonCoat(start,axleY,zRail));
  for(const [id,off] of [['footL',-.46],['footR',.46]])anchor(id,off<0?'左侧冰脚':'右侧冰脚',joint,V(start+off,.10,zRail+1.32),.15,19);
  const seal=anchor('seal','冻住的滑轮',V(px-.22,1.52,pz+.12),V(px+.21,1.45,pz+.18),.33,34,pulleyCoat(px,pz));
  seal.orient(frame.position,frame.quaternion);
  const gone=id=>!targets.get(id).collider;
  const loose=()=>gone('neck')||(gone('footL')&&gone('footR'));
  function heat(t,energy,hit,impact){
    if(!t?.collider)return false;
    const handle=t.collider.handle;
    if(impact){
      const crater=t.impact(hit,impact.inward,impact.power,impact.share);
      if(t.id==='seal'){
        const toAxle=V(px-crater.x,1.53-crater.y,pz-crater.z);
        const along=toAxle.dot(V(crater.nx,crater.ny,crater.nz));
        const across=Math.max(0,toAxle.lengthSq()-along*along);
        if(across/(crater.width+.10)**2+along**2/(crater.depth+.10)**2<=1)state.pulley=true;
      }
    }else t.heat(energy,hit);
    t.updateFilm?.();
    if(t.collider)return false;
    handles.delete(handle);
    if(t.id==='seal')state.pulley=true;
    return true;
  }
  let rolling=false;
  function update(){
    if(loose()&&!rolling){
      rolling=true;
      // Roots stay on the stone after cutting the neck. If both feet melt instead,
      // the surviving collar remains frozen to the axle and travels with it.
      for(const id of ['footL','footR'])targets.get(id).label='轨边残冰';
      neck.label='车底残冰';
      neck.collider?.setSensor(true);wagonIce.collider?.setSensor(true);
      body.setBodyType(R.RigidBodyType.Dynamic,true);
    }
    const p=body.translation();wagon.position.copy(p);state.cartX=p.x;
    if(rolling){
      neck.translate(p.x-start,p.y-axleY);
      wagonIce.translate(p.x-start,p.y-axleY);
    }
    for(const w of wheels)w.rotation.z=-(p.x-start)/.22;
    if(state.pulley){seal.label='滑轮残冰';pulley.rotation.y=.78;weight.position.y=.45;}
  }
  const signal=new T.MeshBasicMaterial({color:0xffde8b,transparent:true,opacity:0,depthWrite:false});
  const lamps=[];
  for(const side of [-1,1]){
    const lamp=new T.Mesh(new T.OctahedronGeometry(.095),signal);lamp.position.set(3.35,.48,zRail+side*1.23);scene.add(lamp);lamps.push(lamp);
  }
  function crossingGlow(t){signal.opacity=t>0?Math.min(1,t*2):0;for(const lamp of lamps){lamp.visible=t>0;lamp.rotation.y=t*3;lamp.position.y=.54+(1.8-t)*.16;}}
  update();
  return {targets,handles,heat,update,crossingGlow,takeChest,cart:body,chestReady:()=>gone('claspL')&&gone('claspR'),chestAt:V(cx,1.1,cz),line:3.35,get rolling(){return rolling;}};
}
