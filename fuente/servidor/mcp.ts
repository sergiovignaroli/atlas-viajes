/* Cliente mínimo de los buscadores (protocolo MCP sobre HTTP) */
import { clave } from "./claves.ts";
export const SERV: Record<string, { url: string; tools: string[]; clave?: string }> = {
  "Kiwi.com": { url: "https://mcp.kiwi.com", tools: ["search-flight"] },
  "Expedia": { url: "https://www.expedia.com/mcp", tools: ["search_flights", "search_hotels"] },
  "lastminute.com": { url: "https://mcp.lastminute.com/mcp", tools: ["search_flights"] },
  "eDreams": { url: "https://www.edreams.com/ai-travel-assistant/claude/v1/mcp", tools: ["search_flights", "search_hotels"] },
  "Rome2Rio": { url: "https://chatgpt-app.rome2rio.com/mcp", tools: ["get-routes", "get-schedules"] },
  "Booking.com": { url: "https://demandapi-mcp.booking.com/v1/mcp/8132308", tools: ["accommodations_search"] },
  "Skiplagged": { url: "https://mcp.skiplagged.com/mcp", tools: ["sk_flights_search", "sk_destinations_anywhere", "sk_flight_deals", "sk_cars_search", "sk_hotels_search"] },
  "Firecrawl": { url: "https://mcp.firecrawl.dev/v2/mcp", tools: ["firecrawl_scrape", "firecrawl_search", "alexandria_library_read"], clave: "FIRECRAWL_API_KEY" },
};
export class Falla extends Error { constructor(public code: string, m: string) { super(m); } }
const ses = new Map<string, string>();
let n = 0;
async function rpc(url: string, auth: string | undefined, method: string, params: unknown, aviso = false) {
  const h: Record<string, string> = { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18", "user-agent": "travel-client/1.0" };
  if (auth) h.authorization = "Bearer " + auth;
  const s = ses.get(url); if (s) h["mcp-session-id"] = s;
  const id = ++n;
  const r = await fetch(url, { method: "POST", headers: h, body: JSON.stringify({ jsonrpc: "2.0", ...(aviso ? {} : { id }), method, params }), signal: AbortSignal.timeout(100_000) });
  const ns = r.headers.get("mcp-session-id"); if (ns) ses.set(url, ns);
  if (aviso) { await r.body?.cancel(); return null; }
  const t = await r.text();
  if (!r.ok) throw new Falla("http_" + r.status, r.status === 429 ? "llegó a su límite de consultas" : r.status === 403 || r.status === 406 ? "no acepta consultas desde tu servidor, abrilo por el enlace" : "respondió " + r.status);
  const L = (r.headers.get("content-type") || "").includes("event-stream") ? t.split(/\r?\n\r?\n/).map((b) => b.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n")).filter(Boolean) : [t];
  for (const x of L) { let j; try { j = JSON.parse(x); } catch { continue; } if (j.id === id) { if (j.error) throw new Falla("rpc", String(j.error.message).slice(0, 200)); return j.result; } }
  throw new Falla("vacio", "no devolvió respuesta");
}
async function inicia(s: { url: string }, auth?: string) {
  await rpc(s.url, auth, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "travel-client", version: "1.0" } });
  await rpc(s.url, auth, "notifications/initialized", {}, true).catch(() => {});
}
export async function lista(server: string) { const s = SERV[server]; const a = s.clave ? await clave(s.clave) : undefined; ses.delete(s.url); await inicia(s, a); return await rpc(s.url, a, "tools/list", {}); }
export async function llama(server: string, tool: string, input: unknown) {
  const s = SERV[server];
  if (!s || !s.tools.includes(tool)) throw new Falla("no_permitido", "Esa consulta no está habilitada");
  const auth = s.clave ? await clave(s.clave) : undefined;
  if (s.clave && !auth) throw new Falla("sin_clave", "falta cargar la clave de Firecrawl en el servidor");
  if (!ses.has(s.url)) await inicia(s, auth);
  let r;
  try { r = await rpc(s.url, auth, "tools/call", { name: tool, arguments: input }); }
  catch (e) { if (!/http_40[04]/.test((e as Falla).code)) throw e; ses.delete(s.url); await inicia(s, auth); r = await rpc(s.url, auth, "tools/call", { name: tool, arguments: input }); }
  if (r?.isError) throw new Falla("herramienta", String(r.content?.find((c: any) => c.type === "text")?.text || "rechazó la consulta").slice(0, 200));
  return { payload: r?.structuredContent, content: r?.content || [] };
}
