import {T,R,V} from '../lab.mjs';
import {prepareIce} from './fuse-ice.mjs';

// Each ribbon has a ribbed cross-section and a swept, flared root. Positions live in world
// coordinates, so the glacier's triplanar ice, wet film and Rapier surface share the same hit.
export function frozenJoint(scene,world,material,state,{id,label,a,b,radius,total,coat}){
  const base=id.startsWith('clasp')?.759:.018;
  const center=b?a.clone().lerp(b,.5):a.clone(),lobes=[];
  const side=id.endsWith('L')?-1:1;
  const rand=id.length*.81+(side+2)*.91;
  const mix=(p,q,w)=>p.clone().lerp(q,w);
  function ribbon(start,end,r,options={}){
    const {bend=V(),wide=1,flat=1,foot=false,tip=false}=options;
    const delta=end.clone().sub(start),len=delta.length(),axis=delta.normalize(),horizontal=V().crossVectors(axis,V(0,1,0)).normalize();
    if(horizontal.lengthSq()<.2)horizontal.set(1,0,0);
    const normal=V().crossVectors(axis,horizontal).normalize();
    const count=Math.max(4,Math.ceil(len/.065));
    for(let j=0;j<=count;j++){
      const u=j/count,root=mix(start,end,u).addScaledVector(bend,Math.sin(Math.PI*u));
      const radius=r*(.82+.10*Math.cos(u*6+rand)+.07*Math.cos(u*11))*(tip?1-.84*u:1);
      const flare=foot?(.86+.55*u*u):(.87+.15*Math.cos(u*Math.PI*2));
      lobes.push({root,axis,horizontal,normal,width:radius*wide*flare,thickness:radius*flat*(foot?1-.57*u:1),length:Math.max(radius*.87,len/count*1.23)});
    }
  }
  const isFoot=id.startsWith('foot'),isClasp=id.startsWith('clasp');
  if(b){
    const curve=V(side*.023,.012,.009);center.add(curve);
    ribbon(a,b,radius,{bend:curve,wide:isClasp?1.18:.88,flat:isClasp?.67:.85,foot:isClasp||isFoot});
  }
  if(isFoot||isClasp){
    // Adjoining roots split down seams in the stone. Spandrels join these thin branches to the trunk.
    for(const s of [-1,1]){
      const tip=b.clone().add(V(s*radius*(isClasp?1.56:2.2),0,.11+radius*.52));tip.y=base+.014;
      ribbon(mix(a,b,.5),tip,radius*.53,{bend:V(s*.043,-.035,.025),flat:.49,wide:1.17,foot:true});
    }
  }
  if(isClasp){
    const {x:ox,z:oz}=coat.bounds.getCenter(V());
    const top=V(ox+side*.605,base+.82,oz+.14);
    ribbon(top,b,radius*.86,{bend:V(side*.105,.03,.065),flat:.70,wide:1.47,foot:true});
    ribbon(V(ox+side*.62,1.31,oz-.37),V(ox+side*.87,.77,oz-.58),radius*.85,
      {bend:V(side*.08,.01,-.05),flat:.63,wide:1.34,foot:true});
  }
  if(id==='neck'){
    const joint=a.clone().lerp(b,.28);
    for(const s of [-1,1])ribbon(joint,a.clone().add(V(.34*s,-.07,.04)),.102,{bend:V(0,.045,.028),tip:true});
  }
  if(id==='seal'){
    const hub=V(13.2,1.53,9.2);let prev=hub.clone().add(V(.36,0,.06));
    for(let i=1;i<=16;i++){
      const angle=i*Math.PI/8,next=hub.clone().add(V(.37*Math.cos(angle),.37*Math.sin(angle),.08));
      ribbon(prev,next,.156,{wide:1.1});prev=next;
    }
    for(const s of [-1,1]){
      const lip=hub.clone().add(V(s*.26,.20,.10)),post=hub.clone().add(V(s*.62,.48,.07));
      ribbon(lip,post,.18);ribbon(post,post.clone().add(V(0,-.50,.04)),.145,{tip:true});
    }
  }
  if(isClasp||id==='neck'){
    for(const [dx,dy,dz] of [[-.075,.20,.035],[.07,.13,.028]]){
      const hook=(isClasp?a:mix(a,b,.15)).clone().add(V(dx,0,dz));
      ribbon(hook,hook.clone().add(V(-.015,-dy,.018)),radius*.24,{tip:true});
    }
  }
  state.craters??={};const cuts=state.craters[id]??=[];
  let verts,axes,triangles,geometry,positions,wet;
  const extract=prepareIce(lobes,material,b?base+.001:-Infinity,coat);
  function surface(){
    const shape=extract(cuts);
    verts=shape.verts;axes=shape.axes;triangles=new Uint32Array(shape.indices);
    geometry=new T.BufferGeometry();positions=new Float32Array(verts.length*3);wet=new Float32Array(verts.length);
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));geometry.setAttribute('wet',new T.BufferAttribute(wet,1));geometry.setIndex(new T.BufferAttribute(triangles,1));
  }
  surface();
  const mesh=new T.Mesh(geometry,material);mesh.castShadow=true;scene.add(mesh);
  const t={id,label,center,total,mesh,collider:null};
  const originCenter=center.clone();
  const inverseRotation=new T.Quaternion();
  t.orient=(pivot,rotation)=>{
    mesh.quaternion.copy(rotation);inverseRotation.copy(rotation).invert();
    mesh.position.copy(pivot).sub(pivot.clone().applyQuaternion(rotation));
    center.copy(originCenter).applyQuaternion(rotation).add(mesh.position);
    t.collider?.setRotation(rotation);t.collider?.setTranslation(mesh.position);
  };
  t.translate=(x,y)=>{
    if(mesh.position.x===x&&mesh.position.y===y)return;
    mesh.position.set(x,y,0);center.copy(originCenter).add(mesh.position);
    t.collider?.setTranslation(mesh.position);
  };
  state.scars??={};const marks=state.scars[id]??=[];
  const stamped=marks.reduce((sum,m)=>sum+m[3],0);
  const legacyWear=Math.max(0,(state.melt[id]||0)/total-stamped-cuts.reduce((sum,c)=>sum+(c.dose||0),0));
  function rebuild(){
    if(triangles.length===0)state.melt[id]=total;
    const fraction=(state.melt[id]||0)/total;
    mesh.visible=fraction<1;
    if(!mesh.visible){if(t.collider){world.removeCollider(t.collider,true);t.collider=null;}return;}
    for(let i=0;i<verts.length;i++){
      const p=verts[i],axis=axes[i];let erosion=legacyWear*.65;
      for(const [x,y,z,energy] of marks){
        const d=(p.x-x)**2+(p.y-y)**2+(p.z-z)**2;
        erosion+=energy*Math.exp(-d/(radius*radius*2.6));
      }
      const scale=Math.max(.19,1-.76*Math.min(1,erosion*1.55)-.09*fraction);
      positions[3*i]=axis.x+(p.x-axis.x)*scale;
      positions[3*i+1]=axis.y+(p.y-axis.y)*scale;
      positions[3*i+2]=axis.z+(p.z-axis.z)*scale;
      let film=erosion*1.4;
      for(const cut of cuts){
        const d=(p.x-cut.x)**2+(p.y-cut.y)**2+(p.z-cut.z)**2;
        film=Math.max(film,.65*Math.exp(-d/cut.width**2));
      }
      wet[i]=Math.min(.7,film);
    }
    geometry.attributes.position.needsUpdate=geometry.attributes.wet.needsUpdate=true;
    geometry.computeVertexNormals();geometry.computeBoundingSphere();
    const shape=new R.TriMesh(positions,triangles);
    if(t.collider)t.collider.setShape(shape);
    else t.collider=world.createCollider(new R.ColliderDesc(shape));
  }
  t.heat=(energy,hit)=>{
    const dose=energy/total;
    if(hit){
      hit=hit.clone().sub(mesh.position).applyQuaternion(inverseRotation);
      let closest,dist=Infinity;
      for(const m of marks){const d=(m[0]-hit.x)**2+(m[1]-hit.y)**2+(m[2]-hit.z)**2;if(d<dist){dist=d;closest=m;}}
      if(!closest||dist>(radius*.45)**2&&marks.length<32)marks.push([...hit.toArray(),dose]);
      else closest[3]+=dose;
    }
    const next=(state.melt[id]||0)+energy;state.melt[id]=next>=total-.001?total:next;
    rebuild();
  };
  t.impact=(hit,inward,power,share=1)=>{
    const p=hit.clone().sub(mesh.position).applyQuaternion(inverseRotation),size=radius*(1.03+.48*power)+.064;
    const width=size*Math.sqrt(share),depth=size*share;
    inward=inward.clone().applyQuaternion(inverseRotation);
    let cut=cuts.find(c=>Math.hypot(p.x-c.x,p.y-c.y,p.z-c.z)<=c.width*1.18&&inward.dot(V(c.nx,c.ny,c.nz))>.20);
    if(!cut){
      cut={x:p.x,y:p.y,z:p.z,nx:inward.x,ny:inward.y,nz:inward.z,width,depth:depth*.51};cuts.push(cut);
    }else {cut.width=Math.hypot(cut.width,width);cut.depth+=depth*.47;}
    const old=geometry;surface();mesh.geometry=geometry;old.dispose();
    const dose=(.20+.15*power)*share;cut.dose=(cut.dose||0)+dose;t.heat(total*dose,null);
    return cut;
  };
  rebuild();
  if(isFoot||isClasp){
    const film=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{sky:material.uniforms.sky,clock:material.uniforms.clock},
      vertexShader:`varying vec3 w;varying vec2 p;void main(){p=position.xy;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader:`uniform sampler2D sky;uniform float clock;varying vec3 w;varying vec2 p;
        void main(){vec3 eye=normalize(cameraPosition-w);float r=length(p);
        float wave=sin(30.*r-2.5*clock)*.023*exp(-2.*r);
        vec3 n=normalize(vec3(wave*p.x,1.,wave*p.y));vec3 d=reflect(-eye,n);
        vec2 uv=vec2(atan(d.x,-d.z)*.4775+.49,clamp(.12+asin(clamp(d.y,-1.,1.))*1.12,.01,.99));
        vec3 skyColor=textureLod(sky,uv,3.).rgb;float edge=smoothstep(.85,1.,r);
        vec3 c=mix(skyColor,vec3(.59,.79,.85),.11+.30*edge);
        gl_FragColor=vec4(c,.16+.34*pow(1.-max(0.,eye.y),2.)+.12*edge);
        #include <colorspace_fragment>
      }`});
    const water=new T.Mesh(new T.CircleGeometry(1,36),film);
    water.rotation.x=-Math.PI/2;water.position.set(b.x,base+.009,b.z);scene.add(water);
    const g=water.geometry.attributes.position;
    for(let i=1;i<g.count;i++){const x=g.getX(i),y=g.getY(i),k=1+.13*Math.sin(3*Math.atan2(y,x)+rand)+.08*Math.cos(7*Math.atan2(y,x));g.setXY(i,x*k,y*k);}
    t.updateFilm=()=>{const f=(state.melt[id]||0)/total;water.visible=f>.025;water.scale.set(radius*(.8+2*f),radius*(.65+1.1*f),1);};
    t.updateFilm();
  }
  return t;
}
