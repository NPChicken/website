// Newsletter drafts only: no campaign or send operations.
export function initNewsletter(db) {
 const $=id=>document.getElementById(id);
 const form=$("newsletter-form"), frame=$("newsletter-preview"), list=$("newsletter-drafts");
 let blocks=[], current=null, revision=null, dirty=false, epoch=0, busy=false, template="", templatePromise=null;
 const fields=["name","subject","preheader","edition"];
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function url(s,image=false){try{const u=new URL(s);if(u.protocol!=="https:"||u.username||u.password)return "";if(image && !(u.hostname==="spinroll.se"||u.hostname==="www.spinroll.se"||u.hostname==="bevemgjmcdkcbtsxezsa.supabase.co"&&u.pathname.startsWith("/storage/v1/object/public/news-images/")))return "";return u.href;}catch{return "";}}
 function note(s){$("newsletter-status").textContent=s;}
 function button(label,fn){const b=document.createElement("button");b.type="button";b.className="outline-button";b.textContent=label;b.addEventListener("click",fn);return b;}
 function change(){dirty=true;preview();}
 function preview(){
  $("newsletter-preview-subject").textContent="Ämne: "+($("newsletter-subject").value||"Ingen ämnesrad");
  if(!template)return;
  const rows=blocks.map(b=>{
   const t=esc(b.text).replace(/\r?\n/g,"<br>"), dark=b.dark===true, bg=dark?"#580a17":"#f2c99e", fg=dark?"#f2c99e":"#580a17";
   let content="";
   if(b.type==="heading")content='<h2 style="margin:0;font-size:30px;line-height:1.15;">'+t+'</h2>';
   if(b.type==="text")content='<p style="margin:0;font-size:16px;line-height:1.65;">'+t+'</p>';
   if(b.type==="image"&&url(b.url,true))content='<img width="528" style="display:block;width:100%;max-width:528px;height:auto;border-radius:8px;" src="'+esc(url(b.url,true))+'" alt="'+esc(b.alt)+'">';
   if(b.type==="button"&&url(b.url))content='<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="'+fg+'" style="border-radius:6px;"><a href="'+esc(url(b.url))+'" style="display:inline-block;padding:15px 24px;color:'+bg+';font-weight:bold;text-decoration:none;">'+t+' &rarr;</a></td></tr></table>';
   return content?'<tr><td class="pad" bgcolor="'+bg+'" style="padding:18px 36px;color:'+fg+';">'+content+'</td></tr>':"";
  }).join("");
  let html=template.replace(/<!-- Editable hero block -->[\s\S]*?(?=<tr><td align="center" bgcolor="#171717" style="padding:30px 24px;color:)/,()=>rows||'<tr><td bgcolor="#f2c99e" style="padding:36px;">Lägg till innehåll i redigeraren.</td></tr>');
  html=html.replace(/NYHETSBREV &nbsp; \/ &nbsp; DECEMBER 2026/,()=> "NYHETSBREV &nbsp; / &nbsp; "+esc($("newsletter-edition").value.toLocaleUpperCase("sv")));
  html=html.replace("Följ med bakom kulisserna hos SpinRoll UF.",()=>esc($("newsletter-preheader").value));
  frame.srcdoc=html;
 }
 function render(){
  const target=$("newsletter-blocks");target.replaceChildren();
  blocks.forEach((b,i)=>{
   const card=document.createElement("div");card.className="newsletter-block";
   const title=document.createElement("strong");title.textContent=(i+1)+". "+({heading:"Rubrik",text:"Brödtext",image:"Bild",button:"Länkknapp"}[b.type]||"Block");card.append(title);
   const actions=document.createElement("div");actions.className="newsletter-toolbar";
   const up=button("↑",()=>move(i,-1)),down=button("↓",()=>move(i,1));up.disabled=i===0;down.disabled=i===blocks.length-1;up.setAttribute("aria-label","Flytta upp");down.setAttribute("aria-label","Flytta ned");actions.append(up,down,button("Ta bort",()=>{blocks.splice(i,1);render();change();}));card.append(actions);
   function field(key,label,multi=false){const l=document.createElement("label"), input=document.createElement(multi?"textarea":"input");l.textContent=label;input.value=b[key]||"";input.maxLength=key==="text"?4000:1000;if(multi)input.rows=4;input.addEventListener("input",()=>{b[key]=input.value;change();});l.append(input);card.append(l);}
   if(b.type!=="image")field("text",b.type==="button"?"Knapptext":"Text",b.type==="text");
   if(b.type==="image"||b.type==="button")field("url",b.type==="image"?"Bildadress (SpinRoll eller nyhetsbilder i Supabase)":"Länk (https://)");
   if(b.type==="image")field("alt","Bildbeskrivning");
   const l=document.createElement("label"), check=document.createElement("input");check.type="checkbox";check.checked=b.dark===true;check.addEventListener("change",()=>{b.dark=check.checked;change();});l.append(check," Vinröd bakgrund");card.append(l);target.append(card);
  });preview();
 }
 function move(i,d){if(!blocks[i+d])return;[blocks[i],blocks[i+d]]=[blocks[i+d],blocks[i]];render();change();}
 function add(items){if(blocks.length+items.length>50){note("Max 50 block per nyhetsbrev.");return;}blocks.push(...items);render();change();}
 function reset(row=null){current=row?.id||null;revision=row?.updated_at||null;fields.forEach(k=>{$("newsletter-"+k).value=row?.[k]||"";});blocks=Array.isArray(row?.blocks)?structuredClone(row.blocks).filter(b=>b&&["heading","text","image","button"].includes(b.type)):[];dirty=false;render();}
 function canSwitch(){return !busy&&(!dirty||confirm("Osparade ändringar försvinner. Fortsätta?"));}
 async function load(){
  const token=epoch;const {data,error}=await db.from("newsletter_drafts").select("id,name,subject,preheader,edition,blocks,updated_at").order("updated_at",{ascending:false});
  if(token!==epoch)return;
  list.replaceChildren();if(error){$("newsletter-count").textContent="–";note("Kunde inte läsa utkast. Kontrollera SQL-migrationen och personalbehörigheten.");return;}
  $("newsletter-count").textContent=String(data.length);
  if(!data.length)list.textContent="Inga sparade utkast ännu.";
  for(const row of data){const card=document.createElement("div");card.className="newsletter-block";const title=document.createElement("strong");title.textContent=row.name;card.append(title);
   const actions=document.createElement("div");actions.className="newsletter-toolbar";actions.append(button("Redigera",()=>{if(canSwitch())reset(row);}),button("Ta bort",async()=>{if(busy||!confirm("Ta bort utkastet "+row.name+"?"))return;const t=epoch;busy=true;try{const {data,error}=await db.from("newsletter_drafts").delete().eq("id",row.id).eq("updated_at",row.updated_at).select("id");if(t!==epoch)return;if(error||!data?.length){note("Utkastet kunde inte tas bort eller har ändrats av någon annan.");return;}if(current===row.id)reset();await load();note("Utkastet har tagits bort.");}finally{if(t===epoch)busy=false;}}));card.append(actions);list.append(card);}
 }
 async function articles(){const t=epoch;const {data,error}=await db.from("news_articles").select("id,title,summary,image_path,hero_image_path").eq("published",true).order("published_at",{ascending:false});if(t!==epoch)return;const sel=$("newsletter-article");sel.replaceChildren(new Option("Välj nyhet",""));if(error){note("Publicerade nyheter kunde inte hämtas.");return;}for(const a of data){const o=new Option(a.title,a.id);o.article=a;sel.add(o);}}
 $("newsletter-import").addEventListener("click",()=>{const a=$("newsletter-article").selectedOptions[0]?.article;if(!a)return;const items=[{type:"heading",text:a.title},{type:"text",text:a.summary||""}];const path=a.hero_image_path||a.image_path;if(path)items.splice(1,0,{type:"image",url:db.storage.from("news-images").getPublicUrl(path).data.publicUrl,alt:a.title});items.push({type:"button",text:"Läs mer",url:"https://spinroll.se/nyhet.html?id="+encodeURIComponent(a.id)});add(items);});
 document.querySelectorAll("[data-newsletter-add]").forEach(b=>b.addEventListener("click",()=>add([{type:b.dataset.newsletterAdd,text:"",url:"",alt:""}])));
 fields.forEach(k=>$("newsletter-"+k).addEventListener("input",change));
 $("newsletter-new").addEventListener("click",()=>{if(canSwitch())reset();});
 for(const mode of ["mobile","desktop"])$("newsletter-"+mode).addEventListener("click",()=>{frame.style.width=mode==="mobile"?"375px":"100%";for(const m of ["mobile","desktop"])$("newsletter-"+m).setAttribute("aria-pressed",String(m===mode));});
 form.addEventListener("submit",async e=>{e.preventDefault();if(busy)return;const payload=Object.fromEntries(fields.map(k=>[k,$("newsletter-"+k).value.trim()]));if(!payload.name){note("Ange ett internt namn.");return;}payload.blocks=structuredClone(blocks);if(blocks.some(b=>b.url&&!url(b.url,b.type==="image"))){note("Kontrollera bild- och länkadresserna.");return;}const t=epoch;busy=true;const save=$("newsletter-save");save.disabled=true;const snapshot=JSON.stringify(payload);try{const q=current?db.from("newsletter_drafts").update(payload).eq("id",current).eq("updated_at",revision):db.from("newsletter_drafts").insert(payload);const {data,error}=await q.select("id,updated_at");if(t!==epoch)return;if(error||!data?.length){note("Kunde inte spara. Kontrollera behörigheten eller öppna senaste versionen av utkastet.");return;}current=data[0].id;revision=data[0].updated_at;dirty=snapshot!==JSON.stringify({...Object.fromEntries(fields.map(k=>[k,$("newsletter-"+k).value.trim()])),blocks});await load();note("Utkast sparat.");}catch{if(t===epoch)note("Nätverksfel vid sparande.");}finally{if(t===epoch){busy=false;save.disabled=false;}}});
 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
 return {open(){if(!templatePromise)templatePromise=fetch("newsletter/template.html",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.text();}).then(s=>{template=s;preview();}).catch(()=>{templatePromise=null;note("Mejlmallen kunde inte laddas.");});void load();void articles();},clear(){epoch++;busy=false;dirty=false;reset();list.replaceChildren();$("newsletter-article").replaceChildren(new Option("Välj nyhet",""));$("newsletter-count").textContent="–";$("newsletter-save").disabled=false;note("");frame.srcdoc="";}};
}
