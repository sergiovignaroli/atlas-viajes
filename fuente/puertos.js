/* ---------- puertos: lo que la app necesita del mundo, sin depender de ninguna plataforma ---------- */
const CFG=window.ATLAS_CFG||{};
const BD=(()=>{let p;return()=>p||(p=new Promise((ok,no)=>{const r=indexedDB.open('atlas-viajes',1);r.onupgradeneeded=()=>{const d=r.result;d.createObjectStore('docs',{keyPath:'k'});d.createObjectStore('blobs',{keyPath:'id'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}))})();
const tx=async(st,modo,f)=>{const d=await BD();return new Promise((ok,no)=>{const t=d.transaction(st,modo),r=f(t.objectStore(st));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error||new Error('No se pudo guardar'))})};
const DOCS={todos:()=>tx('docs','readonly',s=>s.getAll()),pon:x=>tx('docs','readwrite',s=>s.put(x)),lee:k=>tx('docs','readonly',s=>s.get(k))};
const BLOBS={pon:x=>tx('blobs','readwrite',s=>s.put(x)),lee:id=>tx('blobs','readonly',s=>s.get(id)),quita:id=>tx('blobs','readwrite',s=>s.delete(id)),ids:()=>tx('blobs','readonly',s=>s.getAllKeys())};
let nubeC=null,ses=null,ultSinc=0,sincErr='',sincHace=0;
const oyentes={};const avisaCol=async c=>{if(!oyentes[c])return;const D=(await DOCS.todos()).filter(x=>x.k.startsWith(c+'/')&&!x.del);oyentes[c].forEach(f=>f({metadata:{fromCache:false},docs:D.map(x=>({id:x.k.slice(c.length+1),exists:true,data:()=>x.v}))}))};
const PUERTO={
 db:{collection:c=>({onSnapshot(f,err){(oyentes[c]=oyentes[c]||[]).push(f);avisaCol(c).catch(err)}}),
  doc:k=>({async set(v){await DOCS.pon({k,v,t:Date.now(),pend:1});sincroniza()},async delete(){await DOCS.pon({k,v:null,del:true,t:Date.now(),pend:1});sincroniza()}})},
 downloads:{async save({filename,data}){const b=data instanceof Blob?data:new Blob([data],{type:'application/octet-stream'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}},
 mcp:{callTool:(server,tool,input)=>servidor('herramienta',{server,tool,input})}};
/* Toda consulta externa pasa por el servidor propio: las claves nunca llegan al navegador */
/* La sesión guardada tarda un instante en recuperarse al abrir: hay que esperarla antes de decir que no hay cuenta */
let nubeVista=false,nubeOk;const nubeLista=new Promise(r=>nubeOk=()=>{nubeVista=true;r()});
const abriendo=()=>!ses&&!nubeVista&&Object.keys(localStorage).some(k=>/^sb-.+-auth-token$/.test(k));
async function servidor(accion,d,o={}){if(!CFG.url)throw{code:'sin_servidor'};if(!navigator.onLine)throw{code:'sin_red'};let tk=CFG.key;if(!['alta','codigo','verifica'].includes(accion)){if(!ses)await Promise.race([nubeLista,new Promise(r=>setTimeout(r,10000))]);if(!ses)throw{code:'sin_sesion'};const{data}=await nubeC.auth.getSession();if(!data.session)throw{code:'sin_sesion'};tk=data.session.access_token}let r;try{r=await fetch(CFG.url+'/functions/v1/atlas',{method:'POST',signal:o.signal,headers:{'content-type':'application/json',authorization:'Bearer '+tk,apikey:CFG.key},body:JSON.stringify({accion,...d})})}catch(e){if(o.signal&&o.signal.aborted)throw{code:'cancelled'};throw{code:'sin_red'}}
 const j=await r.json().catch(()=>null);if(!r.ok||!j||j.error)throw{code:j&&j.code,message:(j&&j.error)||'el servidor respondió '+r.status};return j.r}
/* ---------- IA: el modelo lo elige el servidor. Las herramientas corren acá ---------- */
/* Google satura seguido el plan gratis: se insiste dos veces antes de avisar */
async function pideIA(d,o){for(let n=0;;n++)try{return await servidor('ia',d,o)}catch(e){const oc=/high demand|overloaded|saturada/i.test(e&&e.message||'');if(/timed out|timeout/i.test(e&&e.message||''))throw{code:'ia_ocupada'};if(!oc)throw e;if(n===2||(o.signal&&o.signal.aborted))throw{code:'ia_ocupada'};await new Promise(r=>setTimeout(r,n?9000:3000))}}
const IA=Object.assign(async(input,o={})=>{const M=(typeof input==='string'?[{role:'user',content:input}]:input).map(m=>({role:m.role,content:m.content}));const defs=(o.tools||[]).map(t=>({name:t.name,description:t.description,parameters:t.inputSchema}));let S=[];
 for(let v=0;v<8;v++){const r=await pideIA({mensajes:M,herramientas:defs,web:!!o.webSearch,consulta:o.consulta,json:!!o.json},o);S=S.concat(r.fuentes||[]);
  if(!r.llamadas||!r.llamadas.length){if(o.onText)o.onText({text:r.texto});return{text:r.texto,sources:S,truncated:r.cortado}}
  M.push({role:'assistant',crudo:r.crudo});const R=[];for(const c of r.llamadas){const t=(o.tools||[]).find(x=>x.name===c.name);let out;try{out=t?await t.execute(c.args||{}):'No existe esa herramienta'}catch(e){out={error:String(e&&e.message||e)}}R.push({name:c.name,id:c.id,resultado:typeof out==='string'?{texto:out}:Array.isArray(out)?{lista:out}:out})}M.push({role:'herramientas',resultados:R})}
 return{text:'Corté la búsqueda porque hizo demasiados pasos. Pedime algo más acotado.',sources:S}},
 {async json(input,o={}){const r=await IA(input,{...o,json:!o.webSearch});const m=r.text.replace(/```json|```/g,'').match(/[\[{][\s\S]*[\]}]/);if(!m)throw{message:'la IA no devolvió datos legibles'};return JSON.parse(m[0])},limits:async()=>({webSearch:true})});
/* ---------- sincronización entre dispositivos. Gana el cambio más nuevo ---------- */
let sincP=null,sincOtra=false;
function sincroniza(){if(!nubeC||!ses||!navigator.onLine)return Promise.resolve();if(sincP){sincOtra=true;return sincP}
 return sincP=(async()=>{try{for(const x of(await DOCS.todos()).filter(x=>x.pend)){const{error}=await nubeC.from('atlas_docs').upsert({uid:ses.user.id,k:x.k,v:x.v,t:x.t,borrado:!!x.del},{onConflict:'uid,k'});if(error)throw error;const y=await DOCS.lee(x.k);if(y&&y.t===x.t)await DOCS.pon({...y,pend:0})}
   const cl='atlas-cursor-'+ses.user.id;let desde=localStorage.getItem(cl)||'1970-01-01T00:00:00Z';const cols=new Set();for(;;){const{data,error}=await nubeC.from('atlas_docs').select('k,v,t,borrado,upd').gt('upd',desde).order('upd').limit(200);if(error)throw error;for(const r of data){const y=await DOCS.lee(r.k);if(!y||r.t>y.t){await DOCS.pon({k:r.k,v:r.v,t:+r.t,del:r.borrado,pend:0});cols.add(r.k.split('/')[0])}desde=r.upd}localStorage.setItem(cl,desde);if(data.length<200)break}
   for(const c of cols)await avisaCol(c);await subeBlobs();sincErr='';sincHace=Date.now()}catch(e){sincErr=String(e&&e.message||e)}finally{sincP=null;if(sincOtra){sincOtra=false;setTimeout(sincroniza,400)}if(typeof sync==='function')sync()}})()}
async function subeBlobs(){for(const id of await BLOBS.ids()){const b=await BLOBS.lee(id);if(!b||b.sub||b.blob.size>48e6)continue;const{error}=await nubeC.storage.from('adjuntos').upload(`${ses.user.id}/${id}`,b.blob,{upsert:true,contentType:b.blob.type||'application/octet-stream'});if(error)throw error;await BLOBS.pon({...b,sub:1})}}
async function traeBlob(id){let b=await BLOBS.lee(id);if(b)return b.blob;if(nubeC&&ses&&navigator.onLine){const{data}=await nubeC.storage.from('adjuntos').download(`${ses.user.id}/${id}`);if(data){await BLOBS.pon({id,blob:data,sub:1});return data}}return null}
async function guardaBlob(blob){const id=uid();await BLOBS.pon({id,blob});sincroniza();return id}
async function borraBlob(id){await BLOBS.quita(id);if(nubeC&&ses&&navigator.onLine)nubeC.storage.from('adjuntos').remove([`${ses.user.id}/${id}`]).catch(()=>{})}
async function arrancaNube(cambio){if(!CFG.url||!window.supabase)return nubeOk();nubeC=supabase.createClient(CFG.url,CFG.key,{auth:{flowType:'pkce'}});nubeC.auth.onAuthStateChange((_,s)=>{const antes=ses&&ses.user.id;ses=s;const primera=!nubeVista;nubeOk();setTimeout(()=>{if((s&&s.user.id)!==antes)cambio();else if(primera)repinta();if(s)sincroniza()},0)})}
addEventListener('online',()=>{sincroniza();if(typeof sync==='function')sync()});addEventListener('offline',()=>typeof sync==='function'&&sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sincroniza()});setInterval(()=>{if(!document.hidden)sincroniza()},12e4);
