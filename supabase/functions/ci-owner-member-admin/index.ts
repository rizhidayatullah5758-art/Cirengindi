const base=Deno.env.get("SUPABASE_URL")||"";
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const pub=Deno.env.get("SUPABASE_ANON_KEY")||"";
const origin="https://owner.cirengindi.com";
const headers={"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
function reply(data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers})}
class Failure extends Error{status:number;constructor(message:string,status=400){super(message);this.status=status}}
async function request(path:string,method="GET",body?:unknown,token=secret,key=secret){const r=await fetch(base+path,{method,headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json",Prefer:"return=representation"},body:body===undefined?undefined:JSON.stringify(body)});return {r,data:await r.json().catch(()=>null)}}
async function query(table:string,q:string){const {r,data}=await request("/rest/v1/"+table+"?"+q);if(!r.ok||!Array.isArray(data))throw new Failure("Pemeriksaan database gagal.",503);return data}
Deno.serve(async(req:Request)=>{
if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
if(req.method!=="POST")return reply({message:"Metode tidak diizinkan."},405);
if(!base||!secret||!pub)return reply({message:"Layanan belum tersedia."},503);
try{
const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];if(!token)throw new Failure("Masuk sebagai Owner.",401);
const verified=await request("/auth/v1/user","GET",undefined,token,pub);const actor=verified.data;if(!verified.r.ok||!actor?.id)throw new Failure("Sesi tidak valid.",401);
const authz=await request("/rest/v1/rpc/ci_owner_auth_status","POST",{},token,pub);
if(!authz.r.ok||authz.data?.authorized!==true||actor.email?.toLowerCase()!=="owner@cirengindi.com")throw new Failure("Akses Owner atau verifikasi dua langkah belum valid.",403);
if(Number(req.headers.get("Content-Length")||0)>16384)throw new Failure("Permintaan terlalu besar.",413);
const raw=await req.text();if(raw.length>16384)throw new Failure("Permintaan terlalu besar.",413);let body;try{body=JSON.parse(raw)}catch{body=null}if(!body||typeof body.member_id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.member_id))throw new Failure("Member tidak valid.");
const id=body.member_id, eq=encodeURIComponent(id);
if(id===actor.id)throw new Failure("Akun staf tidak dapat diubah dari menu Member.",403);
const memberships=await query("member_business_memberships","select=business_code,status&member_id=eq."+eq);
if(!memberships.some(x=>x.business_code==="cireng_indi"))throw new Failure("Member bukan bagian Cireng Indi.",403);
if((await query("staff_profiles","select=user_id&user_id=eq."+eq)).length)throw new Failure("Akun staf dilindungi.",403);
const profiles=await query("member_profiles","select=full_name,username,phone,registration_business_code&user_id=eq."+eq);const profile=profiles[0];if(!profile)throw new Failure("Profil tidak ditemukan.",404);
const shared=profile.registration_business_code!=="cireng_indi"||memberships.some(x=>x.business_code!=="cireng_indi");
if(shared)throw new Failure("Akun ini belum memiliki identitas khusus Cireng Indi. Tidak dapat dikelola dari Owner Cireng Indi.",403);
if(body.action==="details")return reply({shared:false,profile:{full_name:profile.full_name,username:profile.username,phone:profile.phone}});
if(!["profile","password","recovery"].includes(body.action))throw new Failure("Tindakan tidak valid.");

async function audit(action:string,metadata:Record<string,unknown>){const {r}=await request("/rest/v1/audit_logs","POST",{actor_user_id:actor.id,action,entity_type:"ci_member",entity_id:id,metadata:{business_code:"cireng_indi",...metadata}});if(!r.ok)throw new Failure("Pencatatan audit gagal. Tindakan dibatalkan.",503)}
if(body.action==="profile"){
const full_name=typeof body.full_name==="string"?body.full_name.trim():"",username=typeof body.username==="string"?body.username.trim().toLowerCase():"",phone=typeof body.phone==="string"?body.phone.trim():"";
if(!full_name||full_name.length>100||!/^[a-z0-9._]{4,20}$/.test(username)||phone&&!/^[+0-9 ()-]{8,25}$/.test(phone))throw new Failure("Nama, username, atau nomor HP tidak valid.");
await audit("ci_owner_member_profile_edit_requested",{fields:["full_name","username","phone"]});
const {r,data}=await request("/rest/v1/member_profiles?user_id=eq."+eq,"PATCH",{full_name,username,phone:phone||null});
if(!r.ok||!Array.isArray(data)||data.length!==1)throw new Failure(r.status===409?"Username sudah digunakan.":"Profil tidak dapat disimpan.",r.status===409?409:400);
return reply({ok:true});
}
const target=await request("/auth/v1/admin/users/"+eq);if(!target.r.ok||target.data?.id!==id)throw new Failure("Akun autentikasi tidak ditemukan.",404);
if(body.action==="recovery"){
if(!target.data.email)throw new Failure("Email akun belum tersedia.");
await audit("ci_owner_member_recovery_requested",{});
const recovered=await fetch(base+"/auth/v1/recover?redirect_to="+encodeURIComponent("https://cirengindi.com/reset-password/"),{method:"POST",headers:{apikey:pub,"Content-Type":"application/json"},body:JSON.stringify({email:target.data.email})});
if(!recovered.ok)throw new Failure(recovered.status===429?"Terlalu banyak permintaan. Coba kembali nanti.":"Email pemulihan gagal dikirim.",recovered.status===429?429:502);
return reply({ok:true});
}
const pw=body.password;if(typeof pw!=="string"||pw.length<12||new TextEncoder().encode(pw).length>72||!/[a-z]/.test(pw)||!/[A-Z]/.test(pw)||!/[0-9]/.test(pw))throw new Failure("Password minimal 12 karakter, huruf besar, huruf kecil, dan angka.");
await audit("ci_owner_member_password_reset_requested",{});
const changed=await request("/auth/v1/admin/users/"+eq,"PUT",{password:pw});
if(!changed.r.ok)throw new Failure("Password tidak dapat diperbarui.");
return reply({ok:true});
}catch(e){return reply({message:e instanceof Failure?e.message:"Layanan edit member gagal."},e instanceof Failure?e.status:500)}
});