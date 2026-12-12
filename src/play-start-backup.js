// Game-local receipts only; no scores or player names. Opening for a read may
// not create an empty database. Old clients can still use the localStorage path.
const name = 'chameleonjp-lab:pre-client-start-backup:v1:goriragouu';
const storeName = 'receipts';

export function createPlayStartBackup(host) {
  if (!('indexedDB' in host)) return undefined;
  function open(create){
    return new Promise((resolve,reject)=>{
      const factory=host.indexedDB;
      if (!factory) {
        if (create) reject(Error('start backup unavailable'));
        else resolve(null);
        return;
      }
      const request=factory.open(name);
      let missing=false,blocked=false;
      request.onupgradeneeded=()=>{
        if(!create){missing=true;request.transaction.abort();return;}
        request.result.createObjectStore(storeName);
      };
      request.onblocked=()=>{blocked=true;reject(Error('start backup blocked'));};
      request.onerror=()=>missing?resolve(null):reject(request.error);
      request.onsuccess=()=>{
        if(blocked){request.result.close();return;}
        resolve(request.result);
      };
    });
  }
  async function run(mode,create,apply){
    const db=await open(create);
    if(!db)return undefined;
    try {
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,mode);
        let value;
        tx.onabort=()=>reject(tx.error??Error('start backup aborted'));
        tx.oncomplete=()=>resolve(value);
        apply(tx.objectStore(storeName),v=>{value=v;});
      });
    } finally {db.close();}
  }
  return {
    put(id,raw){
      return run('readwrite',true,store=>{
        const old=store.get(id);
        old.onsuccess=()=>{
          if(old.result===undefined)store.add(raw,id);
          else if(old.result!==raw)store.transaction.abort();
        };
      });
    },
    read(id){
      return run('readonly',false,(store,result)=>{
        const req=store.get(id);
        req.onsuccess=()=>result(req.result);
      });
    },
    list(){
      return run('readonly',false,(store,result)=>{
        const rows=[],req=store.openCursor();
        req.onsuccess=()=>{
          const c=req.result;
          if(!c){result(rows);return;}
          rows.push([c.key,c.value]);c.continue();
        };
      }).then(rows=>rows??[]);
    },
    removeIfEqual(id,raw){
      return run('readwrite',false,store=>{
        const old=store.get(id);
        old.onsuccess=()=>{if(old.result===raw)store.delete(id);};
      });
    },
  };
}
