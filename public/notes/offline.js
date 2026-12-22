// Cache only public app assets. Auth, API responses and private content never enter this cache.
const version='sj-shell-31-2';
const shell=['./','../style.css','appearance.css','workspace.css','hub.css','studio.css','vendor/mermaid.min.js','vendor/katex.min.js','vendor/exceljs.min.js','studio.js','sheets.js','appearance.js','sdk.js','session.js','workspace.js','rich.js','mobile.js','blocks.js','tools.js','hub.js','safety.js','client.js','notes.webmanifest','notebook.svg'];
const urls=new Set(shell.map(path=>new URL(path,self.location.href).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(cache=>cache.addAll(shell))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('sj-shell-')&&k!==version).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!urls.has(e.request.url))return;
  e.respondWith(fetch(e.request).catch(()=>caches.open(version).then(c=>c.match(e.request))));
});
