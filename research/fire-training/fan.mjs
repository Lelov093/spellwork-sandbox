import {T,V} from '../lab.mjs';

// The same occlusion-clipped rays bound the rendered flame and deliver its heat.
const lanes=33,steps=14,halfAngle=32*Math.PI/180;
export class FanFlame {
  constructor(scene){
    this.rays=Array.from({length:lanes},()=>({end:V(),direction:V(),hit:null}));
    const positions=[],uv=[],indices=[];
    for(let i=0;i<lanes;i++)for(let j=0;j<=steps;j++){
      positions.push(0,0,0);uv.push(j/steps,i/(lanes-1));
      if(i+1<lanes&&j<steps){const k=i*(steps+1)+j,n=k+steps+1;indices.push(k,n,k+1,k+1,n,n+1);}
    }
    const geometry=new T.BufferGeometry();this.positions=new T.Float32BufferAttribute(positions,3);
    this.positions.setUsage(T.DynamicDrawUsage);geometry.setAttribute('position',this.positions);geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    this.material=new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{clock:{value:0}},
      vertexShader:`varying vec2 f;void main(){f=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float clock;varying vec2 f;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);}
      void main(){float x=f.x,a=f.y*2.-1.,t=clock;
        vec2 flow=vec2(x*3.5-t*2.9,a*6.);
        float roll=noise(flow*.72+vec2(0.,t*.41));
        float curl=noise(flow+roll*1.6);
        float wisps=noise(flow*2.7+vec2(curl*2.,roll*1.4));
        float fork=.5+.5*cos(18.*a+roll*6.+1.2*sin(6.*x-4.*t));
        float fuel=.41*fork+.32*curl+.27*wisps+.16*(1.-x);
        float front=.73+.25*fork+.065*wisps;
        float tip=1.-smoothstep(front-.15,front,x);
        float border=1.-smoothstep(.78,1.,abs(a));
        float hot=smoothstep(.54,.84,fuel);
        vec3 c=mix(vec3(1.,.22,.026),vec3(1.,.62,.11),smoothstep(.30,.65,fuel));
        c=mix(c,vec3(1.,.94,.61),hot);
        float alpha=border*tip*(.095+.85*smoothstep(.29,.69,fuel))*smoothstep(0.,.025,x);
        gl_FragColor=vec4(c,alpha);
      }`});
    this.mesh=new T.Mesh(geometry,this.material);this.mesh.visible=false;this.mesh.frustumCulled=false;this.mesh.renderOrder=4;scene.add(this.mesh);
  }
  draw(tip,center,right,up,range,time,trace){
    const forward=center.clone().sub(tip).normalize();
    const lateral=right.clone().addScaledVector(forward,-right.dot(forward)).normalize();
    this.mesh.visible=true;this.material.uniforms.clock.value=time;
    for(let i=0;i<lanes;i++){
      const a=2*i/(lanes-1)-1,angle=halfAngle*a,r=this.rays[i];
      r.direction.copy(forward).multiplyScalar(Math.cos(angle)).addScaledVector(lateral,Math.sin(angle));
      r.hit=trace(tip,r.direction,range);
      r.end.copy(tip).addScaledVector(r.direction,Math.max(.015,(r.hit?.dist??range)-.015));
      for(let j=0;j<=steps;j++){
        const u=j/steps,swirl=Math.sin(Math.PI*u)*(.044*Math.sin(11*u-time*7+a*9)+.065*(1-a*a))*Math.min(2,r.hit?.dist??range);
        this.positions.setXYZ(i*(steps+1)+j,T.MathUtils.lerp(tip.x,r.end.x,u)+up.x*swirl,
          T.MathUtils.lerp(tip.y,r.end.y,u)+up.y*swirl,T.MathUtils.lerp(tip.z,r.end.z,u)+up.z*swirl);
      }
    }
    this.positions.needsUpdate=true;
  }
  heat(energy,warm,spacing=.72){
    const joints=new Map(),surface=[];
    for(const ray of this.rays){
      const h=ray.hit;if(!h)continue;
      if(h.target){
        if(!joints.has(h.target))joints.set(h.target,[]);
        joints.get(h.target).push(ray);
      }else if(h.ice&&surface.every(r=>r.hit.point.distanceToSquared(h.point)>spacing**2))surface.push(ray);
    }
    for(const rays of joints.values()){
      // Apply a fixed total per connection while distributing heat across the actual footprint.
      const count=Math.min(3,rays.length);for(let j=0;j<count;j++){
        const r=rays[Math.floor((j+.5)*rays.length/count)];warm(r.hit,r.direction,energy/count);
      }
    }
    for(const r of surface)warm(r.hit,r.direction,energy*.58);
  }
}
