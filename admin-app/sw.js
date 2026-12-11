const C='rcr-admin-v1.4';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','index.html','manifest.webmanifest','icon.svg'])))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));});
/* True Web Push (server sends via /api/alerts once VAPID + enrollment are configured). */
self.addEventListener('push',e=>{
  let data={title:'RCR Alert',body:'Something needs your attention.',url:'./',tag:'rcr-alert'};
  try{Object.assign(data,e.data?e.data.json():{});}catch(err){try{data.body=e.data.text();}catch(_){}}
  e.waitUntil(self.registration.showNotification(data.title,{
    body:data.body,icon:'icon.svg',badge:'icon.svg',tag:data.tag||'rcr-alert',
    data:{url:data.url||'./'}
  }));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const target=(e.notification.data&&e.notification.data.url)||'./';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){if('focus'in c){c.focus();if('navigate'in c)c.navigate(target).catch(()=>{});return;}}
    return clients.openWindow(target);
  }));
});
