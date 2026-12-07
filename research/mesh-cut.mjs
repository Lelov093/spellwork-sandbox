import {T,V} from './lab.mjs';

const EPS=1e-7;
const key=p=>[p.x,p.y,p.z].map(n=>Math.round(n/EPS)).join(',');
const pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const tri=(p,cap=false)=>({p,cap});
const cross=(a,b,c)=>b.clone().sub(a).cross(c.clone().sub(a));

export function triangles(geometry) {
  const input=geometry.index?geometry.toNonIndexed():geometry;
  const pos=input.getAttribute('position'), out=[];
  for(let i=0;i<pos.count;i+=3) {
    const p=[0,1,2].map(k=>V().fromBufferAttribute(pos,i+k));
    if(cross(...p).lengthSq()>1e-18) out.push(tri(p));
  }
  if(input!==geometry) input.dispose();
  geometry.dispose();
  return out;
}
export function measure(faces) {
  let volume=0;
  const center=V();
  for(const {p:[a,b,c]} of faces) {
    const v=a.dot(b.clone().cross(c))/6;
    volume+=v;
    center.addScaledVector(a.clone().add(b).add(c),v/4);
  }
  return {volume,center:center.divideScalar(volume)};
}
function incidence(faces) {
  const edges=new Map();
  faces.forEach(({p},i)=>p.forEach((v,j)=>{
    const a=key(v), b=key(p[(j+1)%3]), edge=pair(a,b);
    if(!edges.has(edge)) edges.set(edge,[]);
    edges.get(edge).push({face:i,sign:a<b?1:-1});
  }));
  return edges;
}
export function closed(faces) {
  return [...incidence(faces).values()].every(e=>e.length===2&&e[0].sign!==e[1].sign);
}
function islands(faces) {
  const neighbors=faces.map(()=>[]);
  for(const entries of incidence(faces).values()) {
    if(entries.length!==2||entries[0].sign===entries[1].sign) throw Error('开边或截面绕序冲突');
    const [a,b]=entries.map(e=>e.face);
    neighbors[a].push(b);neighbors[b].push(a);
  }
  const seen=new Set(), parts=[];
  for(let i=0;i<faces.length;i++) {
    if(seen.has(i)) continue;
    const stack=[i], part=[];seen.add(i);
    while(stack.length) {
      const f=stack.pop();part.push(faces[f]);
      for(const j of neighbors[f]) if(!seen.has(j)){seen.add(j);stack.push(j)}
    }
    parts.push(part);
  }
  return parts;
}
function contours(segments) {
  const adjacency=new Map(), points=new Map();
  for(const [a,b] of segments) {
    const ka=key(a),kb=key(b);
    for(const [k,v,n] of [[ka,a,kb],[kb,b,ka]]) {
      points.set(k,v);
      if(!adjacency.has(k)) adjacency.set(k,[]);
      adjacency.get(k).push(n);
    }
  }
  const loops=[],seen=new Set();
  for(const start of adjacency.keys()) {
    if(seen.has(start)) continue;
    const loop=[];let prev=null,cur=start;
    do {
      const links=adjacency.get(cur);
      if(links?.length!==2||seen.has(cur)) throw Error('交线无法闭环');
      seen.add(cur);loop.push(points.get(cur));
      const next=links[0]===prev?links[1]:links[0];
      prev=cur;cur=next;
    }while(cur!==start);
    loops.push(loop);
  }
  return loops;
}
function contains(loop,p) {
  let inside=false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++) {
    const a=loop[i],b=loop[j];
    if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}
