import { T, R, V } from '../lab.mjs';

export const courtyardWall=27;

function texture(path, repeatX=1, repeatY=1) {
  const tex=new T.TextureLoader().load(new URL('./assets/'+path+'.png',import.meta.url).href);
  tex.colorSpace=T.SRGBColorSpace; tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.repeat.set(repeatX,repeatY); tex.anisotropy=8; return tex;
}

export function glacierMaterial({detailScale=1,smallJoint=0,shared,iceGuide=false}={}) {
  const material=new T.ShaderMaterial({
    defines:iceGuide?{ICE_GUIDE:1}:{},
    uniforms:{ map:{value:shared?.map.value??texture('ice')},sky:{value:shared?.sky.value??texture('horizon')},detailScale:{value:detailScale},smallJoint:{value:smallJoint},spot:{value:V(900,900,900)}, heat:{value:0},
      heatFalloff:{value:5},wideHeat:{value:0},clock:{value:0}, trail:{value:Array.from({length:12},()=>new T.Vector4(0,0,0,-100))},
      guideWhole:{value:0},guidePulse:{value:0} },
    vertexShader:`
      attribute float wet; varying float vWet; varying vec3 wPos; varying vec3 wNorm;
      #ifdef ICE_GUIDE
        attribute float guided; varying float vGuided;
      #endif
      void main() {
        #ifdef ICE_GUIDE
          vGuided=guided;
        #endif
        wPos=(modelMatrix*vec4(position,1.)).xyz; wNorm=mat3(modelMatrix)*normal; vWet=wet; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D map,sky; uniform vec3 spot; uniform float heat,heatFalloff,wideHeat,clock,detailScale,smallJoint;uniform vec4 trail[12];
      varying float vWet; varying vec3 wPos; varying vec3 wNorm;
      #ifdef ICE_GUIDE
        varying float vGuided; uniform float guideWhole,guidePulse;
      #endif
      void main(){
        vec3 smoothN=normalize(wNorm),faceN=normalize(cross(dFdx(wPos),dFdy(wPos)));
        float melted=smoothstep(.012,.20,vWet);
        vec3 n=normalize(mix(smoothN,faceN,mix(.23,.055,melted))),eye=normalize(cameraPosition-wPos);
        vec3 axis=pow(abs(n),vec3(4.));axis/=max(.001,axis.x+axis.y+axis.z);
        vec3 uvw=wPos*(.19*detailScale);
        vec3 a=texture2D(map,uvw.zy).rgb*axis.x+texture2D(map,uvw.xz).rgb*axis.y+texture2D(map,uvw.xy).rgb*axis.z;
        float detail=dot(a,vec3(.27,.52,.21));
        float grain=sin(wPos.x*.9+wPos.z*.4+wPos.y*.7+sin(wPos.y*2.3)*.21);
        float snow=smoothstep(.28,.77,n.y+.72*(detail-.29)+.15*grain)*(1.-melted);
        vec3 dry=mix(vec3(.035,.13,.25),vec3(.28,.59,.72),clamp(detail*1.65+.20*grain,0.,1.))+a*.17;
        dry=mix(dry,vec3(.65,.68,.86)+a*.22,snow*(1.-.74*smallJoint));
        if(smallJoint>.5){
          float band=.5+.5*sin(wPos.y*32.+wPos.x*9.+a.g*6.);
          dry=mix(dry,vec3(.024,.15,.225)+a*vec3(.24,.40,.52),.48);
          dry+=vec3(.12,.20,.25)*pow(band,12.)*(.2+.8*detail);
        }
        float veins=smoothstep(.42,.67,detail);
        vec3 wet=mix(vec3(.018,.10,.15),vec3(.09,.32,.34),detail)+vec3(.13,.25,.27)*veins;
        vec3 sun=normalize(vec3(-.65,.72,.40));
        vec3 c=mix(dry,wet,melted)*(.65+.48*max(0.,dot(n,sun)));
        c*=1.-.65*smoothstep(.26,2.2,vWet);
        float rim=pow(1.-max(0.,dot(n,eye)),3.);
        c+=rim*mix(vec3(.12,.17,.24),vec3(.12,.33,.4),melted);
        float filmX=pow(max(0.,sin(20.*wPos.x+sin(wPos.y*3.)*.34)),23.)*axis.z;
        float filmZ=pow(max(0.,sin(16.*wPos.z+sin(wPos.y*2.)*.22)),23.)*axis.x;
        c+=melted*((filmX+filmZ)*vec3(.09,.15,.17)*(.18+rim)*smoothstep(.12,.58,detail)+.42*a*veins);
        c+=vec3(.85,.73,.66)*pow(max(0.,dot(n,normalize(sun+eye))),mix(28.,78.,melted))*(.20+.65*melted);
        float recent=0.;
        for(int i=0;i<12;i++){
          float age=clock-trail[i].w;
          if(age<1.1){
            vec3 gap=wPos-trail[i].xyz;
            recent=max(recent,(1.-smoothstep(.05,1.1,age))*exp(-dot(gap,gap)*mix(6.,115.,smallJoint)));
          }
        }
        // Perturb the water film, not the underlying ice silhouette. Reflect the same
        // twilight panorama that is visible in the courtyard, including its bright horizon.
        float coating=max(melted,recent*.82);
        if(coating>.001){
          float vein=sin(wPos.x*18.+wPos.z*11.+2.*sin(wPos.y*3.4)+a.g*9.);
          float ripple=sin(wPos.y*29.+clock*6.+vein*1.8);
          vec3 filmN=normalize(n+vec3(vein*.105,ripple*(.025+.045*recent),a.b*.15));
          vec3 refl=reflect(-eye,filmN);
          vec2 skyUV=vec2(atan(refl.x,-refl.z)*.4775+.49,clamp(.12+asin(clamp(refl.y,-1.,1.))*1.12,.003,.996));
          // A thin film catches broad sky colours; deep bore walls see very little sky.
          vec3 reflection=textureLod(sky,skyUV,4.5).rgb;
          float fres=(.065+.46*pow(1.-max(0.,dot(eye,filmN)),2.4))/(1.+.92*vWet);
          c=mix(c,reflection*vec3(.59,.92,1.03),coating*fres);
          c+=coating*vec3(.30,.54,.63)*smoothstep(.85,1.,vein)*pow(max(0.,1.-abs(refl.y-.14)),12.);
        }
        c+=recent*vec3(.14,.068,.020);
        float delta=length(wPos-spot);
        c+=heat*vec3(.62,.18,.032)*exp(-delta*heatFalloff)*(.45+.55*max(0.,dot(n,eye)));
        if(wideHeat>.01){
          float area=1.-smoothstep(wideHeat*.13,wideHeat,delta);
          c+=heat*area*vec3(.30,.112,.033)*(.68+.32*sin(wPos.y*12.+clock*8.+grain));
        }
        if(smallJoint>.5){
          // Clear fracture planes carry fine white seams; heating clears the frost at the contact.
          float layer=wPos.x*2.9+wPos.y*5.2+wPos.z*3.6+.19*sin(wPos.x*14.+wPos.z*7.)+.085*sin(wPos.y*17.);
          float seam=1.-smoothstep(.006,.042,abs(fract(layer)-.5));
          float crossSeam=1.-smoothstep(.004,.027,abs(fract(wPos.x*5.7-wPos.y*4.1+wPos.z*1.9+.09*sin(layer*5.))-.5));
          float threads=(seam+.48*crossSeam)*smoothstep(.07,.49,detail)*(1.-melted);
          vec3 refl=reflect(-eye,n);vec2 uv=vec2(atan(refl.x,-refl.z)*.4775+.49,clamp(.12+asin(clamp(refl.y,-1.,1.))*1.12,.01,.99));
          vec3 skyTint=textureLod(sky,uv,2.8).rgb;
          c=mix(c,skyTint*vec3(.77,.94,1.04),.13+.32*rim);
          c+=vec3(.39,.53,.66)*threads+vec3(.34,.44,.56)*pow(1.-abs(dot(n,eye)),2.2);
        }
        #ifdef ICE_GUIDE
          float outline=.14+.85*smoothstep(.10,.70,rim);
          c=mix(c,vec3(1.0,.56,.12),max(guideWhole,vGuided)*guidePulse*outline);
        #endif
        gl_FragColor=vec4(c,1.-smallJoint*(.29+.12*melted)*(1.-rim));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  if(iceGuide)material.defaultAttributeValues.guided=[0];
  return material;
}

export function buildCourtyard(scene,world,channel=null,keepPavingClear=null) {
  scene.background=new T.Color(0xbab4d4);
  scene.fog=new T.FogExp2(0xb9b3d1,.008);
  scene.add(new T.HemisphereLight(0xf1eaff,0x9085a4,1.23));
  const sun=new T.DirectionalLight(0xffdfbe,2.32);sun.position.set(-18,26,13);scene.add(sun);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-25,right:25,top:24,bottom:-23,near:.5,far:90});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.00035;sun.shadow.normalBias=.025;
  const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{map:{value:texture('horizon')}},
    vertexShader:`varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
    fragmentShader:`uniform sampler2D map;varying vec3 direction;void main(){vec3 d=normalize(direction);float y=.12+asin(clamp(d.y,-1.,1.))*1.12;
      vec3 col=texture2D(map,vec2(atan(d.x,-d.z)*.4775+.49,clamp(y,.003,.997))).rgb;
      col=mix(col,vec3(.14,.16,.39),smoothstep(.93,1.35,y));gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
      }`});
  const sky=new T.Mesh(new T.SphereGeometry(132,64,32),skyMat);sky.frustumCulled=false;sky.renderOrder=-20;scene.add(sky);
  const ground=new T.Mesh(new T.PlaneGeometry(115,115),new T.MeshStandardMaterial({map:texture('paving',16,16),roughness:.90,color:0xf1e3e3}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  function solid(x,y,z,w,h,d,angle=0){
    const q=new T.Quaternion().setFromAxisAngle(V(0,1,0),angle);
    return world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setRotation(q));
  }
  if(channel){
    const {west,east,north,south}=channel,extent=57.5;
    ground.visible=false;
    for(const [x0,x1,z0,z1] of [[-extent,west,-extent,extent],[east,extent,-extent,extent],[west,east,-extent,north],[west,east,south,extent]]){
      const w=x1-x0,d=z1-z0,x=(x0+x1)/2,z=(z0+z1)/2;
      const g=new T.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);g.translate(x,0,z);
      const pos=g.attributes.position,uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.5+pos.getX(i)/115,.5-pos.getZ(i)/115);
      const slab=new T.Mesh(g,ground.material);slab.receiveShadow=true;scene.add(slab);
      solid(x,-.35,z,w,.7,d);
    }
    solid((west+east)/2,-.74,(north+south)/2,east-west,.22,south-north);
  }else solid(0,-.35,0,115,.7,115);
  const mat=new T.MeshStandardMaterial({roughness:.78});
  const geo={box:new T.BoxGeometry(),post:new T.CylinderGeometry(.5,.5,1,12),pine:new T.ConeGeometry(.5,1,9),ball:new T.IcosahedronGeometry(.5,1),ring:new T.TorusGeometry(1,.035,7,64),wideRing:new T.TorusGeometry(1,.077,7,64)};
  const batches=new Map(), temp=new T.Object3D();
  function piece(key,x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
    temp.position.set(x,y,z); temp.scale.set(w,h,d);temp.rotation.set(rx,ry,rz);temp.updateMatrix();
    if(!batches.has(key)) batches.set(key,[]);
    batches.get(key).push([temp.matrix.clone(),new T.Color(color)]);
  }
  let seed=72461;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const stone=[0xc8babb,0xd4c7c6,0xb8acb0,0xd8ccca,0xc7bdc5],copper=0xc69463,dark=0x544353,navy=0x394362;
  const stoneColor=()=>stone[Math.floor(rand()*stone.length)];
  geo.masonry=geo.box;
  const masonry=new T.MeshStandardMaterial({map:texture('paving'),roughness:.86,color:0xf2ede9});
  const wall=(x,y,z,w,h,d,color)=>{piece('masonry',x,y,z,w,h,d,color);solid(x,y,z,w,h,d);};
  // The observatory, open arch and railway recur in every approved target frame.
  const tx=-10.8,tz=-10;
  wall(tx,2.85,tz,3.35,5.7,3.3,0xb9acbd);
  for(let row=0;row<8;row++)for(let col=0;col<4;col++)
    piece('masonry',tx+(col-1.5)*.82,row*.68+.38,tz+1.68,.80,.65,.14,stoneColor());
  for(const s of [-1,1]) piece('box',tx+s*1.68,2.9,tz+1.69,.26,5.9,.35,0xdcd0cd);
  for(const [y,w] of [[.24,3.9],[4.85,3.68],[5.72,3.9],[5.98,3.65]])piece('box',tx,y,tz,w,.24,w,stoneColor());
  piece('post',tx,6.26,tz,2.1,.43,2.1,copper);
  for(const [rx,ry,rz] of [[0,.3,.08],[.96,-.1,.45],[.45,1.15,-.26]])piece('ring',tx,7.85,tz,1.66,1.66,1.66,copper,rx,ry,rz);
  piece('ball',tx,7.85,tz,.55,.55,.55,0xe9ad69);
  piece('post',tx,7.85,tz,.085,4.4,.085,copper,.48,0,-.43);
  function star(x,y,z,r){
    for(let i=0;i<4;i++)piece('box',x,y,z,.05,r*(i%2?.66:1),.04,0xe8c089,0,0,i*Math.PI/4);
  }
  star(tx,3.85,tz+1.80,1.25);
  const ax=-10.3,az=-3.7, archRadius=2.05, spring=2.15;
  for(const sign of [-1,1])for(let row=0;row<4;row++)
    wall(ax+sign*archRadius,(row+.5)*spring/4,az,.70,spring/4-.015,1.10,stoneColor());
  for(let i=0;i<15;i++){
    const angle=(i+.5)*Math.PI/15, x=ax+archRadius*Math.cos(angle),y=spring+archRadius*Math.sin(angle);
    piece('masonry',x,y,az,.484,.71,1.13,stoneColor(),0,0,angle-Math.PI/2);
    if(y<2.9)solid(x,y,az,.45,.56,1.05);
  }
  piece('box',ax,4.23,az,.50,.79,1.18,0xc4a28a);
  piece('box',tx,2.13,tz+1.78,1.03,2.04,.13,navy);star(tx,2.08,tz+1.87,.85);
  for(const sign of [-1,1]){
    const x=ax+sign*archRadius;piece('box',x,1.78,az+.75,.28,.36,.27,0xffdf93);
    piece('pine',x,2.05,az+.75,.43,.23,.43,copper);
  }
  const curve=new T.CatmullRomCurve3([V(-6,.02,25),V(-6,.02,12),V(-8,.02,4),V(ax,.02,az),V(ax,.02,-7)]);
  const up=V(0,1,0);
  for(let i=0;i<96;i++){
    const a=curve.getPointAt(i/96),b=curve.getPointAt((i+1)/96),t=b.clone().sub(a),len=t.length();
    const normal=V().crossVectors(t,up).normalize(),mid=a.clone().lerp(b,.5),yaw=Math.atan2(t.x,t.z);
    for(const s of [-1,1])piece('box',mid.x+s*.53*normal.x,.119,mid.z+s*.53*normal.z,.071,.10,len+.02,0x766458,0,yaw);
    if(i%2===0)piece('box',a.x,.064,a.z,1.55,.10,.22,rand()<.5?0x88736b:0x695850,0,yaw);
  }
  const wallExt=courtyardWall;
  for(const s of [-1,1])for(let i=-wallExt+1;i<wallExt;i+=2){
    for(const [x,z,w,d] of [[i,s*wallExt,1.98,.9],[s*wallExt,i,.9,1.98]]){
      piece('box',x,.50,z,w,1,d,stoneColor());piece('box',x,1.06,z,w+.06,.13,d+.06,0xe2dce4);
    }
  }
  for(const s of [-1,1]){solid(0,.7,s*wallExt,55,1.4,1);solid(s*wallExt,.7,0,1,1.4,55);}
  const needles=texture('spruce');
  const trees=new T.MeshBasicMaterial({map:needles,alphaTest:.48,side:T.DoubleSide,color:0xe3dff0});
  geo.spruce=new T.PlaneGeometry();
  for(let i=0;i<115;i++){
    const angle=rand()*Math.PI*2,r=32+rand()*19,x=Math.cos(angle)*r,z=Math.sin(angle)*r,h=3+rand()*6;
    piece('spruce',x,h*.54,z,h*.80,h*1.15,1,0xf6f1fc,0,Math.atan2(-x,-z));
  }
  // Snow banks grounded beside the ice and boundary; keep the playable space at eye level clear.
  for(let i=0;i<85;i++){
    const x=rand()*49-24,z=rand()*49-24;
    if(Math.abs(x)<13 && z>-17 && z<20)continue;
    const w=1.2+rand()*4,h=.3+rand()*.46,d=1.1+rand()*2;
    if(!keepPavingClear?.(x,z,w,d))piece('ball',x,-.10,z,w,h,d,0xdfdfed);
  }
  for(const [key,items] of batches){
    const mesh=new T.InstancedMesh(geo[key],key==='spruce'?trees:key==='masonry'?masonry:mat,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.castShadow=mesh.receiveShadow=key!=='spruce';mesh.computeBoundingSphere();scene.add(mesh);
  }
  const moon=new T.Mesh(new T.SphereGeometry(2.6,26,16),new T.MeshBasicMaterial({color:0xffebdb,fog:false}));
  moon.position.set(-62,44,-91);scene.add(moon);
}
