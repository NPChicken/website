// Separate newsletter Worker. Configure secrets and rate-limit bindings before deploying.

const SUPABASE = "https://bevemgjmcdkcbtsxezsa.supabase.co";
const PUBLIC_KEY = "sb_publishable_oOX7KHJwEIGkdiy9ZwMsgw_UlMpW6fA";
async function staffApi(request, env, reply, route) {
 const token=request.headers.get("Authorization");
 if(!token?.startsWith("Bearer ")) return reply(401,"auth");
 if(!env.SUPABASE_SERVICE_ROLE_KEY || !env.BREVO_API_KEY || !env.BREVO_LIST_ID) return reply(503,"configuration");
 const authHeaders={apikey:PUBLIC_KEY,Authorization:token};
 const userResponse=await fetch(SUPABASE+"/auth/v1/user",{headers:authHeaders});
 if(!userResponse.ok)return reply(401,"auth");
 const user=await userResponse.json();
 const membership=await fetch(SUPABASE+"/rest/v1/staff_members?select=active&user_id=eq."+encodeURIComponent(user.id)+"&active=eq.true",{headers:authHeaders});
 if(!membership.ok||!(await membership.json()).length)return reply(403,"staff");
 const serviceHeaders={apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"Content-Type":"application/json",Prefer:"return=representation"};
 const db=(path,options={})=>fetch(SUPABASE+"/rest/v1/"+path,{...options,headers:serviceHeaders});
 const brevo=(path,options={})=>fetch("https://api.brevo.com/v3/"+path,{...options,headers:{"api-key":env.BREVO_API_KEY,"Content-Type":"application/json"}});
 if(route==="/staff/stats"&&request.method==="GET"){
  const res=await brevo("contacts/lists/"+encodeURIComponent(env.BREVO_LIST_ID));
  if(!res.ok)return reply(502,"provider");
  const x=await res.json();return reply(200,{subscribers:x.totalSubscribers,blacklisted:x.totalBlacklisted});
 }
 if(route==="/staff/history"&&request.method==="GET"){
  const res=await db("newsletter_dispatches?select=id,subject,kind,status,campaign_id,created_at&order=created_at.desc&limit=50");
  if(!res.ok)return reply(502,"database");
  const rows=await res.json();
  return reply(200,{history:rows});
 }
 if(!["/staff/test","/staff/send"].includes(route)||request.method!=="POST")return reply(404,"not_found");
 if(env.NEWSLETTER_TRACKING_CONFIGURED!=="true"||!env.BREVO_SENDER_EMAIL)return reply(503,"configuration");
 if(!env.IP_LIMIT||!(await env.IP_LIMIT.limit({key:"staff:"+user.id})).success)return reply(429,"rate");
 if(!request.headers.get("Content-Type")?.startsWith("application/json"))return reply(415,"type");
 const reader=request.body?.getReader();if(!reader)return reply(400,"invalid");
 let size=0,raw="";const decoder=new TextDecoder();
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>900000){await reader.cancel();return reply(413,"size");}raw+=decoder.decode(value,{stream:true});}
 let data;try{data=JSON.parse(raw+decoder.decode());}catch{return reply(400,"invalid");}
 const kind=route==="/staff/test"?"test":"campaign";
 if(!data||typeof data.draftId!=="string"||!(/^[0-9a-f-]{36}$/i.test(data.draftId))||typeof data.revision!=="string"||typeof data.html!=="string"||!data.html.includes('{{ unsubscribe }}')||data.html.length<100)return reply(400,"invalid");
 if(kind==="campaign"&&data.confirmation!=="SKICKA")return reply(400,"confirmation");
 // Test delivery is restricted to the authenticated staff member's verified account email.
 if(kind==="test"&&(!user.email||!user.email_confirmed_at))return reply(400,"email");
 const draftRes=await db("newsletter_drafts?select=id,name,subject,preheader,updated_at&id=eq."+encodeURIComponent(data.draftId)+"&updated_at=eq."+encodeURIComponent(data.revision));
 if(!draftRes.ok)return reply(502,"database");
 const draft=(await draftRes.json())[0];
 if(!draft?.subject?.trim())return reply(409,"draft");
 // Reserve a dispatch before contacting Brevo. A failed/uncertain campaign is never retried automatically.
 const entry=await db("newsletter_dispatches",{method:"POST",body:JSON.stringify({draft_id:draft.id,draft_revision:draft.updated_at,actor_id:user.id,subject:draft.subject,kind})});
 if(!entry.ok)return reply(entry.status===409?409:502,entry.status===409?"duplicate":"database");
 const job=(await entry.json())[0];
 const update=async patch=>{const r=await db("newsletter_dispatches?id=eq."+job.id,{method:"PATCH",body:JSON.stringify(patch)});if(!r.ok)throw Error("ledger");};
 try{
  const created=await brevo("emailCampaigns",{method:"POST",body:JSON.stringify({name:"SpinRoll "+kind+" "+job.id,subject:draft.subject,previewText:draft.preheader,sender:{email:env.BREVO_SENDER_EMAIL,name:"SpinRoll UF"},htmlContent:data.html,recipients:{listIds:[Number(env.BREVO_LIST_ID)]},mirrorActive:false,utmCampaign:"SpinRoll Newsletter"})});
  if(!created.ok)throw Error("create");
  const campaign=await created.json();
  if(!Number.isSafeInteger(campaign.id))throw Error("campaign");
  await update({campaign_id:campaign.id});
  const sent=await brevo("emailCampaigns/"+campaign.id+(kind==="test"?"/sendTest":"/sendNow"),{method:"POST",...(kind==="test"?{body:JSON.stringify({emailTo:[user.email]})}:{})});
  if(!sent.ok)throw Error("send");
  await update({status:"accepted"});return reply(200,{accepted:true,campaignId:campaign.id});
 }catch{try{await update({status:"review"});}catch{}return reply(502,"review");}
}

