// 有網路就拿最新的，沒網路（或 4 秒沒回應）就用上次存在手機裡的
const C='invoice-v7',FILES=['./','index.html','numbers.json','manifest.webmanifest','icon-192.png','icon-512.png','read.js','zxing.js','zxing_reader.wasm'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const key=u.origin+u.pathname; // 忽略網址後面的 ?參數
  const net=fetch(e.request.mode==='navigate'?key:e.request,{cache:'no-cache'}).then(async r=>{
    if(r.ok){const copy=r.clone();const c=await caches.open(C);await c.put(key,copy)}
    return r;
  });
  e.waitUntil(net.catch(()=>{}));
  e.respondWith((async()=>{
    const old=await caches.match(key);
    if(!old)return net;
    return Promise.race([net.then(r=>r.ok?r:old,()=>old),new Promise(f=>setTimeout(()=>f(old),4000))]);
  })());
});
