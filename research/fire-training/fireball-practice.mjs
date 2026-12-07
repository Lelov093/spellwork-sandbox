import {T,V} from '../lab.mjs';
import {createSpellBook} from './spell-book.mjs';
import {createFireballDelivery} from './fireball-delivery.mjs';
import {buildFireballField} from './fireball-field.mjs';
import {createFireballLessons} from './fireball-lessons.mjs';
import {executePhase,heatLabel,operations,phases,recipeProblem} from './fireball-rules.mjs';
import {drawSeal} from './seals.mjs';

const $=id=>document.getElementById(id);
const cm=n=>Math.round(n*100)+' cm';

export function createFireballPractice({scene,world,material,fire,effects,camera,playerCollider,trace,cue,hint,restart,resume,redraw,
  site,shared=false,heatWater}){
  const field=buildFireballField(scene,world,material,site);
  const guide=$('fireballGuide'),chapter=$('fireballChapter'),title=$('fireballTitle');
  const instruction=$('fireballInstruction'),readout=$('fireballReadout'),meter=$('fireballHeatMeter');
  const slot=$('fireballSlot');
  if(!shared)drawSeal(slot.querySelector('canvas'),'fireball');
  let recipe=null,packaged=null,version=null,cast=null,latestBall=null,summary='',lastEmission=null,warmSpot=null;
  const slotRecipe=()=>version===null;
  const steam=[];
  const delivery=createFireballDelivery(scene,trace);

  const book=createSpellBook({
    phases,operations,recipeProblem,observationLabel:heatLabel,title:'火球术',slot:3,shared,
    unavailable:()=>shared&&studying()?'完成四项母律练习后，可以试放火球术。':'',
    ready:'草稿就绪。试放时按住蓄热，瞄准远处冰靶再松手。',
    tryCast(draft,revision){
      recipe=draft;version=revision;reset();resume();
    },
    packageCast(draft){
      packaged=draft;equip();resume();
      hint('火球术已封装至 3 号槽　·　'+heatLabel(packaged));
    }
  });
  const lessons=createFireballLessons({
    scene,world,field,camera,playerCollider,texture:fire.impact.material.map,effects,cue,hint,redraw,site,
    record:law=>book.learn(law),
    warm(sample,power){
      const at=sample.center.clone().add(V(0,(sample.size.y-sample.loss)*.5,.02));
      warmSpot={at,age:0,strength:power};
      addSteam(at,.90,0xd4edf1);
      effects.burst(at,{count:9,size:.62,color:0xffdf99});
    }
  });
  const studying=()=>!!lessons.stage;
  if(!shared)slot.onclick=()=>equip();
  function syncSlot(){
    if(shared)return;
    slot.hidden=!packaged;
    slot.setAttribute('aria-pressed',String(!!packaged&&slotRecipe()));
    slot.title=packaged?'火球术 · 3 · '+heatLabel(packaged):'';
    slot.setAttribute('aria-label',slot.title);
  }
  function equip(){
    if(!packaged)return;
    if(recipe===packaged)return;
    recipe=packaged;version=null;
    if(!shared)reset();
  }
  function reset(){
    field.reset();lessons.reset();cast=latestBall=null;
    summary='';lastEmission=warmSpot=null;
    delivery.clear();
    for(const puff of steam){scene.remove(puff.sprite);puff.sprite.material.dispose();}
    steam.length=0;
    syncSlot();restart(lessons.aimPoint());redraw();
  }
  function lessonAction(){
    if(!studying()||!lessons.action())return;
    reset();
    hint(studying()?'':'母律练习已完成　·　按 J 开始构筑');
  }
  function begin(hit,forward,mana){
    if(studying())return lessons.press(hit,forward);
    if(!recipe){hint('按 J 打开研究手记，组合火球术');return false;}
    if(mana<8){hint('魔力不足，松手恢复');return false;}
    cast={recipe,version,heating:false};
    executePhase(recipe,'hold',{
      charge:()=>{cast.heating=true;}
    });
    return cast.heating;
  }
  function emit(ball,power,phase,point,direction,contact){
    const affected=field.releaseHeat(point,power,direction,trace,contact);
    const heatedWater=heatWater?.(power,point);
    const effectAt=point.clone().addScaledVector(direction,contact?-.07:.24);
    effects.burst(effectAt,{count:contact?18:25,size:contact?1.25:1.65,color:0xffd796});
    if(!contact)addSteam(effectAt,1.18,0xffd398);
    for(const hit of affected){
      const surface=hit.point.clone().addScaledVector(hit.normal,.065);
      effects.burst(surface,{normal:hit.normal,count:10,size:.87});
      addSteam(surface,hit.sample===field.far?1.45:.94,0xd4edf1);
      const at=hit.sample===field.far?hit.point.clone().addScaledVector(hit.normal,-.43)
        :field.near.center.clone().add(V(0,(field.near.size.y-field.near.loss)/2,0));
      warmSpot={at,age:0,strength:power};
    }
    const result=[];
    if(affected.some(hit=>hit.sample===field.near))result.push('近冰降低至 '+cm(field.near.size.y-field.near.loss));
    if(affected.some(hit=>hit.sample===field.far))result.push('远靶出现融痕');
    const observation=result.join(' · ')||(heatedWater?'水渠冰面受热':'热量未触及冰样，按 R 回到起射位');
    if(result.length&&ball.version!==null)book.observe(ball.recipe,ball.version,'蓄热 '+Math.round(power*100)+'% · '+observation);
    if(ball===latestBall){
      summary=observation;
      lastEmission={rule:heatLabel(ball.recipe),phase,power,point:point.toArray(),affected:heatedWater?['canalIce',...affected.map(hit=>hit.sample.id)]:affected.map(hit=>hit.sample.id)};
      hint(heatLabel(ball.recipe)+'　·　'+summary,4.2);
    }
    redraw();
  }
  function addSteam(point,size,color){
    const sprite=new T.Sprite(fire.impact.material.clone());
    sprite.material.color.setHex(color);sprite.material.opacity=.72;
    sprite.position.copy(point);sprite.scale.setScalar(.17);scene.add(sprite);
    steam.push({sprite,age:0,size});
  }
  function release(power,tip,direction,aimPoint,aimNormal){
    if(studying())return lessons.release();
    if(!cast?.heating)return null;
    const ball=latestBall=cast;
    lastEmission=null;summary='';
    ball.delivery=delivery.launch(ball.recipe,power,tip,direction,aimPoint,aimNormal,{
      emit:(...args)=>emit(ball,...args),
      blocked(){
        if(ball!==latestBall)return;
        const message='球体途中受阻，未抵达施法区。';
        if(!lastEmission)summary=message;
        hint(message,3);
      }
    });
    if(!lastEmission)summary='施法区已锁定，热球正在前往。';
    return ball.delivery;
  }
  function instructions(){
    if(studying())return lessons.instruction();
    if(!recipe)return '按 J 打开研究手记，从空白草稿开始构筑。';
    if(cast?.heating)return '正在蓄热。将准星移到落点，松手圈定施法区。';
    const result=summary&&version!==null&&lastEmission?.affected.length?'　按 J 返回手记。':'';
    return (summary||'按住左键蓄热，瞄准冰靶后松手，圈定施法区。')+result;
  }
  function setText(node,value){if(node.textContent!==value)node.textContent=value;}
  function update({active,dt,clock,tip,forward,showGuide=true}){
    lessons.draw({active,dt,clock,tip,forward});
    const ice=material.uniforms;
    ice.clock.value=clock;ice.heatFalloff.value=3;ice.heat.value=0;
    if(warmSpot){
      warmSpot.age+=dt;
      ice.spot.value.copy(warmSpot.at);
      ice.heat.value=1.5*warmSpot.strength*(1-T.MathUtils.smoothstep(warmSpot.age,.14,2.6));
      if(warmSpot.age>=2.6)warmSpot=null;
    }
    for(let i=steam.length-1;i>=0;i--){
      const puff=steam[i];puff.age+=dt;
      if(puff.age>.86){scene.remove(puff.sprite);puff.sprite.material.dispose();steam.splice(i,1);continue;}
      puff.sprite.position.y+=dt*.44;puff.sprite.scale.setScalar(.18+puff.age*puff.size);
      puff.sprite.material.opacity=.72*(1-puff.age/.86);
    }
    if(!showGuide)return;
    guide.hidden=false;
    setText(chapter,studying()?lessons.chapter:recipe?(slotRecipe()?'法术栏　·　3':'现场试放'):'火球术试练');
    setText(title,studying()?lessons.title:recipe?heatLabel(recipe):'术式构筑');
    setText(instruction,instructions());
    meter.hidden=lessons.heatMeter===null;
    if(!meter.hidden&&meter.value!==lessons.heatMeter)meter.value=lessons.heatMeter;
    const measures=studying()?lessons.readout():'近冰 '+cm(field.near.size.y-field.near.loss)+'　·　远靶融痕 '+field.far.cuts.length;
    setText(readout,measures);
  }
  return {
    book,begin,release,update,equip,reset,lessonAction,aimPoint:lessons.aimPoint,handles:field.handles,
    adjustTetherRange:lessons.adjustTetherRange,clearDeliveries:delivery.clear,
    get packaged(){return packaged;},
    get learned(){return !studying();},
    get usingBall(){return !studying()&&!!recipe;},
    get practicing(){return studying()&&lessons.held;},
    get tethering(){return lessons.tethering;},
    get spell(){return studying()?lessons.title:recipe?'火球术':'术式构筑';},
    get help(){return studying()?lessons.help:recipe?'按住蓄热，瞄准后松手定区　·　R 复位':'J 打开研究手记';},
    cancel(){lessons.cancel();cast=null;},
    status:()=>({...book.status(),...lessons.status(),mode:studying()?'lesson':recipe?(slotRecipe()?'slot':'draft'):'ready',
      packaged:packaged&&structuredClone(packaged),lastEmission,delivery:latestBall?.delivery.report??null,
      near:field.near.loss,far:field.far.cuts.length,bench:field.samples.map(s=>s.loss),
      targets:Object.fromEntries([...field.samples,field.near,field.far,...field.targets].map(s=>[s.id,s.center.toArray()]))})
  };
}
