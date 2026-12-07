import {materials} from '../lab.mjs';
import {coolHeat,heatFromFire} from '../heat-transfer.mjs';

export const ambient=20;
export function applyHeat(fuel,energy){
  const state=fuel.state;
  if(state.burning||energy<=0)return false;
  state.heat=Math.min(fuel.ignition,state.heat+energy*materials.wood.conduct);
  if(state.heat<fuel.ignition)return false;
  state.burning=true;
  return true;
}

export function stepCombustion(fuels,dt,onIgnited){
  const burning=fuels.filter(fuel=>fuel.state.burning);
  let changed=false;
  for(const fuel of fuels){
    const state=fuel.state;
    if(state.burning||(state.heat===ambient&&burning.length===0))continue;
    const previous=state.heat;
    state.heat=coolHeat(previous,ambient,.37,dt);
    const incoming=burning.reduce((energy,source)=>energy+
      source.spread*heatFromFire(source.center,fuel.center,dt,0,.54),0);
    if(applyHeat(fuel,incoming))onIgnited(fuel);
    if(state.heat!==previous)changed=true;
  }
  return changed;
}
