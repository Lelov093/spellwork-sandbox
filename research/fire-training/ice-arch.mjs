import {T,R,V} from '../lab.mjs';
import {RoundedBoxGeometry} from '../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {batch} from './props.mjs';

const x=16.32,z=-3.58,entry=1.13,exit=-1.37,radius=1.55,spring=1.58;
const castingDeck={offset:1.16,width:2.36,foot:-4.42,crest:-10.42,depth:2.8,height:2.45};
export const archSite={x,z,entry,exit,approach:[x+.12,.90,2.45],terrace:[x+1.05,1.02,z-3.12],
  casting:[x+castingDeck.offset,castingDeck.height,z+castingDeck.crest-castingDeck.depth/2]};
const smooth=T.MathUtils.smoothstep;

// A shallow shoulder joins the glacier on its east side. All of it is sampled by IceField.
export const archIce={id:'east-arch-v1',distance(px,y,pz){
  const u=px-x,s=pz-z;
  if(u<-3.6||u>2.6||s<-2.6||s>2.0||y>4.9||y<-.7)return Infinity;
  const shoulder=1-smooth(u,-2.8,-1.55);
  const grain=.083*Math.sin(u*4.2+y*2.3+s*2.0)+.052*Math.sin(u*7.1-y*3.7);
  const ridges=.16*Math.max(0,Math.cos(u*7.8-y*1.7))**3*smooth(u,-1.21,-.64)*(1-smooth(u,.38,.94));
  const halfDepth=.31+.21*smooth(u,-1.2,.4)+.31*smooth(u,.39,1.38)+.16*smooth(y,.26,1.4)+.56*shoulder+ridges;
  const middle=.02-.12*y+.11*Math.sin(u*1.8)-.36*shoulder;
  const ceiling=2.38+.32*Math.sin(u*1.55)+1.34*shoulder-.14*s;
  return Math.max(Math.abs(s-middle)-halfDepth,u-1.79,-3.33-u,y-ceiling,-.39-y)+grain;
}};

