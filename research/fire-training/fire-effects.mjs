import {T,V} from '../lab.mjs';

// Pooled billboards with the same flame shapes in the brazier and the fire wall.
export function createFireEffects(scene){
  const loader=new T.TextureLoader();
  function particle(name){return loader.load(new URL('./particles/'+name+'.png',import.meta.url).href);}
  const flames=[particle('flame_01'),particle('flame_04')];
  const smoke=particle('smoke_05'),spark=particle('spark_05'),emitters=new Set(),bursts=[];
  const layers=[
    {map:flames[0],color:0xfa602b,width:.88,height:1.16,offset:-.16,rate:2.9},
    {map:flames[1],color:0xffaa43,width:.65,height:1.17,offset:.13,rate:3.8},
    {map:flames[0],color:0xffedb0,width:.42,height:.71,offset:0,rate:4.1}
  ];
  function sprite(map,color,additive){
    const material=new T.SpriteMaterial({map,color,depthWrite:false,transparent:true,toneMapped:false,
      blending:additive?T.AdditiveBlending:T.NormalBlending});
    const image=new T.Sprite(material);image.visible=false;return image;
  }
  // Use the pack's wispy silhouettes as emission masks under courtyard lighting.
  function flameMask(shader){
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        float veil=texture2D(map,vMapUv).a;
        diffuseColor.a*=pow(veil,.61);
      #endif`);
  }
  function source(at,size,seed){
    const group=new T.Group();group.position.copy(at);group.visible=false;scene.add(group);
    const tongues=layers.map(t=>{
      const spriteLayer=sprite(t.map,t.color,true);spriteLayer.material.onBeforeCompile=flameMask;return spriteLayer;
    });
    const embers=Array.from({length:4},()=>sprite(spark,0xffc477,true));
    const wisps=Array.from({length:2},()=>sprite(smoke,0x727081,false));
    group.add(...tongues,...embers,...wisps);
    const emitter={group,tongues,embers,wisps,size,seed,strength:0};emitters.add(emitter);
    return {
      set(strength){emitter.strength=strength;},
      remove(){emitters.delete(emitter);scene.remove(group);for(const s of group.children)s.material.dispose();}
    };
  }
  function burst(at,{normal=V(0,1,0),count=8,size=1,color=0xffbd69}={}){
    // Impacts share a single spark texture, with no texture or geometry creation per pellet.
    const tangent=V().crossVectors(normal,Math.abs(normal.y)<.9?V(0,1,0):V(1,0,0)).normalize();
    const side=V().crossVectors(normal,tangent);
    const particles=Array.from({length:count},(_,i)=>{
      const angle=i*2.399963+Math.random()*.24;
      const velocity=tangent.clone().multiplyScalar(Math.cos(angle)*.95).addScaledVector(side,Math.sin(angle)*.95)
        .addScaledVector(normal,.45+Math.random()*1.1).multiplyScalar(size);
      const image=sprite(spark,color,true);image.visible=true;image.position.copy(at);image.scale.setScalar(.09*size);scene.add(image);
      return {image,velocity};
    });
    bursts.push({particles,age:0,size});
  }
  function draw(time,dt){
    for(const e of emitters){
      const {group,size,seed,strength}=e;group.visible=strength>.02;if(!group.visible)continue;
      const t=time+seed,scale=size*Math.pow(strength,.46);
      e.tongues.forEach((s,i)=>{
        const layer=layers[i],f=t*layer.rate+i*1.9;
        const rise=.87+.18*Math.sin(f)+.07*Math.cos(f*2.1);
        s.visible=true;s.center.set(.5,.12);
        s.position.set(scale*(layer.offset+.057*Math.sin(f)),.055,scale*.052*Math.cos(f*.63));
        s.material.rotation=.13*Math.sin(f*.81);s.material.opacity=Math.min(.91,strength*(.56+.31*Math.sin(f)**2));
        s.scale.set(scale*layer.width*(1.02+.19*Math.sin(f*1.3)),scale*layer.height*rise,1);
      });
      e.embers.forEach((s,i)=>{
        const f=(t*(.94+i*.13)+i*.223)%1,angle=t*.84+i*2.3;
        s.visible=true;s.position.set(Math.sin(angle)*scale*(.13+f*.31),scale*(.41+2.05*f),Math.cos(angle)*scale*.29*f);
        s.material.opacity=strength*.88*(1-f);s.scale.setScalar(scale*(.07+.035*i)*(1-f*.59));
      });
      e.wisps.forEach((s,i)=>{
        const f=(t*(.70+i*.07)+i*.52)%1;
        s.visible=true;s.position.set(scale*(.12*Math.sin(f*7+i)+f*.58),scale*(.78+f*1.78),.08*i);
        s.material.opacity=strength*.23*Math.sin(Math.PI*f);s.material.rotation=.55*f+i*2.8;
        s.scale.setScalar(scale*(.48+f*.81));
      });
    }
    for(let i=bursts.length-1;i>=0;i--){
      const b=bursts[i];b.age+=dt;
      for(const {image,velocity} of b.particles){
        if(b.age>=.45){scene.remove(image);image.material.dispose();continue;}
        velocity.y-=2.2*dt;image.position.addScaledVector(velocity,dt);
        image.material.opacity=1-b.age/.45;image.scale.setScalar((.09-b.age*.14)*b.size);
      }
      if(b.age>=.45)bursts.splice(i,1);
    }
  }
  return {source,burst,draw};
}
