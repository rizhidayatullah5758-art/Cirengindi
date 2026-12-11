const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const handlers={},notices=[],messages=[],opened=[];
const self={addEventListener:(n,f)=>handlers[n]=f,registration:{scope:'https://cirengindi.com/',showNotification:async(title,options)=>notices.push({title,options})},clients:{claim:async()=>{},matchAll:async()=>[{url:'https://cirengindi.com/',focus:async()=>{},postMessage:x=>messages.push(x)}],openWindow:async url=>opened.push(url)},skipWaiting:async()=>{}};
vm.runInNewContext(fs.readFileSync('ci-member-sw.js','utf8'),{self,URL});
async function fire(name,extra={}){let task;handlers[name]({...extra,waitUntil:p=>{task=p;}});await task;}
(async()=>{
 assert.equal(handlers.fetch,undefined,'Must not intercept public website requests');
 await fire('install');await fire('activate');
 await fire('push',{data:{json:()=>({body:'Pesanan selesai',tag:'qa-1'})}});
 assert.equal(notices[0].title,'Cireng Indi Member');assert.equal(notices[0].options.body,'Pesanan selesai');
 await fire('push',{data:{json:()=>{throw Error('bad payload');}}});assert.match(notices[1].options.body,/informasi baru/);
 await fire('notificationclick',{notification:{close:()=>{}}});assert.equal(messages[0].type,'CI_MEMBER_NOTIFICATIONS');assert.equal(opened.length,0);
 self.clients.matchAll=async()=>[];await fire('notificationclick',{notification:{close:()=>{}}});assert.equal(opened[0],'https://cirengindi.com/#member-notifications');
 const m=JSON.parse(fs.readFileSync('ci-member.webmanifest','utf8'));assert.equal(m.start_url,'/#member');assert.equal(m.scope,'/');assert.ok(m.icons.every(i=>fs.existsSync(i.src.replace(/^\//,''))));
 console.log('PASS service worker: no fetch interception, notification payload, malformed payload, reuse existing tab, deep link, manifest icons');
})().catch(e=>{console.error(e);process.exitCode=1;});
