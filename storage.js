const DB = 'Accord432';
let connection;
function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('Stockage local indisponible.')); return; }
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('titres')) db.createObjectStore('titres', {keyPath: 'id'});
      if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio');
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); connection = undefined; };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Ferme un ancien onglet Accord 432 avant de réessayer.'));
  }).catch((error) => { connection = undefined; throw error; });
  return connection;
}
function requestValue(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function commit(transaction) {
  return new Promise((resolve, reject) => {
    const timeout=setTimeout(()=>{try{transaction.abort();}catch{}reject(new Error('La transaction locale est momentanément bloquée.'));},20000);
    transaction.oncomplete = () => {clearTimeout(timeout);resolve();};
    transaction.onabort = () => {clearTimeout(timeout);reject(transaction.error ?? new Error('Écriture locale interrompue.'));};
    transaction.onerror = event => {clearTimeout(timeout);reject(event.target?.error ?? transaction.error ?? new Error('Écriture locale impossible.'));};
  });
}
export async function listTracks() {
  const db = await database();
  return requestValue(db.transaction('titres', 'readonly').objectStore('titres').getAll());
}
const partRange=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
export async function readBlob(id) {
  const db=await database();
  const tx=db.transaction('audio','readonly'), store=tx.objectStore('audio');
  const chunks=await requestValue(store.getAll(partRange(id)));
  if(chunks.length)return new Blob(chunks,{type:'audio/mpeg'});
  const legacy=db.transaction('audio','readonly').objectStore('audio');
  return requestValue(legacy.get(id));
}
export async function addTrack(meta,blob,signal) {
  // Les petites parties ArrayBuffer évitent la sérialisation des Blob hérités
  // de WebKit et ne lisent pas le ZIP entier. Une transaction par morceau.
  const chunks=[];
  for(let n=0;n<blob.size;n+=1024*1024){
    if(signal?.aborted)throw new DOMException('Import interrompu','AbortError');
    chunks.push(await blob.slice(n,n+1024*1024).arrayBuffer());
  }
  if(signal?.aborted)throw new DOMException('Import interrompu','AbortError');
  const db=await database();
  const tx=db.transaction(['titres','audio'],'readwrite'), store=tx.objectStore('audio');
  const settled=commit(tx);
  tx.objectStore('titres').put(meta);
  for(let i=0;i<chunks.length;i++)store.put(chunks[i],[meta.id,i]);
  return settled;
}
export async function removeTrack(id) {
  const db=await database();
  const tx=db.transaction(['titres','audio'],'readwrite'), store=tx.objectStore('audio');
  const settled=commit(tx);
  tx.objectStore('titres').delete(id);store.delete(partRange(id));store.delete(id);
  return settled;
}
export async function estimateStorage() {
  try {
    if (!navigator.storage?.estimate) return null;
    const {usage, quota} = await navigator.storage.estimate();
    return Number.isFinite(usage) && Number.isFinite(quota) && quota > 0 ? {usage, quota, available: Math.max(0, quota - usage)} : null;
  } catch { return null; }
}
export async function askDurability() {
  if (!navigator.storage?.persist) return 'unavailable';
  try {
    if (await navigator.storage.persisted?.()) return 'granted';
    return await navigator.storage.persist() ? 'granted' : 'denied';
  } catch { return 'unavailable'; }
}
