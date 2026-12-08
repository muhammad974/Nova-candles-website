// NOVA Admin service worker: shows order alerts even when the admin page is closed.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()}catch(x){d={title:'NOVA Admin',body:e.data?e.data.text():''}}
  e.waitUntil(self.registration.showNotification(d.title||'NOVA Admin',{
    body:d.body||'',icon:'/images/admin-icon-192.png',badge:'/images/admin-favicon-32.png',
    tag:d.tag||'nova',renotify:true,requireInteraction:true,
    vibrate:[400,150,400,150,800,200,800],data:{url:d.url||'/admin.html'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();const u=(e.notification.data&&e.notification.data.url)||'/admin.html';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{
    for(const c of l){if(c.url.indexOf('/admin.html')>-1&&'focus' in c){c.postMessage({go:'orders'});return c.focus()}}
    return self.clients.openWindow(u)}));
});
