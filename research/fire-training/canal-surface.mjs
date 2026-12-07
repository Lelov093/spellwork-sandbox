// The same cut triangles form the visible ice and its walkable surface.
export function iceSurface(positions,temperature,columns,freezing){
  const vertices=[],indices=[],samples=new Int32Array(temperature.length).fill(-1),edges=new Map();
  const stride=columns+1;

  function sample(id){
    if(samples[id]>=0)return samples[id];
    const at=id*3,index=vertices.length/3;
    vertices.push(positions[at],positions[at+1],positions[at+2]);
    return samples[id]=index;
  }
  function edge(a,b){
    const ta=temperature[a],tb=temperature[b];
    if(ta===freezing)return sample(a);
    if(tb===freezing)return sample(b);
    const key=Math.min(a,b)*temperature.length+Math.max(a,b);
    if(edges.has(key))return edges.get(key);
    const t=(freezing-ta)/(tb-ta),index=vertices.length/3;
    for(let axis=0;axis<3;axis++){
      const from=positions[a*3+axis];
      vertices.push(from+(positions[b*3+axis]-from)*t);
    }
    edges.set(key,index);return index;
  }
  function clip(a,b,c){
    if(temperature[a]>=freezing&&temperature[b]>=freezing&&temperature[c]>=freezing)return;
    if(temperature[a]<freezing&&temperature[b]<freezing&&temperature[c]<freezing){
      indices.push(sample(a),sample(b),sample(c));return;
    }
    const corners=[a,b,c],polygon=[];
    for(let i=0;i<3;i++){
      const from=corners[i],to=corners[(i+1)%3];
      const inside=temperature[from]<freezing;
      if(inside)polygon.push(sample(from));
      if(inside!==(temperature[to]<freezing)){
        const v=edge(from,to);
        if(v!==polygon.at(-1)&&v!==polygon[0])polygon.push(v);
      }
    }
    for(let i=1;i+1<polygon.length;i++)indices.push(polygon[0],polygon[i],polygon[i+1]);
  }
  for(let row=0;row<(temperature.length/stride)-1;row++){
    for(let col=0;col<columns;col++){
      const a=row*stride+col,b=a+stride;
      clip(a,b,a+1);clip(a+1,b,b+1);
    }
  }
  return {vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)};
}
