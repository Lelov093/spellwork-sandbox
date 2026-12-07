import {T,R,V,deliver,materials} from '../lab.mjs';
import {iceSurface} from './canal-surface.mjs';

export const canalSite={west:12.6,east:26.4,north:4.1,south:8.3,x:20.55,spawn:[20.55,.9,10.3]};
export const waterLevel=-.085,iceLevel=-.043;
const {west,east,north,south,x}=canalSite;
const columns=66,rows=20,dx=(east-west)/columns,dz=(south-north)/rows;
const ambient=18,coldFloor=-12,freezing=materials.water.freezes;
const stride=columns+1,gradient=(freezing-coldFloor)/Math.hypot(dx,dz);

function plane(y){
  const geometry=new T.PlaneGeometry(east-west,south-north);
  geometry.rotateX(-Math.PI/2);geometry.translate((west+east)/2,y,(north+south)/2);
  return geometry;
}

function surfaces(scene,sky,iceMap,colors){
  const vertexShader=`varying vec3 p;varying vec2 tileUv;
    void main(){p=position;tileUv=vec2((p.x-(${west.toFixed(5)}))/${(east-west).toFixed(5)},(p.z-(${north.toFixed(5)}))/${(south-north).toFixed(5)});
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const water=new T.ShaderMaterial({uniforms:{sky:{value:sky},clock:{value:0}},vertexShader,fragmentShader:`
    uniform sampler2D sky;uniform float clock;varying vec3 p;varying vec2 tileUv;
    void main(){
      vec2 q=p.xz;
      float drift=sin(dot(q,vec2(.86,2.13))+clock*.65);
      float a=sin(dot(q,vec2(4.3,15.8))+clock*2.+1.6*sin(dot(q,vec2(2.4,-5.2))+.55*drift));
      float b=cos(dot(q,vec2(-7.9,21.8))-clock*1.5+1.3*drift);
      float c=sin(dot(q,vec2(15.6,29.4))+clock*2.4+1.1*a);
      vec3 normal=normalize(vec3(a*.022+b*.012+c*.018,1.,a*.040+b*.041+c*.014));
      vec3 view=normalize(cameraPosition-p),reflected=reflect(-view,normal);
      float h=.12+asin(clamp(reflected.y,-1.,1.))*1.12;
      vec3 skyColor=textureLod(sky,vec2(atan(reflected.x,-reflected.z)*.4775+.49,clamp(h,.003,.997)),3.).rgb;
      float reflectivity=.27+.55*pow(1.-max(.0,dot(view,normal)),2.);
      vec3 col=mix(vec3(.016,.061,.117),skyColor*vec3(.48,.56,.72),reflectivity);
      float bank=min(tileUv.y,1.-tileUv.y);
      float flecks=smoothstep(.71,1.,a)*(.29+.71*smoothstep(-.45,.7,b+c*.22));
      col+=vec3(.22,.29,.36)*(.11*flecks+.11*(1.-smoothstep(.000,.012,bank)));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`});
  scene.add(new T.Mesh(plane(waterLevel),water));
  const cooling=new T.Vector3();
  const iceShader=solid=>new T.ShaderMaterial({defines:solid?{SOLID_ICE:1}:{},
    uniforms:{field:{value:colors},iceMap:{value:iceMap},cooling:{value:cooling}},transparent:true,depthWrite:false,vertexShader,fragmentShader:`
    uniform sampler2D field,iceMap;uniform vec3 cooling;varying vec3 p;varying vec2 tileUv;
    void main(){
      vec2 cells=vec2(${columns}.,${rows}.);
      vec3 state=texture2D(field,(tileUv*cells+.5)/(cells+1.)).rgb;
      vec2 q=p.xz;
      #ifndef SOLID_ICE
      if(distance(q,cooling.xy)>cooling.z||state.r<.04||state.g>=.5)discard;
      #endif
      vec3 ice=texture2D(iceMap,q*.39).rgb;
      float grain=texture2D(iceMap,vec2(q.y,-q.x)*1.69+.32).g;
      float rime=1.-smoothstep(.50,.86,state.g+.06*(grain-.32));
      vec3 col=vec3(.052,.18,.29)+ice*vec3(.48,.72,.88);
      col+=vec3(.20,.30,.42)*smoothstep(.35,.71,grain)*rime;
      col=mix(col,vec3(.38,.70,.84)+ice*.12,state.b*.48);
      #ifdef SOLID_ICE
      float opacity=mix(.78,.94,smoothstep(.48,.68,state.g));
      #else
      float opacity=.37*state.r*(.38+.62*grain);
      #endif
      gl_FragColor=vec4(col,opacity);
      #include <colorspace_fragment>
    }`});
  const frost=new T.Mesh(plane(iceLevel-.003),iceShader(false));frost.renderOrder=1;frost.visible=false;
  const ice=new T.Mesh(new T.BufferGeometry(),iceShader(true));ice.renderOrder=2;ice.visible=false;scene.add(frost,ice);
  return {
    draw(time){water.uniforms.clock.value=time;},
    showCooling(point,radius){
      frost.visible=!!point;
      if(point)cooling.set(point.x,point.z,radius);
    },
    replaceIce(vertices,indices){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(vertices,3));geometry.setIndex(new T.BufferAttribute(indices,1));
      ice.geometry.dispose();ice.geometry=geometry;ice.visible=indices.length>0;
    }
  };
}

export function buildCanal(scene,world,sky,iceMap){
  const temperature=new Float32Array(stride*(rows+1)).fill(ambient);
  const solid=new Uint8Array(columns*rows),fresh=new Float32Array(temperature.length);
  const pixels=new Uint8Array(temperature.length*4);
  const colors=new T.DataTexture(pixels,stride,rows+1);colors.minFilter=colors.magFilter=T.LinearFilter;colors.needsUpdate=true;
  const view=surfaces(scene,sky,iceMap,colors),pulses=[];
  const positions=new Float32Array(temperature.length*3);
  const handles=new Map(),ice={id:'canalIce',label:'承重冰面'};
  const sampleAt=V(x,.37,north-1.18);
  let collider=null,frozenCount=0,activeCooling=null,waterRevision=0;

  const geometry=new T.BoxGeometry(),loader=new T.TextureLoader();
  const finish=(asset,color)=>{
    const map=loader.load(new URL('./'+asset+'.png',import.meta.url).href);map.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map,color,roughness:.82});
  };
  const coping=finish('quarried',0xd1bfbf),stone=finish('quarried',0xa290a8),wood=finish('timber',0xa37e67);
  const brass=new T.MeshStandardMaterial({color:0xc1904c,metalness:.52,roughness:.31});
  function block(px,y,z,w,h,d,material,physical=false){
    const mesh=new T.Mesh(geometry,material);mesh.position.set(px,y,z);mesh.scale.set(w,h,d);
    mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
    if(physical)world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(px,y,z));
    return mesh;
  }
  for(const bank of [north,south]){
    const side=bank===north?-1:1;
    for(let i=0;i<12;i++){
      const w=(east-west)/12,px=west+w*(i+.5);
      block(px,-.23,bank+side*.14,w-.012,.52,.30,stone);
      block(px,-.028,bank+side*.16,w-.016,.115,.38,coping);
    }
  }
  block(x,.24,sampleAt.z,1.20,.48,.64,wood,true);
  block(x,.52,sampleAt.z,1.24,.16,.68,wood);
  for(const side of [-1,1]){
    block(x+side*.45,.268,sampleAt.z, .085,.55,.674,brass);
    block(x+side*.96,.305,sampleAt.z,.34,.61,.38,stone,true);
    block(x+side*.96,.63,sampleAt.z,.41,.09,.45,brass);
    const crystal=new T.Mesh(new T.OctahedronGeometry(.109),brass);
    crystal.position.set(x+side*.96,.76,sampleAt.z);scene.add(crystal);
  }
  const clasp=block(x,.36,sampleAt.z+.343,.14,.14,.043,brass);
  clasp.rotation.z=Math.PI/4;

  for(let iz=0;iz<=rows;iz++)for(let ix=0;ix<=columns;ix++){
    const at=(iz*stride+ix)*3;
    positions[at]=west+ix*dx;positions[at+1]=iceLevel;positions[at+2]=north+iz*dz;
  }
  const contains=(px,z)=>px>=west&&px<east&&z>=north&&z<south;
  const indexAt=(px,z)=>contains(px,z)?Math.floor((z-north)/dz)*columns+Math.floor((px-west)/dx):-1;
  const pointAt=id=>V(west+(id%columns+.5)*dx,iceLevel,north+(Math.floor(id/columns)+.5)*dz);

  function rebuildSupport(){
    const {vertices,indices}=iceSurface(positions,temperature,columns,freezing);
    view.replaceIce(vertices,indices);
    if(!indices.length){
      if(collider){handles.delete(collider.handle);world.removeCollider(collider,false);collider=null;}
      return;
    }
    const shape=new R.TriMesh(vertices,indices,R.TriMeshFlags.FIX_INTERNAL_EDGES);
    if(collider)collider.setShape(shape);
    else{collider=world.createCollider(new R.ColliderDesc(shape).setFriction(.66));handles.set(collider.handle,ice);}
  }

  function transfer(spellName,{center:point,radius,axis,halfLength=0},strength,duration,complete,edgeLag=.29){
    return deliver(spellName,{type:'material'},{heat:(_,spell)=>{
      const cooling=spell.power<0,samples=[];
      for(let i=0;i<temperature.length;i++){
        const x=positions[3*i]-point.x,z=positions[3*i+2]-point.z;
        const along=halfLength?T.MathUtils.clamp(x*axis.x+z*axis.z,-halfLength,halfLength):0;
        const range=halfLength?Math.hypot(x-along*axis.x,z-along*axis.z):Math.hypot(x,z);
        // Keep the temperature on its original side of freezing outside the spell circle.
        // The narrow gradient lets the mesh interpolate the rim between samples.
        const limit=T.MathUtils.clamp(freezing+(range-radius)*gradient*(cooling?1:-1),coldFloor,ambient);
        if(cooling?limit>=ambient:limit<=coldFloor)continue;
        const fraction=Math.min(1,range/radius);
        samples.push({i,limit,latency:edgeLag*fraction,energy:spell.power*materials.water.conduct*strength*(1-.31*fraction)});
      }
      if(!samples.length)return false;
      const pulse={samples,cooling,duration,edgeLag,age:0,complete,changed:new Set()};
      pulses.push(pulse);
      if(cooling){activeCooling=pulse;view.showCooling(point,radius+halfLength);}
      return true;
    }});
  }

  function alongIceEdge(i,frozen){
    const col=i%stride,previous=i>=stride,next=i+stride<temperature.length;
    const differs=j=>(temperature[j]<freezing)!==frozen;
    return (col>0&&(differs(i-1)||next&&differs(i+stride-1)))||
      (col<columns&&(differs(i+1)||previous&&differs(i-stride+1)))||
      (previous&&differs(i-stride))||(next&&differs(i+stride));
  }

  function recordChangedCells(changed){
    for(let i=0;i<solid.length;i++){
      const a=i+Math.floor(i/columns);
      const next=Number((temperature[a+1]+temperature[a+stride])*.5<freezing);
      if(next===solid[i])continue;
      frozenCount+=next-solid[i];solid[i]=next;changed?.add(i);
    }
  }

  function hasIce(px,z){
    if(!contains(px,z))return false;
    const u=(px-west)/dx,v=(z-north)/dz;
    const col=Math.floor(u),row=Math.floor(v),fx=u-col,fz=v-row;
    const a=row*stride+col,b=a+stride;
    const t=fx+fz<=1?temperature[a]*(1-fx-fz)+temperature[a+1]*fx+temperature[b]*fz:
      temperature[b+1]*(fx+fz-1)+temperature[b]*(1-fx)+temperature[a+1]*(1-fz);
    return t<freezing;
  }

  function updateSurface(){
    for(let i=0;i<temperature.length;i++){
      pixels[4*i]=255*T.MathUtils.clamp((ambient-temperature[i])/(ambient-freezing),0,1);
      pixels[4*i+1]=255*T.MathUtils.clamp(.5+(freezing-temperature[i])/(2*(freezing-coldFloor)),0,1);
      pixels[4*i+2]=fresh[i]*255;
    }
    colors.needsUpdate=true;
  }

  function refreshWater(){
    waterRevision++;
    recordChangedCells();
    rebuildSupport();
    updateSurface();
  }

  function restoreWater(values){
    if(!Array.isArray(values)||values.length!==temperature.length||!values.every(Number.isFinite))return;
    temperature.set(values.map(value=>T.MathUtils.clamp(value,coldFloor,ambient)));
    refreshWater();
  }

  function replaceSample(endX,frozen){
    const inSample=index=>positions[index*3]<=endX;
    for(const pulse of pulses)pulse.samples=pulse.samples.filter(({i})=>!inSample(i));
    if(activeCooling?.samples.length===0){activeCooling=null;view.showCooling(null,0);}
    for(let i=0;i<temperature.length;i++){
      if(!inSample(i))continue;
      temperature[i]=frozen?coldFloor:ambient;fresh[i]=0;
    }
    refreshWater();
  }

  function step(dt){
    let dirtySupport=false,dirtySurface=false,changedWater=false;
    for(let i=0;i<fresh.length;i++)if(fresh[i]>0){
      fresh[i]=Math.max(0,fresh[i]-dt*.58);dirtySurface=true;
    }
    const finished=[];
    for(let p=0;p<pulses.length;){
      const pulse=pulses[p],before=pulse.age;pulse.age+=dt;
      let movedEdge=false;
      for(const {i,limit,latency,energy} of pulse.samples){
        const elapsed=T.MathUtils.clamp(pulse.age-latency,0,pulse.duration)-T.MathUtils.clamp(before-latency,0,pulse.duration);
        if(elapsed<=0)continue;
        const from=temperature[i],to=from+energy*elapsed/pulse.duration;
        temperature[i]=pulse.cooling?Math.min(from,Math.max(limit,to)):Math.max(from,Math.min(limit,to));
        if(temperature[i]===from)continue;
        dirtySurface=changedWater=true;
        const wasFrozen=from<freezing,isFrozen=temperature[i]<freezing;
        if(wasFrozen!==isFrozen)fresh[i]=Number(isFrozen);
        if(wasFrozen!==isFrozen||alongIceEdge(i,isFrozen))movedEdge=true;
      }
      if(movedEdge){dirtySupport=true;recordChangedCells(pulse.changed);}
      if(pulse.age>=pulse.duration+pulse.edgeLag){
        finished.push(pulse);pulses.splice(p,1);
        if(activeCooling===pulse){activeCooling=null;view.showCooling(null,0);}
      }else p++;
    }
    if(dirtySupport)rebuildSupport();
    if(dirtySurface)updateSurface();
    if(changedWater)waterRevision++;
    for(const pulse of finished)pulse.complete?.([...pulse.changed]);
  }

  return {contains,indexAt,pointAt,hasIce,handles,ice,sampleAt,step,draw:view.draw,cellArea:dx*dz,
    isFrozen:id=>solid[id]===1,
    cool:(point,radius,complete)=>transfer('Frost',{center:point,radius},.37,1.14,complete),
    melt:(point,power,complete)=>transfer('Fire',{center:point,radius:1.04+.56*Math.sqrt(power)},.24+.50*power,.50,complete),
    thermal:transfer,replaceSample,restoreWater,snapshotWater:()=>Array.from(temperature),
    get waterRevision(){return waterRevision;},
    status:()=>({frozenCount,iceColliders:Number(!!collider),thermalPulses:pulses.length})};
}
