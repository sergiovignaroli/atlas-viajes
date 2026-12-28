Object.assign(ACT,{masO(){RES.o={...(RES.o||{}),ver:((RES.o||{}).ver||18)+18};pinta()},
 usaDolar(b){if(!puede())return;const d=DOLAR.find(x=>x.casa===b.dataset.c);S.prof.fx.ARS=num(d.venta);S.prof.fxFuente='dolarapi.com, '+d.nombre;S.prof.fxFecha=hoy();save('app','perfil');toast(`Tus viajes ahora suman pesos a ${nf(num(d.venta))} por dólar.`)},
 async usaMerc(){if(!puede())return;await cambio();const c=[...document.querySelectorAll('[data-b^="fx."]')].map(e=>e.dataset.b.slice(3)).filter(c=>FXM[c]);if(!fxAt||!c.length)return toast('No pude traer cotizaciones. Revisá la conexión.');c.forEach(x=>S.prof.fx[x]=FXM[x]);S.prof.fxFuente='open.er-api.com, cambio de mercado';S.prof.fxFecha=fxAt;save('app','perfil');pinta();toast('Listo. En Argentina, con tarjeta vas a pagar más que esto.')}});
/* El enlace de alta trae el código cargado; se saca de la barra de direcciones apenas se lee */
{const q=new URLSearchParams(location.search).get('alta');if(q){RES.alta=1;RES.cod=q.slice(0,40);history.replaceState(null,'',location.pathname+'#perfil')}}
async function entra(d,b){const crear=b&&b.value==='crear',email=d.correo.trim();Object.assign(RES,{alta:crear?1:0,cor:email,cod:(d.codigo||RES.cod||'').trim(),cu:crear?'Creando la cuenta…':'Entrando…',cuB:1});pinta();let m='';
 try{if(crear)await servidor('alta',{correo:email,clave:d.clave,codigo:RES.cod});const{error}=await nubeC.auth.signInWithPassword({email,password:d.clave});if(error)m=/Invalid login/i.test(error.message)?'Correo o contraseña incorrectos. Si todavía no creaste tu cuenta, tocá "Crear mi cuenta".':'No se pudo entrar: '+error.message;else{RES.cod='';RES.alta=0}}
 catch(e){m='No se pudo: '+(e.code==='sin_red'?'no hay conexión con el servidor.':(e.message||'error desconocido')+'.')}
 RES.cu=m;RES.cuB=0;pinta()}
async function conCodigo(d,b){const ver=b&&b.value==='verificar',correo=d.correo.trim();Object.assign(RES,{cor:correo,cu:ver?'Comprobando…':'Mandando el código…',cuB:1});pinta();let m='';
 try{if(ver){const{pase}=await servidor('verifica',{correo,codigo:String(d.codigo||'').replace(/\D/g,'')}),{error}=await nubeC.auth.verifyOtp({token_hash:pase,type:'magiclink'});if(error)throw error;RES.cc=0}else{await servidor('codigo',{correo});RES.cc=2}}
 catch(e){m='No se pudo: '+(e.code==='sin_red'?'no hay conexión con el servidor.':(e.message||'error desconocido')+'.');if(e.code==='espera')RES.cc=2}
 RES.cu=m;RES.cuB=0;pinta()}
/* Chrome completa estos campos con contraseñas de otras páginas del mismo dominio: se vacían al entrar */
document.addEventListener('focusin',e=>{const i=e.target;if(i.name==='valor'&&i.form&&i.form.dataset.f==='clave'&&i.value.length<20)i.value=''});
async function ponClave(f,d){const n=f.dataset.n,b=f.querySelector('button');b.disabled=true;b.textContent='Comprobando…';try{const r=await servidor('clave',{nombre:n,valor:d.valor});S.est=await servidor('estado',{});pinta();toast(r.comprobada?'La clave funciona y quedó guardada.':'La clave quedó guardada, pero el servicio no contestó la prueba.')}catch(e){b.disabled=false;b.textContent='Guardar';toast('No se guardó: '+(e.message||'sin conexión'))}finally{f.reset()}}
const cambiaSes=async()=>{webOK=!!ses;S.est=null;pinta();if(ses)try{S.est=await servidor('estado',{});if(ruta().v==='perfil')repinta()}catch{}};
db=PUERTO.db;mcp=PUERTO.mcp;dl=PUERTO.downloads;sample=IA;S.pushOk=localStorage.getItem('atlas-push')==='1'&&'Notification'in window&&Notification.permission==='granted';
pinta();
BD().then(()=>{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});nube();return arrancaNube(cambiaSes)}).catch(()=>{nubeOk();local()});
