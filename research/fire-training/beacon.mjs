import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {T,R,V,materials} from '../lab.mjs';
import {ambient,applyHeat,stepCombustion} from './combustion.mjs';

export function buildBeacon(scene,world,state,fireEffects,onIgnited,towerZ=11.48){
  const tower=new T.Group(),path=new T.Group();
  tower.position.set(14.35,0,towerZ);tower.rotation.y=-Math.PI/2;
  scene.add(tower,path);tower.updateMatrixWorld();
  const loader=new T.TextureLoader();
  function material(name,color,roughness,metalness=0){
    const map=loader.load(new URL('./'+name+'.png',import.meta.url).href);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.MeshStandardMaterial({map,color,roughness,metalness});
  }
  const limestone=material('bench-stone',0xf0dbcd,.82);
  const slab=material('quarried',0xd4c7cb,.88);
  const bronze=material('metal-finish',0xe9b47a,.48,.48);
  const enamel=material('metal-finish',0x384860,.49,.41);
  const mortar=new T.MeshStandardMaterial({color:0x877d89,roughness:.91});
  const birch=material('timber',0xffc886,.91);
  const twigs=material('timber',0xffa369,.94);
  const fibers=new T.MeshStandardMaterial({color:0xf6dbb1,roughness:1});
  const geometry=new Map();
  function model(group,geo,paint,x,y,z){
    const mesh=new T.Mesh(geo,paint);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);return mesh;
  }
  function block(group,paint,x,y,z,w,h,d,bevel=.023,solid=false){
    const key=[w,h,d,bevel].join('/');
    if(!geometry.has(key))geometry.set(key,new RoundedBoxGeometry(w,h,d,2,bevel));
    const mesh=model(group,geometry.get(key),paint,x,y,z);
    if(solid){
      const p=group.localToWorld(V(x,y,z)),q=group.getWorldQuaternion(new T.Quaternion());
      world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(p.x,p.y,p.z).setRotation(q));
    }
    return mesh;
  }
  function crown(group,paint,y,bottom,top,height,sides=12){
    return model(group,new T.CylinderGeometry(top,bottom,height,sides),paint,0,y,0);
  }

  // A flush stone inspection path wraps around the end of the existing channel.
  const corners=[V(6.2,0,11.85),V(7.72,0,12.94),V(11.95,0,13.12),V(13.65,0,12.36)];
  for(let segment=1;segment<corners.length;segment++){
    const from=corners[segment-1],to=corners[segment],span=from.distanceTo(to),rows=Math.ceil(span/.59),angle=Math.atan2(to.x-from.x,to.z-from.z);
    for(let i=0;i<rows;i++){
      const p=from.clone().lerp(to,(i+.5)/rows);
      block(path,i%3?limestone:slab,p.x,.021,p.z,1.14,.064,span/rows-.036,.02).rotation.y=angle;
      if(i%3===0)model(path,new T.CylinderGeometry(.036,.036,.014,10),bronze,p.x,.063,p.z);
    }
  }
  for(const x of [8.12,9.6,11.15,12.55]){
    block(path,mortar,x,.15,12.45,.29,.31,.30,.033);
    block(path,limestone,x,.329,12.45,.33,.085,.34,.024);
    model(path,new T.SphereGeometry(.052,9,7),bronze,x,.405,12.45);
  }

  // Chamfered stone plinth and riveted, open-front bronze beacon.
  block(tower,mortar,0,.10,0,1.42,.20,1.34,.041,true);
  block(tower,limestone,0,.23,0,1.29,.14,1.23,.041,true);
  block(tower,slab,0,.66,0,.94,.76,.88,.077,true);
  block(tower,enamel,0,.69,.45,.53,.53,.024,.008);
  for(let i=0;i<4;i++){
    const arm=block(tower,bronze,0,.69,.47,.031,i%2?.264:.382,.026,.006);
    arm.rotation.z=i*Math.PI/4;
  }
  block(tower,limestone,0,1.085,0,1.15,.15,1.06,.038,true);
  crown(tower,enamel,1.25,.40,.64,.23,8);
  crown(tower,bronze,1.373,.64,.655,.056,8);
  block(tower,enamel,0,1.392,0,1.11,.067,1.03,.016,true);
  // A low lip protects the coals while leaving both the frontal shot and the side approach open.
  for(const side of [-1,1]){
    for(const z of [-.48,.48]){
      block(tower,enamel,side*.595,1.811,z,.097,.83,.113,.019,true);
      for(const y of [1.48,2.13])block(tower,bronze,side*.595,y,z,.14,.064,.15,.014);
    }
    block(tower,bronze,side*.59,1.42,0,.068,.081,1.13,.011);
  }
  block(tower,enamel,0,1.79,-.54,1.11,.56,.083,.018,true);
  for(let i=-2;i<=2;i++)block(tower,bronze,i*.17,1.79,-.487,.045,.30,.025,.01).rotation.z=i*.12;
  crown(tower,bronze,2.222,.84,.84,.055,8);
  crown(tower,enamel,2.378,.85,.275,.30,8);
  crown(tower,bronze,2.532,.282,.264,.055,8);
  crown(tower,enamel,2.61,.20,.20,.12,8);
  const finial=model(tower,new T.OctahedronGeometry(.145),bronze,0,2.81,0);finial.scale.y=1.28;
  // A separate collider only covers the cap. Rays passing through the aperture hit the actual fuel.
  const cap=tower.localToWorld(V(0,2.296,0));
  world.createCollider(R.ColliderDesc.cuboid(.74,.105,.73).setTranslation(cap.x,cap.y,cap.z));

  const targets=new Map(),handles=new Map(),fuelSamples=[];
  function addFuel(group,id,label,x,y,z,paint,size,ignition,spread,flameSize){
    const [w,h,d]=size,center=group.localToWorld(V(x,y,z)),rotation=group.getWorldQuaternion(new T.Quaternion());
    const warmMaterial=paint.clone();warmMaterial.emissive.setHex(0xe96527);
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(center.x,center.y,center.z).setRotation(rotation));
    const stateForFuel=state.fuels[id]??={heat:ambient,burning:false};
    const fire=fireEffects.source(center.clone().add(V(0,h*.24,0)),flameSize,fuelSamples.length*.81);
    const target={id,label,center,material:'wood',state:stateForFuel,ignition,spread,paint:warmMaterial,coldColor:paint.color,fire};
    targets.set(id,target);handles.set(collider.handle,target);fuelSamples.push(target);
    return target;
  }
  const tinder=addFuel(tower,'tinder','干燥引火絮',0,1.545,.43,fibers,[.58,.19,.26],materials.wood.ignites-12,5,.38);
  for(let i=0;i<21;i++){
    const x=(i%7-3)*.073,y=1.452+Math.sin(i*4.9)*.033+(i%3)*.031,z=.382+(Math.floor(i/7)-1)*.057;
    block(tower,tinder.paint,x,y+.067,z,.082+(i%5)*.017,.026,.026,.009).rotation.set(.55*Math.sin(i*31),i*.77,Math.sin(i*4.1));
  }
  for(const side of [-1,1]){
    const x=side*.292;
    const twig=addFuel(tower,side<0?'kindlingL':'kindlingR','细柴',x,1.629,.122,twigs,[.38,.23,.26],materials.wood.ignites,5.8,.53);
    for(let i=0;i<5;i++){
      block(tower,twig.paint,x+(i-2)*.063,1.547+(i%3)*.063,.13,.07,.081,.303,.012).rotation.set(.28,side*.35+(i-2)*.13,.08*side);
    }
  }
  const logs=addFuel(tower,'logs','主柴',0,1.609,-.221,birch,[.90,.325,.39],materials.wood.ignites+31,4.1,.87);
  for(let i=0;i<5;i++){
    const log=model(tower,new T.CylinderGeometry(.093,.104,.78-i*.035,8),logs.paint,0,1.483+(i%3)*.101,-.115-(i%2)*.215);
    log.rotation.z=Math.PI/2+(i%2)*.12;log.rotation.y=(i-2)*.216;
  }

  const practice=new T.Group();practice.position.set(13.89,0,14.52);scene.add(practice);practice.updateMatrixWorld();
  for(const [index,x] of [-.89,.89].entries()){
    block(practice,slab,x,.085,0,1.05,.17,.85,.045);
    block(practice,bronze,x,.189,0,.89,.055,.70,.012);
    const sample=addFuel(practice,'practice'+index,'试火木柴',x,.30,0,birch,[.64,.21,.32],materials.wood.ignites,0,.52);
    for(const s of [-1,1]){
      const log=model(practice,new T.CylinderGeometry(.093,.097,.60,8),sample.paint,x,.284,.092*s);
      log.rotation.z=Math.PI/2;log.rotation.y=s*.23;
    }
  }
  const light=new T.PointLight(0xffa051,0,7.5,2);
  light.position.copy(logs.center).add(V(-.17,.25,0));scene.add(light);
  const reflected=new T.Mesh(new T.CircleGeometry(2.05,44),new T.MeshBasicMaterial({color:0xf9934d,
    transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
  // A radially fading glow catches the paving outside the shadow of the plinth.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(32,32,5,32,32,32);
  gradient.addColorStop(0,'rgba(255,221,160,.85)');gradient.addColorStop(.39,'rgba(255,184,104,.3)');gradient.addColorStop(1,'rgba(255,138,63,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  reflected.material.map=new T.CanvasTexture(canvas);reflected.rotateX(-Math.PI/2);
  reflected.position.set(tower.position.x-.43,.022,tower.position.z);scene.add(reflected);

  const charred=new T.Color(0x5a362c);
  function draw(time){
    for(const fuel of fuelSamples){
      const f=fuel.state,h=T.MathUtils.clamp((f.heat-ambient)/(fuel.ignition-ambient),0,1);
      fuel.paint.color.copy(fuel.coldColor).lerp(charred,f.burning?.44:0);
      fuel.paint.emissiveIntensity=f.burning?.25+.07*Math.sin(time*8.2):.23*h*h;
      const intensity=logs.state.burning&&fuel.spread>0&&fuel!==logs ? .59 : 1;
      fuel.fire.set(f.burning?intensity:0);
    }
    light.intensity=logs.state.burning?12+1.6*Math.sin(time*10)+.85*Math.sin(time*17):tinder.state.burning?2.7:0;
    reflected.material.opacity=logs.state.burning?.16:0;
  }
  function heat(target,energy){
    if(target.state.burning||energy<=0)return false;
    if(applyHeat(target,energy))onIgnited(target);
    return true;
  }
  return {
    handles,targets,aimMark:tower.localToWorld(V(0,2.82,0)),
    get lit(){return logs.state.burning;},
    heat,step:dt=>stepCombustion(fuelSamples,dt,onIgnited),draw,
    resetPractice(target){target.state.heat=ambient;target.state.burning=false;}
  };
}
