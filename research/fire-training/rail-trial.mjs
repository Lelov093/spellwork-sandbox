import {T,R,V} from '../lab.mjs';
import {canalSite} from './canal-field.mjs';
import {railProps,railCarriage,pressurePlate} from './rail-props.mjs';

export const rail={x:17.12,near:8.16,far:4.22,y:.32};
export const objectNames={slider:'铜滑块',clasp:'门上冰扣',spare:'架上冰扣',orb:'术式光球'};

export function inArea(point,area){
  if(!point)return false;
  const dx=point.x-area.center.x,dz=point.z-area.center.z;
  const along=T.MathUtils.clamp(dx*area.axis.x+dz*area.axis.z,-area.halfLength,area.halfLength);
  return Math.hypot(dx-along*area.axis.x,dz-along*area.axis.z)<=area.radius;
}

export function buildRailTrial({scene,world,iceMaterial,saved={},changed,cue}){
  const {x,y,far}=rail;
  const group=new T.Group();scene.add(group);
  const props=railProps(group,world),{mesh,box,fixed,copper,trim,steel,wood}=props;
  const carriage=railCarriage(props,rail,saved);
  const plate=pressurePlate(props,{x,z:far,sensorAt:V(x,y,far-.22)});
  const {body,collider,pos}=carriage,handles=new Map([[collider.handle,'slider']]),parts=new Map();
  for(const [id,px,pz] of [['clasp',18.25,3.36],['spare',19.53,3.36]]){
    for(let i=-2;i<=2;i++)box(group,wood,px+i*.18,.46,pz,.166,.92,.13);
    for(const height of [.16,.79])box(group,wood,px,height,pz+.072,.95,.10,.06);
    fixed(px,.46,pz,.91,.92,.13);
    for(const side of [-1,1])box(group,steel,px+side*.38,.52,pz,.09,1.04,.17);
    for(const side of [-1,1])box(group,copper,px+side*.23,.66,pz+.126,.090,.18,.10);
    box(group,trim,px,.66,pz+.17,.69,.061,.08);
    const at=V(px,.67,pz+.23);
    const ice=new T.Group();ice.position.copy(at);group.add(ice);
    mesh(new T.IcosahedronGeometry(.85,0),iceMaterial,ice,0,0,0,1.15,.81,.86);
    for(const side of [-1,1]){
      const root=mesh(new T.IcosahedronGeometry(.56,0),iceMaterial,ice,side*.58,.06,-.13,.67,1.09,.9);
      root.rotation.z=side*.45;
      mesh(new T.ConeGeometry(.21,.78,5),iceMaterial,ice,side*.48,-.48,.12,1,1,1).rotation.z=Math.PI;
    }
    parts.set(id,{at,ice,collider:null,health:1});
  }
  function setIce(id,value){
    const part=parts.get(id);part.health=value;part.ice.visible=value>0;
    const s=.55+.45*value;
    part.ice.scale.set(.29*s,.20*s,.14*s);
    if(!value){
      if(part.collider){handles.delete(part.collider.handle);world.removeCollider(part.collider,true);part.collider=null;}
    }else{
      const shape=new R.Cuboid(.26*s,.17*s,.13*s);
      if(part.collider)part.collider.setShape(shape);
      else{
        part.collider=world.createCollider(new R.ColliderDesc(shape).setTranslation(...part.at.toArray()));
        handles.set(part.collider.handle,id);
      }
    }
  }
  for(const id of parts.keys())setIce(id,Number.isFinite(saved.ice?.[id])?T.MathUtils.clamp(saved.ice[id],0,1):1);
  const known=new Set((Array.isArray(saved.known)?saved.known:[]).filter(id=>id==='slider'||parts.has(id)));
  let goal=['open','done'].includes(saved.goal)?saved.goal:'idle',enteredWater=false;
  let lastZ=pos().z;
  function sync(position,grounded){
    carriage.sync();
    if(Math.abs(lastZ-pos().z)>.001){lastZ=pos().z;changed();}
    const contact=world.intersectionPair(plate.sensor,collider);
    if(plate.pressed!==contact){
      plate.setPressed(contact);changed();
      if(contact)cue('dock',pos());
    }
    if(goal==='open'){
      if(position.z>canalSite.south||position.y<.45)enteredWater=false;
      if(position.z>canalSite.north&&position.z<canalSite.south&&position.x>=canalSite.west&&position.x<=canalSite.east&&grounded)enteredWater=true;
      if(enteredWater&&plate.pressed&&grounded&&position.z<canalSite.north-.18){
        goal='done';changed();cue('charged',pos());
      }
    }
  }
  function aim(origin,forward,exclude){
    const hit=world.castRay(new R.Ray(origin,forward),13,true,R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,exclude);
    return hit&&handles.get(hit.collider.handle);
  }
  function reset(startGoal){
    carriage.reset();
    for(const id of parts.keys())setIce(id,1);
    enteredWater=false;goal=startGoal?'open':'idle';changed();
  }
  function snapshot(){return {z:body.translation().z,speed:body.linvel().z,ice:Object.fromEntries([...parts].map(([id,p])=>[id,p.health])),known:[...known],goal};}
  return {sync,aim,guide:carriage.guide,shove:carriage.shove,brake:carriage.brake,reset,pos,known,snapshot,
    get pressed(){return plate.pressed;},get goal(){return goal;},
    identify(id){if(!id)return;known.add(id);changed();},
    leaveGoal(){if(goal==='open'){goal='idle';enteredWater=false;changed();}},
    point:id=>parts.get(id)?.at??(id==='slider'?pos():null),
    heat(id,energy){
      const part=parts.get(id);
      if(!part?.health)return false;
      setIce(id,Math.max(0,part.health-energy));changed();return true;
    },
    status:()=>({...snapshot(),pressed:plate.pressed,colliders:[...parts].filter(([,p])=>p.collider).map(([id])=>id)})};
}
