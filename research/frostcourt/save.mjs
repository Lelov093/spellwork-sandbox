const DB='jianxing-frostcourt-v1', STORE='blocks';
export async function openSave(name=DB) {
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(name,1);
    req.onupgradeneeded=()=>req.result.createObjectStore(STORE,{keyPath:'key'});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const run=(mode,operation)=>new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,mode), result=operation(tx.objectStore(STORE));
    tx.oncomplete=()=>resolve(result?.result);tx.onabort=tx.onerror=()=>reject(tx.error);
  });
  return {
    load:()=>run('readonly',s=>s.getAll()),
    write:blocks=>run('readwrite',s=>{for(const b of blocks)s.put(b);}),
    clear:()=>run('readwrite',s=>s.clear())
  };
}
