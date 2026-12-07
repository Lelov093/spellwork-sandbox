import {T,V} from '../lab.mjs';

// A camera-facing strip uses world-space width, anchored to the projected wand tip and the actual hit.
export class FocusFire {
  constructor(scene) {
    const seg=40,strip=[],uv=[],ix=[];
    for(let i=0;i<=seg;i++){strip.push(0,0,0,0,0,0);uv.push(i/seg,0,i/seg,1);
      if(i<seg){const j=2*i;ix.push(j,j+1,j+2,j+2,j+1,j+3);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(strip,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
    const uniforms={start:{value:V()},end:{value:V()},bend:{value:V()},phase:{value:0},strength:{value:1},spread:{value:0},focused:{value:0}};
    this.lag=V();this.lastTime=-1;
    const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
      vertexShader:`
        uniform vec3 start,end,bend; uniform float phase,strength,spread; varying vec2 u;
        void main(){
          u=uv;float d0=-(viewMatrix*vec4(start,1.)).z,d1=-(viewMatrix*vec4(end,1.)).z;
          float f=uv.x*d0/max(.001,mix(d1,d0,uv.x));
          vec3 axis=normalize(end-start),p=mix(start,end,f);
          vec3 side=normalize(cross(axis,normalize(cameraPosition-p))+vec3(.0001,0.,0.));
          float env=sin(3.14159*uv.x),t=phase,depth=mix(d0,d1,f);
          p+=bend*f*env;
          p+=side*(sin(uv.x*11.-t*8.+sin(t*2.))*.004+sin(uv.x*21.-t*11.)*.002)*env*depth;
          vec3 horizontal=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
          p+=(side*(.006+.031*pow(env,.72))+horizontal*spread*uv.x*uv.x)*(uv.y*2.-1.)*depth*strength;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float phase,focused; varying vec2 u;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*4375.5453);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float t=phase*mix(1.,1.42,focused), v=u.y*2.-1., x=u.x;
          vec2 flow=vec2(x*5.-t*3.1,v*1.8);
          float roll=noise(flow*.72+vec2(.4,t*.38)), eddy=noise(flow*2.3+roll*2.);
          float mid=(roll-.5)*.86+sin(x*13.-t*7.)*.13;
          float body=.39+.32*eddy+.13*roll-abs(v-mid);
          float torn=noise(vec2(x*13.-t*6.3,v*3.)+2.*roll);
          float flame=smoothstep(.06,.39,body+torn*.24-.18);
          float tongue=sin(x*21.-t*8.+roll*4.)*.34+mid;
          float hot=smoothstep(.28,.52,body+.20*eddy-.24*abs(v-tongue));
          vec3 c=mix(vec3(1.,.29,.045),vec3(1.,.63,.14),flame);
          c=mix(c,vec3(1.,.91,.59),hot*.87);
          float alpha=.18*exp(-3.*abs(v-mid))+.83*flame;
          if(focused>.5){
            float wave=sin(x*19.-t*8.+roll*4.);
            float spine=.54*mid+.20*wave;
            float coreWidth=.12+.14*noise(vec2(x*9.8-t*3.8,roll));
            float core=1.-smoothstep(coreWidth*.46,coreWidth+.12,abs(v-spine));
            float tongues=flame*smoothstep(.29,.68,torn+.13*wave);
            c=mix(vec3(1.,.17,.035),vec3(1.,.57,.13),tongues);
            c=mix(c,vec3(1.,.96,.74),core);
            alpha=max(tongues*.79,core*.93);
          }
          gl_FragColor=vec4(c,alpha*(1.-smoothstep(.72,1.,abs(v))));
        }`});
    this.beam=new T.Mesh(g,mat);this.beam.visible=false;this.beam.frustumCulled=false;this.beam.renderOrder=4;scene.add(this.beam);
    this.uniforms=uniforms;
    const paint=document.createElement('canvas');paint.width=paint.height=48;
    const ctx=paint.getContext('2d'),grad=ctx.createRadialGradient(24,24,0,24,24,24);
    grad.addColorStop(0,'rgba(255,251,199,1)');grad.addColorStop(.20,'rgba(255,220,129,.86)');grad.addColorStop(.54,'rgba(255,160,68,.25)');grad.addColorStop(1,'rgba(255,126,52,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,48,48);
    const glowMap=new T.CanvasTexture(paint);
    this.impact=new T.Sprite(new T.SpriteMaterial({map:glowMap,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.impact.visible=false;this.impact.renderOrder=5;scene.add(this.impact);
    // Small clear drops fall at the exposed surface, independent of camera movement.
    const drops=new T.InstancedMesh(new T.SphereGeometry(1,6,5),new T.MeshBasicMaterial({color:0xb0dbe7,transparent:true,opacity:.72,depthWrite:false}),20);
    drops.frustumCulled=false;drops.count=0;scene.add(drops);this.drops=drops;
    this.water=[];this.lastDrop=0;this.dropMatrix=new T.Object3D();
  }
  show(start,end,normal,t,strength,{wet=true,focused=false,boost=1}={}) {
    if(!this.beam.visible)this.lag.copy(end);
    this.lag.lerp(end,1-Math.exp(-13*Math.max(0,t-this.lastTime)));
    this.uniforms.bend.value.copy(this.lag).sub(end).clampLength(0,.48);this.lastTime=t;
    this.beam.visible=true;this.uniforms.start.value.copy(start);this.uniforms.end.value.copy(end);this.uniforms.phase.value=t;
    this.uniforms.strength.value=(.55+.45*strength)*Math.sqrt(boost);this.uniforms.focused.value=Number(focused);
    this.impact.visible=!!normal;
    if(normal){this.impact.position.copy(end).addScaledVector(normal,.042);this.impact.scale.setScalar(((focused?.14:.18)+.02*Math.sin(t*12))*Math.sqrt(boost));
      if(wet&&t-this.lastDrop>.09){const p=end.clone().addScaledVector(normal,.09);p.x+=(Math.random()-.5)*.102;
        this.water.push({p,born:t});this.lastDrop=t;}}
    this.volume(normal ? .038 : .022);
  }
  volume(value){
    if(!this.gain||value===this.lastVolume)return;
    this.gain.gain.setTargetAtTime(value,this.audio.currentTime,.06);this.lastVolume=value;
  }
  stop(){
    this.beam.visible=this.impact.visible=false;
    this.volume(0);
  }
  updateWater(t){
    this.water=this.water.filter(d=>t-d.born<.61);
    this.drops.count=this.water.length;
    this.water.forEach((d,i)=>{
      const age=t-d.born,obj=this.dropMatrix;obj.position.copy(d.p);obj.position.y-=age*age*3.5;
      obj.scale.set(.012,.024+age*.045,.012).multiplyScalar(1-age*.8);obj.updateMatrix();
      this.drops.setMatrixAt(i,obj.matrix);
    });
    this.drops.instanceMatrix.needsUpdate=true;
  }
  enableAudio(){
    if(!this.audio && window.AudioContext){try{
      this.audio=new AudioContext();
      const buffer=this.audio.createBuffer(1,this.audio.sampleRate*2,this.audio.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const s=this.audio.createBufferSource(),filter=this.audio.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=1380;s.buffer=buffer;s.loop=true;
      this.gain=this.audio.createGain();this.gain.gain.value=0;s.connect(filter).connect(this.gain).connect(this.audio.destination);s.start();
    }catch{/* Muted environments still have full visual feedback. */}}
    this.audio?.resume().catch(()=>{});
  }
}
