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

async function ownerStage3QA(){
 const {webcrypto}=require('node:crypto'),{chromium}=require('@playwright/test');
 const source=fs.readFileSync('worker.js','utf8');
 const worker=vm.runInNewContext(source.replace('export default ','globalThis.worker=' )+'\nworker',{URL,Response,Request,Headers,TextEncoder,crypto:webcrypto,btoa});
 const request=p=>worker.fetch(new Request('https://owner.cirengindi.com'+p),{ASSETS:{fetch:async()=>new Response('asset')}});
 const manifest=await request('/ci-owner.webmanifest');assert.equal(manifest.status,200);const m=await manifest.json();assert.equal(m.start_url,'/');assert.equal(m.display,'standalone');assert.ok(m.icons.every(i=>fs.existsSync(i.src.replace(/^\//,''))));
 const sw=await request('/ci-owner-sw.js');assert.equal(sw.status,200);assert.match(sw.headers.get('content-type'),/javascript/);const code=await sw.text();
 const listeners={},ownerNotices=[],ownerOpened=[];let focused=0;
 const owner={location:{origin:'https://owner.cirengindi.com'},addEventListener:(n,f)=>listeners[n]=f,registration:{showNotification:async(title,options)=>ownerNotices.push({title,options})},clients:{claim:async()=>{},matchAll:async()=>[{url:'https://owner.cirengindi.com/courier-task',focus:async()=>{throw Error('Must not focus courier tab')}},{url:'https://owner.cirengindi.com/',focus:async()=>{focused++}}],openWindow:async p=>ownerOpened.push(p)},skipWaiting:async()=>{}};
 vm.runInNewContext(code,{self:owner,URL});const event=async(n,data={})=>{let task;listeners[n]({...data,waitUntil:p=>task=p});await task};
 assert.equal(listeners.fetch,undefined);await event('install');await event('activate');
 await event('push',{data:{json:()=>({body:'Pesanan baru menunggu konfirmasi.',tag:'qa-owner'})}});
 assert.equal(ownerNotices[0].title,'Cireng Indi Owner');assert.equal(ownerNotices[0].options.body,'Pesanan baru menunggu konfirmasi.');assert.equal(ownerNotices[0].options.tag,'qa-owner');
 await event('notificationclick',{notification:{close(){}}});assert.equal(focused,1);
 owner.clients.matchAll=async()=>[];await event('notificationclick',{notification:{close(){}}});assert.equal(ownerOpened[0],'/');
 const pageResponse=await request('/courier-task');assert.equal(pageResponse.status,200);const html=await pageResponse.text(),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];const hash=Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(script))).toString('base64');assert.ok(pageResponse.headers.get('content-security-policy').includes("sha256-"+hash));assert.equal(pageResponse.headers.get('referrer-policy'),'no-referrer');
 const ownerResponse=await request('/');assert.ok((await ownerResponse.text()).includes('ciEnableOwnerPush'));assert.ok(ownerResponse.headers.get('content-security-policy').includes("worker-src 'self'"));
 const browser=await chromium.launch();try{for(const viewport of [{width:320,height:640},{width:768,height:1024}]){const page=await browser.newPage({viewport});const errors=[];page.on('pageerror',e=>errors.push(e.message));let response='pending',calls=0;const token='a'.repeat(64);
 await page.route('https://owner.cirengindi.com/courier-task',route=>route.fulfill({status:200,contentType:'text/html',headers:{'content-security-policy':pageResponse.headers.get('content-security-policy')},body:html}));
 await page.route('https://lscwmlxsvmakhnzknvrr.supabase.co/rest/v1/rpc/ci_respond_courier_task',async route=>{const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type','access-control-allow-methods':'POST,OPTIONS'}});const d=req.postDataJSON();assert.equal(d.p_token,token);if(d.p_response!=='view'){calls++;response=d.p_response}await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{status:response,order_number:'QA-001'}})});
 await page.goto('https://owner.cirengindi.com/courier-task#'+token);await page.getByRole('button',{name:'Terima tugas'}).waitFor();assert.equal(calls,0,'Opening link must not accept task');const layout=await page.evaluate(()=>({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth}));assert.ok(layout.s<=layout.w+1,'Courier mobile overflow');
 await page.getByRole('button',{name:viewport.width===320?'Terima tugas':'Tolak tugas'}).click();await page.getByText(viewport.width===320?'Tugas diterima. Hubungi Owner untuk detail pengiriman.':'Tugas ditolak. Owner akan menerima pembaruan.',{exact:true}).waitFor();assert.equal(calls,1);assert.equal(await page.locator('#actions').isVisible(),false);assert.deepEqual(errors,[]);
 await page.close();}}finally{await browser.close()}
 console.log('PASS Owner push worker, manifest, CSP, closed-page notification handler, courier accept/decline UI at mobile/tablet widths (mock API)');
}
ownerStage3QA().catch(e=>{console.error(e);process.exitCode=1;});

async function realtimeStage4QA(){
 const member=fs.readFileSync('index.html','utf8'),source=fs.readFileSync('worker.js','utf8'),owner=JSON.parse(source.slice(source.indexOf('const ownerHtml=')+16,source.indexOf(';\n')));
 const extract=s=>s.slice(s.indexOf('function ciConnectLive('),s.indexOf('\nlet ',s.indexOf('function ciConnectLive(')));
 const code=extract(member);assert.equal(code,extract(owner),'Owner and Member must share identical realtime behavior');
 const changes=[],states=[],sockets=[],jobs=new Map();let counter=0,now=10000,rows=[],hold=null,readCalls=0;
 const doc={hidden:false,events:{},addEventListener(n,f){this.events[n]=f},removeEventListener(n){delete this.events[n]}},win={events:{},addEventListener(n,f){this.events[n]=f},removeEventListener(n){delete this.events[n]}},nav={onLine:true};
 class Socket{constructor(){this.readyState=0;sockets.push(this);this.sent=[]}send(s){this.sent.push(JSON.parse(s))}close(){this.readyState=3;this.onclose?.()}open(){this.readyState=1;this.onopen?.()}message(o){this.onmessage?.({data:JSON.stringify(o)})}}
 const set=(fn,ms)=>{jobs.set(++counter,{fn,ms});return counter},clear=id=>jobs.delete(id),FakeDate={now:()=>now};
 const fn=new Function('WebSocket','document','window','navigator','setTimeout','clearTimeout','setInterval','clearInterval','Date',code+';return ciConnectLive;')(Socket,doc,win,nav,set,clear,set,clear,FakeDate);
 const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()};
 const client=fn({base:'https://test.invalid',key:'test',token:()=>'token',read:()=>{readCalls++;return hold||Promise.resolve(rows)},change:t=>changes.push(t),connection:(ok,s)=>states.push(s)});
 await flush();assert.ok(changes.includes('orders')&&changes.includes('catalog'),'Initial snapshot covers operational topics');
 const s=sockets[0];s.open();s.message({event:'phx_reply',ref:s.sent[0].ref,payload:{status:'ok'}});await flush();assert.ok(client.connected&&states.includes('live'));
 changes.length=0;const event=rev=>s.message({event:'postgres_changes',payload:{data:{record:{scope:'public',topic:'catalog',revision:rev}}}});event(2);event(2);event(1);assert.deepEqual(changes,['catalog'],'Ignore duplicate and out-of-order events');
 nav.onLine=false;win.events.offline();assert.equal(client.connected,false);assert.equal(states.at(-1),'offline');const before=readCalls;
 for(const j of jobs.values())if(j.ms===1000)j.fn();await flush();assert.equal(readCalls,before,'No network polling offline');
 nav.onLine=true;rows=[{scope:'owner',topic:'orders',revision:9}];changes.length=0;win.events.online();await flush();assert.equal(sockets.length,2);assert.ok(changes.includes('orders'),'Reconnect catches missed changes without reload');
 let release;hold=new Promise(r=>release=r);client.resume();client.resume();const pendingReads=readCalls;hold=null;release(rows);await flush();for(const [id,j] of [...jobs])if(j.ms===0){jobs.delete(id);j.fn()}await flush();assert.ok(readCalls>pendingReads,'Full resync requested during an active snapshot is not lost');
 client.stop();assert.ok(!win.events.online&&!win.events.offline&&!doc.events.visibilitychange,'Stop removes connection listeners');
 console.log('PASS realtime Stage 4: shared Owner/Member client, offline recovery, stale revisions, missed events and queued resync');
}
realtimeStage4QA().catch(e=>{console.error(e);process.exitCode=1;});

async function ownerHppQA(){
 const {webcrypto}=require('node:crypto'),{chromium,webkit}=require('@playwright/test');
 const source=fs.readFileSync('worker.js','utf8'),owner=JSON.parse(source.slice(source.indexOf('const ownerHtml=')+16,source.indexOf(';\n')));
 const calc=owner.slice(owner.indexOf('function hppAnalyze('),owner.indexOf('function hppCopy('));
 const {hppAnalyze,hppLineCost,hppMargin}=new Function(calc+';return {hppAnalyze,hppLineCost,hppMargin}')();
 assert.equal(hppLineCost(0.1,130),13);assert.equal(hppLineCost(0.333333,1000),334);assert.equal(hppAnalyze(18500,35),25000);assert.equal(hppAnalyze(5000,35),7000);assert.equal(hppMargin(25000,18500),'26.0%');
 const worker=vm.runInNewContext(source.replace('export default ','globalThis.worker=')+'\nworker',{URL,Response,Request,Headers,TextEncoder,crypto:webcrypto,btoa});
 const response=await worker.fetch(new Request('https://owner.cirengindi.com/'),{ASSETS:{fetch:async()=>new Response('asset')}});
 const html=await response.text(),headers={'content-security-policy':response.headers.get('content-security-policy')};
 fs.mkdirSync('qa-screenshots',{recursive:true});
 for(const engine of [chromium,webkit]){const browser=await engine.launch();try{for(const viewport of [{width:320,height:640},{width:390,height:844},{width:768,height:1024},{width:1024,height:768},{width:1366,height:900}]){
 const page=await browser.newPage({viewport,hasTouch:viewport.width<1100});page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>{window.WebSocket=class{constructor(){throw Error('Mock realtime transport')}}});
 const model={categories:[{id:'cat-1',name:'Frozen',revision:1,components:[{name:'Tepung',unit:'porsi',quantity:1,unit_price:2000},{name:'Minyak',unit:'porsi',quantity:1,unit_price:3000}]}],variants:[{id:'variant-1',product:'Cireng QA',variant:'Isi 5',category_id:'cat-1',price:9000,unit_cost:null,components:null,revision:0}],materials:[{id:'material-1',name:'Kemasan',unit:'pcs',unit_price:500}]};let saved=null,reportReads=0;
 await page.route('**/*',async route=>{const req=route.request(),url=new URL(req.url());const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,prefer','access-control-allow-methods':'GET,POST,OPTIONS'};
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
 if(url.origin==='https://owner.cirengindi.com'&&url.pathname==='/')return route.fulfill({status:200,contentType:'text/html',headers,body:html});
 if(url.pathname==='/owner-auth/refresh')return route.fulfill({status:200,json:{access_token:'qa-token',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'qa-owner'},mfa_required:false}});
 if(url.pathname.endsWith('/rpc/ci_hpp_manage')){const b=req.postDataJSON();if(b.p_action==='load')return route.fulfill({status:200,headers:cors,json:model});if(b.p_action==='recipe'){saved=b.p_data;const v=model.variants[0];assert.equal(saved.revision,v.revision);v.components=saved.components;v.revision++;v.unit_cost=v.components.reduce((s,r)=>s+hppLineCost(r.quantity,r.unit_price),0);if(saved.sale_price!=null){assert.equal(saved.expected_price,v.price);v.price=saved.sale_price}return route.fulfill({status:200,headers:cors,json:{ok:true,total:v.unit_cost,revision:v.revision}})}}
 if(url.pathname==='/rest/v1/ci_products')return route.fulfill({status:200,headers:cors,json:[{id:'qa-pos-product',name:'Cireng POS QA',active:true,base_price:30000,sort_order:0,ci_categories:{name:'Cireng',slug:'cireng-jajanan',sort_order:0,active:true},ci_product_variants:[{id:'qa-pos-variant',name:'520 gr',price:30000,stock:99,active:true,sort_order:0}]}]});
 if(url.pathname.endsWith('/rpc/ci_finance_manage')){const b=req.postDataJSON();if(b.p_action==='missing_costs')return route.fulfill({status:200,headers:cors,json:[]})}
 if(url.pathname.endsWith('/rpc/ci_finance_report')){reportReads++;return route.fulfill({status:200,headers:cors,json:{daily:[{report_date:'2026-12-19',sales:265000,gross:265000,receipts:265000,transactions:3,missing_cost:2}],expenses:[],expense_count:0,undated_receipts:0}})}
 if(url.pathname.startsWith('/rest/v1/'))return route.fulfill({status:200,headers:cors,json:[]});return route.fulfill({status:204,headers:cors});
 });
 await page.goto('https://owner.cirengindi.com/');await page.getByRole('button',{name:'HPP & Harga Jual',exact:true}).waitFor();await page.getByRole('button',{name:'Laporan',exact:true}).click();await page.getByRole('button',{name:'Unduh CSV',exact:true}).waitFor();assert.ok(reportReads>0);
 const fit=async selector=>{const result=await page.locator(selector).evaluate(n=>({scroll:n.scrollWidth,client:n.clientWidth}));assert.ok(result.scroll<=result.client+2,selector+' overflows at '+viewport.width+': '+JSON.stringify(result))};
 const aligned=async(selector)=>{const problems=await page.locator(selector).evaluateAll(groups=>groups.flatMap(g=>{const parent=g.getBoundingClientRect(),children=[...g.children].filter(n=>!n.hidden&&n.getClientRects().length).map(n=>({n,r:n.getBoundingClientRect()}));const issues=[];for(const {n,r} of children){if(r.left<parent.left-2||r.right>parent.right+2)issues.push(n.tagName+' outside '+g.className);for(const field of n.querySelectorAll('input,select')){const f=field.getBoundingClientRect();if(f.width&&(f.left<r.left-2||f.right>r.right+2))issues.push(field.type+' outside field')}}for(let i=0;i<children.length;i++)for(let j=i+1;j<children.length;j++){const a=children[i].r,b=children[j].r;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)issues.push('overlap '+g.className)}return issues}));assert.deepEqual(problems,[],engine.name()+' '+viewport.width+' '+selector)};
 await fit('.ci-finance-filter');await fit('.ci-finance-metrics');await aligned('.ci-finance-dates,.ci-finance-actions,.ci-finance-metrics');await page.screenshot({path:'qa-screenshots/Owner-finance-'+engine.name()+'-'+viewport.width+'.png'});
 assert.equal(await page.locator('#content').getByRole('button',{name:'Atur HPP',exact:true}).count(),0);assert.equal(await page.locator('#content').getByRole('button',{name:'Tutup kasir',exact:true}).count(),0);
 assert.equal(await page.locator('#nav').getByRole('button',{name:'Stok',exact:true}).count(),0);
 await page.locator('#nav').getByRole('button',{name:'HPP & Harga Jual',exact:true}).click();await page.getByLabel('Pilih produk / varian',{exact:true}).selectOption('variant-1');
 assert.equal(await page.locator('.ci-hpp-footer button').count(),1);assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.getByRole('button',{name:'Master bahan',exact:true}).count(),0);
 await page.getByLabel('Nama bahan 1',{exact:true}).fill('Tepung');await page.getByLabel('Biaya bahan 1',{exact:true}).fill('2000');await page.getByRole('button',{name:'+ Tambah bahan',exact:true}).click();
 assert.equal(await page.getByLabel('Nama bahan 1',{exact:true}).inputValue(),'Tepung');assert.equal(await page.getByLabel('Biaya bahan 1',{exact:true}).inputValue(),'2000');
 assert.equal(await page.getByLabel('Nama bahan 2',{exact:true}).evaluate(n=>document.activeElement===n),false,'Adding a row must not open the keyboard');
 if(viewport.width<=700){await page.setViewportSize({width:viewport.width,height:390});await page.getByLabel('Nama bahan 2',{exact:true}).fill('Minyak');await page.getByLabel('Nama bahan 2',{exact:true}).evaluate(n=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const rect=await page.getByLabel('Nama bahan 2',{exact:true}).evaluate(n=>{const r=n.getBoundingClientRect(),c=document.getElementById('content').getBoundingClientRect();return {top:r.top,bottom:r.bottom,visibleTop:Math.max(0,c.top),visibleBottom:Math.min(innerHeight,c.bottom)}});assert.ok(rect.top>=rect.visibleTop-2&&rect.bottom<=rect.visibleBottom+2,'HPP field clipped in short viewport '+JSON.stringify(rect));await page.setViewportSize(viewport)}else await page.getByLabel('Nama bahan 2',{exact:true}).fill('Minyak');
 assert.equal(await page.locator('.ci-hpp-footer').evaluate(n=>getComputedStyle(n).position),'static');await page.getByLabel('Biaya bahan 2',{exact:true}).fill('3000');await page.getByRole('button',{name:'+ Tambah bahan',exact:true}).click();await page.getByLabel('Nama bahan 3',{exact:true}).fill('Kemasan');await page.getByLabel('Biaya bahan 3',{exact:true}).fill('1000');await page.locator('.ci-hpp-summary strong').getByText('Rp6.000',{exact:true}).waitFor();
 await page.locator('.ci-hpp-suggestion').click();assert.equal(await page.getByLabel('Harga jual (Rp)',{exact:true}).inputValue(),'8500');await fit('.ci-hpp-workspace');await fit('.ci-hpp-components');await aligned('.ci-hpp-simple-head,.ci-hpp-row,.ci-hpp-tabs,.ci-hpp-footer');await page.screenshot({path:'qa-screenshots/Owner-HPP-'+engine.name()+'-'+viewport.width+'.png'});
 await page.getByRole('button',{name:'Simpan',exact:true}).click();await page.getByText('HPP tersimpan.',{exact:true}).waitFor();assert.equal(saved.sale_price,8500);assert.equal(model.variants[0].unit_cost,6000);assert.equal(model.variants[0].price,8500);await page.getByRole('button',{name:'HPP historis',exact:true}).click();await page.getByText('Tidak ada HPP historis yang perlu dilengkapi.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Kasir',exact:true}).click();await page.locator('.pos-group').first().click();if(viewport.width<=700)await page.locator('.pos-mobile-tabs button').nth(1).click();await page.getByLabel('Uang diterima (Rp)',{exact:true}).fill('30000');await page.getByLabel('Uang diterima (Rp)',{exact:true}).blur();const process=page.getByRole('button',{name:'Proses Transaksi',exact:true});
 const visibleAction=async()=>{await process.click({trial:true});const box=await process.evaluate(n=>{const r=n.getBoundingClientRect();const v=window.visualViewport;const at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {top:r.top,bottom:r.bottom,height:r.height,limit:v?.height||innerHeight,hit:at===n||n.contains(at)}});assert.ok(box.top>=0&&box.bottom<=box.limit+1&&box.height>=44&&box.hit,engine.name()+' POS action clipped '+JSON.stringify(box))};
 await visibleAction();await page.screenshot({path:'qa-screenshots/Owner-POS-'+engine.name()+'-'+viewport.width+'.png'});
 if(viewport.width<=700){await page.setViewportSize({width:viewport.width,height:390});await page.waitForFunction(()=>document.documentElement.classList.contains('ci-short-viewport'));await visibleAction();await page.setViewportSize(viewport);await page.waitForFunction(()=>!document.documentElement.classList.contains('ci-short-viewport'));await visibleAction()}
 assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close()}}
 console.log('PASS Owner HPP and finance: Chromium and WebKit, five viewport sizes each, no overlapping or overflowing controls (mock API)');
}
ownerHppQA().catch(e=>{console.error(e);process.exitCode=1;});