function caps(segments,normal) {
  const u=normal.clone().cross(Math.abs(normal.y)<.8?V(0,1,0):V(1,0,0)).normalize();
  const v=normal.clone().cross(u);
  const chains=new Map();
  const loops=contours(segments).map(samples=>{
    const indices=[];
    for(let i=0;i<samples.length;i++) {
      const a=samples[(i+samples.length-1)%samples.length],b=samples[i],c=samples[(i+1)%samples.length];
      const line=c.clone().sub(a);
      const distance=b.clone().sub(a).cross(line).length()/line.length();
      if(distance>EPS*.2) indices.push(i);
    }
    if(indices.length<3) throw Error('退化截面');
    indices.forEach((from,j)=>{
      const to=indices[(j+1)%indices.length],mid=[];
      for(let k=(from+1)%samples.length;k!==to;k=(k+1)%samples.length) mid.push(samples[k]);
      const a=key(samples[from]),b=key(samples[to]);
      chains.set(a+'>'+b,mid);chains.set(b+'>'+a,[...mid].reverse());
    });
    const points=indices.map(i=>samples[i]);
    return {points,xy:points.map(p=>new T.Vector2(p.dot(u),p.dot(v)))};
  });
  for(const l of loops) l.parents=loops.filter(other=>other!==l&&contains(other.xy,l.xy[0]));
  const result=[];
  for(const outer of loops.filter(l=>l.parents.length%2===0)) {
    const holes=loops.filter(l=>l.parents.length===outer.parents.length+1&&l.parents.includes(outer));
    const points=[outer,...holes].flatMap(l=>l.points);
    const indices=T.ShapeUtils.triangulateShape(outer.xy,holes.map(h=>h.xy));
    for(const ids of indices) {
      let corners=ids.map(i=>points[i]);
      if(cross(...corners).dot(normal)<0) corners.reverse();
      // Earcut may skip collinear boundary samples. Fan only those triangles
      // with a subdivided edge, so the cap and side share every segment.
      const border=[];
      for(let j=0;j<3;j++){
        const a=corners[j],b=corners[(j+1)%3];
        border.push(a,...(chains.get(key(a)+'>'+key(b))??[]));
      }
      if(border.length===3){result.push(corners);continue}
      const center=corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3);
      border.forEach((a,i)=>result.push([a,border[(i+1)%border.length],center]));
    }
  }
  return result;
}
// Plane in local coordinates: unit normal dot point = offset.
export function split(faces,normal,offset,acceptSection=null) {
  return sectionCut(faces,normal,offset,acceptSection).parts;
}

export function sectionCut(faces,normal,offset,acceptSection=null) {
  const n=normal.clone().normalize();
  const values=faces.flatMap(f=>f.p.map(p=>n.dot(p)));
  if(values.every(v=>v<=offset+EPS)||values.every(v=>v>=offset-EPS))return {offset,segments:[],parts:[]};
  if(values.some(v=>Math.abs(v-offset)<EPS*4)) offset+=EPS*20;
  const sides=[[],[]], intersections=new Map(),segments=[];
  for(const {p,cap} of faces) {
    const distances=p.map(a=>n.dot(a)-offset), halves=[[],[]],hits=[];
    for(let i=0;i<3;i++) {
      const j=(i+1)%3,side=Number(distances[i]>0);
      halves[side].push(p[i]);
      if(side!==Number(distances[j]>0)) {
        const id=pair(key(p[i]),key(p[j]));
        if(!intersections.has(id)) intersections.set(id,p[i].clone().lerp(p[j],distances[i]/(distances[i]-distances[j])));
        const hit=intersections.get(id);
        halves[0].push(hit);halves[1].push(hit);hits.push(hit);
      }
    }
    if(hits.length===2) segments.push(hits);
    halves.forEach((poly,s)=>{for(let j=1;j<poly.length-1;j++) sides[s].push(tri([poly[0],poly[j],poly[j+1]],cap))});
  }
  const section=caps(segments,n);
  if(acceptSection&&!section.some(acceptSection))return {offset,segments,parts:[]};
  for(const cap of section) {
    sides[0].push(tri(cap,true)); sides[1].push(tri([...cap].reverse(),true));
  }
  const pieces=sides.flatMap(islands), volumes=pieces.map(p=>measure(p).volume);
  if(volumes.some(v=>v<1e-6)||Math.abs(volumes.reduce((a,b)=>a+b,0)-measure(faces).volume)>1e-5) throw Error('薄片或体积校验失败');
  return {offset,segments,parts:pieces};
}
