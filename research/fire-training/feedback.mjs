import {T,V} from '../lab.mjs';

// Short event sounds share the user-activated casting audio context.
export function soundCue(ctx,kind,pan=0){
  if(!ctx||ctx.state==='closed')return;
  const now=ctx.currentTime,stereo=ctx.createStereoPanner();stereo.pan.value=Math.max(-.8,Math.min(.8,pan));stereo.connect(ctx.destination);
  let voices=0;
  function envelope(node,delay,duration,volume){
    const gain=ctx.createGain(),t=now+delay;
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(volume,t+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    node.connect(gain);gain.connect(stereo);voices++;
    return ()=>{gain.disconnect();node.disconnect();if(--voices===0)stereo.disconnect();};
  }
  function tone(hz,end,delay,duration,level,type='sine'){
    const osc=ctx.createOscillator();osc.type=type;osc.frequency.setValueAtTime(hz,now+delay);
    osc.frequency.exponentialRampToValueAtTime(end,now+delay+duration);
    osc.onended=envelope(osc,delay,duration,level);osc.start(now+delay);osc.stop(now+delay+duration+.01);
  }
  if(kind==='break'){
    const n=Math.ceil(ctx.sampleRate*.15),buf=ctx.createBuffer(1,n,ctx.sampleRate),samples=buf.getChannelData(0);
    for(let i=0;i<n;i++)samples[i]=(Math.random()*2-1)*(i<n*.22?1:.47);
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();source.buffer=buf;filter.type='highpass';filter.frequency.value=1600;
    source.connect(filter);source.onended=envelope(filter,0,.15,.19);source.start(now);
    tone(1750,920,.018,.17,.085,'triangle');tone(2650,2100,.079,.22,.035);
  }else if(kind==='line'){
    tone(119,61,0,.15,.17,'triangle');tone(153,77,.14,.16,.14,'triangle');tone(624,599,.18,.34,.07);
  }else if(kind==='points'){
    [523.25,659.25,880].forEach((f,i)=>{tone(f,f,i*.105,.38,.11);tone(f*2,f*2,i*.105,.21,.028);});
  }else if(kind==='ignite'){
    tone(250,82,0,.19,.09,'triangle');tone(740,285,.026,.22,.036,'sine');
  }else if(kind==='pinUp'||kind==='pinDown'){
    tone(kind==='pinUp'?640:285,kind==='pinUp'?940:110,0,.14,.11,'triangle');
  }else if(kind==='hoist'){
    for(let i=0;i<5;i++)tone(175+i*19,78+i*7,.105*i,.19,.067,'triangle');
  }else if(kind==='dock'){
    tone(123,51,0,.24,.15,'triangle');tone(410,257,.14,.24,.07);
  }else if(kind==='arch'){
    tone(261.6,392,0,.44,.10);tone(659.2,784,.13,.58,.07);tone(1046,1046,.26,.49,.045);
  }else if(kind==='highHeat'){
    tone(174,390,0,.38,.15,'triangle');tone(698,930,.075,.27,.061);
  }else if(kind==='flight'){
    tone(288,495,0,.40,.080);tone(591,818,.065,.48,.043);
  }else if(kind==='charged'){
    tone(698,935,0,.19,.044);tone(1046,1174,.047,.18,.026);
  }else if(kind==='graduation'){
    [261.63,392,523.25,659.25,783.99].forEach((f,i)=>{tone(f,f,.115*i,.84,.085);tone(f*2,f*2,.115*i,.42,.025);});
  }else if(kind==='release')tone(148,63,0,.26,.13,'triangle');
  else tone(580,725,0,.105,.055);
}

export function makeFeedback(scene,camera,audio){
  const shardGeo=new T.TetrahedronGeometry(1),shardMat=new T.MeshPhysicalMaterial({color:0xb8f3ff,roughness:.15,metalness:.14,emissive:0x426077});
  const shards=[],events=[];let clock=0,line=0;
  const reward=document.getElementById('reward'),badge=document.getElementById('bookButton');
  const timer=new Map();
  function animate(el,frames,ms){
    return el.animate(frames,{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?1:ms,easing:'ease-out'});
  }
  function cue(kind,point){
    const screen=point?.clone().project(camera);
    soundCue(audio(),kind,screen?.x||0);events.push(kind);if(events.length>24)events.shift();
  }
  function fracture(point,ground){
    cue('break',point);
    for(let i=0;i<13;i++){
      const m=new T.Mesh(shardGeo,shardMat);m.position.copy(point);const size=.014+.026*Math.random();m.scale.set(size*.63,size*1.8,size);
      scene.add(m);shards.push({m,v:V((Math.random()-.5)*1.5,.55+Math.random()*1.25,(Math.random()-.5)*1.3),life:.68,ground});
    }
  }
  function crossing(){cue('line',V(3.35,.42,9.2));line=1.8;}
  let until=0;
  function notice(title,detail,kind,delay=0,duration=2.7){
    const nextFree=Math.max(until,...[...timer.values()].map(item=>item.at+item.duration));
    timer.set(title,{title,detail,kind,duration,at:Math.max(nextFree,clock+delay)});
  }
  function earned(title,value,delay){notice(title,'＋'+value+' 成长点','points',delay);}
  function graduated(){notice('火魔法专项 · 已结业','巨冰已全部融尽 · 100%','graduation',.16,5.2);}
  function update(dt,yard){
    clock+=dt;line=Math.max(0,line-dt);yard.crossingGlow(line);
    for(const [id,item] of timer){
      if(clock<item.at)continue;
      timer.delete(id);cue(item.kind);reward.hidden=false;reward.classList.toggle('graduation',item.kind==='graduation');
      document.getElementById('rewardTitle').textContent=item.title;
      document.getElementById('rewardAmount').textContent=item.detail;
      animate(reward,[{opacity:0,transform:'translate(-50%,-8px)'},{opacity:1,transform:'translate(-50%,0)'}],300);
      if(item.kind==='points'&&!badge.hidden&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        const origin=reward.getBoundingClientRect(),dest=badge.getBoundingClientRect();
        const mote=document.createElement('i');mote.className='pointMote';document.body.append(mote);
        mote.style.left=origin.right+'px';mote.style.top=(origin.top+origin.height*.6)+'px';
        const dx=dest.left-origin.right+12,dy=dest.top-origin.top;
        const flight=mote.animate([{transform:'translate(0,0) scale(.4)',opacity:0},
          {offset:.23,transform:'translate('+dx*.18+'px,'+(dy-14)+'px) scale(1)',opacity:1},
          {transform:'translate('+dx+'px,'+dy+'px) scale(.5)',opacity:0}],{duration:560,easing:'ease-out'});
        flight.onfinish=()=>mote.remove();
      }
      for(const el of [badge,document.getElementById('points')])animate(el,[{filter:'brightness(2)',scale:'1.09'},{filter:'brightness(1)',scale:'1'}],760);
      until=clock+item.duration;
    }
    if(until&&clock>until){reward.hidden=true;until=0;}
    for(let i=shards.length-1;i>=0;i--){const s=shards[i];s.life-=dt;
      if(s.life<=0){scene.remove(s.m);shards.splice(i,1);continue;}
      s.v.y-=4.2*dt;s.m.position.addScaledVector(s.v,dt);s.m.rotation.z+=dt*4;s.m.rotation.x+=dt*3;
      if(s.m.position.y<s.ground){s.m.position.y=s.ground;s.v.multiplyScalar(.34);s.v.y=Math.abs(s.v.y);}
    }
  }
  return {cue,fracture,crossing,earned,graduated,update,events};
}
