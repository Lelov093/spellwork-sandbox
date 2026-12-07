import {T,V} from '../lab.mjs';

const {clamp,damp,smoothstep}=T.MathUtils;
const releaseDuration=.31;

export class WandView {
  constructor(image){
    this.image=image;
    image.style.transformOrigin='0 0';
    this.lastEye=V();
    this.lastYaw=0;this.lastPitch=0;this.active=false;
    this.stride=0;this.gait=0;this.swayX=0;this.swayY=0;this.air=0;
    this.raised=0;this.drawn=0;this.releaseAge=releaseDuration;this.releasePower=0;
  }

  resize(width,height){
    const style=getComputedStyle(this.image);
    this.width=width;this.height=height;
    this.imageWidth=parseFloat(style.width);this.imageHeight=this.imageWidth*2/3;
    this.left=width-parseFloat(style.right)-this.imageWidth;
    this.top=height-parseFloat(style.bottom)-this.imageHeight;
  }

  release(power){
    this.releaseAge=0;this.releasePower=.65+.35*power;
  }

  update(camera,tip,depth,dt,elapsed,{active,grounded,channeling,charge,yaw,pitch}){
    const eye=camera.position;
    if(active&&this.active){
      const seconds=Math.max(dt,.001);
      const distance=Math.hypot(eye.x-this.lastEye.x,eye.z-this.lastEye.z);
      if(grounded)this.stride+=3.4*distance;
      this.gait=damp(this.gait,grounded?Math.min(1,distance/seconds/3.35):0,12,dt);
      this.swayX=damp(this.swayX,clamp((yaw-this.lastYaw)/seconds*.12,-1,1),17,dt);
      this.swayY=damp(this.swayY,clamp((pitch-this.lastPitch)/seconds*.13,-1,1),17,dt);
      this.air=damp(this.air,grounded?0:clamp((eye.y-this.lastEye.y)/seconds*.28,-1,1),10,dt);
      this.raised=damp(this.raised,channeling?1:0,channeling?18:11,dt);
      this.drawn=damp(this.drawn,charge,20,dt);
      this.releaseAge=Math.min(releaseDuration,this.releaseAge+dt);
    }else if(!active){
      this.gait=this.swayX=this.swayY=this.air=this.raised=this.drawn=0;
      this.releaseAge=releaseDuration;
    }
    this.active=active;this.lastEye.copy(eye);this.lastYaw=yaw;this.lastPitch=pitch;

    const w=this.imageWidth,h=this.imageHeight;
    const cast=this.raised,draw=this.drawn;
    const flick=this.releasePower*smoothstep(this.releaseAge,0,.055)*(1-smoothstep(this.releaseAge,.075,releaseDuration));
    const pace=this.gait*(1-.62*cast)*(1-.48*draw);
    const stride=Math.sin(this.stride)*pace;
    const breath=active?Math.sin(elapsed*2.4)*(.0032-.0018*cast):0;
    const roll=.023*cast-.044*draw+.036*flick+.015*this.swayX+.012*stride;
    const cosine=Math.cos(roll),sine=Math.sin(roll);
    const scaleX=1+.022*cast-.052*draw+.065*flick,scaleY=1+.014*cast-.022*draw+.039*flick;
    const a=cosine*scaleX,b=sine*scaleX,c=-sine*scaleY,d=cosine*scaleY;
    const pivotX=w*.9,pivotY=h*.98;
    const shiftX=w*(.017*stride+.015*this.swayX-.006*cast+.029*draw-.012*flick);
    const shiftY=w*(breath+.012*Math.cos(this.stride*2)*pace+.015*this.swayY+.011*this.air-.026*cast+.018*draw-.026*flick);
    // Keep the opaque cut edges of the sleeve below or beyond the viewport.
    const dx=Math.max(pivotX-a*pivotX-c*pivotY+shiftX,this.width-this.left-a*w-Math.min(c*h*.62,c*h));
    const dy=Math.max(pivotY-b*pivotX-d*pivotY+shiftY,this.height-this.top-d*h-Math.min(b*w*.55,b*w));
    this.image.style.transform=`matrix(${a},${b},${c},${d},${dx},${dy})`;

    // The original drawing's tip is at (15, 93) in the 1536 × 1024 image.
    const x=this.left+a*w*.01+c*h*.091+dx,y=this.top+b*w*.01+d*h*.091+dy;
    const lens=camera.projectionMatrix.elements;
    tip.set((2*x/this.width-1)*depth/lens[0],(1-2*y/this.height)*depth/lens[5],-depth).applyMatrix4(camera.matrixWorld);
  }
}
