// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { Falla, lista, llama, SERV } from "./mcp.ts";
import { ia, iaLista } from "./ia.ts";
import { clave, guarda } from "./claves.ts";
import { avisa, claves, vigia } from "./vigia.ts";
const URL_ = Deno.env.get("SUPABASE_URL")!, db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const WEB = Deno.env.get("ATLAS_WEB") || "https://sergiovignaroli.github.io/atlas-viajes/";
const cab = { "access-control-allow-origin": WEB ? new URL(WEB).origin : "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS", vary: "origin" };
const resp = (x: any, s = 200) => new Response(JSON.stringify(x), { status: s, headers: { ...cab, "content-type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cab });
  try {
    const d = await req.json();
    /* Reloj interno: se identifica con un secreto que solo conoce la base */
    const sv = req.headers.get("x-vigia");
    if (sv) {
      const { data } = await db.rpc("atlas_ajuste", { clave: "secreto_vigia" }); if (!data || sv !== data) return resp({ error: "no" }, 401);
      if (d.accion === "lista") return resp({ r: SERV[d.server] ? await lista(d.server) : null });
      if (d.accion === "herramienta") return resp({ r: await llama(d.server, d.tool, d.input) });
      const { data: U } = await db.auth.admin.listUsers(); const R = []; for (const u of U.users) R.push(await vigia(db, u.id, d.parte, !!d.completo).catch((e) => ({ error: String(e.message || e) }))); return resp({ r: R });
    }
    /* Alta de la única cuenta. El código de un solo uso, que solo tiene el dueño, reemplaza al correo de confirmación.
       La base lo valida y lo borra en la misma operación */
    if (d.accion === "alta") {
      const email = String(d.correo || "").trim().toLowerCase(), password = String(d.clave || ""), codigo = String(d.codigo || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Falla("dato", "revisá el correo");
      if (password.length < 10) throw new Falla("dato", "la contraseña necesita 10 caracteres o más");
      const { error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { codigo } });
      if (error) throw /database|privado/i.test(error.message) ? new Falla("codigo", "el código de alta no es correcto o ya se usó") : new Falla("alta", error.message);
      return resp({ r: { ok: true } });
    }
    /* Entrar con un código de 6 números. Si el correo no tiene cuenta, no se avisa */
    if (d.accion === "codigo") {
      const correo = String(d.correo || "").trim().toLowerCase(), k = await clave("RESEND_API_KEY");
      if (!k) throw new Falla("sin_correo", "todavía no hay un servicio de correo conectado. Entrá con tu contraseña");
      const { data: c, error } = await db.rpc("atlas_codigo_crea", { correo }); if (error) throw error;
      if (c === "espera") throw new Falla("espera", "ya te mandé un código hace menos de un minuto");
      if (c === "tope") throw new Falla("tope", "ya pediste 10 códigos hoy. Entrá con tu contraseña o esperá a mañana");
      if (c) {
        const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: "Bearer " + k, "content-type": "application/json" }, signal: AbortSignal.timeout(20_000),
          body: JSON.stringify({ from: Deno.env.get("ATLAS_CORREO") || "ATLAS <onboarding@resend.dev>", to: [correo], subject: `${c} es tu código de ATLAS`, text: `Tu código para entrar a ATLAS es ${c}.\n\nVence en 10 minutos. Si no lo pediste, ignorá este correo.` }) });
        if (!r.ok) { console.error("correo", r.status, (await r.text()).slice(0, 200)); throw new Falla("correo", "el servicio de correo no aceptó el envío"); }
      }
      return resp({ r: { ok: true } });
    }
    if (d.accion === "verifica") {
      const correo = String(d.correo || "").trim().toLowerCase();
      const { data: vale, error } = await db.rpc("atlas_codigo_usa", { correo, codigo: String(d.codigo || "") }); if (error) throw error;
      if (!vale) throw new Falla("codigo", "el código no es correcto o ya venció");
      const g = await db.auth.admin.generateLink({ type: "magiclink", email: correo }); if (g.error) throw g.error;
      return resp({ r: { pase: g.data.properties.hashed_token } });
    }
    const tk = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    const c = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: "Bearer " + tk } }, auth: { persistSession: false } });
    const { data: { user } } = await db.auth.getUser(tk); if (!user) return resp({ code: "sin_sesion", error: "Iniciá sesión" }, 401);
    const { data: ok } = await c.rpc("atlas_permitido"); if (!ok) return resp({ error: "Este ATLAS es privado" }, 403);
    if (d.accion === "herramienta") return resp({ r: await llama(d.server, d.tool, d.input) });
    if (d.accion === "clave") return resp({ r: await guarda(d.nombre, d.valor) });
    if (d.accion === "ia") return resp({ r: await ia(d) });
    if (d.accion === "estado") return resp({ r: { ia: await iaLista(), firecrawl: !!(await clave("FIRECRAWL_API_KEY")), correo: !!(await clave("RESEND_API_KEY")), push: (await claves(db)).publicKey } });
    if (d.accion === "suscribir") { const s = d.sub; if (!/^https:\/\//.test(s?.endpoint || "")) throw new Falla("dato", "suscripción inválida"); const { error } = await db.from("atlas_push").upsert({ uid: user.id, endpoint: s.endpoint, sub: s }); if (error) throw error; return resp({ r: await avisa(db, user.id, { titulo: "Avisos activados", texto: "ATLAS te va a escribir acá cuando aparezca un precio que valga la pena.", url: "#ofertas" }) }); }
    if (d.accion === "vigia") return resp({ r: await vigia(db, user.id, d.parte === "rutas" ? "rutas" : "mundo", true) });
    return resp({ error: "acción desconocida" }, 400);
  } catch (e: any) { console.error(e); return resp({ code: e.code, error: String(e.message || e).slice(0, 220) }, 200); }
});
