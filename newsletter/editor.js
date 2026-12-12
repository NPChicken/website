// Newsletter drafts and authenticated campaign requests.
export function initNewsletter(db) {
 const $=id=>document.getElementById(id);
 const form=$("newsletter-form"), frame=$("newsletter-preview"), list=$("newsletter-drafts");
 const expanded = new WeakMap();
 let renderedHtml="", previewMode="desktop", drag=null, uploadCount=0, library=[], blocks=[], current=null, revision=null, dirty=false, epoch=0, busy=false, template="", templatePromise=null;
 const fields=["name","subject","preheader","edition"];
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 function url(s,image=false){try{const u=new URL(s);if(u.protocol!=="https:"||u.username||u.password)return "";if(image && !(u.hostname==="spinroll.se"||u.hostname==="www.spinroll.se"||u.hostname==="bevemgjmcdkcbtsxezsa.supabase.co"&&u.pathname.startsWith("/storage/v1/object/public/news-images/")))return "";return u.href;}catch{return "";}}
 function note(s){$("newsletter-status").textContent=s;}
 function button(label,fn){const b=document.createElement("button");b.type="button";b.className="outline-button";b.textContent=label;b.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();try{const result=fn();if(result?.catch)result.catch(actionError);}catch(error){actionError(error);}});return b;}
 function actionError(error){console.error("Newsletter editor:",error);note("Åtgärden kunde inte slutföras: "+(error.message||"Okänt fel"));}
 function reveal(node){if(node){node.scrollIntoView({block:"nearest"});const input=node.querySelector("textarea, input:not([type=checkbox]):not([type=file])");if(input)input.focus({preventScroll:true});}}
 function change(){dirty=true;preview();}
 function preview(){
  $("newsletter-preview-subject").textContent="Ämne: "+($("newsletter-subject").value||"Ingen ämnesrad");
  if(!template)return;
  const rows=blocks.map(section=>{
   const bg=palette(section), fg=["#580a17","#171717"].includes(bg)?"#f2c99e":"#580a17";
   const tone=c=>({"#580a17":"wine","#f2c99e":"peach","#171717":"black","#ffffff":"white"})[c];
   const padding=num(section.padding,18,0,48), gap=num(section.gap,12,0,40);
   const layout=section.layout==="columns"?"columns":"stack";
   function content(b,width){
    const align=["left","center","right"].includes(b.align)?b.align:"left";
    const t=esc(b.text).replace(/\r?\n/g,"<br>"), size=num(b.size,b.type==="heading"?30:16,12,48);
    const font=(b.bold?"font-weight:bold;":"")+(b.italic?"font-style:italic;":"");
    let inner="";
    if(b.type==="heading")inner='<h2 class="sr-fg-'+tone(fg)+'" style="color:'+fg+';margin:0;font-size:'+size+'px;line-height:1.15;'+font+'">'+t+'</h2>';
    if(b.type==="text")inner=b.list?'<ul class="sr-fg-'+tone(fg)+'" style="color:'+fg+';display:inline-block;text-align:left;margin:0;padding-left:22px;font-size:'+size+'px;'+font+'">'+String(b.text||"").split(/\r?\n/).filter(Boolean).map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul>':'<p class="sr-fg-'+tone(fg)+'" style="color:'+fg+';margin:0;font-size:'+size+'px;line-height:1.65;'+font+'">'+t+'</p>';
    if(b.type==="image"&&url(b.url,true)){const w=Math.round(width*num(b.width,100,20,100)/100);inner='<img width="'+w+'" style="display:inline-block;vertical-align:middle;width:'+w+'px;max-width:100%;height:auto;border-radius:'+num(b.radius,8,0,24)+'px;" src="'+esc(url(b.url,true))+'" alt="'+esc(b.alt)+'">';}
    if(b.type==="button"&&url(b.url))inner='<table role="presentation" align="'+align+'" cellspacing="0" cellpadding="0"><tr><td class="sr-bg-'+tone(fg)+'" bgcolor="'+fg+'" style="background-color:'+fg+';color:'+bg+';border-radius:'+num(b.radius,6,0,24)+'px;"><a class="sr-fg-'+tone(bg)+'" href="'+esc(url(b.url))+'" style="display:inline-block;padding:15px 24px;color:'+bg+' !important;font-size:16px;line-height:1.3;font-weight:bold;text-decoration:none;">'+t+' &rarr;</a></td></tr></table>';
    if(b.type==="divider")inner='<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="border-top:1px solid '+fg+';font-size:0;line-height:0;">&nbsp;</td></tr></table>';
    if(b.type==="space")inner='<div style="height:'+num(b.size,20,0,48)+'px;line-height:'+num(b.size,20,0,48)+'px;">&nbsp;</div>';
    return inner?'<tr><td class="sr-fg-'+tone(fg)+'" align="'+align+'" style="text-align:'+align+';color:'+fg+';padding:0 0 '+gap+'px;">'+inner+'</td></tr>':"";
   }
   const width=600-padding*2;
   const cols=layout==="columns"?[section.items.filter(b=>String(b.col)!=="1"),section.items.filter(b=>String(b.col)==="1")]:[section.items];
   const cells=cols.map((items,i)=>'<td '+(layout==="columns"?'class="newsletter-column" width="50%" ':'')+'valign="top" style="'+(layout==="columns"?(i?'padding-left:8px;':'padding-right:8px;'):'')+'"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">'+items.map(b=>content(b,layout==="columns"?Math.floor(width/2)-8:width)).join("")+'</table></td>').join("");
   return '<tr><td class="sr-bg-'+tone(bg)+' sr-fg-'+tone(fg)+'" bgcolor="'+bg+'" style="background-color:'+bg+';padding:'+padding+'px;color:'+fg+';"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>'+cells+'</tr></table></td></tr>';
  }).join("");
  const startMarker="<!-- NEWSLETTER_CONTENT_START -->",endMarker="<!-- NEWSLETTER_CONTENT_END -->";
  const start=template.indexOf(startMarker),end=template.indexOf(endMarker);
  if(start<0||end<start+startMarker.length){renderedHtml="";frame.srcdoc="";note("Mejlmallen är inkompatibel med redigeraren. Uppdatera sidan innan utskick.");return;}
  let html=template.slice(0,start)+(rows||'<tr><td bgcolor="#f2c99e" style="padding:36px;">Lägg till innehåll i redigeraren.</td></tr>')+template.slice(end+endMarker.length);
  html=html.replace(/NYHETSBREV &nbsp; \/ &nbsp; DECEMBER 2026/,()=> "NYHETSBREV &nbsp; / &nbsp; "+esc($("newsletter-edition").value.toLocaleUpperCase("sv")));
  html=html.replace("Följ med bakom kulisserna hos SpinRoll UF.",()=>esc($("newsletter-preheader").value));
  html=html.replace("</head>","<style>@media only screen and (max-width:480px){.newsletter-column{display:block!important;width:100%!important;padding:0!important}}</style></head>");
  renderedHtml=html;
  frame.srcdoc=html;
  frame.style.width=previewMode==="mobile"?"375px":"640px";
 }
 function num(v,d,min,max){return v===undefined||v===null||v===""||!Number.isFinite(Number(v))?d:Math.max(min,Math.min(max,Math.round(Number(v))));}
 function palette(s){return ["#580a17","#f2c99e","#171717","#ffffff"].includes(s.bg)?s.bg:"#f2c99e";}
 const types={heading:"Rubrik",text:"Brödtext",image:"Bild",button:"Länkknapp",divider:"Avdelare",space:"Tomrum"};
 function section(items=[],options={}){return {type:"section",layout:"stack",bg:"#f2c99e",padding:24,gap:12,items,...options};}
 function normalize(items){return (Array.isArray(items)?items:[]).filter(Boolean).map(b=>b.type==="section"?{...b,items:Array.isArray(b.items)?b.items.filter(x=>x&&types[x.type]):[]}:section([{...b}],{bg:b.dark?"#580a17":"#f2c99e",padding:18,gap:0}));}
 function fillImagePicker(pick){pick.replaceChildren(new Option("Välj från bildbibliotek",""));for(const img of library)pick.add(new Option(img.name,img.url));}
 function count(){return blocks.reduce((n,s)=>n+1+s.items.length,0);}
 function allowed(extra){if(count()+extra>150||blocks.length>50){note("Max 50 sektioner och 150 innehållsdelar.");return false;}return true;}
 function control(parent,obj,key,label,opts={}){
  const l=document.createElement("label");l.textContent=label;let input;
  if(opts.choices){input=document.createElement("select");for(const [v,t] of opts.choices)input.add(new Option(t,v));}
  else {input=document.createElement(opts.multi?"textarea":"input");if(opts.multi)input.rows=4;else input.type=opts.type||"text";if(opts.type==="number"){input.min=opts.min;input.max=opts.max;}input.maxLength=key==="text"?4000:1000;}
  if(opts.type==="checkbox")input.checked=!!obj[key];else input.value=obj[key]??opts.default??"";
  input.addEventListener(opts.choices||opts.type==="checkbox"?"change":"input",()=>{obj[key]=opts.type==="checkbox"?input.checked:opts.type==="number"?num(input.value,opts.default,opts.min,opts.max):input.value;if(opts.refresh)render();change();});l.append(input);parent.append(l);return input;
 }
 function reorder(arr,i,j){if(i===j||!arr[i]||j<0||j>=arr.length)return;arr.splice(j,0,arr.splice(i,1)[0]);render();change();}
 function draggable(card,handle,arr,i){handle.draggable=true;handle.addEventListener("dragstart",e=>{drag={arr,i};e.dataTransfer.setData("text/plain","newsletter");e.dataTransfer.effectAllowed="move";e.stopPropagation();});handle.addEventListener("dragend",()=>{drag=null;});card.addEventListener("dragover",e=>{if(drag?.arr===arr){e.preventDefault();e.stopPropagation();}});card.addEventListener("drop",e=>{if(drag?.arr!==arr)return;e.preventDefault();e.stopPropagation();reorder(arr,drag.i,i);drag=null;});}
 function actions(parent,arr,i,label,clone){const bar=document.createElement("div");bar.className="newsletter-toolbar";const handle=document.createElement("span");handle.className="newsletter-drag";handle.textContent="⠿ "+label;handle.title="Dra för att flytta";const up=button("↑",()=>reorder(arr,i,i-1)),down=button("↓",()=>reorder(arr,i,i+1));up.disabled=i===0;down.disabled=i===arr.length-1;bar.append(handle,up,down,button("Duplicera",clone),button("Ta bort",()=>{arr.splice(i,1);render();change();}));parent.append(bar);draggable(parent,handle,arr,i);}
 function render(){
  const target=$("newsletter-blocks");
  Array.from(target.children).forEach(card=>{if(card.sectionModel)expanded.set(card.sectionModel,card.querySelector("details")?.open===true);});
  target.replaceChildren();
  blocks.forEach((s,i)=>{
   const card=document.createElement("div");card.className="newsletter-block newsletter-section";card.sectionModel=s;
   actions(card,blocks,i,"Sektion "+(i+1),()=>{if(blocks.length<50&&allowed(1+s.items.length)){blocks.splice(i+1,0,structuredClone(s));render();change();}});
   const design=document.createElement("details");design.open=expanded.get(s)===true;const summary=document.createElement("summary");summary.textContent="Sektionens design";design.append(summary);card.append(design);
   control(design,s,"layout","Layout",{choices:[["stack","En kolumn"],["columns","Två kolumner"]],refresh:true});
   control(design,s,"bg","Bakgrund",{choices:[["#f2c99e","Persika"],["#580a17","Vinröd"],["#171717","Svart"],["#ffffff","Vit"]],default:"#f2c99e"});
   control(design,s,"padding","Inre marginal (px)",{type:"number",min:0,max:48,default:24});
   control(design,s,"gap","Avstånd mellan block (px)",{type:"number",min:0,max:40,default:12});
   s.items.forEach((b,j)=>{
    const item=document.createElement("div");item.className="newsletter-block newsletter-item";card.append(item);
    actions(item,s.items,j,types[b.type],()=>{if(allowed(1)){s.items.splice(j+1,0,structuredClone(b));render();change();}});
    if(s.layout==="columns")control(item,b,"col","Kolumn",{choices:[["0","Vänster"],["1","Höger"]],default:"0"});
    if(["heading","text","button"].includes(b.type))control(item,b,"text","Text",{multi:b.type==="text"});
    if(b.type==="button"||b.type==="image")control(item,b,"url",b.type==="image"?"Bildadress":"Länk (https://)");
    if(b.type==="image"){
     control(item,b,"alt","Bildbeskrivning");
     const pick=document.createElement("select");pick.dataset.newsletterImagePicker="";fillImagePicker(pick);pick.addEventListener("change",()=>{if(pick.value){b.url=pick.value;render();change();}});item.append(pick);
     const file=document.createElement("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";file.addEventListener("change",async()=>{const image=file.files[0];if(!image)return;if(!["image/jpeg","image/png","image/webp"].includes(image.type)||image.size>5*1024*1024){note("Välj JPG, PNG eller WebP, max 5 MB.");return;}const t=epoch;uploadCount++;try{const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[image.type];const path="newsletter/"+crypto.randomUUID()+"."+ext;const {error}=await db.storage.from("news-images").upload(path,image,{contentType:image.type,upsert:false});if(error)throw error;if(t!==epoch)return;b.url=db.storage.from("news-images").getPublicUrl(path).data.publicUrl;library.push({name:image.name,url:b.url});render();change();note("Bilden har laddats upp offentligt.");}catch{if(t===epoch)note("Bilduppladdningen misslyckades. Kontrollera lagringsbehörighet.");}finally{if(t===epoch)uploadCount--;}});item.append(file);
     control(item,b,"width","Bildbredd (%)",{type:"number",min:20,max:100,default:100});}
    if(["heading","text","space"].includes(b.type))control(item,b,"size",b.type==="space"?"Höjd (px)":"Textstorlek (px)",{type:"number",min:b.type==="space"?0:12,max:48,default:b.type==="heading"?30:b.type==="space"?20:16});
    if(["image","button"].includes(b.type))control(item,b,"radius","Rundade hörn (px)",{type:"number",min:0,max:24,default:8});
    if(["heading","text","button","image"].includes(b.type))control(item,b,"align","Justering",{choices:[["left","Vänster"],["center","Centrerad"],["right","Höger"]],default:"left"});
    if(["heading","text"].includes(b.type)){control(item,b,"bold","Fetstil",{type:"checkbox"});control(item,b,"italic","Kursiv",{type:"checkbox"});}
    if(b.type==="text")control(item,b,"list","Punktlista (en punkt per rad)",{type:"checkbox"});
   });
   const bar=document.createElement("div");bar.className="newsletter-toolbar";for(const [type,label] of Object.entries(types))bar.append(button("+ "+label,()=>{if(allowed(1)){s.items.push({type,text:"",col:"0"});dirty=true;render();note("Innehåll tillagt: "+label);reveal($("newsletter-blocks").children[i]?.querySelector(".newsletter-item:last-of-type"));}}));card.append(bar);target.append(card);
  });preview();
 }
 function add(items,options={}){if(blocks.length>=50||!allowed(items.length+1)){note("Max 50 sektioner.");return;}blocks.push(section(items,options));dirty=true;render();preview();note("Ny sektion tillagd.");reveal($("newsletter-blocks").lastElementChild);}
 function reset(row=null){current=row?.id||null;revision=row?.updated_at||null;fields.forEach(k=>{$("newsletter-"+k).value=row?.[k]||"";});blocks=normalize(structuredClone(row?.blocks||[]));dirty=false;render();}
 function canSwitch(){return !busy&&!uploadCount&&(!dirty||confirm("Osparade ändringar försvinner. Fortsätta?"));}
 async function load(){
  const token=epoch;const {data,error}=await db.from("newsletter_drafts").select("id,name,subject,preheader,edition,blocks,updated_at").order("updated_at",{ascending:false});
  if(token!==epoch)return;
  list.replaceChildren();if(error){$("newsletter-count").textContent="–";note("Kunde inte läsa utkast. Kontrollera SQL-migrationen och personalbehörigheten.");return;}
  $("newsletter-count").textContent=String(data.length);
  if(!data.length)list.textContent="Inga sparade utkast ännu.";
  for(const row of data){const card=document.createElement("div");card.className="newsletter-block";const title=document.createElement("strong");title.textContent=row.name;card.append(title);
   const actions=document.createElement("div");actions.className="newsletter-toolbar";actions.append(button("Redigera",()=>{if(canSwitch())reset(row);}),button("Ta bort",async()=>{if(busy||!confirm("Ta bort utkastet "+row.name+"?"))return;const t=epoch;busy=true;try{const {data,error}=await db.from("newsletter_drafts").delete().eq("id",row.id).eq("updated_at",row.updated_at).select("id");if(t!==epoch)return;if(error||!data?.length){note("Utkastet kunde inte tas bort eller har ändrats av någon annan.");return;}if(current===row.id)reset();await load();note("Utkastet har tagits bort.");}finally{if(t===epoch)busy=false;}}));card.append(actions);list.append(card);}
 }
 async function articles(){const t=epoch;const {data,error}=await db.from("news_articles").select("id,title,summary,image_path,hero_image_path").eq("published",true).order("published_at",{ascending:false});if(t!==epoch)return;const sel=$("newsletter-article");sel.replaceChildren(new Option("Välj nyhet",""));if(error){note("Publicerade nyheter kunde inte hämtas.");return;}library=[...["banner.png","IMG_7576.JPG","IMG_7602.JPG","Wictor.JPG","Ida.JPG","John.JPG","Julius.JPG","logo.png","Fireball!.png","The hat!.png","Magic hand!.png"].map(name=>({name,url:"https://spinroll.se/pictures/"+encodeURIComponent(name)})),...library];for(const a of data){const o=new Option(a.title,a.id);o.article=a;sel.add(o);for(const p of [a.image_path,a.hero_image_path].filter(Boolean))library.push({name:a.title,url:db.storage.from("news-images").getPublicUrl(p).data.publicUrl});}library=Array.from(new Map(library.map(x=>[x.url,x])).values());document.querySelectorAll("[data-newsletter-image-picker]").forEach(fillImagePicker);}
 $("newsletter-import").addEventListener("click",()=>{const a=$("newsletter-article").selectedOptions[0]?.article;if(!a)return;const items=[{type:"heading",text:a.title},{type:"text",text:a.summary||""}];const path=a.hero_image_path||a.image_path;if(path)items.splice(1,0,{type:"image",url:db.storage.from("news-images").getPublicUrl(path).data.publicUrl,alt:a.title});items.push({type:"button",text:"Läs mer",url:"https://spinroll.se/nyhet.html?id="+encodeURIComponent(a.id)});add(items);});
 document.querySelectorAll("[data-newsletter-add]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();try{const k=b.dataset.newsletterAdd;if(k==="hero")add([{type:"heading",text:"",size:42},{type:"image"},{type:"text"},{type:"button"}],{padding:32});else if(k==="columns")add([{type:"image",col:"0"},{type:"heading",col:"1"},{type:"text",col:"1"},{type:"button",col:"1"}],{layout:"columns"});else if(k==="campaign")add([{type:"heading",align:"center"},{type:"text",align:"center"},{type:"button",align:"center"}],{bg:"#580a17",padding:32});else add([]);}catch(error){actionError(error);}}));
 $("newsletter-fullscreen").addEventListener("click",()=>{const panel=frame.closest(".newsletter-preview-panel");if(document.fullscreenElement)void document.exitFullscreen();else if(panel.requestFullscreen)void panel.requestFullscreen().catch(()=>note("Helskärm kunde inte öppnas."));});
 fields.forEach(k=>$("newsletter-"+k).addEventListener("input",change));
 $("newsletter-new").addEventListener("click",()=>{if(canSwitch())reset();});
 for(const mode of ["mobile","desktop"])$("newsletter-"+mode).addEventListener("click",()=>{previewMode=mode;frame.style.width=mode==="mobile"?"375px":"640px";preview();for(const m of ["mobile","desktop"])$("newsletter-"+m).setAttribute("aria-pressed",String(m===mode));});
 form.addEventListener("submit",async e=>{e.preventDefault();if(busy||uploadCount){note("Vänta tills pågående arbete är klart.");return;}const payload=Object.fromEntries(fields.map(k=>[k,$("newsletter-"+k).value.trim()]));if(!payload.name){note("Ange ett internt namn.");return;}payload.blocks=structuredClone(blocks);if(blocks.some(s=>s.items.some(b=>b.url&&!url(b.url,b.type==="image")))){note("Kontrollera bild- och länkadresserna.");return;}const t=epoch;busy=true;const save=$("newsletter-save");save.disabled=true;const snapshot=JSON.stringify(payload);try{const q=current?db.from("newsletter_drafts").update(payload).eq("id",current).eq("updated_at",revision):db.from("newsletter_drafts").insert(payload);const {data,error}=await q.select("id,updated_at");if(t!==epoch)return;if(error||!data?.length){note("Kunde inte spara. Kontrollera behörigheten eller öppna senaste versionen av utkastet.");return;}current=data[0].id;revision=data[0].updated_at;dirty=snapshot!==JSON.stringify({...Object.fromEntries(fields.map(k=>[k,$("newsletter-"+k).value.trim()])),blocks});await load();note("Utkast sparat.");}catch{if(t===epoch)note("Nätverksfel vid sparande.");}finally{if(t===epoch){busy=false;save.disabled=false;}}});

 const apiBase="https://spinroll-newsletter-api.john-svartstrom.workers.dev";
 async function api(route,body){
  const {data,error}=await db.auth.getSession();if(error||!data.session)throw Error("Logga in igen.");
  const res=await fetch(apiBase+"/staff/"+route,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+data.session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const result=await res.json();
  if(!res.ok)throw Error(({configuration:"Kontrollera workerns variabler och spårningsinställningar.",duplicate:"Den här versionen har redan ett utskicksförsök. Kontrollera historiken.",review:"Kontrollera kampanjen i Brevo innan du försöker igen.",draft:"Spara utkastet med en ämnesrad först.",rate:"För många försök.",email:"Ditt konto behöver en verifierad e-postadress."})[result.code]||"Serverfel ("+res.status+").");
  return result;
 }
 async function refreshDispatch(){
  const t=epoch;
  const results=await Promise.allSettled([api("stats"),api("history")]);if(t!==epoch)return;
  $("newsletter-subscribers").textContent=results[0].status==="fulfilled"?String(results[0].value.subscribers??"–"):"–";
  const history=$("newsletter-history");history.replaceChildren();
  if(results[1].status!=="fulfilled"){history.textContent="Historiken kunde inte hämtas.";return;}
  const rows=results[1].value.history;
  $("newsletter-sent-count").textContent=String(rows.filter(x=>x.kind==="campaign"&&x.status==="accepted").length);
  $("newsletter-history").textContent=rows.length?"":"Inga utskick ännu.";
  for(const row of rows){const line=document.createElement("div");line.className="newsletter-block";line.textContent=(row.kind==="test"?"Test":"Kampanj")+" · "+row.subject+" · "+({pending:"Påbörjat",accepted:"Accepterat av Brevo",review:"Kontrollera i Brevo"}[row.status]||row.status)+" · "+new Date(row.created_at).toLocaleString("sv-SE")+(row.campaign_id?" · Brevo #"+row.campaign_id:"");history.append(line);}
 }
 async function dispatch(kind){
  if(busy||uploadCount||dirty||!current||!revision||!renderedHtml||!$("newsletter-subject").value.trim()||!blocks.some(s=>s.items.length)){note("Spara ett färdigt utkast med ämnesrad innan utskick.");return;}
  let confirmation="";
  if(kind==="send"){confirmation=prompt("Detta skickar till hela den konfigurerade nyhetsbrevslistan. Skriv SKICKA för att bekräfta.");if(confirmation!=="SKICKA")return;}
  else if(!confirm("Skicka ett testmejl till din verifierade inloggningsadress?"))return;
  const t=epoch;busy=true;$("newsletter-test").disabled=true;$("newsletter-send").disabled=true;
  try{await api(kind,{draftId:current,revision,html:renderedHtml,confirmation});if(t===epoch)note("Utskicket accepterades av Brevo. Kontrollera leveransen i Brevo.");}
  catch(error){if(t===epoch)actionError(error);}
  finally{if(t===epoch){busy=false;$("newsletter-test").disabled=false;$("newsletter-send").disabled=false;void refreshDispatch();}}
 }
 $("newsletter-test").addEventListener("click",()=>void dispatch("test"));
 $("newsletter-send").addEventListener("click",()=>void dispatch("send"));
 $("newsletter-refresh-dispatch").addEventListener("click",()=>void refreshDispatch());

 window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
 return {open(){if(!templatePromise)templatePromise=fetch("newsletter/template.html?v=20261212-button",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error();return r.text();}).then(s=>{template=s;preview();}).catch(()=>{templatePromise=null;note("Mejlmallen kunde inte laddas.");});void load().catch(actionError);void articles().catch(actionError);void refreshDispatch();},clear(){epoch++;$("newsletter-history").replaceChildren();$("newsletter-subscribers").textContent="–";$("newsletter-sent-count").textContent="–";$("newsletter-test").disabled=false;$("newsletter-send").disabled=false;renderedHtml="";busy=false;uploadCount=0;dirty=false;library=[];reset();list.replaceChildren();$("newsletter-article").replaceChildren(new Option("Välj nyhet",""));$("newsletter-count").textContent="–";$("newsletter-save").disabled=false;note("");frame.srcdoc="";}};
}
