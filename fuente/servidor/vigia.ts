// deno-lint-ignore-file no-explicit-any
import webpush from "npm:web-push@3.6.7";
import { llama } from "./mcp.ts";
import { rastreo, todosVuelos, sumaHist, prepara } from "./nucleo.js";
export async function claves(db: any) {
  const lee = async (k: string, v?: string) => (await db.rpc("atlas_ajuste", { clave: k, ...(v ? { valor: v } : {}) })).data;
  let j = await lee("vapid"); if (!j) j = await lee("vapid", JSON.stringify(webpush.generateVAPIDKeys())); return JSON.parse(j);
}
export async function avisa(db: any, uid: string, m: { titulo: string; texto: string; url?: string; tag?: string }) {
  const k = await claves(db), { data } = await db.from("atlas_push").select("endpoint,sub").eq("uid", uid); let n = 0;
  for (const s of data || []) try { await webpush.sendNotification(s.sub, JSON.stringify(m), { TTL: 43200, vapidDetails: { subject: Deno.env.get("ATLAS_WEB") || "https://sergiovignaroli.github.io/atlas-viajes/", publicKey: k.publicKey, privateKey: k.privateKey } }); n++; } catch (e: any) { if (e.statusCode === 404 || e.statusCode === 410) await db.from("atlas_push").delete().eq("endpoint", s.endpoint); else console.error("aviso", e.statusCode || e.message); }
  return n;
}
/* parte: "mundo" recorre destinos; "rutas" revisa las rutas con precio objetivo. completo: incluye páginas que gastan créditos */
export async function vigia(db: any, uid: string, parte: string, completo: boolean) {
  const { data } = await db.from("atlas_docs").select("k,v,borrado").eq("uid", uid).or("k.like.watches/%,k.like.ofertas/%,k.eq.app/perfil");
  const D = Object.fromEntries((data || []).filter((x: any) => !x.borrado && x.v).map((x: any) => [x.k, x.v]));
  const pon = async (k: string, v: any) => { const { error } = await db.from("atlas_docs").upsert({ uid, k, v, t: Date.now(), borrado: false }); if (error) throw error; };
  const hist = D["ofertas/historial"]?.h || {}; prepara({ callTool: llama }, D["app/perfil"] || {}, hist);
  const dados = D["ofertas/avisos"]?.L || []; const A: any[] = [];
  const reciente = (k: string, p: number) => dados.some((a: any) => a.k === k && Date.now() - a.at < 5 * 864e5 && p > a.usd * .92);
  if (parte === "mundo") {
    const r = await rastreo(() => {}, { completo }); const ant = D["ofertas/ultima"];
    /* En las pasadas livianas se conservan las ofertas de páginas leídas hace menos de 30 horas */
    let L = r.L; if (!completo && ant?.L) { const v = new Set(L.map((x: any) => x.k)); L = [...L, ...ant.L.filter((x: any) => !v.has(x.k) && Date.now() - (x.at || ant.at) < 108e6)]; }
    L = L.map((x: any) => ({ ...x, at: x.at || Date.now() })).sort((a: any, b: any) => a.usd - b.usd).slice(0, 220);
    await pon("ofertas/ultima", { id: "ultima", at: Date.now(), L, F: r.F, auto: true }); await pon("ofertas/historial", { id: "historial", h: sumaHist(hist, r.L) });
    for (const x of r.L.filter((x: any) => x.baja >= (/mediana/.test(x.contra) ? 25 : 35) && !/sin tasas/.test(x.tipo)).sort((a: any, b: any) => b.baja - a.baja).slice(0, 3)) if (!reciente(x.k, x.usd)) A.push({ k: x.k, usd: x.usd, titulo: `${x.desde} a ${x.ciudad}: USD ${Math.round(x.usd)}`, texto: `${x.baja} % menos que ${x.contra}. ${x.cuando || ""} ${x.nota ? "Ojo: " + x.nota : ""}`.trim().slice(0, 220), url: x.url });
  } else for (const w of Object.entries(D).filter(([k]) => k.startsWith("watches/")).map((x) => x[1] as any).filter((w: any) => w.date > new Date().toISOString().slice(0, 10)).slice(0, 6)) {
    const g = D["ofertas/w-" + w.id] || { id: "w-" + w.id, hist: [] };
    try { const r = await todosVuelos({ from: w.from, to: w.to, date: w.date, ret: w.ret, adults: 1, cur: "USD", flex: 0 }, () => {}, { completo }); const b = [...r.L].sort((a: any, c: any) => a.usd - c.usd)[0];
      if (b) { g.hist = [...g.hist, { at: Date.now(), p: Math.round(b.usd), src: b.src, url: b.bookingUrl }].slice(-120); g.err = ""; const k = "w-" + w.id, lim = Number(w.target) || 0; if (lim && b.usd <= lim && !reciente(k, b.usd)) A.push({ k, usd: b.usd, titulo: `${w.from} a ${w.to} llegó a tu precio: USD ${Math.round(b.usd)}`, texto: `En ${b.src}. Tu objetivo era USD ${lim}. ${b.riesgos.filter((x: any) => x[0] === "bad").map((x: any) => x[1]).join(". ")}`.slice(0, 220), url: b.bookingUrl }); } else g.err = "Sin vuelos para esas fechas"; }
    catch (e: any) { g.err = String(e.message || e).slice(0, 160); } g.at = Date.now(); await pon("ofertas/w-" + w.id, g);
  }
  let env = 0; for (const a of A) env += await avisa(db, uid, { titulo: a.titulo, texto: a.texto, url: "#ofertas", tag: a.k });
  if (A.length) await pon("ofertas/avisos", { id: "avisos", L: [...A.map((a) => ({ ...a, at: Date.now() })), ...dados].slice(0, 60) });
  return { avisos: A.length, enviados: env };
}