const origins = new Set(["https://spinroll.se", "https://www.spinroll.se"]);
export default {
 async fetch(request, env) {
  const origin = request.headers.get("Origin");
  const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
  if (origins.has(origin)) Object.assign(headers,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization"});
  const reply=(status,code)=>new Response(JSON.stringify({code}),{status,headers});
  if (!origins.has(origin)) return reply(403,"origin");
  const route=new URL(request.url).pathname;
  if (request.method==="OPTIONS") return new Response(null,{status:204,headers});
  if(route.startsWith("/staff/")){try{return await staffApi(request,env,(status,value)=>new Response(JSON.stringify(typeof value==="string"?{code:value}:value),{status,headers}),route);}catch{return reply(503,"unavailable");}}
  const expo=route==="/expo/subscribe"||route==="/expo/session";
  if(!expo&&route!=="/subscribe")return reply(404,"not_found");
  if(expo){
   if(request.method!==(route==="/expo/session"?"GET":"POST"))return reply(405,"method");
   try{
    const token=request.headers.get("Authorization");
    if(!token?.startsWith("Bearer "))return reply(401,"auth");
    const authHeaders={apikey:PUBLIC_KEY,Authorization:token};
    const verified=await fetch(SUPABASE+"/auth/v1/user",{headers:authHeaders});
    if(!verified.ok)return reply(401,"auth");
    const user=await verified.json();
    if(!user.id)return reply(401,"auth");
    const membership=await fetch(SUPABASE+"/rest/v1/staff_members?select=active&user_id=eq."+encodeURIComponent(user.id)+"&active=eq.true",{headers:authHeaders});
    if(!membership.ok||!(await membership.json()).length)return reply(403,"staff");
    if(route==="/expo/session")return reply(200,"authorized");
   }catch{return reply(503,"unavailable");}
  }
  if (request.method!=="POST") return reply(405,"method");
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return reply(415,"type");
  if (!env.BREVO_API_KEY || !env.RATE_SECRET || !env.IP_LIMIT || !env.EMAIL_LIMIT || !env.GLOBAL_LIMIT ||
      !Number.isSafeInteger(Number(env.BREVO_LIST_ID)) || Number(env.BREVO_LIST_ID)<1) return reply(503,"configuration");
  try {
   const ip=request.headers.get("CF-Connecting-IP");
   if (!ip) return reply(403,"origin");
   const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(env.RATE_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
   const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
   if (!(await env.IP_LIMIT.limit({key:await digest("ip:"+ip)})).success) return reply(429,"rate");
   const reader=request.body?.getReader(); if (!reader) return reply(400,"invalid");
   let size=0, raw=""; const decoder=new TextDecoder();
   while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return reply(413,"size");}raw+=decoder.decode(value,{stream:true});}
   let data;try{data=JSON.parse(raw+decoder.decode());}catch{return reply(400,"invalid");}
   if (!data || typeof data!=="object" || data.consent!==true || data.honeypot!=="" || typeof data.email!=="string") return reply(400,"invalid");
   const email=data.email.trim();
   if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400,"invalid");
   if (!(await env.EMAIL_LIMIT.limit({key:await digest("email:"+email.toLowerCase())})).success ||
       !(await env.GLOBAL_LIMIT.limit({key:"newsletter"})).success) return reply(429,"rate");
   const apiHeaders={"api-key":env.BREVO_API_KEY,"Content-Type":"application/json"};
   // Never automatically reactivate a globally unsubscribed contact.
   const existing=await fetch("https://api.brevo.com/v3/contacts/"+encodeURIComponent(email),{headers:apiHeaders});
   if(existing.ok){
    const contact=await existing.json();
    if(contact.emailBlacklisted===true) return reply(409,"unavailable");
    if(Array.isArray(contact.listIds)&&contact.listIds.includes(Number(env.BREVO_LIST_ID))) return reply(200,"accepted");
   } else if(existing.status!==404) return reply(502,"provider");
   const response=await fetch("https://api.brevo.com/v3/contacts",{
    method:"POST",headers:{"api-key":env.BREVO_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({email,listIds:[Number(env.BREVO_LIST_ID)],updateEnabled:true,attributes:{SPINROLL_CONSENT:"newsletter-single-v1 | "+new Date().toISOString()}})
   });
   if(!response.ok){console.warn("Newsletter provider status",response.status);return reply(502,"provider");}
   return reply(200,"accepted");
  } catch {return reply(503,"unavailable");}
 }
};
