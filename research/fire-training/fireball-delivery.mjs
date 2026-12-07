import {T,V} from '../lab.mjs';
import {executePhase} from './fireball-rules.mjs';

export const areaRadius=.52;

export function advanceToArea(position,center,distance,trace,radius=areaRadius){
  const direction=center.clone().sub(position),length=direction.length();
  if(length<=radius+.001)return 'arrived';
  const step=Math.min(length-radius,distance);
  if(step<=0)return 'travelling';
  direction.multiplyScalar(1/length);
  const hit=trace(position,direction,step);
  if(hit)position.copy(hit.point);
  else position.addScaledVector(direction,step);
  if(position.distanceTo(center)<=radius+.001)return 'arrived';
  return hit?'blocked':'travelling';
}

export function createFireballDelivery(scene,trace){
  const guides=new Set();
  const outline=new T.RingGeometry(areaRadius-.026,areaRadius,64);
  const ringMaterial=new T.MeshBasicMaterial({color:0xb8fff2,side:T.DoubleSide,depthWrite:false});
  const tetherMaterial=new T.LineBasicMaterial({color:0xffd68f,transparent:true,opacity:.8,depthWrite:false});

  function remove(guide){
    scene.remove(guide.ring,guide.line);guide.line.geometry.dispose();guides.delete(guide);
  }
  function launch(recipe,power,origin,direction,aimPoint,normal,{emit,blocked}){
    let stored=power,center,guide;
    const report={center:aimPoint.toArray(),radius:areaRadius,state:'travelling',point:origin.toArray()};
    function spend(phase,point,contact){
      const heat=stored;stored=0;
      if(heat>0)emit(heat,phase,point,direction,contact);
    }
    executePhase(recipe,'release',{
      area:()=>{center=aimPoint.clone();},
      tether:()=>{
        const ring=new T.Mesh(outline,ringMaterial);
        ring.position.copy(center).addScaledVector(normal,.024);
        ring.quaternion.setFromUnitVectors(V(0,0,1),normal);
        const line=new T.Line(new T.BufferGeometry().setFromPoints([origin,center]),tetherMaterial);
        line.frustumCulled=false;scene.add(ring,line);
        guide={ring,line};guides.add(guide);
      },
      heat:()=>spend('release',origin,null)
    });
    return {report,spent:stored<=0,advance(point,distance){
      report.state=advanceToArea(point,center,distance,trace);
      report.point=point.toArray();
      if(report.state==='travelling'){
        const vertices=guide.line.geometry.attributes.position;
        vertices.setXYZ(0,point.x,point.y,point.z);vertices.needsUpdate=true;
        return true;
      }
      remove(guide);
      if(report.state==='blocked')blocked();
      else executePhase(recipe,'arrival',{heat:()=>{
        // The receiving surface may have changed since the area was selected.
        const contact=trace(point,direction,point.distanceTo(center)+areaRadius);
        const inArea=contact&&contact.point.distanceToSquared(center)<=areaRadius**2;
        spend('arrival',point,inArea?contact:null);
      }});
      return false;
    }};
  }
  return {launch,clear(){for(const guide of guides)remove(guide);}};
}
