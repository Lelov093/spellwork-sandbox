import {T,V} from '../lab.mjs';
import {courtyardWall} from '../frostcourt/scenery.mjs';

export function createFieldMap(landmarks){
  const camera=new T.OrthographicCamera(-32,32,32,-32,.1,180);
  camera.position.set(0,54,0);
  camera.up.set(0,0,-1);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const pins=document.getElementById('mapPins'),legend=document.getElementById('mapLegend');
  const player=document.getElementById('mapPlayer'),current=document.getElementById('mapCurrent');
  const projected=V();

  const places=landmarks.map((landmark,index)=>{
    const pin=document.createElement('span');
    pin.textContent=index+1;
    pins.append(pin);
    const entry=document.createElement('li');
    entry.textContent=landmark.label;
    legend.append(entry);
    return {landmark,pin,entry};
  });

  function resize(aspect){
    const span=courtyardWall+4.5;
    camera.right=span*Math.max(1,aspect);
    camera.top=span*Math.max(1,1/aspect);
    camera.left=-camera.right;
    camera.bottom=-camera.top;
    camera.updateProjectionMatrix();
  }

  function place(element,position){
    projected.copy(position).project(camera);
    element.style.left=(50+50*projected.x)+'%';
    element.style.top=(50-50*projected.y)+'%';
  }

  function show({goal,caption,discovered},position,yaw){
    current.textContent=caption;
    places.forEach(({landmark,pin,entry})=>{
      pin.hidden=!discovered.has(landmark.id);
      entry.hidden=pin.hidden;
      if(pin.hidden)return;
      const active=landmark.id===goal?.id;
      place(pin,active?goal.point:landmark.point());
      pin.classList.toggle('active',active);
      if(active)entry.setAttribute('aria-current','step');
      else entry.removeAttribute('aria-current');
    });
    place(player,position);
    player.style.setProperty('--facing',-yaw+'rad');
  }

  return {camera,resize,show};
}
