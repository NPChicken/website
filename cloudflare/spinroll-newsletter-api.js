// Separate newsletter Worker. Configure secrets and rate-limit bindings before deploying.
const origins = new Set(["https://spinroll.se", "https://www.spinroll.se"]);
export default {
 async fetch(request, env) {
  const origin = request.headers.get("Origin");
  const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
  if (origins.has(origin)) Object.assign(headers,{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"});
  const reply=(status,code)=>new Response(JSON.stringify({code}),{status,headers});
  if (!origins.has(origin)) return reply(403,"origin");
  if (new URL(request.url).pathname !== "/subscribe") return reply(404,"not_found");
  if (request.method==="OPTIONS") return new Response(null,{status:204,headers});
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
