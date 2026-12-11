// Free Cloudflare Workers cron that dispatches the GitHub Actions heartbeat every 2 hours.
// GitHub's own `schedule` trigger is best-effort (delayed/dropped at busy times, disabled after 60 days without
// repo activity); this makes the 2-hour cadence dependable. CPU use is one HTTPS call, well inside the free tier.
// Secret (set by the repo owner, never committed): GITHUB_TOKEN = fine-grained PAT, repo iamdexx/Sfdeals only,
// permission "Actions: Read and write". Deploy: cd cloudflare/heartbeat-trigger && npx wrangler secret put GITHUB_TOKEN && npx wrangler deploy
const REPO = "iamdexx/Sfdeals";
const WORKFLOW = "nightly.yml";

async function dispatch(env) {
  if (!env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN secret is not set on the worker");
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "sfdeals-heartbeat-trigger",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (r.status !== 204) throw new Error(`dispatch failed: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status;
}

export default {
  // Throwing marks the cron invocation as failed in the Cloudflare dashboard (no silent success).
  async scheduled(event, env, ctx) {
    await dispatch(env);
  },
  // GET /health shows the worker is deployed; it never dispatches (no public trigger endpoint).
  async fetch(request, env) {
    return new Response(JSON.stringify({ ok: true, token_configured: !!env.GITHUB_TOKEN }), { headers: { "content-type": "application/json" } });
  },
};
