/* Offline cache only for the V2 preview scope; leave all other caches alone. */
const C='chauhoa-v2-preview-20261226-2';
const base=self.registration.scope;
const assets=['ban-do-chau-hoa.html','p0-core.js','p0-app.js','manifest.json','icon-192.png','icon-512.png'].map(p=>new URL(p,base).href);
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(assets.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);if(r.method!=='GET'||!u.href.startsWith(base)||u.origin!==location.origin)return;
 const known=assets.find(p=>p===u.href.split('?')[0]);if(!known)return;
 e.respondWith(caches.open(C).then(async c=>{const h=await c.match(known);if(h)return h;const res=await fetch(r);if(res.ok)await c.put(known,res.clone());return res}));
});
