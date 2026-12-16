const DEFAULT_RULES_JSON = `{
  "presets": {
    "reason1": "Blacklisted due to suspicious requests from multiple IPs.",
    "reason2": "Government and military domains cannot be accessed through SCORS.",
    "reason3": "Administrative and login panels are restricted due to security issues.",
    "reason4": "Blocked due to excessive bandwidth usage."
  },
  "websites": [
    { "match": "glassesusa.com", "reason": "STOP BUYING GLASSES PLEASE" }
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
    { "match": "/wp-login", "reason": "reason3" }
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
    for (const entry
