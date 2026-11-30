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
      !Number.isSafeInteger(Number(env.BREVO_LIST_ID)) || Number(env.BREVO_LIST_ID)<1 ||
      !Number.isSafeInteger(Number(env.BREVO_TEMPLATE_ID)) || Number(env.BREVO_TEMPLATE_ID)<1) return reply(503,"configuration");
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
   const response=await fetch("https://api.brevo.com/v3/contacts/doubleOptinConfirmation",{
    method:"POST",headers:{"api-key":env.BREVO_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({email,includeListIds:[Number(env.BREVO_LIST_ID)],templateId:Number(env.BREVO_TEMPLATE_ID),redirectionUrl:"https://spinroll.se/",contactPixelTrackingConsent:false,attributes:{SPINROLL_CONSENT:"newsletter-v1 | "+new Date().toISOString()}})
   });
   if(!response.ok){console.warn("Newsletter provider status",response.status);return reply(502,"provider");}
   return reply(200,"accepted");
  } catch {return reply(503,"unavailable");}
 }
};
