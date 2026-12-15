/* LifeOS service worker: shows push notifications. No caching, so app updates are never delayed. */
self.addEventListener("install",function(){self.skipWaiting()});
self.addEventListener("activate",function(e){e.waitUntil(self.clients.claim())});
self.addEventListener("push",function(e){var d={};try{d=e.data.json()}catch(x){d={title:"LifeOS",body:e.data?e.data.text():""}}
e.waitUntil(self.registration.showNotification(d.title||"LifeOS",{body:d.body||"",tag:d.tag||undefined,icon:"icon.png",badge:"icon.png",data:{url:d.url||"./"}}))});
self.addEventListener("notificationclick",function(e){e.notification.close();e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(function(cs){for(var i=0;i<cs.length;i++){if("focus"in cs[i])return cs[i].focus()}return self.clients.openWindow(e.notification.data&&e.notification.data.url||"./")}))});
