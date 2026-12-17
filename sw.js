const SHELL_CACHE='accord432-coquille-11';
const HOME=new URL('./',self.registration.scope).href;
const names=['./','index.html','style.css','app.js','catalogue.js','vault.js','files.js','storage.js','manifest.webmanifest','static/accord.svg','static/icon-180.png','static/icon-192.png','static/icon-512.png','static/icon-maskable-512.png'];
const shell=new Set(names.map(s=>new URL(s,HOME).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(SHELL_CACHE);
    const all=await Promise.all([...shell].map(async url=>{
      const response=await fetch(url,{cache:'reload',redirect:'error'});
      const path=new URL(url).pathname, type=response.headers.get('Content-Type')||'';
      if(!response.ok || (path.endsWith('.js')&&!/javascript|ecmascript/.test(type)) ||
        (path.endsWith('.png')&&!type.includes('image/png')) || (path.endsWith('.css')&&!type.includes('text/css')))
        throw new Error('Ressource de démarrage manquante');
      return [url,response];
    }));
    await Promise.all(all.map(([url,response])=>cache.put(url,response)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('accord432-coquille-')&&k!==SHELL_CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const r=event.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin || r.headers.has('Range'))return;
  if(r.mode==='navigate' && (u.pathname===new URL(HOME).pathname || u.pathname===new URL('index.html',HOME).pathname)){
    event.respondWith(caches.open(SHELL_CACHE).then(async cache=>{
      const hit=await cache.match(HOME); return hit || fetch(r);
    }));
  }else if(shell.has(u.href)){
    event.respondWith(caches.open(SHELL_CACHE).then(async cache=>await cache.match(r) || fetch(r)));
  }
});
