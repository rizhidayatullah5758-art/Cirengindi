'use strict';
const PUSH_API=BASE+'/functions/v1/ci-web-push';
let pushRegistration=null,pushReady=null,pushOwner=null;
const pushSupported=()=>window.isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
function showPushMessage(msg){$('push-state').textContent=msg;}
if(pushSupported()){
 pushReady=navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(reg=>{pushRegistration=reg;return reg;}).catch(()=>null);
}else showPushMessage('Push belum tersedia di browser ini. Pada iPhone/iPad, buka melalui Safari lalu Tambahkan ke Layar Utama (iOS/iPadOS 16.4+).');
function fromB64(s){const p=s+'='.repeat((4-s.length%4)%4);return Uint8Array.from(atob(p.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));}
async function pushCall(path,body){if(!session)throw Error('Masuk dulu ke akun Member.');return raw(PUSH_API+'/'+path,{method:body?'POST':'GET',body,token:session.token});}
async function syncPushUI(){if(!pushSupported())return;const reg=await pushReady;if(!reg){showPushMessage('Service worker belum siap. Coba muat ulang.');return;}const sub=await reg.pushManager.getSubscription();if(Notification.permission==='denied'){showPushMessage('Izin notifikasi diblokir. Ubah melalui pengaturan browser/perangkat.');return;}showPushMessage(sub&&pushOwner===me?.user?.id?'Notifikasi aktif untuk akun ini.':'Tekan Aktifkan untuk menghubungkan notifikasi ke akun ini.');}
async function activatePush(){
 if(!pushSupported())throw Error('Browser ini belum mendukung push. Untuk iPhone/iPad, tambahkan halaman Member ke Layar Utama.');
 // Permission prompt must run immediately from the user gesture, especially on iOS.
 const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Izin notifikasi belum diberikan.');
 const reg=await pushReady;if(!reg)throw Error('Service worker tidak dapat dimuat.');
 const k=await pushCall('public-key');if(!k.public_key)throw Error('Kunci notifikasi belum tersedia.');
 let sub=await reg.pushManager.getSubscription();
 if(sub){const old=sub.options?.applicationServerKey;if(old){const a=new Uint8Array(old),b=fromB64(k.public_key);if(a.length!==b.length||a.some((v,i)=>v!==b[i])){await sub.unsubscribe();sub=null;}}}
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:fromB64(k.public_key)});
 await pushCall('register',sub.toJSON());pushOwner=me?.user?.id||null;showPushMessage('Notifikasi aktif. Pesan uji masuk dalam antrean pengiriman.');status('Notifikasi push berhasil didaftarkan.');
}
async function deactivatePush(silent=false){if(!pushSupported())return;const reg=await pushReady;if(!reg)return;const sub=await reg.pushManager.getSubscription();if(sub){let removed=false;try{await pushCall('remove',{endpoint:sub.endpoint});removed=true;}catch{}const unsubscribed=await sub.unsubscribe().catch(()=>false);if(!removed&&!unsubscribed&&!silent)throw Error('Tidak dapat menonaktifkan langganan. Coba lagi.');}pushOwner=null;showPushMessage('Notifikasi perangkat dinonaktifkan.');if(!silent)status('Notifikasi dinonaktifkan.');}
$('enable-push').onclick=()=>busy($('enable-push'),activatePush);
$('disable-push').onclick=()=>busy($('disable-push'),()=>deactivatePush());
async function loadNotifications(){const node=$('notifications-list'),uid=me?.user?.id,e=epoch;node.replaceChildren(el('p','Memuat notifikasi…'));if(!uid)return;const q=new URLSearchParams({select:'id,title,body,created_at,read_at',user_id:'eq.'+uid,business_code:'eq.cireng_indi',order:'created_at.desc',limit:'50'});try{const rows=await rest('notifications?'+q);if(e!==epoch)return;node.replaceChildren();for(const n of rows||[]){const card=el('article',null,'entry');card.append(el('strong',n.title),el('p',n.body),el('small',new Date(n.created_at).toLocaleString('id-ID',{timeZone:'Asia/Makassar'})+' WITA'));node.append(card);}if(!node.children.length)empty(node,'Belum ada notifikasi.');}catch(err){if(e===epoch)empty(node,'Notifikasi belum dapat dimuat. Coba lagi.');}await syncPushUI();}
