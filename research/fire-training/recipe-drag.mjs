function ignoreReleaseClick(){
  const listener=new AbortController();
  const options={capture:true,signal:listener.signal};
  const stop=()=>listener.abort();
  // Releasing pointer capture can click the card or the timing label under it.
  window.addEventListener('click',event=>{
    if(!event.detail)return;
    event.preventDefault();
    event.stopImmediatePropagation();
    stop();
  },options);
  window.addEventListener('pointerdown',stop,options);
  setTimeout(stop,250);
}

export function createRecipeDrag(rows,drop){
  let gesture=null;

  function cancel(){
    if(!gesture)return;
    const {source,pointerId,listeners,preview,row,scrollFrame}=gesture;
    gesture=null;
    listeners.abort();
    cancelAnimationFrame(scrollFrame);
    preview?.remove();
    row?.classList.remove('drop-ready');
    source.classList.remove('recipe-drag-source');
    if(source.hasPointerCapture(pointerId))source.releasePointerCapture(pointerId);
  }

  function target(x,y){
    const hit=document.elementFromPoint(x,y);
    const row=hit?.closest('.rule-row[data-phase]')??null;
    return {hit,row:rows.contains(row)?row:null};
  }

  function highlight(){
    if(!gesture?.preview)return;
    const {row}=target(gesture.x,gesture.y);
    if(row===gesture.row)return;
    gesture.row?.classList.remove('drop-ready');
    gesture.row=row;
    row?.classList.add('drop-ready');
  }

  function scrollTimingRows(){
    if(!gesture)return;
    gesture.scrollFrame=0;
    const {x,y}=gesture,box=rows.getBoundingClientRect();
    if(x<box.left||x>box.right||y<box.top||y>box.bottom||rows.scrollHeight<=rows.clientHeight)return;
    const edge=Math.min(26,box.height*.2);
    const speed=y-box.top<edge?-6:box.bottom-y<edge?6:0;
    if(!speed)return;
    const before=rows.scrollTop;
    rows.scrollTop+=speed;
    if(rows.scrollTop!==before){
      highlight();
      gesture.scrollFrame=requestAnimationFrame(scrollTimingRows);
    }
  }

  function move(event){
    if(event.pointerId!==gesture?.pointerId)return;
    if(!(event.buttons&1)||!gesture.source.isConnected||!rows.getClientRects().length){
      cancel();
      return;
    }
    const {clientX:x,clientY:y}=event;
    if(!gesture.preview){
      if(Math.hypot(x-gesture.x,y-gesture.y)<5)return;
      const preview=document.createElement('span');
      preview.className='operation recipe-drag-preview';
      preview.textContent=gesture.source.textContent;
      preview.setAttribute('aria-hidden','true');
      rows.append(preview);
      gesture.preview=preview;
      gesture.source.classList.add('recipe-drag-source');
      gesture.source.setPointerCapture(gesture.pointerId);
    }
    event.preventDefault();
    Object.assign(gesture,{x,y});
    gesture.preview.style.translate=x+'px '+y+'px';
    highlight();
    if(!gesture.scrollFrame)gesture.scrollFrame=requestAnimationFrame(scrollTimingRows);
  }

  function release(event){
    if(event.pointerId!==gesture?.pointerId||event.button!==0)return;
    const {item,preview,source}=gesture;
    cancel();
    if(!preview)return;
    ignoreReleaseClick();
    if(!source.isConnected)return;
    const {row,hit}=target(event.clientX,event.clientY);
    if(row)drop(item,row.dataset.phase,hit);
  }

  function bind(source,item){
    source.classList.add('recipe-draggable');
    source.onpointerdown=event=>{
      if(!event.isPrimary||event.button!==0||gesture||!rows.getClientRects().length)return;
      const listeners=new AbortController();
      gesture={source,item,pointerId:event.pointerId,x:event.clientX,y:event.clientY,listeners,preview:null,row:null,scrollFrame:0};
      const options={capture:true,signal:listeners.signal};
      function interrupt(event){
        if(event.pointerId===gesture?.pointerId)cancel();
      }
      window.addEventListener('pointermove',move,options);
      window.addEventListener('pointerup',release,options);
      window.addEventListener('pointercancel',interrupt,options);
      window.addEventListener('lostpointercapture',interrupt,options);
      window.addEventListener('scroll',highlight,options);
      window.addEventListener('blur',cancel,{signal:listeners.signal});
    };
  }

  return {bind,cancel};
}
