/* Only public offline assets are cached. Never cache API responses, staff pages,
   QR URLs, payment pages, receipts, tracking tokens, or guest details. */
const CACHE='hall-offline-v2';
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(['/offline.html','/offline.css','/brand/trayza-mark.webp'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('hall-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{if(event.request.method!=='GET')return;const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;if((url.pathname==='/offline.css'||url.pathname==='/brand/trayza-mark.webp')){event.respondWith(caches.match(url.pathname).then(r=>r||fetch(event.request)));return;}if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')));});
