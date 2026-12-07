import {T,R,V} from '../lab.mjs';
import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {prepareIce} from './fuse-ice.mjs';
import {rounded} from './ice-coats.mjs';

export const fireballSite={spawn:[20,.9,9.6],benchZ:6.45,benchTop:.88,benchWidth:2.66,benchDepth:1.52,farZ:2.05};
const heatRadius=2.45;

export function buildFireballField(scene,world,material,site=fireballSite){
  const {spawn,benchZ,benchTop,benchWidth,benchDepth,farZ}=site;
  const x=spawn[0];
  const lab=new T.Group(),range=new T.Group(),heat=new T.Group(),leftIce=new T.Group(),rightIce=new T.Group();
  const transfer=new T.Group(),shoot=new T.Group(),handles=new Map();
  scene.add(lab,range,heat,leftIce,rightIce,transfer,shoot);
  const loader=new T.TextureLoader();
  function finish(file,color){
    const map=loader.load(new URL('./'+file+'.png',import.meta.url).href);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    return new T.MeshStandardMaterial({map,color,roughness:.88});
  }
  const stone=finish('bench-stone',0xd1bfc7),wood=finish('timber',0x967965);
  const brass=new T.MeshStandardMaterial({color:0xc09c73,metalness:.52,roughness:.39});
  const fixtures=[];
  function block(group,paint,at,size,collision=false){
    const mesh=new T.Mesh(new RoundedBoxGeometry(...size,2,.025),paint);
    mesh.position.copy(at);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    if(collision){
      const collider=world.createCollider(R.ColliderDesc.cuboid(...size.map(v=>v/2)).setTranslation(...at.toArray()));
      fixtures.push({group,collider});
      return collider;
    }
  }
  block(lab,stone,V(x,.75,benchZ),[benchWidth,.26,benchDepth],true);
  for(const side of [-1,1]){
    block(lab,stone,V(x+side*.91,.34,benchZ),[.37,.68,.80],true);
    block(lab,brass,V(x+side*1.08,.76,benchZ+benchDepth/2),[.09,.18,.025]);
    block(range,wood,V(x+side*1.28,1.55,farZ-.88),[.24,3.10,.31],true);
    block(range,brass,V(x+side*1.28,2.81,farZ-.88),[.275,.10,.336]);
  }
  block(range,wood,V(x,3.03,farZ-.88),[2.96,.28,.33],true);
  block(range,stone,V(x,.14,farZ),[2.30,.28,1.59],true);
  block(range,brass,V(x,.275,farZ),[2.13,.027,1.48]);
  block(range,stone,V(x-.92,.034,benchZ+.29),[.91,.068,.86]);
  const mark=new T.Mesh(new T.RingGeometry(.49,.53,64),new T.MeshBasicMaterial({color:0xddb279,side:T.DoubleSide}));
  mark.rotation.x=-Math.PI/2;mark.position.set(x,.011,spawn[2]);scene.add(mark);

  function sample(group,id,label,cx,y,cz,w,h,d){
    const center=V(cx,y+h/2,cz),size=V(w,h,d),base=V(cx,y,cz);
    const geometry=new RoundedBoxGeometry(w,h,d,3,.085);
    geometry.setAttribute('wet',new T.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count),1));
    const mesh=new T.Mesh(geometry,material);mesh.castShadow=true;group.add(mesh);
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(...center.toArray()));
    const item={id,label,group,center,size,base,mesh,collider,loss:0};
    handles.set(collider.handle,item);
    function setLoss(loss){
      item.loss=T.MathUtils.clamp(loss,0,h*.85);
      const height=h-item.loss;
      center.setY(y+height/2);mesh.position.copy(center);mesh.scale.y=height/h;
      collider.setTranslation(center);collider.setHalfExtents(V(w/2,height/2,d/2));
      geometry.attributes.wet.array.fill(item.loss*.36);
      geometry.attributes.wet.needsUpdate=true;
    }
    item.setLoss=setLoss;setLoss(0);
    return item;
  }
  const samples=[
    sample(leftIce,'left','左冰样',x-.63,benchTop,benchZ,.57,.53,.57),
    sample(rightIce,'right','右冰样',x+.63,benchTop,benchZ,.57,.53,.57)
  ];
  function mesh(group,geometry,paint,at){
    const item=new T.Mesh(geometry,paint);
    item.position.copy(at);item.castShadow=item.receiveShadow=true;group.add(item);
    return item;
  }
  function bowl(group,at,color,label=''){
    const paint=new T.MeshStandardMaterial({color,roughness:.55,metalness:.3,emissive:color,emissiveIntensity:.15});
    // The turned profile leaves a recessed seat for the ball, visible inside the open rim.
    const profile=[[0,0],[.24,0],[.29,.045],[.32,.13],[.32,.17],[.264,.17],[.247,.12],[.198,.048],[0,.047]]
      .map(([r,y])=>new T.Vector2(r,y));
    const basin=new T.LatheGeometry(profile,40);
    mesh(group,basin,paint,at);
    const rim=mesh(group,new T.TorusGeometry(.293,.023,12,48),brass,at.clone().add(V(0,.165,0)));
    rim.rotation.x=Math.PI/2;
    const light=mesh(group,new T.TorusGeometry(.305,.018,10,48),new T.MeshBasicMaterial({
      color:0xffd480,transparent:true,opacity:.75,depthWrite:false
    }),rim.position.clone());light.rotation.copy(rim.rotation);light.visible=false;
    let collider=null;
    if(label){
      const flags=R.TriMeshFlags.FIX_INTERNAL_EDGES|R.TriMeshFlags.DELETE_DEGENERATE_TRIANGLES;
      collider=world.createCollider(R.ColliderDesc.trimesh(
        basin.attributes.position.array,Uint32Array.from(basin.index.array),flags
      ).setTranslation(...at.toArray()));
      fixtures.push({group,collider});
      const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#313243';ctx.fillRect(0,0,128,128);ctx.strokeStyle='#bd9769';ctx.lineWidth=8;ctx.strokeRect(4,4,120,120);
      ctx.fillStyle='#ffe4aa';ctx.font='bold 80px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,64,67);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      mesh(group,new T.PlaneGeometry(.14,.14),new T.MeshBasicMaterial({map}),at.clone().add(V(0,.10,.32)));
    }
    return {center:at,light,collider};
  }
  const hearth=bowl(heat,V(x-.63,benchTop,benchZ),0x9a7449);
  const cups=[
    bowl(transfer,V(x-.86,benchTop,benchZ-.16),0x4a7a96,'A'),
    bowl(transfer,V(x+.86,benchTop,benchZ-.16),0x9c693f,'B')
  ];
  const pillar=block(transfer,stone,V(x,benchTop+.34,benchZ-.17),[.34,.68,.40],true);
  function target(id,label,at,radius){
    const face=mesh(shoot,new T.CylinderGeometry(radius,radius,.13,48),wood,at);
    face.rotation.x=Math.PI/2;
    const rimAt=at.clone().add(V(0,0,.067));
    for(const [fraction,width] of [[1,.046],[.65,.014],[.34,.014]]){
      mesh(shoot,new T.RingGeometry(radius*fraction-width,radius*fraction,48),brass,rimAt);
    }
    block(shoot,wood,V(at.x,(at.y-radius)/2,at.z-.09),[.19,at.y-radius,.24],true);
    block(shoot,stone,V(at.x,.055,at.z),[radius*1.52,.11,.65],true);
    const collider=world.createCollider(R.ColliderDesc.cylinder(.065,radius).setTranslation(...at.toArray())
      .setRotation(new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2)));
    fixtures.push({group:shoot,collider});
    const item={id,label,center:at,collider};
    handles.set(collider.handle,item);
    return item;
  }
  const targets=[
    target('nearTarget','近靶',V(x-1.02,1.02,benchZ+.04),.56),
    target('farTarget','远靶',V(x+1.42,2.04,farZ-.17),.43)
  ];
  const near=sample(range,'near','近处冰样',x-.92,.068,benchZ+.29,.64,.63,.64);
  const farCenter=V(x,1.40,farZ),farSize=V(1.85,2.25,1.33);
  const half=farSize.clone().multiplyScalar(.5),bounds=new T.Box3(farCenter.clone().sub(half),farCenter.clone().add(half));
  const extract=prepareIce([],material,bounds.min.y,{
    bounds,thickness:.16,
    distance:(px,py,pz)=>rounded(px-x,py-farCenter.y,pz-farZ,half.x,half.y,half.z,.13)
  });
  const farMesh=new T.Mesh(new T.BufferGeometry(),material);farMesh.castShadow=true;range.add(farMesh);
  const far={id:'far',label:'远处冰靶',center:farCenter,size:farSize,group:range,mesh:farMesh,cuts:[],collider:null};
  function rebuildFar(){
    const {verts,indices}=extract(far.cuts),geometry=new T.BufferGeometry();
    const positions=new Float32Array(verts.length*3),wet=new Float32Array(verts.length);
    for(const [index,point] of verts.entries()){
      point.toArray(positions,index*3);
      for(const cut of far.cuts){
        const distance=(point.x-cut.x)**2+(point.y-cut.y)**2+(point.z-cut.z)**2;
        wet[index]=Math.max(wet[index],.68*Math.exp(-distance/cut.width**2));
      }
    }
    const triangles=Uint32Array.from(indices);
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setAttribute('wet',new T.BufferAttribute(wet,1));
    geometry.setIndex(new T.BufferAttribute(triangles,1));geometry.computeVertexNormals();geometry.computeBoundingSphere();
    farMesh.geometry.dispose();farMesh.geometry=geometry;
    farMesh.visible=triangles.length>0;
    if(!triangles.length){
      if(far.collider){
        handles.delete(far.collider.handle);world.removeCollider(far.collider,false);far.collider=null;
      }
      return;
    }
    const shape=new R.TriMesh(positions,triangles,R.TriMeshFlags.FIX_INTERNAL_EDGES);
    if(far.collider)far.collider.setShape(shape);
    else{
      far.collider=world.createCollider(new R.ColliderDesc(shape));
      handles.set(far.collider.handle,far);
    }
  }
  rebuildFar();
  function showLesson(stage){
    lab.visible=stage==='heat'||stage==='boundary'||stage==='tether';
    heat.visible=stage==='heat';leftIce.visible=stage==='boundary';
    rightIce.visible=stage==='heat'||stage==='boundary';
    transfer.visible=stage==='tether';shoot.visible=stage==='shoot';range.visible=!stage;
    for(const item of [...fixtures,...samples,near,far]){
      item.collider?.setEnabled(item.group.visible);
    }
  }
  function reset(){
    for(const item of [...samples,near])item.setLoss(0);
    if(far.cuts.length){far.cuts.length=0;rebuildFar();}
  }

  function releaseHeat(point,power,direction,trace,contact){
    const affected=[];
    for(const sample of [near,far]){
      const extent=sample.size.clone().multiplyScalar(.5);
      if(sample===near)extent.y-=near.loss/2;
      const closest=point.clone().clamp(sample.center.clone().sub(extent),sample.center.clone().add(extent));
      const distance=closest.distanceTo(point);
      if(distance>heatRadius)continue;
      const toSample=sample.center.clone().sub(point),len=toSample.length();
      const surface=contact?.target===sample?contact:trace(point,toSample.normalize(),len+.12);
      if(surface?.target!==sample)continue;
      const dose=power*(1-.38*distance/heatRadius);
      if(sample===near){
        const before=near.loss;near.setLoss(before+dose*.47);
        if(near.loss-before<.005)continue;
      }else{
        const inward=contact?.target===far?direction:toSample;
        const p=surface.point.clone().addScaledVector(inward,.13+dose*.18);
        far.cuts.push({x:p.x,y:p.y,z:p.z,nx:inward.x,ny:inward.y,nz:inward.z,width:.48+dose*.36,depth:.28+dose*.30});
        rebuildFar();
      }
      affected.push({sample,point:surface.point,normal:surface.normal});
    }
    return affected;
  }
  showLesson('heat');
  return {samples,hearth,cups,pillar,targets,near,far,handles,showLesson,reset,releaseHeat};
}
