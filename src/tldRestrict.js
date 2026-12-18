const DEFAULT_RULES_JSON = `{
  "presets": {
    "reason1": "Blacklisted due to suspicious requests from multiple IPs.",
    "reason2": "Government and military domains cannot be accessed through SCORS.",
    "reason3": "Administrative and login panels are restricted due to security issues.",
    "reason4": "Blocked due to excessive bandwidth usage.",
    "reason5": "Please do not buy stuff using the SCORS API."
  },
  "websites": [
    { "match": "glassesusa.com", "reason": "STOP BUYING GLASSES PLEASE" },
    { "match": "ciqaqns.xmu.edu.cn", "reason": "reason4" }
  ],
  "domains": [
    { "match": ".gov", "reason": "reason2" },
    { "match": ".space", "reason": "reason1" },
    { "match": ".mil", "reason": "reason2" }
  ],
  "subdomains": [
    { "match": "admin.", "reason": "reason3" }
  ],
  "paths": [
    { "match": "/admin", "reason": "reason3" },
    { "match": "/wp-admin", "reason": "reason3" },
    { "match": "/wp-login", "reason": "reason3" },
    { "match": "/payment", "reason": "reason5" },
    { "match": "/pay", "reason": "reason5" },
    { "match": "/withdrawl", "reason": "reason5" }
  ],
  "exact": [
    { "match": "stage.finassets.io/api", "reason": "reason1" }
  ]
}`;

const DEFAULT_RULES = JSON.parse(DEFAULT_RULES_JSON);

async function getBlocklistRules(env) {
  if (env && env.SCORS_BANLIST) {
    try {
      const raw = await env.SCORS_BANLIST.get("config:domain_blocklist", { cacheTtl: 60 });
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          presets:
            parsed.presets && typeof parsed.presets === "object"
              ? { ...DEFAULT_RULES.presets, ...parsed.presets }
              : DEFAULT_RULES.presets,
          websites: Array.isArray(parsed.websites) ? parsed.websites : DEFAULT_RULES.websites,
          domains: Array.isArray(parsed.domains) ? parsed.domains : DEFAULT_RULES.domains,
          subdomains: Array.isArray(parsed.subdomains) ? parsed.subdomains : DEFAULT_RULES.subdomains,
          paths: Array.isArray(parsed.paths) ? parsed.paths : DEFAULT_RULES.paths,
          exact: Array.isArray(parsed.exact) ? parsed.exact : DEFAULT_RULES.exact,
          reasons: parsed.reasons && typeof parsed.reasons === "object" ? parsed.reasons : DEFAULT_RULES.reasons,
        };
      }
    } catch (_) {}
  }
  return DEFAULT_RULES;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractRuleEntry(entry) {
  if (entry && typeof entry === "object") {
    return {
      value: String(entry.match || entry.rule || entry.value || ""),
      reason: entry.reason ? String(entry.reason) : null,
    };
  }
  return {
    value: String(entry ?? ""),
    reason: null,
  };
}

function applyPreset(reasonText, presetsMap) {
  if (!reasonText || !presetsMap || typeof presetsMap !== "object") return reasonText;
  const trimmed = reasonText.trim();
  if (Object.prototype.hasOwnProperty.call(presetsMap, trimmed)) {
    return String(presetsMap[trimmed]);
  }
  const lower = trimmed.toLowerCase();
  for (const [k, v] of Object.entries(presetsMap)) {
    if (String(k).toLowerCase().trim() === lower && v) {
      return String(v);
    }
  }
  return reasonText;
}

function resolveCustomReason(rawKey, inlineReason, reasonsMap, presetsMap) {
  let chosen = inlineReason || null;

  if (!chosen && reasonsMap && typeof reasonsMap === "object") {
    const lowerKey = rawKey.toLowerCase().trim();
    if (reasonsMap[rawKey]) {
      chosen = String(reasonsMap[rawKey]);
    } else if (reasonsMap[lowerKey]) {
      chosen = String(reasonsMap[lowerKey]);
    } else {
      for (const [k, v] of Object.entries(reasonsMap)) {
        if (String(k).toLowerCase().trim() === lowerKey && v) {
          chosen = String(v);
          break;
        }
      }
    }
  }

  return chosen ? applyPreset(chosen, presetsMap) : null;
}

