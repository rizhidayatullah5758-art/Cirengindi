'use strict';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let payload={};try{payload=event.data?.json()||{};}catch{}
 const title='Cireng Indi Member';
 const body=typeof payload.body==='string'?payload.body.slice(0,180):'Ada informasi baru di Member Cireng Indi.';
 event.waitUntil(self.registration.showNotification(title,{body,icon:'/ci-assets/logo_cireng_indi.png',tag:typeof payload.tag==='string'?payload.tag:'cireng-indi-member',data:{url:self.registration.scope,orderReminder:payload.kind==='order_reminder'}}));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{const url=new URL(self.registration.scope);const reminder=event.notification.data?.orderReminder===true;url.hash=reminder?'member':'member-notifications';const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(client.url.startsWith(self.registration.scope)){await client.focus();client.postMessage({type:reminder?'CI_MEMBER_ORDER_REMINDER':'CI_MEMBER_NOTIFICATIONS'});return;}}await self.clients.openWindow(url.href);})());
});