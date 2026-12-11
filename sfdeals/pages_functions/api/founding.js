// Founding-list signup. Public, no authentication: stores an email (and nothing else) in the existing INBOUND KV
// under founding:<id>. There is no read endpoint on purpose; export the list from the Cloudflare dashboard.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST,OPTIONS" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...cors } });
export async function onRequestOptions() { return new Response(null, { headers: cors }); }
export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return json({ ok: false, error: "bad_request" }, 400); }
  const email = String(b.email || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "email_required" }, 400);
  if (b.website) return json({ ok: true });                                       // honeypot
  if (!env.INBOUND) return json({ ok: false, error: "unavailable" }, 503);
  await env.INBOUND.put("founding:" + email, JSON.stringify({ email, at: new Date().toISOString() }));  // keyed by email: duplicates collapse
  return json({ ok: true });
}
