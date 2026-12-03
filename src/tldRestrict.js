export const BLOCKED_DOMAINS = [".gov", ".space", ".mil", ".us.com"];

export function checkRestrictedTld(hostname, proxyOrigin, corsHeaders = {}) {
  const cleanHost = (hostname || "").toLowerCase().trim();
  const matchedTld = BLOCKED_DOMAINS.find((entry) => {
    const normalized = entry.toLowerCase().trim();
    const bare = normalized.startsWith(".") ? normalized.slice(1) : normalized;
    return cleanHost === bare || cleanHost.endsWith(`.${bare}`);
  });

  if (!matchedTld) {
    return null;
  }

  const restrictedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Domain Restricted - SCORS</title>
  <link rel="icon" type="image/x-icon" href="${proxyOrigin}/assets/favicon.ico">
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 1rem; }
    .card { background: #1e293b; padding: 2.5rem 2rem; border-radius: 16px; box-shadow: 0 10px 25px rgba(0,0,0,0.5); width: 100%; max-width: 480px; text-align: center; border: 1px solid #334155; }
    .badge { display: inline-block; padding: 0.35rem 0.75rem; border-radius: 9999px; background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.35); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; margin-bottom: 1rem; }
    h1 { margin: 0 0 0.75rem 0; font-size: 1.5rem; color: #f8fafc; }
    p { font-size: 0.95rem; color: #94a3b8; margin: 0 0 1.25rem 0; line-height: 1.5; }
    p a { color: #fb923c; text-decoration: underline; }
    p a:hover { color: #fdba74; }
    code { color: #fb923c; background: #0f172a; padding: 0.15rem 0.4rem; border-radius: 6px; font-weight: 600; }
    a.btn { display: inline-block; margin-top: 0.5rem; padding: 0.75rem 1.4rem; border-radius: 8px; background: #f97316; color: #fff; font-weight: 600; font-size: 0.9rem; text-decoration: none; transition: background 0.2s; }
    a.btn:hover { background: #ea580c; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">Domain Blocked</div>
    <h1><code>${matchedTld}</code> domains have been restricted</h1>
    <p><strong>${matchedTld}</strong> domains are blacklisted due to suspicious requests from multiple IPs.</p>
    <p>Is your website blocked? Submit an appeal <a href="https://github.com/z6sGD/SCORS/issues" target="_blank" rel="noopener noreferrer">here</a>.</p>
    <a href="${proxyOrigin}/" class="btn">Return to SCORS</a>
  </div>
</body>
</html>`;

  return new Response(restrictedHtml, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      ...corsHeaders,
    },
  });
}
