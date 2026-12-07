const DEFAULT_MAINTENANCE = {
  enabled: false,
  message: "SCORS is currently undergoing scheduled maintenance and upgrades. Please check back in a few minutes.",
};

async function getMaintenanceConfig(env) {
  if (env && env.SCORS_BANLIST) {
    try {
      const raw = await env.SCORS_BANLIST.get("config:maintenance", { cacheTtl: 15 });
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          enabled: Boolean(parsed.enabled),
          message: parsed.message || DEFAULT_MAINTENANCE.message,
        };
      }
    } catch (_) {}
  }
  return DEFAULT_MAINTENANCE;
}

export async function checkMaintenanceMode(reqUrl, env, corsHeaders = {}) {
  if (reqUrl.pathname.startsWith("/assets/")) {
    return null;
  }

  const config = await getMaintenanceConfig(env);
  if (!config.enabled) {
    return null;
  }

  const maintenanceHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Maintenance Mode - SCORS</title>
  <link rel="icon" type="image/x-icon" href="${reqUrl.origin}/assets/favicon.ico">
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 1rem; }
    .card { background: #1e293b; padding: 2.5rem 2rem; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); width: 100%; max-width: 480px; text-align: center; border: 1px solid #334155; }
    .badge { display: inline-block; padding: 0.35rem 0.75rem; border-radius: 9999px; background: rgba(249, 115, 22, 0.15); color: #fb923c; border: 1px solid rgba(249, 115, 22, 0.35); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 1rem; }
    h1 { margin: 0 0 0.75rem 0; font-size: 1.5rem; color: #f8fafc; }
    p { font-size: 0.95rem; color: #94a3b8; margin: 0 0 1.5rem 0; line-height: 1.5; }
    button.btn { display: inline-block; padding: 0.75rem 1.4rem; border-radius: 8px; background: #f97316; color: #fff; font-weight: 600; font-size: 0.9rem; border: none; cursor: pointer; transition: background 0.2s; }
    button.btn:hover { background: #ea580c; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Maintenance Mode</div>
    <h1>SCORS is currently updating</h1>
    <p>${config.message}</p>
    <button class="btn" onclick="window.location.reload()">Refresh Page</button>
  </div>
</body>
</html>`;

  return new Response(maintenanceHtml, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Retry-After": "60",
      ...corsHeaders,
    },
  });
}
