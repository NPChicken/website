/* Shared cart storage: expire seven days after last change. */
(function(){
 const key="spinroll-kundvagn",ttl=7*24*60*60*1000;
 function clean(value){return value&&Number.isInteger(value.exile)&&value.exile>=1&&value.exile<=10?{exile:value.exile}:{};}
 function write(items){const valid=clean(items);try{if(Object.keys(valid).length)localStorage.setItem(key,JSON.stringify({items:valid,expiresAt:Date.now()+ttl}));else localStorage.removeItem(key);}catch{}return valid;}
 function read(){try{const raw=localStorage.getItem(key);if(!raw)return {};const value=JSON.parse(raw);if(value&&Object.hasOwn(value,"items")){if(Number.isFinite(value.expiresAt)&&value.expiresAt>Date.now()&&value.expiresAt<=Date.now()+ttl)return clean(value.items);localStorage.removeItem(key);return {};}return write(value);}catch{try{localStorage.removeItem(key);}catch{}return {};}}
 window.spinrollCartStorage={read,write};
})();
