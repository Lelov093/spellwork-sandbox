import {T,V} from '../lab.mjs';

export const wallCost=12;
const halfWidth=1.08,reach=4.5;

export function createFireWalls(scene,fireEffects,trace,warm){
  const walls=[];
  const geometry=new T.PlaneGeometry(halfWidth*2,.42);
  geometry.rotateX(-Math.PI/2);
  const material=new T.MeshBasicMaterial({color:0xffbd65,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide});
  const guide=new T.Mesh(geometry,material),line=new T.LineSegments(new T.EdgesGeometry(geometry),new T.LineBasicMaterial({color:0xffe0a0,depthWrite:false}));
  guide.add(line);guide.visible=false;scene.add(guide);
  const up=V(0,1,0);
  let placement=null;
  function preview(hit,right){
    guide.visible=false;placement=null;
    if(!hit||hit.target||hit.ice||hit.dist<1.12||hit.dist>reach||hit.normal.y<.88||Math.abs(hit.point.y)>.15)return;
    const axis=right.clone().setY(0).normalize(),rows=[];
    for(let i=0;i<7;i++){
      const point=hit.point.clone().addScaledVector(axis,halfWidth*(i/3-1));
      const ground=trace(point.clone().addScaledVector(up,.30),V(0,-1,0),.42);
      if(!ground||ground.target||ground.ice||ground.normal.y<.88||Math.abs(ground.point.y-hit.point.y)>.13)return;
      rows.push(ground.point);
    }
    guide.visible=true;guide.position.copy(hit.point).addScaledVector(up,.037);guide.rotation.y=Math.atan2(-axis.z,axis.x);
    placement={rows,across:V(-axis.z,0,axis.x)};
  }
  function cast(duration=4,boost=1){
    if(!placement)return false;
    const {rows,across}=placement;
    const sources=rows.map((base,i)=>fireEffects.source(base,(.74+(i%3)*.12)*Math.sqrt(boost),walls.length*1.23+i*.79));
    const glow=new T.PointLight(0xf99248,13,4.5,2);glow.position.copy(rows[3]).add(V(0,.66,0));scene.add(glow);
    walls.push({rows,directions:[up,across,across.clone().negate()],sources,glow,duration,boost,age:0,heatTime:0});
    return true;
  }
  function update(dt){
    for(let i=walls.length-1;i>=0;i--){
      const w=walls[i];w.age+=dt;
      if(w.age>=w.duration){
        for(const source of w.sources)source.remove();
        scene.remove(w.glow);w.glow.dispose();walls.splice(i,1);continue;
      }
      const fade=Math.min(1,(w.duration-w.age)*2.1,w.age*8);
      w.glow.intensity=9*fade*w.boost;for(const source of w.sources)source.set(fade);
      w.heatTime+=dt;
      if(w.heatTime<.10)continue;
      const touches=new Map(),iceHits=[];
      for(const base of w.rows){
        for(const d of w.directions){
          const upcast=d===up,contactRange=upcast?.88:.49;
          const iceRange=(upcast?1.06:1.32)*(1+.38*(w.boost-1));
          for(const height of upcast?[.07]:[.10,.32,.55]){
            const hit=trace(base.clone().addScaledVector(up,height),d,iceRange);
            if(hit?.target&&hit.dist<=contactRange)touches.set(hit.target,{hit,d});
            else if(hit?.ice&&iceHits.every(s=>s.hit.point.distanceToSquared(hit.point)>.56**2)){
              const transfer=.37+.63*(1-hit.dist/iceRange)**2;
              iceHits.push({hit,d,transfer});
            }
          }
        }
      }
      for(const {hit,d,transfer=1} of [...touches.values(),...iceHits])warm(hit,d,w.heatTime*22*transfer,{spell:'wall',boost:w.boost,spread:1.18});
      w.heatTime=0;
    }
  }
  return {preview,cast,update,get placeable(){return !!placement;},get active(){return walls.length;},
    get remaining(){const wall=walls.at(-1);return wall?wall.duration-wall.age:0;}
  };
}
