import {T,R,V} from '../lab.mjs';

export function railProps(parent,world){
  const loader=new T.TextureLoader(),cube=new T.BoxGeometry();
  const texture=name=>{
    const map=loader.load(new URL('./'+name+'.png',import.meta.url).href);
    map.colorSpace=T.SRGBColorSpace;
    return map;
  };
  const metalMap=texture('metal-finish');
  const metal=(color,roughness=.38)=>new T.MeshStandardMaterial({color,map:metalMap,roughness,metalness:.56});
  const copper=metal(0xb4774f),trim=metal(0xe1ad72),steel=metal(0x514c60),lamp=metal(0xc69451);
  const wood=new T.MeshStandardMaterial({map:texture('timber'),color:0xb28c72});
  function mesh(geometry,material,group,x,y,z,w=1,h=1,d=1){
    const item=new T.Mesh(geometry,material);
    item.position.set(x,y,z);item.scale.set(w,h,d);
    item.castShadow=item.receiveShadow=true;group.add(item);
    return item;
  }
  const box=(group,material,...dims)=>mesh(cube,material,group,...dims);
  function casting(group,material,w,d,h,x,y,z){
    const a=w/2,b=d/2,c=Math.min(a,b)*.26,outline=new T.Shape();
    const corners=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
    corners.forEach(([px,pz],index)=>index?outline.lineTo(px,pz):outline.moveTo(px,pz));outline.closePath();
    const geometry=new T.ExtrudeGeometry(outline,{depth:h,bevelEnabled:true,bevelSegments:2,bevelThickness:.014,bevelSize:.017});
    geometry.rotateX(-Math.PI/2);
    return mesh(geometry,material,group,x,y,z);
  }
  function fixed(x,y,z,w,h,d){
    return world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z));
  }
  return {parent,world,texture,copper,trim,steel,lamp,wood,mesh,box,casting,fixed};
}

export function railCarriage(props,rail,saved={},towEye=false){
  const {parent,world,mesh,box,casting,fixed,copper,steel,trim}=props,{x,y,near,far}=rail;
  for(const side of [-1,1]){
    box(parent,steel,x+side*.31,.045,(far+near)/2,.064,.08,near-far+1.02);
    box(parent,trim,x+side*.31,.091,(far+near)/2,.048,.02,near-far+1.02);
  }
  for(const z of [near+.48,far-.48]){
    casting(parent,steel,.97,.16,.10,x,.01,z);
    for(const side of [-1,1])casting(parent,copper,.20,.16,.26,x+side*.31,.015,z);
    fixed(x,.22,z,.98,.40,.16);
  }
  const savedZ=Number.isFinite(saved.z)?T.MathUtils.clamp(saved.z,far,near):near;
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,savedZ)
    .enabledTranslations(false,false,true).lockRotations().setGravityScale(0).setLinearDamping(.45));
  const collider=world.createCollider(R.ColliderDesc.cuboid(.44,.14,.38).setFriction(.22),body);
  if(Number.isFinite(saved.speed))body.setLinvel(V(0,0,T.MathUtils.clamp(saved.speed,-3.8,3.8)),true);
  const sled=new T.Group();
  parent.add(sled);sled.position.set(x,y,savedZ);
  casting(sled,steel,.90,.76,.07,0,-.14,0);
  casting(sled,copper,.86,.72,.15,0,-.07,0);
  casting(sled,trim,.87,.73,.024,0,.082,0);
  casting(sled,copper,.81,.66,.014,0,.113,0);
  for(const u of [-1,1])for(const v of [-1,1]){
    mesh(new T.CylinderGeometry(.024,.026,.015,8),trim,sled,u*.32,.14,v*.25);
  }
  for(const side of [-1,1]){
    for(const z of [-.20,.20])box(sled,trim,side*.32,.19,z,.045,.14,.045);
    casting(sled,trim,.056,.45,.048,side*.32,.235,0);
  }
  const eye=V(-.435,.08,-.14);
  if(towEye)mesh(new T.TorusGeometry(.065,.016,8,24),trim,sled,...eye.toArray()).rotation.y=Math.PI/2;
  function brake(){body.setLinvel(V(),true);}
  return {
    body,collider,eye,pos:()=>sled.position,
    sync(){sled.position.copy(body.translation());},
    guide(z){body.setLinvel(V(0,0,T.MathUtils.clamp((T.MathUtils.clamp(z,far,near)-body.translation().z)*9,-3.8,3.8)),true);},
    shove(axis,strength,dt){
      body.applyImpulse(V(0,0,axis.z*body.mass()*strength*dt),true);
      const speed=body.linvel().z;
      if(Math.abs(speed)>3.6)body.setLinvel(V(0,0,Math.sign(speed)*3.6),true);
    },
    brake,
    reset(){brake();body.setTranslation(V(x,y,near),true);sled.position.copy(body.translation());}
  };
}

export function pressurePlate(props,{x,z,height=.12,sensorAt,half=V(.48,.25,.12),recognize=false,radius=.61,
  indicator=V(x+radius+.17,.24,z)}){
  const {parent,world,mesh,box,fixed,lamp,copper,trim,steel}=props;
  const plate=mesh(new T.CylinderGeometry(radius,radius+.04,.09,8),lamp,parent,x,height,z);
  mesh(new T.CylinderGeometry(radius-.06,radius-.05,.02,8),copper,plate,0,.054,0);
  for(const side of [-1,1])box(plate,trim,side*.10,.071,0,.033,.012,.30).rotation.y=side*.65;
  const sensor=world.createCollider(R.ColliderDesc.cuboid(half.x,half.y,half.z).setSensor(true).setTranslation(...sensorAt.toArray()));
  const gem=mesh(new T.OctahedronGeometry(.095),lamp.clone(),parent,...indicator.toArray());
  box(parent,steel,indicator.x,indicator.y-.155,indicator.z,.30,.17,.30);
  const colliders=recognize?[
    fixed(x,height-.045,z,radius*1.65,.075,radius*1.5),
    fixed(indicator.x,indicator.y-.09,indicator.z,.27,.30,.27)
  ]:[];
  let pressed=false;
  return {
    at:V(x,height+.07,z),sensor,colliders,
    get pressed(){return pressed;},
    setPressed(value){
      pressed=value;
      plate.position.y=height-(value?.045:0);
      gem.material.emissive.setHex(value?0xb97721:0);
    }
  };
}
