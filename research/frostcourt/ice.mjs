import * as T from 'three';
import { edgeTable, triTable } from '../node_modules/three/examples/jsm/objects/MarchingCubes.js';
import { R } from '../lab.mjs';

// Samples are signed distances in metres. All chunks share this lattice, including seam normals.
const cell = 0.24, chunk = 12;
const dims = [120, 84, 108], origin = [-10, -1.2, -20];
const sx = dims[0] + 1, sy = dims[1] + 1, layer = sx * sy;
const blocks=dims.map(n=>n/chunk+1);
const blockKeys=Array.from({length:blocks[0]*blocks[1]*blocks[2]},(_,i)=>
  [i%blocks[0],Math.floor(i/blocks[0])%blocks[1],Math.floor(i/(blocks[0]*blocks[1]))].join(','));
const blockKey=(x,y,z)=>blockKeys[x+blocks[0]*(y+blocks[1]*z)];
const stride = [1, sx, layer];
const corners = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const offsets = corners.map(([x,y,z]) => x + y*sx + z*layer);
const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
const edgesAxis = [0,1,0,1,0,1,0,1,2,2,2,2];
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const peaks = [[2,-4,7.0,6.0,10.5],[6,-8,7.0,7.2,17.1],[-1,-9,5.7,5.4,10.8],[10,-6,4.9,4.8,9.5],[9,-13,5.4,4.2,12.4]];
const crystalGrain=(x,y,z)=>.19*Math.sin(5.3*x+2.2*y-2.9*z+.9*Math.sin(3.6*y))+
  .10*Math.sin(2.4*x-5.1*y+3.8*z);

function glacier(x,y,z) {
  let distance = 100;
  for (const [cx,cz,width,depth,h] of peaks) {
    const dx=(x-cx-y*.30)/width, dz=(z-cz+y*.15)/depth;
    const taper=1-Math.max(0,y/h)*.61;
    // An asymmetric crystal bounded by oblique faces. Adjacent peaks make a single massif.
    const side=Math.max(Math.abs(dx)*.94,Math.abs(dz)*.98,
      Math.abs(dx*.76+dz*.64),Math.abs(dx*.67-dz*.76)) - taper;
    const crest=y-h+(x-cx-h*.30)*.86+(z-cz+h*.15)*.49;
    distance=Math.min(distance,Math.max(side*Math.min(width,depth),crest,y-h-.36));
  }
  if (Math.abs(distance)<2.8) distance+=.15*Math.sin(2*x+.74*y+.33*z)+.12*Math.sin(.95*z-1.3*y)+.07*Math.sin(3*x-1.7*z);
  return Math.max(distance,-.65-y);
}

