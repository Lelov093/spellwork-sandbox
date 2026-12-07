// Transfer heat from a burning sample to its neighbours. Distances are metres.
export function heatFromFire(from,to,seconds,wind=0,radius=1.35){
  const dx=to.x-from.x;
  const distance=Math.hypot(dx,to.y-from.y,to.z-from.z);
  return distance<=radius?seconds*(4+Math.max(0,wind*dx)*19)/(distance+.15):0;
}

export function coolHeat(heat,ambient,loss,seconds){
  return ambient+(heat-ambient)*Math.exp(-loss*seconds);
}
