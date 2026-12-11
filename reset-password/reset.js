'use strict';
const BASE='https://lscwmlxsvmakhnzknvrr.supabase.co',KEY='sb_publishable_xP2C7pPrFpjzbo4WS-C2sw_pYi5hHph';
function timedFetch(url,options,ms){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));}
const params=new URLSearchParams(location.hash.slice(1));
let token=params.get('type')==='recovery'?params.get('access_token'):null;
history.replaceState(null,'',location.pathname);
const form=document.getElementById('reset'),message=document.getElementById('message');
if(token){form.hidden=false;message.textContent='Masukkan password baru untuk akun Anda.';}else{message.textContent='Tautan tidak valid atau kedaluwarsa. Minta tautan baru melalui halaman member.';}
form.addEventListener('submit',async e=>{e.preventDefault();if(!token)return;const d=new FormData(form);if(d.get('password')!==d.get('confirm')){message.textContent='Konfirmasi password tidak sama.';return;}const b=form.querySelector('button');b.disabled=true;try{const r=await timedFetch(BASE+'/auth/v1/user',{method:'PUT',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({password:d.get('password')}),credentials:'omit',cache:'no-store',redirect:'error'},25000);if(!r.ok)throw new Error();await timedFetch(BASE+'/auth/v1/logout',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token},credentials:'omit',cache:'no-store'},10000).catch(()=>{});token=null;form.reset();form.hidden=true;message.textContent='Password berhasil diperbarui. Silakan masuk kembali.';}catch(e){message.textContent='Password tidak dapat diperbarui. Periksa tautan atau minta tautan baru.';}finally{b.disabled=false;}});
