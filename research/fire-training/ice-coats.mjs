import {T,V} from '../lab.mjs';

// Positive inside. These envelopes follow the shape of the wood and iron beneath the ice.
export function rounded(x,y,z,hx,hy,hz,r){
  const dx=Math.abs(x)-hx+r,dy=Math.abs(y)-hy+r,dz=Math.abs(z)-hz+r;
  return r-Math.hypot(Math.max(0,dx),Math.max(0,dy),Math.max(0,dz))-Math.min(0,Math.max(dx,dy,dz));
}

function merge(a,b,r){
  const overlap=Math.max(0,1-Math.abs(a-b)/r);
  return Math.max(a,b)+overlap*overlap*r*.25;
}

export function chestCoat(cx,cy,cz,side){
  const bounds=new T.Box3(V(cx-.89,cy-.05,cz-.61),V(cx+.89,cy+1.08,cz+.62));
  return {
    bounds,thickness:.19,
    // The two ice clasps meet over the lid and part along an uneven seam.
    limit:(x,y,z)=>side*(x-cx+.023*Math.sin((y-cy)*13+(z-cz)*8))+.018,
    distance(x,y,z){
      x-=cx;y-=cy;z-=cz;
      const body=rounded(x,y-.24,z,.80,.34,.545,.086);
      const radial=.54-Math.hypot(z,y-.52);
      const lid=Math.min(-merge(-radial,Math.abs(x)-.812,.075),y-.33);
      return merge(body,lid,.076);
    }
  };
}

export function wagonCoat(cx,cy,cz){
  return {
    bounds:new T.Box3(V(cx-1.23,cy-.34,cz-.83),V(cx+1.23,cy+1.39,cz+.83)),thickness:.19,
    distance(x,y,z){
      x-=cx;y-=cy;z-=cz;
      const flare=T.MathUtils.clamp((y-.10)/.68,0,1);
      const bin=rounded(x,y-.431,z,1.04+.10*flare,.425,.634+.09*flare,.095);
      const ridge=.042*Math.cos(x*7.8+z*3)+.022*Math.sin(z*11-x*5);
      const ore=rounded(x-.025,y-.872-ridge,z,1.035,.43,.674,.21);
      let ice=merge(bin,ore,.105);
      for(const wheelX of [-.61,.61]){
        const radial=.32-Math.hypot(x-wheelX,y);
        const wheel=Math.min(radial,.20-Math.abs(Math.abs(z)-.55));
        const axle=Math.min(.16-Math.hypot(x-wheelX,y),.67-Math.abs(z));
        ice=merge(ice,merge(wheel,axle,.10),.107);
      }
      return ice;
    }
  };
}

export function pulleyCoat(cx,cz){
  return {
    bounds:new T.Box3(V(cx-1.01,0,cz-.36),V(cx+1.01,2.35,cz+.36)),thickness:.16,
    distance(x,y,z){
      x-=cx;z-=cz;
      const posts=rounded(Math.abs(x)-.62,y-1.06,z,.187,1.12,.217,.089);
      const header=rounded(x,y-2.04,z,.897,.242,.243,.107);
      const wheel=Math.min(.513-Math.hypot(x,y-1.53),.281-Math.abs(z));
      const weight=rounded(x-.33,y-1.16,z,.212,.249,.209,.096);
      return merge(merge(posts,header,.11),merge(wheel,weight,.12),.095);
    }
  };
}