export function buildIceArch(scene,world){
  const gate=new T.Group();gate.position.set(x,0,z);scene.add(gate);
  const loader=new T.TextureLoader(),finishes=new Map(),boxes=new Map();
  function masonry(name,color){
    if(!finishes.has(name)){
      const map=loader.load(new URL(`./${name}.png`,import.meta.url).href);
      map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;finishes.set(name,map);
    }
    const map=finishes.get(name),material=new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:.016,roughness:.85});
    material.userData.masonry=true;return material;
  }
  const violet=masonry('quarried',0xf0d7cd),sand=masonry('quarried',0xf0daca),dark=masonry('quarried',0xb6abc2);
  const flagstone=masonry('bench-stone',0xd8cedd),trim=masonry('bench-stone',0xf5e2d1);
  const bronze=new T.MeshStandardMaterial({color:0xcb945c,metalness:.52,roughness:.44});
  const soot=new T.MeshStandardMaterial({color:0x4d4050,metalness:.24,roughness:.63});
  const glass=new T.MeshStandardMaterial({color:0xffd198,emissive:0xff8f39,emissiveIntensity:.61,roughness:.42});
  function mesh(geometry,material,u,y,s){
    const part=new T.Mesh(geometry,material);part.position.set(u,y,s);part.castShadow=part.receiveShadow=true;gate.add(part);return part;
  }
  function block(material,u,y,s,w,h,d,edge=.022){
    const key=[w,h,d,edge].join('/');
    if(!boxes.has(key))boxes.set(key,new RoundedBoxGeometry(w,h,d,2,Math.min(edge,w*.25,h*.25,d*.25)));
    return mesh(boxes.get(key),material,u,y,s);
  }
  function solid(u,y,s,w,h,d,angle=0){
    const collider=R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x+u,y,z+s).setFriction(.82);
    if(angle)collider.setRotation(new T.Quaternion().setFromAxisAngle(V(0,0,1),angle));
    world.createCollider(collider);
  }
  for(const side of [-1,1]){
    const u=side*(radius+.235);
    block(dark,u,.13,0,.70,.25,1.05,.038);block(trim,u,.30,0,.61,.10,.98);
    for(let row=0;row<4;row++){
      const y=.49+row*.29;
      block(row%2?sand:violet,u+(row%2-.5)*.016,y,0,.50,.275,.83,.037);
      block(trim,u+side*.13,y,.431,.17,.222,.053,.016);
    }
    block(trim,u,1.55,0,.63,.133,.95,.022);
    solid(u,.81,0,.52,1.62,.86);solid(u,.125,0,.68,.25,1.01);
    block(dark,u+side*.47,.33,-.30,.55,.65,1.11,.045);
    block(sand,u+side*.42,.76,-.34,.48,.22,.91,.046);
    solid(u+side*.47,.33,-.30,.55,.65,1.11);
    block(soot,u,1.16,.57,.127,.38,.19,.014);
    block(bronze,u,1.07,.72,.26,.043,.25,.013);block(bronze,u,1.46,.72,.26,.041,.25,.013);
    mesh(new T.OctahedronGeometry(.136),glass,u,1.265,.72).scale.y=1.34;
    mesh(new T.ConeGeometry(.18,.14,4),soot,u,1.551,.72).rotation.y=Math.PI/4;
  }
  const ringSteps=13;
  for(let i=0;i<ringSteps;i++){
    const mid=(i+.5)*Math.PI/ringSteps,half=Math.PI/(2*ringSteps)-.012,points=[];
    const outer=radius+(i===6?.62:.432);
    for(const a of [mid-half,mid,mid+half])points.push(new T.Vector2(outer*Math.cos(a),spring+outer*Math.sin(a)));
    for(const a of [mid+half,mid,mid-half])points.push(new T.Vector2(radius*Math.cos(a),spring+radius*Math.sin(a)));
    const shape=new T.Shape(points);shape.closePath();
    const stone=new T.ExtrudeGeometry(shape,{depth:.83,bevelEnabled:true,bevelSegments:2,bevelSize:.014,bevelThickness:.018});
    mesh(stone,i===6?trim:i%3?dark:sand,0,0,-.415);
    const r=(radius+outer)/2;
    solid(r*Math.cos(mid),spring+r*Math.sin(mid),0,.389,outer-radius,.85,mid-Math.PI/2);
  }
  for(const a of [-Math.PI/4,0,Math.PI/4,Math.PI/2]){
    block(bronze,0,3.44,.453,.039,a===0?.37:.228,.031,.007).rotation.z=a;
  }
  for(let row=0;row<9;row++)for(let col=0;col<4;col++){
    const u=(col-1.5)*.75+(row%2-.5)*.05,s=2.89-row*.59;
    block(row%3?flagstone:trim,u,.007,s,.724,.022,.568,.007);
  }
  // The exposed inlay on the low left side marks a flat surface for the wall spell.
  for(let i=0;i<5;i++)block(bronze,-1.30+i*.23,.021,.58,.15,.012,.028,.004);
  for(const s of [entry,exit])for(const side of [-1,1])block(bronze,side*.94,.021,s,.95,.016,.038,.005);
  block(dark,.59,.051,-3.03,3.33,.142,2.84,.044);solid(.59,.051,-3.03,3.33,.142,2.84);
  for(let row=0;row<5;row++)for(let col=0;col<4;col++)
    block(row%2?flagstone:sand,.59+(col-1.5)*.813,.122,-1.92-row*.545,.790,.032,.522,.014);
  block(trim,.59,.045,-1.50,3.22,.096,.31,.027);solid(.59,.045,-1.50,3.22,.096,.31);
  for(const s of [-2.04,-3.17,-4.28]){
    block(trim,2.18,.29,s,.25,.36,.26);block(soot,2.18,.65,s,.11,.67,.12);
    mesh(new T.OctahedronGeometry(.105),bronze,2.18,1.00,s);
  }
  block(bronze,2.18,.80,-3.16,.097,.094,2.45,.02);solid(2.18,.51,-3.16,.14,.97,2.44);
  for(const u of [-.64,1.77]){
    block(trim,u,.31,-4.24,.29,.34,.33);block(soot,u,1.31,-4.24,.115,1.90,.12);
    block(bronze,u,2.24,-4.24,.25,.052,.26);mesh(new T.OctahedronGeometry(.162),glass,u,2.42,-4.24).scale.y=1.26;
    mesh(new T.ConeGeometry(.187,.17,4),soot,u,2.655,-4.24).rotation.y=Math.PI/4;
  }
  const instrument=mesh(new T.TorusGeometry(.42,.018,6,35),bronze,.65,1.06,-4.01);instrument.rotation.set(.31,.63,-.27);
  mesh(new T.TorusGeometry(.39,.015,6,32),bronze,.65,1.06,-4.01).rotation.set(1.3,-.33,.61);
  mesh(new T.SphereGeometry(.096,12,8),glass,.65,1.06,-4.01);
  block(soot,.65,.54,-4.02,.11,.69,.11);block(trim,.65,.20,-4.02,.58,.13,.59,.05);
  solid(.65,.54,-4.02,.24,.84,.25);

  // A walkable stone ramp continues past the instrument to the open side of the ice.
  const {offset,width,foot,crest,depth,height}=castingDeck,deck=crest-depth/2;
  const section=[[foot,0],[foot,.12],[crest,height],[crest,0]];
  const ramp=new T.Shape(section.map(([s,y])=>new T.Vector2(-s,y)));ramp.closePath();
  mesh(new T.ExtrudeGeometry(ramp,{depth:width,bevelEnabled:false}),flagstone,offset-width/2,0,0).rotation.y=Math.PI/2;
  const hull=new Float32Array([-1,1].flatMap(side=>section.flatMap(([s,y])=>[x+offset+side*width/2,y,z+s])));
  world.createCollider(R.ColliderDesc.convexHull(hull).setFriction(.84));
  block(dark,offset,height/2,deck,width,height,depth,.038);solid(offset,height/2,deck,width,height,depth);
  for(let row=0;row<4;row++)for(let col=0;col<3;col++)
    block(row%2?flagstone:sand,offset+(col-1)*.776,height+.012,crest-(row+.5)*.70,.746,.04,.673,.012);
  for(const s of [deck-.91,deck,deck+.91]){
    block(trim,offset+width/2-.10,height+.16,s,.21,.30,.23);
    block(soot,offset+width/2-.10,height+.54,s,.086,.54,.092);
  }
  block(bronze,offset+width/2-.10,height+.80,deck,.086,.076,2.30);
  solid(offset+width/2-.10,height+.44,deck,.12,.88,2.32);
  const castingRing=mesh(new T.RingGeometry(.36,.396,40),bronze,offset,height+.035,deck);
  castingRing.rotation.x=-Math.PI/2;
  batch(gate);

  const lamp=new T.PointLight(0xffb06d,11,5.4,2);lamp.position.set(.68,1.55,-3.56);gate.add(lamp);
  let inside=false;
  function pass(from,to){
    const a=from.z-z,b=to.z-z;
    const betweenPiers=Math.abs(to.x-x)<radius-.06&&to.y>.55&&to.y<2;
    if(!betweenPiers||b>=entry){inside=false;return false;}
    if(a>=entry&&b<entry)inside=true;
    if(b>exit)return false;
    const crossed=inside&&a>exit;inside=false;return crossed;
  }
  function light(passed,time){
    lamp.intensity=(passed?23:11)*(.94+.06*Math.sin(time*3.1));
    glass.emissiveIntensity=passed?1.38:.76;
  }
  return {pass,light,mark:V(x,3.74,z+.62),crossing:V(x,1.4,z+exit),castingMark:V(...archSite.casting).add(V(0,.38,0))};
}
