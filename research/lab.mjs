import * as T from 'three';
import R from '@dimforge/rapier3d-compat';

export {T, R};
export const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
export const dt = 1/60;
export const materials = {
  wood:{color:0xa77548,density:0.8,ignites:60,conduct:1,cohesion:2},
  stone:{color:0x8999a1,density:2.3,conduct:0.5,cohesion:3},
  metal:{color:0x658191,density:4,conduct:1.8,cohesion:4},
  crystal:{color:0x67bdb2,density:1.7,conduct:0.7,cohesion:1},
  water:{color:0x4786ac,density:1,conduct:1,freezes:0,cohesion:0},
  soil:{color:0x83976a,density:1.4,conduct:0.65,cohesion:1}
};
// Parameters are game units, shared between adapters.
export const spells = {
  Fire:{operator:'heat',power:105,input:'tap',delivery:'spot',targets:['material'],cost:1,duration:0,feedback:'temperature'},
  Frost:{operator:'heat',power:-145,input:'tap',delivery:'spot',targets:['material'],cost:1,duration:0,feedback:'state'},
  Wind:{operator:'force',power:2,input:'tap',delivery:'field',targets:['body','air','structure'],cost:1,duration:2,feedback:'motion'},
  Cleave:{operator:'cut',power:4,input:'aim',delivery:'plane',targets:['mesh','structure','terrain'],cost:1,duration:0,feedback:'section'},
  Impact:{operator:'impulse',power:2,input:'tap',delivery:'area',targets:['structure','terrain'],cost:1,duration:0,feedback:'displacement'}
};
export function deliver(name,target,handlers,params={}) {
  const spell=spells[name];
  if(!spell.targets.includes(target.type)) return false;
  return handlers[spell.operator]?.(target,spell,params) ?? false;
}
export function createWorld() {
  const world=new R.World({x:0,y:-9.81,z:0});
  world.timestep=dt;
  return world;
}
export function box(world,position,size,dynamic=false,density=1) {
  const desc=dynamic?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed();
  const body=world.createRigidBody(desc.setTranslation(...position));
  world.createCollider(R.ColliderDesc.cuboid(...size.map(v=>v/2)).setDensity(density).setFriction(0.8),body);
  return body;
}
export function solidBox(world,position,size,material,dynamic=false) {
  return {body:box(world,position,size,dynamic,materials[material].density),size,material};
}
export const percentile=(list,q)=>list.length?[...list].sort((a,b)=>a-b)[Math.ceil(q*list.length)-1]:null;
