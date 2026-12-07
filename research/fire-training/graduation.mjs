import {T,V} from '../lab.mjs';
import {archSite} from './ice-arch.mjs';

export function rehearseArchPassage(ice){
  for(const y of [.50,1.50])ice.melt(V(archSite.x+.54,y,archSite.z+1.06),V(0,0,-1),0,{radius:1.29,depth:2.18,advance:3.20});
  ice.flush();
}

export function glacierBrush(spell,boost,seconds,spread=1){
  if(boost>1&&spell!=='wall'){
    if(spell==='focus')return {radius:2.10,depth:3.80,advance:10.2*seconds};
    if(spell==='fan')return {radius:2.60,depth:2.65,advance:6.0*seconds};
    return {radius:3.36,depth:3.05,advance:6.6*seconds};
  }
  const focus=spell==='focus';
  if(!focus&&boost===1&&spread===1)return undefined;
  return {radius:(focus?.54:.84)*spread*(1+.51*(boost-1)),depth:(focus?.61:.54)*(1+.34*(boost-1)),
    advance:(focus?3.55:1.45)*seconds};
}

export function nearIce(ice,point,padding=.75){
  for(const {mesh} of ice.parts.values())if(mesh.geometry.boundingSphere.distanceToPoint(point)<padding)return true;
  return false;
}

const residualFraction=.02;
const fineFragment=piece=>piece.samples.length<=64&&piece.span<=1.68;

export function beginResidualMelt(ice){
  if(!ice.remaining||ice.remaining>ice.initial*residualFraction)return null;
  const samples=[];
  let deepest=0;
  for(let index=0;index<ice.values.length;index++){
    const density=ice.values[index];
    if(density>=0)continue;
    samples.push(index);deepest=Math.max(deepest,-density);
  }
  return {samples,rate:Math.max(.20,deepest/2.4),elapsed:0};
}

function faceCenter(geometry,offset,point,vertex){
  const {index,attributes}=geometry;
  point.set(0,0,0);
  for(let j=0;j<3;j++)point.add(vertex.fromBufferAttribute(attributes.position,index.getX(offset+j)));
  return point.multiplyScalar(1/3);
}

export function locateIce(ice,origin,trace){
  const parts=[...ice.parts.values()].map(({mesh})=>mesh.geometry);
  parts.sort((a,b)=>a.boundingSphere.distanceToPoint(origin)-b.boundingSphere.distanceToPoint(origin));
  const point=V(),vertex=V(),direction=V();let fallback=null;
  for(const g of parts){
    const {index}=g;
    for(const fraction of [-1,.14,.37,.61,.84]){
      if(fraction<0)point.copy(g.boundingSphere.center);
      else{
        faceCenter(g,Math.floor(index.count/3*fraction)*3,point,vertex);
        fallback??=point.clone();
      }
      direction.copy(point).sub(origin);const distance=direction.length();
      if(distance<.001)continue;
      const hit=trace(origin,direction.multiplyScalar(1/distance),distance+.10);
      if(hit?.ice)return hit.point;
    }
  }
  return fallback;
}

export function findIceGuide(ice,camera,trace,reach){
  const origin=camera.position;
  const visibleHit=point=>{
    const direction=point.clone().sub(origin),distance=direction.length();
    if(distance<.001)return null;
    const hit=trace(origin,direction.multiplyScalar(1/distance),distance+.08);
    return hit?.ice&&hit.point.distanceToSquared(point)<.05**2?hit.point:null;
  };
  if(ice.remaining>ice.initial*.08){
    const point=locateIce(ice,origin,trace);
    if(!point)return null;
    return {point,visible:!!visibleHit(point),piece:null};
  }

  const {labels,pieces}=ice.connectedIce(),required=pieces.filter(piece=>!fineFragment(piece));
  const targets=required.length?required:pieces,allowed=new Set(targets.map(piece=>piece.id));
  const candidates=[],vertex=V(),screen=V();
  for(const {mesh,samples} of ice.parts.values()){
    const geometry=mesh.geometry,faces=new Map();
    for(let offset=0;offset<geometry.index.count;offset+=3){
      const piece=labels[samples[geometry.index.getX(offset)]];
      if(!allowed.has(piece))continue;
      if(!faces.has(piece))faces.set(piece,[]);
      faces.get(piece).push(offset);
    }
    for(const [piece,offsets] of faces){
      const count=Math.min(8,offsets.length);
      for(let i=0;i<count;i++){
        const point=faceCenter(geometry,offsets[Math.floor((i+.5)*offsets.length/count)],V(),vertex);
        const distance=point.distanceTo(origin);
        screen.copy(point).project(camera);
        const inView=Math.abs(screen.x)<.88&&Math.abs(screen.y)<.82&&Math.abs(screen.z)<1;
        const priority=distance+(inView?0:40)+(distance<=reach?0:26);
        candidates.push({piece,point,priority});
      }
    }
  }
  candidates.sort((a,b)=>a.priority-b.priority);
  for(const candidate of candidates){
    const point=visibleHit(candidate.point);
    if(point)return {point,piece:candidate.piece,labels,visible:true};
  }
  return candidates.length?{point:candidates[0].point,piece:candidates[0].piece,visible:false}:null;
}

export function makeIceGuide(ice){
  let piece,labels,rebuilds;
  return (guide,clock)=>{
    const uniforms=ice.material.uniforms;
    uniforms.guidePulse.value=guide?.visible ? .78+.22*Math.sin(clock*6) : 0;
    uniforms.guideWhole.value=guide?.visible&&guide.piece===null?1:0;
    if(!guide?.labels||!guide.visible)return;
    if(piece===guide.piece&&labels===guide.labels&&rebuilds===ice.rebuilds)return;
    piece=guide.piece;labels=guide.labels;rebuilds=ice.rebuilds;
    for(const {mesh,samples} of ice.parts.values()){
      const geometry=mesh.geometry;
      let guided=geometry.getAttribute('guided');
      if(!guided){guided=new T.BufferAttribute(new Float32Array(samples.length),1);geometry.setAttribute('guided',guided);}
      for(let i=0;i<samples.length;i++)guided.array[i]=Number(labels[samples[i]]===piece);
      guided.needsUpdate=true;
    }
  };
}

// The bronze floor inlay emerges under the glacier and keeps its light after graduation.
export function graduationInlay(scene){
  const metal=new T.MeshStandardMaterial({color:0x957058,roughness:.48,metalness:.56,emissive:0xfaab66,emissiveIntensity:.02});
  const group=new T.Group();group.position.set(5.1,.014,-7.75);scene.add(group);
  for(const [inner,outer] of [[1.12,1.16],[1.65,1.70],[.27,.31]]){
    const ring=new T.Mesh(new T.RingGeometry(inner,outer,64),metal);ring.rotation.x=-Math.PI/2;group.add(ring);
  }
  const ray=new T.PlaneGeometry(.043,1.76);ray.rotateX(-Math.PI/2);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,bar=new T.Mesh(ray,metal);bar.position.set(Math.sin(a)*.71,0,Math.cos(a)*.71);
    bar.rotation.y=a;bar.scale.setScalar(i%2?.64:1);group.add(bar);
  }
  return passed=>{metal.emissiveIntensity=passed?.82:.02;};
}
