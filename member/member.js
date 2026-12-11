'use strict';
const BASE='https://lscwmlxsvmakhnzknvrr.supabase.co';
const KEY='sb_publishable_xP2C7pPrFpjzbo4WS-C2sw_pYi5hHph';
const API=BASE+'/functions/v1/cirengindi-compat';
const memberHost=document.getElementById('member-root');
const integrated=!!memberHost;
const memberRoot=integrated?memberHost.attachShadow({mode:'open'}):document;
if(integrated)memberRoot.append(document.getElementById('member-template').content.cloneNode(true));
const assetPrefix=integrated?'member/assets/':'assets/';
const $=id=>memberRoot.getElementById(id);
const money=n=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n)||0);
let session=null, me=null, categories=[], addresses=[], cart=new Map(), epoch=0, checkoutUncertain=false;
let pending=new Set(), categoryFilter='', checkoutDraft=null;
const productPhotos={"cireng":"product_cireng.webp","cireng isi":"product_cireng_isi.webp","cilok":"product_cilok.webp","sempol ayam":"product_sempol.webp","tahu bakso":"product_tahu_bakso.webp","pempek ikan tenggiri":"product_pempek.webp","chicken katsu":"product_chicken_katsu.webp","nugget ayam":"product_nugget.webp","bola ayam keju":"product_bola_keju.webp","bitterballen":"product_bitterballen.webp","bakso ayam":"product_bakso_ayam.webp","ebi furai":"product_ebi.webp","baceman frozen":"product_baceman.webp","ayam ungkep":"product_ayam_ungkep.webp","dimsum crispy":"product_dimsum.webp","rollade ayam":"product_rollade.webp","kebab pisang":"product_kebab.webp","kebab daging":"product_kebab.webp","corndog":"product_corndog.webp","churros":"product_churros.webp","kentang goreng frozen":"product_kentang.webp","frozen mix platter":"product_mix.webp","jamu manjakani":"product_jamu_manis.webp","jamu komplit":"product_jamu.webp","jamu kunyit asam":"product_jamu.webp","jahe latte":"product_jahe.webp","jahe original":"product_jahe.webp","sari kacang hijau":"product_jamu.webp","puding mix":"product_puding.webp","salad jelly":"product_puding.webp","rengginang":"product_rengginang.webp"};
function photoFor(name){const key=String(name||'').trim().toLowerCase();return productPhotos[key]||productPhotos[key.replace(/ original$/,'')]||null;}
function photoNode(name){const file=photoFor(name);if(!file)return null;const img=el('img');img.src=assetPrefix+file;img.alt=String(name);img.loading='lazy';img.className='product-photo';return img;}
function status(message){$('status').textContent=message||'';$('status').hidden=!message;}
function el(tag,txt,cls){const node=document.createElement(tag);if(txt!=null)node.textContent=String(txt);if(cls)node.className=cls;return node;}
function action(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',()=>busy(b,fn));return b;}
function empty(node,message){node.replaceChildren(el('p',message));}
function sessionLost(){session=null;me=null;epoch++;cart.clear();addresses=[];categories=[];checkoutUncertain=false;checkoutDraft=null;['products','items','reward-list','orders','addresses','best-sellers','category-list','point-history'].forEach(id=>$(id).replaceChildren());$('profile-info').textContent='';$('greeting').textContent='Halo, Member';$('points').textContent='—';$('avatar-letter').textContent='M';$('cart-estimate').textContent=money(0);$('member-points').textContent='—';categoryFilter='';$('count').textContent='0';$('total').textContent=money(0);$('search').value='';$('checkout').reset();$('address-form').reset();$('app').hidden=true;$('auth').hidden=false;selectAuth('login');}
async function raw(url,{method='GET',body,token}={}){
  const headers={apikey:KEY,Accept:'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  if(body!==undefined)headers['Content-Type']='application/json';
  let response;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{response=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});}
  catch(e){throw Object.assign(new Error('Koneksi gagal. Periksa internet dan coba lagi.'),{network:true});}finally{clearTimeout(timer);}
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data){const labels={CART_EMPTY:'Keranjang kosong.',INSUFFICIENT_STOCK:'Stok berubah. Muat ulang katalog.',PRODUCT_UNAVAILABLE:'Produk tidak tersedia.',INSUFFICIENT_POINTS:'Poin tidak mencukupi.',REWARD_OUT_OF_STOCK:'Stok hadiah habis.',MEMBER_NOT_ELIGIBLE:'Akun belum dapat melakukan transaksi.',ADDRESS_REQUIRED:'Alamat pengiriman wajib dipilih.',ADDRESS_NOT_FOUND:'Alamat tidak ditemukan.',INVALID_SCHEDULE:'Jadwal tidak tersedia. Pilih jadwal lain.',INVALID_ITEMS:'Item pesanan tidak valid.',INVALID_POINTS:'Jumlah poin tidak valid.',INVALID_FULFILLMENT:'Pilih pickup atau delivery.'};const message=response.status===401?'Sesi berakhir. Masuk kembali.':labels[data?.message]||'Permintaan gagal ('+response.status+'). Periksa data atau hubungi Cireng Indi.';throw Object.assign(new Error(message),{status:response.status,code:data?.code,reason:data?.message});}
  return data;
}
let refreshJob=null;
async function refresh(){
  if(!session?.refresh_token)throw new Error('Masuk kembali.');
  const e=epoch, token=session.refresh_token;
  if(!refreshJob)refreshJob=raw(BASE+'/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:token}}).then(data=>{
    if(epoch!==e||!session)throw new Error('Sesi berubah.');
    if(!data.access_token||!data.refresh_token)throw new Error('Sesi tidak valid.');
    session={token:data.access_token,refresh_token:data.refresh_token};
  }).finally(()=>{refreshJob=null;});
  return refreshJob;
}
async function api(path,{method='GET',body,auth=true}={}){
  const e=epoch;
  if(auth&&!session)throw new Error('Silakan masuk terlebih dahulu.');
  const token=auth?session.token:undefined;
  try{return await raw(API+path,{method,body,token});}
  catch(error){
    if(!auth||error.status!==401||e!==epoch)throw error;
    try{if(session?.token===token)await refresh();if(e!==epoch||!session)throw new Error('Sesi berubah.');}
    catch(err){if(e===epoch)sessionLost();throw err;}
    // Never retry a mutation automatically.
    if(method!=='GET')throw new Error('Sesi diperbarui. Periksa hasil sebelum mengulangi tindakan.');
    return raw(API+path,{method,body,token:session.token});
  }
}
async function busy(button,fn){if(pending.size)return;pending.add(button);button.disabled=true;status('');try{await fn();}catch(e){status(e.message||'Terjadi kesalahan.');}finally{pending.delete(button);button.disabled=button.id==='order-button'&&!cart.size;}}
function bindForm(id,fn){$(id).addEventListener('submit',event=>{event.preventDefault();const form=event.currentTarget;const b=form.querySelector('button[type=submit],button:not([type])');if(b)busy(b,()=>fn(form,Object.fromEntries(new FormData(form))));});}
function selectAuth(view){['login','register','forgot'].forEach(id=>$(id).hidden=id!==view);memberRoot.querySelectorAll('[data-auth]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.auth===view)));}
memberRoot.querySelectorAll('[data-auth]').forEach(b=>b.onclick=()=>{status('');selectAuth(b.dataset.auth);});
selectAuth('login');
async function authenticate(mode,form,data){
  if(mode==='register'&&data.password!==data.password_confirmation)throw new Error('Konfirmasi password tidak sama.');
  const result=await api('/api/auth/'+mode,{method:'POST',body:data,auth:false});
  form.reset();
  if(!result.token){if(mode==='login')throw new Error('Login belum menghasilkan sesi yang valid.');selectAuth('login');status('Pendaftaran diterima. Periksa email jika diperlukan, kemudian masuk.');return;}
  epoch++;session={token:result.token,refresh_token:result.refresh_token};cart.clear();checkoutUncertain=false;checkoutDraft=null;
  try{await loadMe();}catch(e){sessionLost();throw e;}
  $('auth').hidden=true;$('app').hidden=false;
  await openView('home');
}
bindForm('login',(f,d)=>authenticate('login',f,d));
bindForm('register',(f,d)=>authenticate('register',f,d));
bindForm('forgot',async(f,d)=>{await api('/api/auth/forgot-password',{method:'POST',body:d,auth:false});f.reset();status('Jika email terdaftar, tautan reset password akan dikirim.');});
async function loadMe(){const e=epoch;const data=await api('/api/me');if(e!==epoch)return;me=data;$('greeting').textContent='Halo, '+(data.user?.name||'Member');$('points').textContent=Number.isFinite(data.points)?data.points:'—';$('member-points').textContent=$('points').textContent;$('profile-info').textContent=[data.user?.name,data.user?.username,data.user?.email,data.user?.phone].filter(Boolean).join('\n');$('avatar-letter').textContent=String(data.user?.name||'M').trim().charAt(0).toUpperCase()||'M';}
$('refresh').onclick=()=>busy($('refresh'),async()=>{await loadMe();await loadRewards();await loadPointHistory();});
async function openView(name){window.scrollTo(0,0);memberRoot.querySelectorAll('.view').forEach(v=>v.hidden=v.id!==name);memberRoot.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.view===name||(name==='cart'&&b.dataset.view==='catalog')||((name==='history'||name==='addresses-view')&&b.dataset.view==='profile'))));if(name==='home'||name==='catalog')await loadCatalog();if(name==='cart'){renderCart();updateFulfillment();await loadAddresses();if(!checkoutDraft){await loadMe();renderCart();}}if(name==='rewards'){await loadMe();await loadRewards();await loadPointHistory();}if(name==='history')await loadOrders();if(name==='addresses-view')await loadAddresses();}
memberRoot.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>busy(b,()=>openView(b.dataset.view)));
async function loadCatalog(){const e=epoch;const result=await api('/api/catalog',{auth:false});if(e!==epoch)return;categories=result.categories||[];renderCategories();renderCatalog();renderBest();}
function renderCategories(){
 const node=$('category-list');node.replaceChildren();
 if(categoryFilter&&!categories.some(c=>c.name===categoryFilter))categoryFilter='';
 for(const name of ['',...categories.map(c=>c.name)]){const b=el('button',name||'Semua');b.type='button';b.setAttribute('aria-current',String(name===categoryFilter));b.onclick=()=>{categoryFilter=name;renderCategories();renderCatalog();};node.append(b);}
}
function addVariant(p,v){if(checkoutDraft)throw new Error('Selesaikan pemeriksaan pesanan sebelumnya di keranjang.');const id=Number(v.id);if(!Number.isSafeInteger(id)||id<=0)throw new Error('Varian tidak tersedia.');const quantity=(cart.get(id)?.quantity||0)+1;if(quantity>Math.min(100,Number(v.stock)))throw new Error('Jumlah melebihi stok.');cart.set(id,{id,name:p.name+' — '+v.name,price:Number(v.price),quantity,stock:Number(v.stock)});renderCart();status('Produk ditambahkan ke keranjang.');}
function productCard(p){const card=el('article',null,'product-card');const img=photoNode(p.name);if(img)card.append(img);else card.classList.add('no-photo');const details=el('div',null,'product-detail');details.append(el('h3',p.name),el('p',p.description||''));for(const v of p.variants||[]){const line=el('div',null,'variant-row');const info=el('div');info.append(el('strong',v.name+' · '+money(v.price)),el('small','Stok '+v.stock));const b=action('+',()=>addVariant(p,v));b.setAttribute('aria-label','Tambah '+p.name+' '+v.name);b.disabled=!(Number(v.stock)>0&&Number(v.id)>0);line.append(info,b);details.append(line);}card.append(details);return card;}
function renderCatalog(){const node=$('products');node.replaceChildren();const query=$('search').value.trim().toLowerCase();let count=0;for(const cat of categories){if(categoryFilter&&cat.name!==categoryFilter)continue;let rows=[];for(const p of cat.products||[]){if(query&&!String(p.name).toLowerCase().includes(query))continue;rows.push(productCard(p));count++;}if(rows.length)node.append(el('h3',cat.name,'category-title'),...rows);}if(!count)empty(node,'Produk tidak ditemukan.');}
function renderBest(){const node=$('best-sellers');node.replaceChildren();const products=categories.flatMap(c=>c.products||[]).filter(p=>p.best_seller).slice(0,6);for(const p of products){const card=el('article',null,'best-card');const img=photoNode(p.name);if(img)card.append(img);card.append(el('strong',p.name));const prices=(p.variants||[]).map(v=>Number(v.price)).filter(Number.isFinite);if(prices.length)card.append(el('small','Mulai '+money(Math.min(...prices))));card.append(action('Lihat produk',async()=>{categoryFilter='';$('search').value=p.name;await openView('catalog');}));node.append(card);}if(!products.length)empty(node,'Belum ada produk best seller.');}
$('search').addEventListener('input',renderCatalog);
function renderCart(){const node=$('items');node.replaceChildren();let total=0,count=0;for(const item of cart.values()){total+=item.price*item.quantity;count+=item.quantity;const row=el('article',null,'entry');row.append(el('strong',item.name),el('p',item.quantity+' × '+money(item.price)),action('Kurangi 1',()=>{if(--item.quantity<=0)cart.delete(item.id);renderCart();}),action('Tambah 1',()=>{if(item.quantity>=Math.min(100,item.stock))throw new Error('Jumlah melebihi stok.');item.quantity++;renderCart();}),action('Hapus',()=>{cart.delete(item.id);renderCart();}));node.append(row);}$('count').textContent=count;$('total').textContent=money(total);$('cart-estimate').textContent=money(total);$('order-button').disabled=!count;$('order-button').textContent=checkoutDraft?'Periksa / kirim ulang pesanan':'Buat pesanan COD';if(!count)empty(node,'Keranjang masih kosong.');node.querySelectorAll('button').forEach(b=>b.disabled=!!checkoutDraft);$('checkout').querySelectorAll('input,select,textarea').forEach(x=>x.disabled=!!checkoutDraft);updateFulfillment();updateDiscount();}
async function loadAddresses(){const e=epoch;const r=await api('/api/addresses');if(e!==epoch)return;addresses=r.addresses||[];const node=$('addresses'),sel=$('address-select');const selected=sel.value;node.replaceChildren();sel.replaceChildren(new Option('Pilih alamat',''));for(const a of addresses){const id=Number(a.id);if(!Number.isSafeInteger(id)||id<=0)continue;const row=el('article',null,'entry');row.append(el('strong',a.label),el('p',[a.receiver_name,a.phone,a.address].filter(Boolean).join(' · ')),action('Hapus alamat',async()=>{if(!confirm('Hapus alamat ini?'))return;await api('/api/addresses/'+id,{method:'DELETE'});await loadAddresses();}));node.append(row);sel.add(new Option(a.label+' — '+a.address,String(id)));}if(selected&&[...sel.options].some(o=>o.value===selected))sel.value=selected;else{const preferred=addresses.find(a=>a.is_default);if(preferred)sel.value=String(preferred.id);}if(!node.children.length)empty(node,'Belum ada alamat.');updateFulfillment();}
memberRoot.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(checkoutDraft)return status('Selesaikan pesanan sebelumnya di keranjang.');$('fulfillment').value=b.dataset.mode;updateFulfillment();});
function updateFulfillment(){memberRoot.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===$('fulfillment').value)));const delivery=$('fulfillment').value==='delivery';$('address-label').hidden=!delivery;$('address-select').required=delivery;$('address-select').disabled=!delivery||!!checkoutDraft;$('address-select').required=delivery&&!checkoutDraft;$('add-address-link').hidden=!!checkoutDraft||!delivery||addresses.length>0;$('address-hint').hidden=!delivery||addresses.length>0;}
$('fulfillment').onchange=updateFulfillment;
bindForm('address-form',async(f,d)=>{d.is_default=f.elements.is_default.checked;await api('/api/addresses',{method:'POST',body:d});f.reset();await loadAddresses();status('Alamat tersimpan.');});
function validSchedule(value,fulfillment){if(!value)return null;const dt=new Date(value+':00+08:00'),now=Date.now();if(!Number.isFinite(+dt)||+dt<now||+dt>now+20*86400000)throw new Error('Jadwal harus di masa depan, maksimal 20 hari.');const time=value.slice(11,16);if(fulfillment==='delivery'&&(time<'06:00'||time>'19:00'))throw new Error('Jadwal delivery 06.00–19.00 WITA.');return dt.toISOString();}
function cartSubtotal(){return [...cart.values()].reduce((sum,i)=>sum+i.price*i.quantity,0);}
function pointsForCheckout(){return $('use-points').checked?Math.max(0,Math.min(1000000,Math.floor(Number(me?.points)||0),Math.floor(cartSubtotal()/500))):0;}
function updateDiscount(){const max=Math.max(0,Math.min(1000000,Math.floor(Number(me?.points)||0),Math.floor(cartSubtotal()/500)));const points=checkoutDraft?.p_points??pointsForCheckout();$('checkout-balance').textContent=(Number(me?.points)||0)+' poin tersedia · maksimal '+max+' poin untuk pesanan ini';$('use-points').disabled=!!checkoutDraft||max===0;$('discount-estimate').textContent=money(points*500);$('net-estimate').textContent=money(Math.max(0,cartSubtotal()-points*500));}
$('use-points').onchange=updateDiscount;
function uuid(){if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();const b=globalThis.crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
async function rest(path,{method='GET',body}={}){if(!session)throw new Error('Silakan masuk terlebih dahulu.');const e=epoch;const token=session.token;try{return await raw(BASE+'/rest/v1/'+path,{method,body,token});}catch(err){if(err.status!==401||e!==epoch)throw err;if(session?.token===token)await refresh();if(e!==epoch||!session)throw err;return raw(BASE+'/rest/v1/'+path,{method,body,token:session.token});}}
bindForm('checkout',async(f,d)=>{
 if(!cart.size)throw new Error('Keranjang kosong.');
 if(!checkoutDraft){
  if(d.fulfillment==='delivery'&&!addresses.some(a=>String(a.id)===d.address_id))throw new Error('Pilih alamat pengiriman.');
  const chosen=pointsForCheckout(),scheduled=validSchedule(d.scheduled_at,d.fulfillment);
  if(!confirm('Kirim pesanan COD dengan estimasi '+money(cartSubtotal()-chosen*500)+'?'))return;
  checkoutDraft={p_request_id:uuid(),p_items:[...cart.values()].map(i=>({variant_id:i.id,quantity:i.quantity})),p_fulfillment:d.fulfillment,p_scheduled_at:scheduled,p_notes:d.notes||'',p_address_id:d.fulfillment==='delivery'?Number(d.address_id):null,p_points:chosen};
 }
 const e=epoch;let r;
 try{r=await rest('rpc/ci_web_checkout',{method:'POST',body:checkoutDraft});}
 catch(err){
  if(e!==epoch)return;
  if(err.code==='P0001'&&['INSUFFICIENT_POINTS','INSUFFICIENT_STOCK','PRODUCT_UNAVAILABLE','INVALID_SCHEDULE','INVALID_ITEMS','INVALID_POINTS','INVALID_FULFILLMENT','ADDRESS_REQUIRED','ADDRESS_NOT_FOUND','MEMBER_NOT_ELIGIBLE','CART_EMPTY'].includes(err.reason)){
   checkoutDraft=null;checkoutUncertain=false;renderCart();throw err;
  }
  checkoutUncertain=true;renderCart();throw new Error('Status pesanan belum pasti. Tekan Periksa / kirim ulang pesanan untuk menggunakan ID yang sama tanpa membuat pesanan ganda. Jangan tutup halaman.');
 }
 if(e!==epoch)return;
 if(!r.order?.order_number){checkoutUncertain=true;renderCart();throw new Error('Respons belum lengkap. Gunakan tombol Periksa / kirim ulang pesanan.');}
 checkoutDraft=null;checkoutUncertain=false;cart.clear();f.reset();updateFulfillment();renderCart();
 status('Pesanan '+r.order.order_number+' berhasil dibuat. Total COD '+money(r.order.total)+'.');
 try{await loadMe();}catch(err){/* Order is committed; do not report a checkout failure. */}
 try{await openView('history');}catch(err){status('Pesanan '+r.order.order_number+' berhasil dibuat. Riwayat belum dapat dimuat.');}
});
async function loadRewards(){const e=epoch;const r=await api('/api/rewards',{auth:false});if(e!==epoch)return;const node=$('reward-list');node.replaceChildren();for(const reward of r.rewards||[]){const id=Number(reward.id);const card=el('article',null,'entry');const img=photoNode(reward.product_name);if(img)card.append(img);card.append(el('h3',reward.product_name),el('p',reward.variant_name+' · '+reward.points+' poin · '+(reward.stock==null?'Tersedia':'Stok '+reward.stock)));const b=action('Tukar reward',async()=>{if(!confirm('Tukar '+reward.points+' poin?'))return;try{await api('/api/rewards/'+id+'/redeem',{method:'POST'});}catch(e){throw new Error('Penukaran belum dapat dipastikan. Periksa saldo sebelum mencoba kembali.');}status('Reward berhasil ditukar.');await loadMe();await loadRewards();await loadPointHistory();});b.disabled=!(id>0&&(reward.stock==null||Number(reward.stock)>0)&&Number(me?.points)>=Number(reward.points));card.append(b);node.append(card);}if(!node.children.length)empty(node,'Belum ada reward aktif.');}
async function loadOrders(){const e=epoch,uid=me?.user?.id;if(!uid)throw new Error('Sesi member tidak lengkap.');const q=new URLSearchParams({select:'order_number,status,fulfillment,scheduled_at,subtotal,total,shipping_fee,points_spent,points_discount',member_id:'eq.'+uid,order:'created_at.desc',limit:'100'});const rows=await rest('ci_orders?'+q);if(e!==epoch)return;const node=$('orders');node.replaceChildren();const names={pending:'Pesanan diterima',processing:'Diproses',shipped:'Dikirim',completed:'Selesai',cancelled:'Dibatalkan'};for(const o of rows||[]){const card=el('article',null,'entry');card.append(el('strong',o.order_number),el('p',(names[o.status]||o.status)+' · '+o.fulfillment+' · '+money(o.total)),el('p','Subtotal produk '+money(o.subtotal)));if(o.points_spent>0)card.append(el('p','Potongan '+o.points_spent+' poin ('+money(o.points_discount)+')'));card.append(el('p',o.scheduled_at?new Date(o.scheduled_at).toLocaleString('id-ID',{timeZone:'Asia/Makassar'})+' WITA':'Tanpa jadwal khusus'));node.append(card);}if(!node.children.length)empty(node,'Belum ada pesanan.');}
$('logout').onclick=()=>busy($('logout'),async()=>{if(checkoutDraft)throw new Error('Selesaikan pemeriksaan pesanan di keranjang sebelum keluar.');try{await api('/api/auth/logout',{method:'POST'});}finally{sessionLost();status('Anda telah keluar.');}});

async function loadPointHistory(){const node=$('point-history'),e=epoch;node.replaceChildren(el('p','Memuat riwayat poin…'));const uid=me?.user?.id;if(!uid){empty(node,'Riwayat poin belum tersedia untuk sesi ini.');return;}const query=new URLSearchParams({select:'delta,description,created_at,business_code',member_id:'eq.'+uid,order:'created_at.desc',limit:'30'});try{const rows=await raw(BASE+'/rest/v1/point_ledger?'+query,{token:session.token});if(e!==epoch)return;if(!Array.isArray(rows)||!rows.length){empty(node,'Belum ada riwayat poin.');return;}node.replaceChildren();for(const r of rows){const row=el('div',null,'point-row');const info=el('div');const date=new Date(r.created_at);info.append(el('strong',r.description||'Perubahan poin'),el('small',Number.isFinite(+date)?date.toLocaleDateString('id-ID',{timeZone:'Asia/Makassar'}):'—'));if(r.business_code&&r.business_code!=='cireng_indi')info.append(el('small','Program: '+r.business_code));row.append(info,el('strong',(r.delta>0?'+':'')+r.delta+' poin'));node.append(row);}}catch(err){if(e===epoch)empty(node,'Riwayat belum dapat dimuat. Coba muat ulang saldo.');}}

// Root website integration: same document, no navigation to /member/.
if(integrated){
 const publicSite=document.getElementById('public-site');
 let lastPublicHash=location.hash&&location.hash!=='#member'?location.hash:'#tentang';
 function syncSite(){const active=location.hash==='#member';memberHost.hidden=!active;publicSite.hidden=active;document.body.classList.toggle('member-open',active);if(!active){lastPublicHash=location.hash||'#tentang';}window.scrollTo(0,0);}
 document.querySelectorAll('[data-open-member]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();if(location.hash!=='#member')location.hash='member';else syncSite();}));
 memberRoot.querySelectorAll('[data-close-member]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();location.hash=lastPublicHash||'#tentang';}));
 memberRoot.querySelectorAll('a[href="#reward-list"]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();$('reward-list').scrollIntoView({block:'start',behavior:'smooth'});}));
 window.addEventListener('hashchange',syncSite);syncSite();
}
