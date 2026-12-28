const V='atlas-b9dab25d81',T='atlas-calles',N=['./','app.js','config.js','manifest.webmanifest','icon-192.png','vendor/leaflet.js','vendor/leaflet.css','vendor/jspdf.umd.min.js','vendor/jsQR.js','vendor/jszip.min.js','vendor/supabase.js','img/portada.webp'];
const guarda=()=>caches.open(V).then(c=>c.addAll(N.map(u=>new Request(u,{cache:'reload'}))));
addEventListener('install',e=>{skipWaiting();e.waitUntil(guarda())});
/* Solo se borran cachés propias: Voyager comparte el dominio */
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('atlas-')&&x!==V&&x!==T).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('message',e=>{if(e.data==='revisa')e.waitUntil(caches.open(V).then(c=>c.match('app.js')).then(r=>r||guarda()))});
async function mosaico(r){const c=await caches.open(T),h=await c.match(r);if(h)return h;const x=await fetch(r);if(x.ok){await c.put(r,x.clone());const k=await c.keys();if(k.length>1500)for(const y of k.slice(0,200))c.delete(y)}return x}
addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET')return;
 if(u.hostname==='tile.openstreetmap.org')return e.respondWith(mosaico(r));
 if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com')return e.respondWith(caches.open(V).then(async c=>await c.match(r)||fetch(r).then(x=>{if(x.ok||x.type==='opaque')c.put(r,x.clone());return x})));
 if(u.origin!==location.origin||!u.pathname.startsWith(new URL('./',location).pathname))return;
 if(r.mode==='navigate')return e.respondWith(fetch(r).catch(()=>caches.open(V).then(c=>c.match('./'))));
 e.respondWith(caches.open(V).then(async c=>await c.match(r,{ignoreSearch:true})||fetch(r).then(x=>{if(x.ok&&u.pathname.includes('/img/'))c.put(r,x.clone());return x})))});
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(registration.showNotification(d.titulo||'ATLAS',{body:d.texto||'',icon:'icon-192.png',badge:'icon-192.png',tag:d.tag,data:d.url||'#ofertas'}))});
addEventListener('notificationclick',e=>{e.notification.close();const u=new URL('./'+(String(e.notification.data).startsWith('#')?e.notification.data:'#ofertas'),location).href;e.waitUntil(clients.matchAll({type:'window'}).then(L=>{const c=L.find(x=>x.url.startsWith(new URL('./',location).href));return c?c.focus().then(()=>c.navigate(u)):clients.openWindow(u)}))});
