// deno-lint-ignore-file no-explicit-any
/* Claves de servicios externos: se guardan cifradas en Vault y nunca vuelven al navegador */
import { createClient } from "npm:@supabase/supabase-js@2";
export const NOMBRES = ["GEMINI_API_KEY", "FIRECRAWL_API_KEY", "ANTHROPIC_API_KEY", "RESEND_API_KEY"];
const memo = new Map<string, { v: string; t: number }>();
let db: any;
const base = () => db ??= createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
export async function clave(nombre: string): Promise<string> {
  const e = Deno.env.get(nombre); if (e) return e;
  const m = memo.get(nombre); if (m && Date.now() - m.t < 60_000) return m.v;
  const { data, error } = await base().rpc("atlas_clave", { nombre }); if (error) throw error;
  memo.set(nombre, { v: data || "", t: Date.now() }); return data || "";
}
/* Antes de guardar se prueba contra el servicio. Ninguna de estas consultas gasta créditos */
async function prueba(nombre: string, v: string) {
  const [url, headers]: [string, Record<string, string>] = nombre === "GEMINI_API_KEY" ? ["https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { "x-goog-api-key": v }]
    : nombre === "FIRECRAWL_API_KEY" ? ["https://api.firecrawl.dev/v2/team/credit-usage", { authorization: "Bearer " + v }]
    : nombre === "RESEND_API_KEY" ? ["https://api.resend.com/domains", { authorization: "Bearer " + v }]
    : ["https://api.anthropic.com/v1/models?limit=1", { "x-api-key": v, "anthropic-version": "2023-06-01" }];
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) }); const t = await r.text();
  /* Resend contesta 401 a una clave válida que solo sirve para enviar */
  return nombre === "RESEND_API_KEY" && /restricted/i.test(t) ? 200 : r.status;
}
export async function guarda(nombre: string, valor: string) {
  const v = String(valor || "").trim();
  if (!NOMBRES.includes(nombre)) throw new Error("Esa clave no existe en ATLAS");
  if (!/^[\x21-\x7e]{20,400}$/.test(v)) throw new Error("Eso no parece una clave: copiala entera, sin espacios");
  const st = await prueba(nombre, v); if ([400, 401, 403].includes(st)) throw new Error("El servicio rechazó esa clave. Copiala de nuevo o generá otra");
  const { error } = await base().rpc("atlas_clave", { nombre, valor: v }); if (error) throw new Error("no se pudo guardar");
  memo.delete(nombre); return { guardada: true, comprobada: st < 300 };
}
