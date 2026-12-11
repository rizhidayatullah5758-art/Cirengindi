const { chromium, webkit } = require('@playwright/test');
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const root=process.cwd(); const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{let p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(p!==root&&!p.startsWith(root+path.sep)){res.writeHead(403).end();return;}if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');if(!fs.existsSync(p)){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');fs.createReadStream(p).pipe(res);});
const catalog={categories:[{name:'Cireng & Jajanan',products:[{id:1,name:'Cireng',description:'Produk frozen',best_seller:true,variants:[{id:11,name:'520 gr',price:30000,stock:3}]}]},{name:'Frozen Food',products:[{id:2,name:'Chicken Katsu',description:'Lauk',best_seller:true,variants:[{id:21,name:'250 gr',price:28000,stock:2}]}]}]};
const profiles=[['Android-small',chromium,{width:320,height:640}],['Android',chromium,{width:360,height:800}],['iPhone',webkit,{width:390,height:844}],['iPad-portrait',webkit,{width:768,height:1024}],['iPad-landscape',webkit,{width:1024,height:768}]];
async function checkPage(page,label){const m=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,images:[...document.images].filter(i=>i.getBoundingClientRect().width>0&&i.complete&&!i.naturalWidth).map(i=>i.src)}));assert.ok(m.scroll<=m.width+1,label+' horizontal overflow '+JSON.stringify(m));assert.equal(m.images.length,0,label+' broken images '+m.images);}
async function main(){
 fs.mkdirSync('qa-screenshots',{recursive:true});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 let failed=0;
 for(const [name,engine,viewport] of profiles){
  let browser;
  try{
   browser=await engine.launch();const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1});
   const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());let orderCount=0,points=120,addresses=[],firstCheckoutId=null,checkoutReceipt=null;
   await page.route('https://lscwmlxsvmakhnzknvrr.supabase.co/**',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname.split('/cirengindi-compat')[1],m=req.method();let data={ok:true};let status=200;
    if(m==='OPTIONS'){await route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'GET,POST,DELETE,OPTIONS'}});return;}
    if(p==='/api/auth/login'||p==='/api/auth/register')data={token:'qa-test-token',refresh_token:'qa-refresh'};
    if(p==='/api/auth/forgot-password')data={message:'ok'};
    if(p==='/api/me')data={user:{id:'00000000-0000-4000-8000-000000000001',name:'QA Member',username:'qa',email:'qa@example.invalid'},points};
    if(u.pathname==='/rest/v1/notifications')data=[{id:'qa-notice',title:'Pesanan QA',body:'Pesanan sedang disiapkan.',created_at:'2026-12-01T00:00:00Z'}];
    if(u.pathname==='/rest/v1/point_ledger')data=[{delta:120,description:'Poin transaksi QA',created_at:'2026-12-01T00:00:00Z',business_code:'cireng_indi'}];
    if(p==='/api/catalog')data=catalog;
    if(p==='/api/addresses'&&m==='POST'){const a=req.postDataJSON();addresses.push({...a,id:1});}
    if(p==='/api/addresses'&&m==='GET')data={addresses};
    if(p==='/api/rewards')data={rewards:[{id:1,product_name:'Cireng',variant_name:'520 gr',points:20,stock:5}]};
    if(p==='/api/rewards/1/redeem')points-=20;
    if(u.pathname==='/rest/v1/rpc/ci_web_checkout'&&m==='POST'){const d=req.postDataJSON();assert.equal(d.p_items[0].variant_id,11);assert.equal(d.p_items[0].quantity,1);assert.equal(d.p_fulfillment,'delivery');assert.equal(d.p_address_id,1);assert.equal(d.p_points,60);if(!firstCheckoutId){firstCheckoutId=d.p_request_id;orderCount++;points-=60;checkoutReceipt={order:{order_number:'QA-001',total:0,points_spent:60,points_discount:30000}};await route.abort('failed');return;}assert.equal(d.p_request_id,firstCheckoutId);data=checkoutReceipt;}
    if(u.pathname==='/rest/v1/ci_orders'&&m==='GET')data=orderCount?[{order_number:'QA-001',status:'pending',fulfillment:'delivery',subtotal:30000,total:0,shipping_fee:0,points_spent:60,points_discount:30000}]:[];
    await route.fulfill({status,json:data,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'apikey,authorization,content-type'}});
   });
   await page.goto(origin+'/');await page.locator('button[data-slide="cireng"]').click();await page.locator('#cireng.active').waitFor();await checkPage(page,name+' homepage catalog');await page.locator('a.member-nav[href="member/"]').click();await page.locator('#login').waitFor();assert.equal(new URL(page.url()).pathname,'/member/');await checkPage(page,name+' login');await page.screenshot({path:'qa-screenshots/'+name+'-login.png'});
   await page.locator('[data-auth="register"]').click();await page.locator('#register').waitFor();await checkPage(page,name+' register');await page.locator('[data-auth="forgot"]').click();await page.locator('#forgot input').fill('qa@example.invalid');await page.locator('#forgot button').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('tautan reset'));
   await page.locator('[data-auth="login"]').click();await page.locator('#login input[name="username"]').fill('qa');await page.locator('#login input[name="password"]').fill('test12345');await page.locator('#login button').click();await page.locator('#best-sellers .best-card').first().waitFor();await checkPage(page,name+' home');await page.screenshot({path:'qa-screenshots/'+name+'-home.png'});
   await page.getByRole('button',{name:'Buka notifikasi'}).click();await page.getByText('Pesanan QA',{exact:true}).waitFor();await checkPage(page,name+' notifications');await page.screenshot({path:'qa-screenshots/'+name+'-notifications.png'});await page.locator('.bottom-tabs [data-view="catalog"]').click();await page.locator('#products .product-card').first().waitFor();await checkPage(page,name+' catalog');await page.screenshot({path:'qa-screenshots/'+name+'-catalog.png'});
   await page.locator('#search').fill('Cireng');await page.getByRole('button',{name:'Tambah Cireng 520 gr'}).click();await page.locator('#catalog [data-view="cart"]').click();await page.locator('#cart').waitFor();await page.locator('#fulfillment').selectOption('delivery');await page.locator('#add-address-link').click();await page.locator('#addresses-view').waitFor();
   await page.locator('#address-form [name="label"]').fill('Rumah QA');await page.locator('#address-form [name="receiver_name"]').fill('QA Member');await page.locator('#address-form [name="phone"]').fill('080000000000');await page.locator('#address-form [name="address"]').fill('Alamat pengujian');await page.locator('#address-form [name="is_default"]').check();await page.locator('#address-form button').click();await page.getByText('Alamat tersimpan.').waitFor();
   await page.locator('.bottom-tabs [data-view="catalog"]').click();await page.locator('#catalog [data-view="cart"]').click();await page.locator('#fulfillment').selectOption('delivery');await page.locator('#address-select').selectOption('1');await page.locator('#use-points').check();assert.match(await page.locator('#discount-estimate').innerText(),/30[.,]000/);await checkPage(page,name+' checkout');await page.screenshot({path:'qa-screenshots/'+name+'-checkout.png'});await page.locator('#order-button').click();await page.getByText('Periksa / kirim ulang pesanan',{exact:true}).waitFor();await page.locator('#order-button').click();await page.getByText('QA-001',{exact:true}).waitFor();assert.equal(orderCount,1);
   await page.locator('.bottom-tabs [data-view="rewards"]').click();await page.getByRole('button',{name:'Tukar reward'}).waitFor();await page.getByText('Poin transaksi QA',{exact:true}).waitFor();await checkPage(page,name+' rewards');await page.getByRole('button',{name:'Tukar reward'}).click();await page.waitForFunction(()=>document.querySelector('#member-points').textContent==='40');await page.locator('.bottom-tabs [data-view="profile"]').click();await page.locator('#logout').click();await page.locator('#login').waitFor();await page.locator('.back-link').click();await page.locator('.brand-header').waitFor();assert.equal(new URL(page.url()).pathname,'/');await page.locator('a.member-nav').click();await page.locator('#login').waitFor();assert.deepEqual(errors,[]);console.log('PASS '+name);
  }catch(e){failed++;console.error('FAIL '+name,e.stack);}finally{await browser?.close();}
 }
 server.close();if(failed)process.exitCode=1;
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1;});