export async function checkRestrictedUrl(targetUrl, proxyOrigin, env, corsHeaders = {}) {
  const rules = await getBlocklistRules(env);

  let parsedUrl;
  try {
    parsedUrl =
      targetUrl instanceof URL
        ? targetUrl
        : new URL(/^https?:\/\//i.test(String(targetUrl)) ? String(targetUrl) : `https://${targetUrl}`);
  } catch (_) {
    return null;
  }

  const cleanHost = (parsedUrl.hostname || "").toLowerCase().trim();
  const hostWithoutWww = cleanHost.startsWith("www.") ? cleanHost.slice(4) : cleanHost;

  let decodedPathname = parsedUrl.pathname || "/";
  try {
    decodedPathname = decodeURIComponent(decodedPathname);
  } catch (_) {}
  const cleanPath = decodedPathname.toLowerCase();
  const normalizedPath = cleanPath.length > 1 ? cleanPath.replace(/\/+$/, "") : cleanPath;

  const fullHostAndPath = `${cleanHost}${normalizedPath}`;
  const fullNoWwwAndPath = `${hostWithoutWww}${normalizedPath}`;

  let matchedRule = null;
  let customReason = null;
  let blockType = "Domain";
  let isPlural = true;

  for (const entry of rules.websites) {
    const { value, reason } = extractRuleEntry(entry);
    const normalizedSite = value
      .toLowerCase()
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "");
    if (!normalizedSite) continue;
    const siteWithoutWww = normalizedSite.startsWith("www.") ? normalizedSite.slice(4) : normalizedSite;
    if (
      cleanHost === normalizedSite ||
      hostWithoutWww === siteWithoutWww ||
      cleanHost.endsWith(`.${siteWithoutWww}`)
    ) {
      matchedRule = normalizedSite;
      customReason = resolveCustomReason(value, reason, rules.reasons, rules.presets);
      blockType = "Website";
      isPlural = false;
      break;
    }
  }

  if (!matchedRule) {
    for (const entry of rules.domains) {
      const { value, reason } = extractRuleEntry(entry);
      const normalized = value.toLowerCase().trim();
      if (!normalized) continue;
      const bare = normalized.startsWith(".") ? normalized.slice(1) : normalized;
      if (cleanHost === bare || cleanHost.endsWith(`.${bare}`)) {
        matchedRule = `${value} domains`;
        customReason = resolveCustomReason(value, reason, rules.reasons, rules.presets);
        blockType = "Domain";
        isPlural = true;
        break;
      }
    }
  }

  if (!matchedRule) {
    for (const entry of rules.subdomains) {
      const { value, reason } = extractRuleEntry(entry);
      const normalizedPrefix = value.toLowerCase().trim().replace(/^\.+/, "");
      if (!normalizedPrefix) continue;
      const withDot = normalizedPrefix.endsWith(".") ? normalizedPrefix : `${normalizedPrefix}.`;
      if (
        cleanHost.startsWith(withDot) ||
        hostWithoutWww.startsWith(withDot) ||
        cleanHost.includes(`.${withDot}`)
      ) {
        matchedRule = `${value}* subdomains`;
        customReason = resolveCustomReason(value, reason, rules.reasons, rules.presets);
        blockType = "Domain";
        isPlural = true;
        break;
      }
    }
  }

  if (!matchedRule) {
    for (const entry of rules.exact) {
      const { value, reason } = extractRuleEntry(entry);
      const normalizedRule = value
        .toLowerCase()
        .trim()
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
      if (!normalizedRule) continue;
      if (
        fullHostAndPath === normalizedRule ||
        fullHostAndPath.startsWith(`${normalizedRule}/`) ||
        fullNoWwwAndPath === normalizedRule ||
        fullNoWwwAndPath.startsWith(`${normalizedRule}/`)
      ) {
        matchedRule = value;
        customReason = resolveCustomReason(value, reason, rules.reasons, rules.presets);
        blockType = "URL";
        isPlural = false;
        break;
      }
    }
  }

  if (!matchedRule) {
    for (const entry of rules.paths) {
      const { value, reason } = extractRuleEntry(entry);
      const normalizedKw = value.toLowerCase().trim().replace(/\/+$/, "");
      if (!normalizedKw) continue;
      const withSlash = normalizedKw.startsWith("/") ? normalizedKw : `/${normalizedKw}`;
      if (
        normalizedPath === withSlash ||
        normalizedPath.startsWith(`${withSlash}/`) ||
        normalizedPath.startsWith(`${withSlash}.`) ||
        normalizedPath.includes(`${withSlash}/`) ||
        normalizedPath.includes(`${withSlash}.`) ||
        normalizedPath.endsWith(withSlash)
      ) {
        matchedRule = `*${value} paths`;
        customReason = resolveCustomReason(value, reason, rules.reasons, rules.presets);
        blockType = "URL";
        isPlural = true;
        break;
      }
    }
  }

  if (!matchedRule) {
    return null;
  }

  const haveHas = isPlural ? "have" : "has";
  const areIs = isPlural ? "are" : "is";
  const reasonParagraph = customReason
    ? `<p>${escapeHtml(customReason)}</p>`
    : `<p><strong>${escapeHtml(matchedRule)}</strong> ${areIs} blacklisted due to suspicious requests from multiple IPs.</p>`;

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
    <h1><code>${escapeHtml(matchedRule)}</code> ${haveHas} been restricted</h1>
    ${reasonParagraph}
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

export const checkRestrictedTld = checkRestrictedUrl;
