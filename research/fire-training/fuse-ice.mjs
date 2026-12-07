import {MarchingCubes} from '../node_modules/three/examples/jsm/objects/MarchingCubes.js';
import {T,V} from '../lab.mjs';

// Fuse the overlapping lobes before rendering. A branch has no end cap inside its neighbour.
let extractor;
export function prepareIce(lobes,material,floor,coat){
  const resolution=48,box=new T.Box3();
  for(const l of lobes){
    const d=Math.max(l.width,l.thickness,l.length)*1.25;
    box.expandByPoint(l.root.clone().addScalar(d));box.expandByPoint(l.root.clone().addScalar(-d));
  }
  if(coat)box.union(coat.bounds);
  const center=box.getCenter(V()),size=box.getSize(V()),span=Math.max(size.x,size.y,size.z)*1.12;
  const cell=span/resolution,origin=center.clone().addScalar(-span/2);
  const field=new Float32Array(resolution**3).fill(-1), nearest=new Uint16Array(field.length);
  function distance(l,x,y,z){
    const dx=x-l.root.x,dy=y-l.root.y,dz=z-l.root.z;
    const proj=v=>dx*v.x+dy*v.y+dz*v.z;
    const a=proj(l.horizontal)/l.width,b=proj(l.normal)/l.thickness,c=proj(l.axis)/l.length;
    return (1-Math.sqrt(a*a+b*b+c*c))*Math.min(l.width,l.thickness,l.length);
  }
  for(const [index,l] of lobes.entries()){
    const r=Math.max(l.width,l.thickness,l.length)*1.35+.03;
    const lo=l.root.clone().subScalar(r).sub(origin).divideScalar(cell).floor().max(V(1,1,1));
    const hi=l.root.clone().addScalar(r).sub(origin).divideScalar(cell).ceil().min(V(resolution-2,resolution-2,resolution-2));
    for(let z=lo.z;z<=hi.z;z++)for(let y=lo.y;y<=hi.y;y++)for(let x=lo.x;x<=hi.x;x++){
      const i=x+resolution*(y+resolution*z),wx=origin.x+x*cell,wy=origin.y+y*cell,wz=origin.z+z*cell;
      const d=distance(l,wx,wy,wz),old=field[i];
      const h=Math.max(0,1-Math.abs(old-d)/.022);
      if(d>=old-.0001)nearest[i]=index;
      field[i]=Math.max(old,d)+h*h*.0055;
    }
  }
  for(let z=1;z<resolution-1;z++)for(let y=1;y<resolution-1;y++)for(let x=1;x<resolution-1;x++){
    const i=x+resolution*(y+resolution*z);
    if(!coat&&field[i]<-.07)continue;
    const wx=origin.x+x*cell,wy=origin.y+y*cell,wz=origin.z+z*cell;
    const grain=.005*Math.sin(wx*30+wz*18+wy*14)+.0035*Math.cos(wx*58-wy*33);
    const shell=coat?coat.distance(wx,wy,wz)+.015*Math.sin(wx*13-wy*10+wz*6):-1;
    const limit=coat?.limit?.(wx,wy,wz)??Infinity;
    field[i]=Math.min(Math.max(field[i],shell)+grain,wy-floor,limit);
  }
  return function extract(cuts){
    // Reuse the polygonizer's scratch buffers across props.
    const mc=extractor??=new MarchingCubes(resolution,material,false,false,28000);
    mc.isolation=0;mc.field.set(field);mc.normal_cache.fill(0);
    const verts=[],axes=[],indices=[];
    for(const cut of cuts){
      const extent=Math.max(cut.width,cut.depth)+2*cell;
      const lo=V(cut.x,cut.y,cut.z).subScalar(extent).sub(origin).divideScalar(cell).floor().max(V(1,1,1));
      const hi=V(cut.x,cut.y,cut.z).addScalar(extent).sub(origin).divideScalar(cell).ceil().min(V(resolution-2,resolution-2,resolution-2));
      for(let z=lo.z;z<=hi.z;z++)for(let y=lo.y;y<=hi.y;y++)for(let x=lo.x;x<=hi.x;x++){
        const i=x+resolution*(y+resolution*z);if(field[i]<-.07)continue;
        const dx=origin.x+x*cell-cut.x,dy=origin.y+y*cell-cut.y,dz=origin.z+z*cell-cut.z;
        const along=dx*cut.nx+dy*cut.ny+dz*cut.nz,radial=Math.max(0,dx*dx+dy*dy+dz*dz-along*along);
        const d=Math.sqrt(radial/cut.width**2+along**2/cut.depth**2)-1;
        mc.field[i]=Math.min(mc.field[i],d*Math.min(cut.width,cut.depth));
      }
    }
    mc.update();
    const cache=new Map();
    for(let i=0;i<mc.count;i++){
      const p=V().fromArray(mc.positionArray,i*3).multiplyScalar(span*.5).add(center);
      const key=[p.x,p.y,p.z].map(v=>Math.round(v*1e5)).join(',');
      let index=cache.get(key);
      if(index===undefined){
        index=verts.length;verts.push(p);cache.set(key,index);
        const grid=p.clone().sub(origin).divideScalar(cell).round();
        const gridIndex=grid.x+resolution*(grid.y+resolution*grid.z);
        let best=-Infinity,spine=p;
        for(const offset of [0,1,-1,resolution,-resolution,resolution*resolution,-resolution*resolution]){
          const l=lobes[nearest[gridIndex+offset]];
          if(!l)continue;
          const d=distance(l,p.x,p.y,p.z);
          if(d>best){best=d;spine=l.root;}
        }
        if(coat&&coat.distance(p.x,p.y,p.z)>=best-.018){
          const {x,y,z}=p,e=.013,d=coat.distance;
          const inward=V(d(x+e,y,z)-d(x-e,y,z),d(x,y+e,z)-d(x,y-e,z),d(x,y,z+e)-d(x,y,z-e)).normalize();
          spine=p.clone().addScaledVector(inward,coat.thickness);
        }
        axes.push(spine);
      }
      indices.push(index);
    }
    return {verts,axes,indices};
  };
}