export class IceField {
  constructor(scene, world, material, edits=[], extension=null, {floor=-Infinity,deferred=false}={}) {
    this.scene=scene; this.world=world; this.material=material;
    this.extension=extension;
    this.base=new Float32Array(sx*sy*(dims[2]+1));
    this.grain=deferred?new Float32Array(this.base.length):null;
    this.initial=0;this.remaining=0;this.deferred=deferred;
    for(let z=0,i=0;z<=dims[2];z++) for(let y=0;y<=dims[1];y++) for(let x=0;x<=dims[0];x++,i++){
      const px=origin[0]+x*cell,py=origin[1]+y*cell,pz=origin[2]+z*cell;
      const base=glacier(px,py,pz);
      this.base[i]=Math.max(extension?Math.min(base,extension.distance(px,py,pz)):base,floor-py);
      if(this.base[i]<0)this.initial++;
      if(this.grain)this.grain[i]=crystalGrain(px,py,pz);
    }
    this.values=this.base.slice(); this.parts=new Map(); this.handles=new Set();
    this.pending=new Set();this.dirtyChunks=new Set();this.meshTime=0;this.rebuilds=0;
    for(const edit of edits) this.restore(edit);
    for(const value of this.values)if(value<0)this.remaining++;
    for(let z=0;z<dims[2]/chunk;z++) for(let y=0;y<dims[1]/chunk;y++) for(let x=0;x<dims[0]/chunk;x++) this.build(x,y,z);
  }
  restore({key,values,extension}) {
    const [bx,by,bz]=key.split(',').map(Number);
    if(!(values instanceof Float32Array) || values.length!==chunk**3 ||
       ![bx,by,bz].every((n,i)=>Number.isInteger(n)&&n>=0&&n<=Math.floor(dims[i]/chunk))) return;
    const oldShape=this.extension&&extension!==this.extension.id;
    for(let z=0,i=0;z<chunk;z++) for(let y=0;y<chunk;y++) for(let x=0;x<chunk;x++,i++) {
      const gx=bx*chunk+x,gy=by*chunk+y,gz=bz*chunk+z;
      if(gx>dims[0]||gy>dims[1]||gz>dims[2])continue;
      // A pre-arch block also contains unedited samples. Keep cuts and take the new
      // base shape for the samples that the player had not melted.
      if(oldShape&&values[i]<=Math.fround(glacier(origin[0]+gx*cell,origin[1]+gy*cell,origin[2]+gz*cell)))continue;
      const index=gx+gy*sx+gz*layer;
      this.values[index]=Math.max(this.base[index],values[i]);
    }
  }
  get cleared() {return this.remaining===0&&this.parts.size===0&&this.handles.size===0&&this.dirtyChunks.size===0;}
  connectedIce() {
    if(this.connections?.remaining===this.remaining)return this.connections;
    const labels=new Uint32Array(this.values.length),pieces=[];
    for(let seed=0;seed<this.values.length;seed++){
      if(labels[seed]||this.values[seed]>=0)continue;
      const id=pieces.length+1,samples=[seed];labels[seed]=id;
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<samples.length;i++){
        const index=samples[i],x=index%sx,y=Math.floor(index/sx)%sy,z=Math.floor(index/layer);
        for(const [axis,at] of [x,y,z].entries()){
          lo[axis]=Math.min(lo[axis],at);hi[axis]=Math.max(hi[axis],at);
        }
        // Samples touching within a marching-cubes cell share one label, even across chunks.
        for(let nz=Math.max(0,z-1);nz<=Math.min(dims[2],z+1);nz++)
          for(let ny=Math.max(0,y-1);ny<=Math.min(dims[1],y+1);ny++)
            for(let nx=Math.max(0,x-1);nx<=Math.min(dims[0],x+1);nx++){
              const neighbor=nx+ny*sx+nz*layer;
              if(!labels[neighbor]&&this.values[neighbor]<0){labels[neighbor]=id;samples.push(neighbor);}
            }
      }
      pieces.push({id,samples,span:cell*Math.max(...hi.map((max,axis)=>max-lo[axis]+1))});
    }
    // Melting only removes negative samples. An unchanged count means the same connections.
    return this.connections={remaining:this.remaining,labels,pieces};
  }
  erodeSamples(samples,distance) {
    for(const index of samples){
      const before=this.values[index];if(before>=0)continue;
      const after=Math.fround(before+distance);
      this.values[index]=after>=0?Math.max(.01,after):after;
      if(after>=0)this.remaining--;
      const x=index%sx,y=Math.floor(index/sx)%sy,z=Math.floor(index/layer);
      this.pending.add(blockKey(Math.floor(x/chunk),Math.floor(y/chunk),Math.floor(z/chunk)));
      const at=[x,y,z];this.queueRebuild(at,at);
    }
    if(!this.deferred)this.flush();
  }
  queueRebuild(lo,hi) {
    const c0=lo.map(v=>Math.max(0,Math.floor((v-2)/chunk)));
    const c1=hi.map((v,j)=>Math.min(dims[j]/chunk-1,Math.floor((v+1)/chunk)));
    for(let z=c0[2];z<=c1[2];z++) for(let y=c0[1];y<=c1[1];y++) for(let x=c0[0];x<=c1[0];x++)this.dirtyChunks.add(blockKey(x,y,z));
  }
  flush(budget=Infinity) {
    if(!this.dirtyChunks.size)return false;
    const start=performance.now();
    for(const key of this.dirtyChunks){
      this.build(...key.split(',').map(Number));this.dirtyChunks.delete(key);
      if(performance.now()-start>=budget)break;
    }
    this.meshTime=performance.now()-start;this.rebuilds++;return true;
  }
  snapshot(key) {
    const [bx,by,bz]=key.split(',').map(Number), values=new Float32Array(chunk**3);
    for(let z=0,i=0;z<chunk;z++) for(let y=0;y<chunk;y++) for(let x=0;x<chunk;x++,i++) {
      const gx=bx*chunk+x,gy=by*chunk+y,gz=bz*chunk+z;
      if(gx<=dims[0]&&gy<=dims[1]&&gz<=dims[2]) values[i]=this.values[gx+gy*sx+gz*layer];
    }
    return this.extension?{key,values,extension:this.extension.id}:{key,values};
  }
  densityAt(point,f=this.values) {
    const q=[point.x,point.y,point.z].map((v,k)=>(v-origin[k])/cell);
    if(q.some((v,k)=>v<0||v>=dims[k]))return 10;
    const [x,y,z]=q.map(Math.floor),i=x+y*sx+z*layer;
    const blend=(a,b,t)=>a+(b-a)*t;
    const plane=j=>blend(blend(f[j],f[j+1],q[0]-x),blend(f[j+sx],f[j+sx+1],q[0]-x),q[1]-y);
    return blend(plane(i),plane(i+layer),q[2]-z);
  }
  build(bx,by,bz) {
    const key=[bx,by,bz].join(','), start=[bx*chunk,by*chunk,bz*chunk];
    const f=this.values, p=[],n=[],wet=[],indices=[],samples=[], cache=new Map(), vertices=new Int32Array(12);
    const gradient=(i,s)=>f[i+s]-f[i-s];
    for(let z=start[2];z<start[2]+chunk;z++) for(let y=start[1];y<start[1]+chunk;y++) for(let x=start[0];x<start[0]+chunk;x++) {
      const i=x+y*sx+z*layer; let mask=0;
      for(let c=0;c<8;c++) if(f[i+offsets[c]]<0) mask |= 1<<c;
      const used=edgeTable[mask]; if(!used) continue;
      for(let e=0;e<12;e++) if(used&(1<<e)){
        const [a,b]=edges[e], ia=i+offsets[a],ib=i+offsets[b], id=Math.min(ia,ib)*3+edgesAxis[e];
        let v=cache.get(id);
        if(v===undefined){
          v=p.length/3; cache.set(id,v); const t=f[ia]/(f[ia]-f[ib]);
          for(let j=0;j<3;j++){
            const grid=[x,y,z][j]+corners[a][j]+t*(corners[b][j]-corners[a][j]);
            p.push(origin[j]+grid*cell);
            n.push(T.MathUtils.lerp(gradient(ia,stride[j]),gradient(ib,stride[j]),t));
          }
          wet.push(Math.max(0,-T.MathUtils.lerp(this.base[ia],this.base[ib],t)));
          samples.push(f[ia]<0?ia:ib);
        }
        vertices[e]=v;
      }
      for(let j=mask*16;triTable[j]!==-1;j+=3) indices.push(vertices[triTable[j]],vertices[triTable[j+2]],vertices[triTable[j+1]]);
    }
    const old=this.parts.get(key);
    if(old){ this.scene.remove(old.mesh); old.mesh.geometry.dispose(); this.handles.delete(old.collider.handle);
      this.world.removeCollider(old.collider,false); this.parts.delete(key); }
    if(!indices.length) return;
    const g=new T.BufferGeometry(), pos=new Float32Array(p), ix=new Uint32Array(indices);
    g.setAttribute('position',new T.BufferAttribute(pos,3)); g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    g.normalizeNormals(); g.setAttribute('wet',new T.Float32BufferAttribute(wet,1)); g.setIndex(new T.BufferAttribute(ix,1));
    g.computeBoundingSphere(); const mesh=new T.Mesh(g,this.material);mesh.castShadow=true;this.scene.add(mesh);
    const collider=this.world.createCollider(R.ColliderDesc.trimesh(pos,ix,R.TriMeshFlags.FIX_INTERNAL_EDGES));
    this.handles.add(collider.handle); this.parts.set(key,{mesh,collider,samples:Uint32Array.from(samples)});
  }
  impact(point,direction,power,share=1,boost=1,wide=false) {
    // Walk back to the original mouth, widening it while advancing the current floor.
    const mouth=point.clone();let priorDepth=0;
    while(priorDepth<3&&this.densityAt(mouth,this.base)<-.04){
      mouth.addScaledVector(direction,-cell*.5);priorDepth+=cell*.5;
    }
    const width=Math.sqrt(share);
    const bite=wide?(2.1+3.0*power)*width:(.53+.30*power)*share*boost;
    const depth=priorDepth+bite+(wide?.80:.20);
    const radius=wide?(2.65+1.65*power)*width+priorDepth*.31:(.85+.30*power)*width*(1+.46*(boost-1))+priorDepth*.44;
    return this.melt(mouth,direction,0,{radius,depth,advance:priorDepth+bite});
  }
  melt(point,direction,seconds,brush) {
    // Erode only near the current exposed hit. The smooth brush has finite depth per second.
    const {radius,depth,advance}=brush??{radius:.84,depth:.54,advance:1.45*seconds};
    const support=Math.max(radius*1.3,depth)+.33;
    const center=point.clone().addScaledVector(direction,advance-depth).toArray(),d=direction.toArray();
    const lo=center.map((v,j)=>clamp(Math.floor((v-support-origin[j])/cell),1,dims[j]-1));
    const hi=center.map((v,j)=>clamp(Math.ceil((v+support-origin[j])/cell),1,dims[j]-1));
    let changed=false;
    const changedLo=[Infinity,Infinity,Infinity],changedHi=[-Infinity,-Infinity,-Infinity];
    const outer=(1+.24/depth)**2,maxWidth=(radius*1.29)**2;
    for(let z=lo[2];z<=hi[2];z++) for(let y=lo[1];y<=hi[1];y++) for(let x=lo[0];x<=hi[0];x++){
      const i=x+y*sx+z*layer,old=this.values[i];if(old>=depth)continue;
      const dx=origin[0]+x*cell-center[0],dy=origin[1]+y*cell-center[1],dz=origin[2]+z*cell-center[2];
      const along=dx*d[0]+dy*d[1]+dz*d[2];
      const across=Math.max(0,dx*dx+dy*dy+dz*dz-along*along);
      const axial=(along/depth)**2;
      if(axial+across/maxWidth>outer)continue;
      // Crystal bands are fixed in the world: neighbouring samples recede at slightly
      // different rates, so a glancing stroke leaves scallops that survive saving.
      const grain=this.grain?this.grain[i]:crystalGrain(center[0]+dx,center[1]+dy,center[2]+dz);
      const width=radius*(1+grain);
      const cut=depth*(1-Math.sqrt(across/(width*width)+axial));
      if(cut<-.24||cut<=old+.0001)continue;
      this.values[i]=cut;
      if(old<0&&cut>=0)this.remaining--;
      this.pending.add(blockKey(Math.floor(x/chunk),Math.floor(y/chunk),Math.floor(z/chunk)));changed=true;
      changedLo[0]=Math.min(changedLo[0],x);changedLo[1]=Math.min(changedLo[1],y);changedLo[2]=Math.min(changedLo[2],z);
      changedHi[0]=Math.max(changedHi[0],x);changedHi[1]=Math.max(changedHi[1],y);changedHi[2]=Math.max(changedHi[2],z);
    }
    if(!changed) return false;
    this.queueRebuild(changedLo,changedHi);
    if(!this.deferred)this.flush();
    return true;
  }
}
