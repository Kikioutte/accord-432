// The audio key is wrapped under a password. Only the wrapped version is public.
const encoder=new TextEncoder();
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let key=null, pending=null;
export const unlocked=()=>Boolean(key);
async function saved(action,value){
 const db=await new Promise((ok,fail)=>{
  const req=indexedDB.open('Accord432-vault',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('keys');
  req.onsuccess=()=>ok(req.result);
  req.onerror=()=>fail(req.error);
 });
 try{
  return await new Promise((ok,fail)=>{
   const tx=db.transaction('keys',action==='get'?'readonly':'readwrite');
   const store=tx.objectStore('keys');
   const r=action==='put'?store.put(value,'v1'):store[action]('v1');
   tx.oncomplete=()=>ok(r.result);
   tx.onabort=()=>fail(tx.error);
  });
 }finally{db.close();}
}
export async function restoreKey(){
 try{const k=await saved('get');if(k && !k.extractable && k.algorithm.name==='AES-GCM')key=k;}catch{}
}
export async function unlock(password){
 const data={"salt": "d53Gdtnh84nkh1MhWnjyvA==", "nonce": "khcnjYf13LZXHKZ/", "wrapped": "Cx4ufavIOjCLALYdGg99MRU5XR+wD8VgGnfRuAzvpyJv8Ci415OgGMoz98ktroab"};
 const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 const wrap=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(data.salt),iterations:2400000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['decrypt']);
 const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(data.nonce),additionalData:encoder.encode('Accord432-password-v2')},wrap,decode(data.wrapped));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!=='8ad726d7afea30e14a51afe97fa95694f62385962ffca364ceb94a50362bcf5f')throw Error();
 key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 new Uint8Array(raw).fill(0);
 try{await saved('put',key);return true;}catch{return false;}
}
export function cancelBuffer(){pending?.controller.abort();pending=null;}
export async function forgetKey(){cancelBuffer();key=null;await saved('delete');}
async function load(id,signal){
 if(!key||!/^online-[a-zA-Z0-9-]+$/.test(id))throw Error();
 const k=key;
 const r=await fetch('./audio-v1/'+id+'.bin',{cache:'no-store',credentials:'omit',redirect:'error',signal});
 if(!r.ok)throw Error();
 const bytes=new Uint8Array(await r.arrayBuffer());
 const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:encoder.encode(id)},k,bytes.subarray(12));
 if(signal.aborted||k!==key)throw Error();
 return new Blob([data],{type:'audio/mpeg'});
}
export function prepare(id){
 if(pending?.id===id)return;
 cancelBuffer();
 const controller=new AbortController();
 const job={id,controller};
 pending=job;
 job.promise=load(id,controller.signal).catch(()=>{if(pending===job)pending=null;return null;});
}
export function take(id){
 prepare(id);
 const job=pending;
 pending=null;
 return job.promise;
}
