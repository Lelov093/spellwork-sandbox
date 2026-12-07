import {T,R,V} from '../lab.mjs';
import {railProps} from './rail-props.mjs';

const x0=-19,z0=-16;
export const workshopPoint=(x,y,z)=>V(x0+x,y,z0+z);
const point=(...p)=>workshopPoint(...p).toArray();
export const timberGoal='登上高台取回样本，带回工坊入口。';
export const timberSite={
  origin:[x0,z0],
  start:{
    cut:[point(-2.14,.91,5.54),point(-3.55,.93,3.26)],
    links:[point(3.55,.91,6.55),point(4.03,.78,5.38)],
    goal:[point(0,.91,5.85),point(.15,1.56,-3.15)]
  },
  terrace:{x:x0,z:-20.46,w:7.26,d:3.26,y:1.90},
  sample:point(.04,2.76,-4.95),
  rampX:x0-2.40,
  deckX:x0+2.10,
  edgeZ:z0-2.83,
  seatTop:point(2.10,1.93,-2.75),
  padTop:.34,
  waitingZ:z0+2.87,
  gate:point(-2.40,.746,.37)
};

export const workshopTimber={
  lesson:{name:'试切木梁',position:point(-3.65,.89,3.25),size:[2.52,.24,.46]},
  iron:{name:'试验铁夹',position:point(-5.06,.88,3.95),size:[.36,.23,.50],kind:'metal',fixed:true},
  gate:{name:'库门挡梁',position:timberSite.gate,size:[2.13,1.42,.20],fixed:true,pin:[-1.00,.35,0]},
  stock:{name:'长木料',position:point(4.44,.34,1.68),size:[1.19,.19,5.28]},
  board:{name:'对照短板',position:point(3.27,.375,5.14),size:[1.58,.15,.54]}
};

