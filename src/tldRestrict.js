const DEFAULT_RULES = {
  domains: [".gov", ".space", ".mil"],
  subdomains: ["admin."],
  paths: ["/admin", "/wp-admin", "/wp-login.php"],
  exact: ["stage.finassets.io/api"],
};

async function getBlocklistRules(env) {
  if (env && env.SCORS_BANLIST) {
    try {
      const raw = await env.SCORS_BANLIST.get("config:domain_blocklist", { cacheTtl: 60 });
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          domains: Array.isArray(parsed.domains) ? parsed.domains : DEFAULT_RULES.domains,
          subdomains: Array.isArray(parsed.subdomains) ? parsed.subdomains : DEFAULT_RULES.subdomains,
          paths: Array.isArray(parsed.paths) ? parsed.paths : DEFAULT_RULES.paths,
          exact: Array.isArray(parsed.exact) ? parsed.exact : DEFAULT_RULES.exact,
        };
      }
    } catch (_) {}
  }
  return DEFAULT_RULES;
}

export async function checkRestrictedUrl(targetUrl, proxyOrigin, env, corsHeaders = {}) {
  const rules = await getBlocklistRules(env);
  const cleanHost = (targetUrl.hostname || "").toLowerCase().trim();
  const cleanPath = (targetUrl.pathname || "/").toLowerCase();
  const fullHostAndPath = `${cleanHost}${cleanPath}`;

  let matchedRule = null;
  let blockType = "Domain";

  const matchedDomain = rules.domains.find((entry) => {
    const normalized = entry.toLowerCase().trim();
    const bare = normalized.startsWith(".") ? normalized.slice(1) : normalized;
    return cleanHost === bare || cleanHost.endsWith(`.${bare}`);
  });
  if (matchedDomain) {
    matchedRule = `${matchedDomain} domains`;
    blockType = "Domain";
  }

  if (!matchedRule) {
    const matchedSubdomain = rules.subdomains.find((prefix) => {
      const normalizedPrefix = prefix.toLowerCase().trim();
      const withDot = normalizedPrefix.endsWith(".") ? normalizedPrefix : `${normalizedPrefix}.`;
      return cleanHost.startsWith(withDot);
    });
    if (matchedSubdomain) {
      matchedRule = `${matchedSubdomain}* subdomains`;
      blockType = "Domain";
    }
  }

  if (!matchedRule) {
    const matchedExact = rules.exact.find((rule) => {
      const normalizedRule = rule.toLowerCase().trim().replace(/^https?:\/\//, "");
      return fullHostAndPath === normalizedRule || fullHostAndPath.startsWith(`${normalizedRule}/`);
    });
    if (matchedExact) {
      matchedRule = matchedExact;
      blockType = "URL";
    }
  }

  if (!matchedRule) {
    const matchedPath = rules.paths.find((keyword) => {
      const normalizedKw = keyword.toLowerCase().trim();
      const withSlash = normalizedKw.startsWith("/") ? normalizedKw : `/${normalizedKw}`;
      return (
        cleanPath === withSlash ||
        cleanPath.startsWith(`${withSlash}/`) ||
        cleanPath.startsWith(`${withSlash}.`) ||
        cleanPath.includes(`${withSlash}/`) ||
        cleanPath.includes(`${withSlash}.`) ||
        cleanPath.endsWith(withSlash)
      );
    });
    if (matchedPath) {
      matchedRule = `*${matchedPath} paths`;
      blockType = "URL";
    }
  }

  if (!matchedRule) {
    return null;
  }

  const restrictedHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${blockType} Restricted - SCORS</title>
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
    <div class="badge">${blockType} Blacklisted</div>
    <h1><code>${matchedRule}</code> have been restricted</h1>
    <p><strong>${matchedRule}</strong> are blacklisted due to suspicious requests from multiple IPs.</p>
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