export function buildTimberSite(group,world){
  const props=railProps(group,world),{wood,steel,trim,copper,box,mesh,texture}=props;
  const stone=new T.MeshStandardMaterial({map:texture('quarried'),color:0xb7a9b5,roughness:.9});
  const top=new T.MeshStandardMaterial({map:texture('quarried'),color:0xc2b8c5,roughness:.82});
  const braces=new Map(),surfaces=new Map();
  function draw(material,x,y,z,w,h,d){
    return box(group,material,...point(x,y,z),w,h,d);
  }
  function slab(material,x,y,z,w,h,d,surface,angle=0){
    const visual=draw(material,x,y,z,w,h,d);visual.rotation.x=angle;
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2)
      .setTranslation(...point(x,y,z)).setRotation(visual.quaternion).setFriction(.91));
    if(surface)surfaces.set(collider.handle,surface);
    return collider;
  }
  function anchor(id,name,material,x,y,z,w,h,d,eye,mount){
    const visual=draw(material,x,y,z,w,h,d);
    const at=workshopPoint(x,y,z),anchorPoint=workshopPoint(...eye);
    const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(...at.toArray()));
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setFriction(.91),body);
    const ring=mesh(new T.TorusGeometry(.076,.02,8,18),trim,group,...anchorPoint.toArray());
    if(id==='stand')ring.rotation.y=-Math.PI/2;
    braces.set(id,{id,name,kind:'stone',body,collider,visual,eye:anchorPoint,mount});
  }

  const t=timberSite.terrace;
  slab(stone,0,t.y/2,t.z-z0,t.w,t.y,t.d,'terrace');
  for(let row=0;row<4;row++)for(let col=0;col<8;col++){
    const tint=(row+col)%3===0?top:stone;
    draw(tint,(col-3.5)*.904,(row+.5)*.46,-2.817,.891,.45,.045);
  }
  for(const x of [-3.49,3.49])for(const z of [-6.02,-4.84,-3.65]){
    slab(wood,x,2.36,z,.14,.91,.16);
    draw(copper,x,2.81,z,.18,.07,.18);
  }
  for(const x of [-3.49,3.49])slab(wood,x,2.52,-4.83,.11,.115,2.52);
  slab(wood,0,2.52,-5.99,6.9,.115,.12);

  // The covered access has one true floor and one removable timber obstruction.
  const rampX=timberSite.rampX-x0;
  const r0=.33,r1=-2.94,rise=1.87,angle=Math.atan2(rise,r0-r1);
  slab(top,rampX,.968-.078,(r0+r1)/2,2.19,.18,Math.hypot(r0-r1,rise),'ramp',angle);
  for(const x of [rampX-1.22,rampX+1.22]){
    slab(stone,x,.91,-1.33,.24,1.82,3.18);
    slab(wood,x,1.67,.35,.23,3.34,.31);
    draw(steel,x,1.21,.35,.25,.10,.34);
    draw(wood,x,.79,-.24,.19,.19,1.23);
  }
  slab(wood,rampX,2.84,.35,2.67,.23,.37);
  draw(trim,rampX-1.01,1.07,.502,.13,.15,.065);

  const dockX=timberSite.deckX-x0;
  slab(top,dockX,.085,2.87,1.54,.17,.57);
  slab(stone,dockX,timberSite.padTop/2,1.75,1.56,timberSite.padTop,1.76);
  anchor('ledge','高台承托',steel,dockX,1.75,-2.73,1.42,.23,.21,[dockX,1.73,-2.606],'ledge');
  draw(trim,dockX-.53,1.85,-2.622,.16,.059,.023);
  draw(trim,dockX+.53,1.85,-2.622,.16,.059,.023);

  for(const x of [-4.50,-2.79])slab(wood,x,.38,3.25,.18,.76,.70);
  slab(wood,-3.65,.726,3.25,2.99,.087,.72);
  slab(stone,-5.06,.380,3.95,.46,.76,.53);
  draw(steel,-4.59,.677,3.614,.15,.10,.03);draw(steel,-2.71,.677,3.614,.15,.10,.03);
  for(const z of [-.12,3.12])slab(wood,4.44,.11,z,1.41,.22,.17);
  for(const x of [2.68,3.86])slab(wood,x,.14,5.14,.18,.285,.67);
  anchor('stand','木支架',wood,4.74,.66,5.14,.43,1.32,.72,[4.497,1.14,5.14],'stand');
  draw(wood,4.74,.18,5.14,.77,.16,.87);
  draw(steel,4.74,1.26,5.14,.455,.11,.744);

  for(const z of [-2.78,5.21]){
    slab(wood,5.7,1.44,z,.26,2.89,.28);
    draw(stone,5.7,.22,z,.53,.44,.54);
  }
  for(let y=.60;y<2.8;y+=.31)draw(wood,5.70,y,1.23,.12,.16,7.98);
  draw(wood,5.68,2.89,1.23,.35,.23,8.32);
  for(const z of [1.62,6.23]){
    slab(wood,-5.75,1.38,z,.24,2.76,.28);
    draw(stone,-5.75,.22,z,.49,.44,.54);
    draw(wood,-5.37,2.79,z,.98,.13,.31);
  }
  for(const [x,z] of [[-5.75,1.62],[5.68,5.21]]){
    draw(steel,x,2.39,z+.22,.075,.26,.08);
    const lantern=new T.MeshStandardMaterial({color:0xffca83,emissive:0xeaa450,emissiveIntensity:.7,roughness:.42});
    draw(lantern,x,2.12,z+.27,.17,.28,.16);
    draw(steel,x,1.955,z+.27,.218,.046,.20);
    draw(steel,x,2.285,z+.27,.218,.046,.20);
  }

  slab(top,.04,2.20,-4.95,.51,.60,.50);
  draw(stone,.04,1.958,-4.95,.64,.115,.61);
  draw(trim,.04,2.514,-4.95,.48,.06,.47);
  const sample=mesh(new T.OctahedronGeometry(.195),new T.MeshStandardMaterial({
    color:0xccabf9,emissive:0x9054db,emissiveIntensity:.46,roughness:.32
  }),group,...timberSite.sample,1,1.44,.92);
  sample.rotation.y=.42;
  return {props,sample,braces,surfaces};
}
