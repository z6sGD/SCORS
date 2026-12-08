// for anyone reading this, i made it hidden under a password because i feel like some people can abuse this system to get ulimited requests without a rate limit.

export async function handleDevAuthRequest(request, env, corsHeaders = {}) {
  try {
    const body = await request.json();
    const submitted = String(body?.password || "");
    const expected = String(env?.SCORS_DEV_PASSWORD || "");

    if (!expected || submitted !== expected) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid developer password" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(`scors-dev:${expected}`));
    const token = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    return new Response(JSON.stringify({ ok: true, token }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (_) {
    return new Response(JSON.stringify({ ok: false, error: "Bad request" }), {
      status: 400,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}

export function getDevModeClientShim() {
  return `<script>
(function() {
  if (window.__SCORS_DEV_INIT__) return;
  window.__SCORS_DEV_INIT__ = true;

  const TOKEN_KEY = "__scors_dev_token";
  const PERSIST_KEY = "__scors_dev_persist";
  const logs = [];
  const netLogs = [];
  const MAX_LOGS = 250;

  let drawerEl = null;
  let ballBtn = null;
  let activeTab = "elements";
  let isOpen = false;
  let selectedDomEl = null;
  let errorCount = 0;
  let warnCount = 0;

  function isAuthenticated() {
    return Boolean(sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY));
  }

  function isPersistEnabled() {
    return localStorage.getItem(PERSIST_KEY) === "true";
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateCounters() {
    if (!drawerEl) return;
    const errBadge = drawerEl.querySelector("#__scors_err_count");
    const warnBadge = drawerEl.querySelector("#__scors_warn_count");
    if (errBadge) errBadge.textContent = String(errorCount);
    if (warnBadge) warnBadge.textContent = String(warnCount);
  }

  function pushLog(level, direction, source, detail) {
    if (level === "error") errorCount++;
    if (level === "warn") warnCount++;
    logs.push({
      time: new Date().toLocaleTimeString([], { hour12: false }),
      level,
      direction,
      source,
      detail: String(detail || "").slice(0, 800),
    });
    if (logs.length > MAX_LOGS) logs.shift();
    updateCounters();
    if (isOpen && activeTab === "console") renderConsole();
  }

  function pushNet(method, status, url, durationMs) {
    netLogs.push({
      time: new Date().toLocaleTimeString([], { hour12: false }),
      method,
      status,
      url,
      durationMs,
    });
    if (netLogs.length > MAX_LOGS) netLogs.shift();
    if (isOpen && activeTab === "network") renderNetwork();
  }

  // 1. Runtime & Unhandled Promise Errors
  window.addEventListener("error", (e) => {
    const loc = e.filename ? e.filename.split("/").pop() + ":" + e.lineno : "Script";
    pushLog("error", "RUNTIME", loc, e.message);
  }, true);

  window.addEventListener("unhandledrejection", (e) => {
    const reason = e.reason?.message || String(e.reason || "Unhandled Promise Rejection");
    pushLog("error", "RUNTIME", "Promise", reason);
  });

  // 2. Console Interceptors
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;

  console.log = function(...args) {
    pushLog("info", "LOG", "console", args.map(a => typeof a === "object" ? JSON.stringify(a) : String(a)).join(" "));
    return origLog.apply(this, args);
  };
  console.warn = function(...args) {
    pushLog("warn", "WARN", "console", args.map(a => typeof a === "object" ? JSON.stringify(a) : String(a)).join(" "));
    return origWarn.apply(this, args);
  };
  console.error = function(...args) {
    pushLog("error", "ERR", "console", args.map(a => typeof a === "object" ? JSON.stringify(a) : String(a)).join(" "));
    return origError.apply(this, args);
  };

  // 3. Fetch & XHR Interceptors
  const origFetch = window.fetch;
  window.fetch = async function(input, init) {
    const url = typeof input === "string" ? input : (input?.url || "unknown");
    const method = (init?.method || input?.method || "GET").toUpperCase();
    const t0 = performance.now();
    try {
      const res = await origFetch.apply(this, arguments);
      const ms = Math.round(performance.now() - t0);
      pushNet(method, res.status, url, ms);
      if (!res.ok) {
        pushLog("error", "IN", method + " " + res.status, url);
      }
      return res;
    } catch (err) {
      const ms = Math.round(performance.now() - t0);
      pushNet(method, "ERR", url, ms);
      pushLog("error", "OUT", method + " FAILED", url + " -> " + (err?.message || err));
      throw err;
    }
  };

  const origXhrOpen = XMLHttpRequest.prototype.open;
  const origXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url) {
    this.__scorsMethod = String(method || "GET").toUpperCase();
    this.__scorsUrl = String(url || "");
    return origXhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function() {
    const t0 = performance.now();
    this.addEventListener("load", () => {
      const ms = Math.round(performance.now() - t0);
      pushNet(this.__scorsMethod, this.status, this.__scorsUrl, ms);
      if (this.status >= 400) {
        pushLog("error", "IN", this.__scorsMethod + " " + this.status, this.__scorsUrl);
      }
    });
    this.addEventListener("error", () => {
      const ms = Math.round(performance.now() - t0);
      pushNet(this.__scorsMethod, "ERR", this.__scorsUrl, ms);
      pushLog("error", "OUT", this.__scorsMethod + " XHR ERR", this.__scorsUrl);
    });
    return origXhrSend.apply(this, arguments);
  };

  // 4. Glowing Toggle Ball Next to GitHub Icon
  function injectToggleBall() {
    if (ballBtn && document.contains(ballBtn)) return;

    ballBtn = document.createElement("button");
    ballBtn.id = "__scors_dev_ball";
    ballBtn.title = "Toggle SCORS DevTools (Ctrl+Shift+X)";
    ballBtn.setAttribute("aria-label", "Toggle SCORS DevTools");
    ballBtn.style.cssText =
      "width:14px;height:14px;border-radius:9999px;border:2px solid #202124;" +
      "background:radial-gradient(circle at 35% 35%, #8ab4f8, #1a73e8);" +
      "box-shadow:0 0 8px rgba(138,180,248,0.85), 0 0 14px rgba(26,115,232,0.6);" +
      "cursor:pointer;padding:0;margin-left:8px;display:inline-flex;align-items:center;" +
      "justify-content:center;vertical-align:middle;transition:transform 0.15s, box-shadow 0.15s;z-index:2147483646;";

    ballBtn.addEventListener("mouseenter", () => {
      ballBtn.style.transform = "scale(1.25)";
    });
    ballBtn.addEventListener("mouseleave", () => {
      ballBtn.style.transform = "scale(1)";
    });
    ballBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleDrawer();
    });

    // Locate GitHub icon/link in header/nav to dock right beside it
    const ghTarget = document.querySelector(
      'a[href*="github.com"], [aria-label*="GitHub" i], [title*="GitHub" i], .github-icon, #github-link'
    );
    if (ghTarget && ghTarget.parentElement) {
      ghTarget.insertAdjacentElement("afterend", ballBtn);
    } else {
      // Fallback: fixed top-right dock if no GitHub icon exists on the proxied site
      ballBtn.style.position = "fixed";
      ballBtn.style.top = "14px";
      ballBtn.style.right = "14px";
      ballBtn.style.marginLeft = "0";
      document.documentElement.appendChild(ballBtn);
    }
  }

  // 5. DOM Tree & Styles Renderer (Elements Tab)
  function buildDomTreeHtml(el, depth) {
    if (!el || el.nodeType !== 1 || depth > 4) return "";
    if (el.id === "__scors_devtools" || el.id === "__scors_dev_modal" || el.id === "__scors_dev_ball") return "";

    const tag = el.tagName.toLowerCase();
    const attrs = Array.from(el.attributes || [])
      .slice(0, 4)
      .map((a) => ' <span style="color:#9aa0a6;">' + escapeHtml(a.name) + '</span>="<span style="color:#f28b82;">' + escapeHtml(a.value.slice(0, 45)) + '</span>"')
      .join("");

    const children = Array.from(el.children || []).filter(
      (c) => c.id !== "__scors_devtools" && c.id !== "__scors_dev_modal" && c.id !== "__scors_dev_ball"
    );
    const pad = depth * 14;
    const isSelected = selectedDomEl === el;
    const rowBg = isSelected ? "#28323e" : "transparent";

    if (!children.length) {
      const text = (el.textContent || "").trim().slice(0, 40);
      return '<div data-scors-node="1" style="padding:2px 6px 2px ' + (pad + 12) + 'px;background:' + rowBg + ';cursor:pointer;white-space:nowrap;">' +
        '<span style="color:#8ab4f8;">&lt;' + tag + '</span>' + attrs + '<span style="color:#8ab4f8;">&gt;</span>' +
        (text ? '<span style="color:#e8eaed;">' + escapeHtml(text) + '</span>' : "") +
        '<span style="color:#8ab4f8;">&lt;/' + tag + '&gt;</span>' +
      '</div>';
    }

    const inner = children.map((c) => buildDomTreeHtml(c, depth + 1)).join("");
    return '<div>' +
      '<div data-scors-node="1" style="padding:2px 6px 2px ' + pad + 'px;background:' + rowBg + ';cursor:pointer;white-space:nowrap;">' +
        '<span style="color:#9aa0a6;margin-right:4px;">&#9662;</span>' +
        '<span style="color:#8ab4f8;">&lt;' + tag + '</span>' + attrs + '<span style="color:#8ab4f8;">&gt;</span>' +
      '</div>' +
      inner +
      '<div style="padding:2px 6px 2px ' + (pad + 12) + 'px;color:#8ab4f8;white-space:nowrap;">&lt;/' + tag + '&gt;</div>' +
    '</div>';
  }

  function renderElements() {
    if (!drawerEl) return;
    const treePane = drawerEl.querySelector("#__scors_dom_tree");
    const stylesPane = drawerEl.querySelector("#__scors_styles_pane");
    if (!treePane || !stylesPane) return;

    if (!selectedDomEl) selectedDomEl = document.body;

    // Map DOM nodes to clickable rows
    const nodeMap = [];
    function walk(el, depth) {
      if (!el || el.nodeType !== 1 || depth > 4) return "";
      if (el.id === "__scors_devtools" || el.id === "__scors_dev_modal" || el.id === "__scors_dev_ball") return "";
      const idx = nodeMap.push(el) - 1;
      const tag = el.tagName.toLowerCase();
      const attrs = Array.from(el.attributes || [])
        .slice(0, 4)
        .map((a) => ' <span style="color:#9aa0a6;">' + escapeHtml(a.name) + '</span>="<span style="color:#f28b82;">' + escapeHtml(a.value.slice(0, 40)) + '</span>"')
        .join("");
      const children = Array.from(el.children || []).filter(
        (c) => c.id !== "__scors_devtools" && c.id !== "__scors_dev_modal" && c.id !== "__scors_dev_ball"
      );
      const pad = depth * 14;
      const isSelected = selectedDomEl === el;
      const rowBg = isSelected ? "#28323e" : "transparent";

      if (!children.length) {
        const text = (el.textContent || "").trim().slice(0, 36);
        return '<div data-node-idx="' + idx + '" style="padding:2px 6px 2px ' + (pad + 12) + 'px;background:' + rowBg + ';cursor:pointer;white-space:nowrap;">' +
          '<span style="color:#8ab4f8;">&lt;' + tag + '</span>' + attrs + '<span style="color:#8ab4f8;">&gt;</span>' +
          (text ? '<span style="color:#e8eaed;">' + escapeHtml(text) + '</span>' : "") +
          '<span style="color:#8ab4f8;">&lt;/' + tag + '&gt;</span>' +
        '</div>';
      }
      const inner = children.map((c) => walk(c, depth + 1)).join("");
      return '<div>' +
        '<div data-node-idx="' + idx + '" style="padding:2px 6px 2px ' + pad + 'px;background:' + rowBg + ';cursor:pointer;white-space:nowrap;">' +
          '<span style="color:#9aa0a6;margin-right:4px;">&#9662;</span>' +
          '<span style="color:#8ab4f8;">&lt;' + tag + '</span>' + attrs + '<span style="color:#8ab4f8;">&gt;</span>' +
        '</div>' +
        inner +
        '<div style="padding:2px 6px 2px ' + (pad + 12) + 'px;color:#8ab4f8;white-space:nowrap;">&lt;/' + tag + '&gt;</div>' +
      '</div>';
    }

    treePane.innerHTML =
      '<div style="color:#9aa0a6;padding:2px 6px;">&lt;!DOCTYPE html&gt;</div>' +
      walk(document.documentElement, 0);

    treePane.querySelectorAll("[data-node-idx]").forEach((row) => {
      row.addEventListener("click", () => {
        const idx = Number(row.getAttribute("data-node-idx"));
        if (nodeMap[idx]) {
          selectedDomEl = nodeMap[idx];
          renderElements();
        }
      });
    });

    const cs = window.getComputedStyle(selectedDomEl);
    const inlineCss = selectedDomEl.getAttribute("style") || "";
    const props = ["display", "position", "width", "height", "color", "background-color", "font-size", "margin", "padding"];
    const computedRows = props
      .map((p) => '<div style="padding:2px 0;"><span style="color:#8ab4f8;">' + p + '</span>: <span style="color:#e8eaed;">' + escapeHtml(cs.getPropertyValue(p)) + '</span>;</div>')
      .join("");

    stylesPane.innerHTML =
      '<div style="border-bottom:1px solid #3c4043;padding:8px;">' +
        '<div style="color:#9aa0a6;margin-bottom:4px;">element.style {</div>' +
        '<textarea id="__scors_inline_style" rows="2" placeholder="color: #8ab4f8;" style="width:100%;box-sizing:border-box;background:#292a2d;color:#f28b82;border:1px solid #3c4043;border-radius:4px;padding:4px 6px;font-family:monospace;font-size:11px;resize:vertical;">' + escapeHtml(inlineCss) + '</textarea>' +
        '<div style="color:#9aa0a6;margin-top:2px;">}</div>' +
      '</div>' +
      '<div style="padding:8px;">' +
        '<div style="color:#9aa0a6;margin-bottom:4px;">Computed (' + escapeHtml(selectedDomEl.tagName.toLowerCase()) + ') {</div>' +
        '<div style="padding-left:10px;">' + computedRows + '</div>' +
        '<div style="color:#9aa0a6;margin-top:4px;">}</div>' +
      '</div>';

    const styleEditor = stylesPane.querySelector("#__scors_inline_style");
    if (styleEditor) {
      styleEditor.addEventListener("input", () => {
        selectedDomEl.setAttribute("style", styleEditor.value);
      });
    }
  }

  function renderConsole() {
    if (!drawerEl) return;
    const list = drawerEl.querySelector("#__scors_console_list");
    if (!list) return;
    if (!logs.length) {
      list.innerHTML = '<div style="color:#9aa0a6;padding:12px;">No console logs or errors captured yet.</div>';
      return;
    }
    list.innerHTML = logs.map((l) => {
      const bg = l.level === "error" ? "rgba(242,139,130,0.12)" : l.level === "warn" ? "rgba(253,214,99,0.10)" : "transparent";
      const fg = l.level === "error" ? "#f28b82" : l.level === "warn" ? "#fdd663" : "#e8eaed";
      const border = l.level === "error" ? "rgba(242,139,130,0.3)" : l.level === "warn" ? "rgba(253,214,99,0.25)" : "#2d2e31";
      return '<div style="padding:4px 10px;background:' + bg + ';color:' + fg + ';border-bottom:1px solid ' + border + ';display:flex;gap:8px;align-items:flex-start;">' +
        '<span style="color:#9aa0a6;flex-shrink:0;">' + l.time + '</span>' +
        '<span style="background:#3c4043;color:#8ab4f8;padding:0 4px;border-radius:3px;font-size:10px;flex-shrink:0;">' + l.direction + '</span>' +
        '<span style="font-weight:600;flex-shrink:0;">' + escapeHtml(l.source) + ':</span>' +
        '<span style="word-break:break-all;">' + escapeHtml(l.detail) + '</span>' +
      '</div>';
    }).join("");
    list.scrollTop = list.scrollHeight;
  }

  function renderNetwork() {
    if (!drawerEl) return;
    const body = drawerEl.querySelector("#__scors_net_rows");
    if (!body) return;
    if (!netLogs.length) {
      body.innerHTML = '<tr><td colspan="4" style="padding:12px;color:#9aa0a6;">No network requests recorded yet.</td></tr>';
      return;
    }
    body.innerHTML = netLogs.map((n) => {
      const ok = typeof n.status === "number" && n.status < 400;
      const color = ok ? "#81c995" : "#f28b82";
      return '<tr style="border-bottom:1px solid #2d2e31;">' +
        '<td style="padding:4px 8px;color:' + color + ';font-weight:600;">' + escapeHtml(n.status) + '</td>' +
        '<td style="padding:4px 8px;color:#9aa0a6;">' + escapeHtml(n.method) + '</td>' +
        '<td style="padding:4px 8px;color:#e8eaed;word-break:break-all;">' + escapeHtml(n.url) + '</td>' +
        '<td style="padding:4px 8px;color:#9aa0a6;text-align:right;">' + n.durationMs + ' ms</td>' +
      '</tr>';
    }).join("");
  }

  // 6. Chrome DevTools Dark UI Drawer (1:1 Palette)
  function buildDrawerUI() {
    if (drawerEl) return;
    drawerEl = document.createElement("div");
    drawerEl.id = "__scors_devtools";
    drawerEl.style.cssText =
      "position:fixed;left:0;right:0;bottom:0;height:340px;background:#202124;color:#e8eaed;" +
      "border-top:1px solid #3c4043;z-index:2147483647;display:none;flex-direction:column;" +
      "font-family:Consolas,'Lucida Console',Menlo,Monaco,monospace;font-size:12px;box-shadow:0 -6px 24px rgba(0,0,0,0.6);";

    const tabs = [
      { id: "elements", label: "Elements" },
      { id: "console", label: "Console" },
      { id: "sources", label: "Sources" },
      { id: "network", label: "Network" },
      { id: "performance", label: "Performance" },
      { id: "memory", label: "Memory" },
      { id: "application", label: "Application" },
      { id: "security", label: "Security" },
      { id: "lighthouse", label: "Lighthouse" },
      { id: "settings", label: "Settings" },
    ];

    const tabButtonsHtml = tabs
      .map((t) =>
        '<button data-dev-tab="' + t.id + '" style="background:transparent;border:none;border-bottom:2px solid transparent;color:#9aa0a6;padding:6px 10px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;font-size:12px;cursor:pointer;white-space:nowrap;">' +
        t.label +
        '</button>'
      )
      .join("");

    drawerEl.innerHTML =
      // Top Chrome DevTools Tab Strip
      '<div style="display:flex;align-items:center;justify-content:space-between;background:#292a2d;border-bottom:1px solid #3c4043;padding:0 8px;height:29px;user-select:none;">' +
        '<div style="display:flex;align-items:center;overflow-x:auto;">' +
          '<button id="__scors_pick_el" title="Select an element in the page to inspect it" style="background:transparent;border:none;color:#9aa0a6;padding:4px 8px;cursor:pointer;font-size:13px;">&#9635;</button>' +
          tabButtonsHtml +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:10px;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;font-size:11px;flex-shrink:0;">' +
          '<span style="color:#f28b82;display:inline-flex;align-items:center;gap:3px;">&#10006; <span id="__scors_err_count">0</span></span>' +
          '<span style="color:#fdd663;display:inline-flex;align-items:center;gap:3px;">&#9888; <span id="__scors_warn_count">0</span></span>' +
          '<button id="__scors_clear_btn" title="Clear logs" style="background:transparent;border:1px solid #3c4043;color:#9aa0a6;border-radius:3px;padding:1px 6px;font-size:11px;cursor:pointer;">Clear</button>' +
          '<button id="__scors_close_btn" title="Close DevTools" style="background:transparent;border:none;color:#9aa0a6;font-size:16px;line-height:1;cursor:pointer;padding:0 4px;">&times;</button>' +
        '</div>' +
      '</div>' +

      // Panel: Elements
      '<div data-dev-panel="elements" style="flex:1;display:flex;overflow:hidden;">' +
        '<div id="__scors_dom_tree" style="flex:1;overflow:auto;padding:6px 4px;border-right:1px solid #3c4043;line-height:1.45;"></div>' +
        '<div id="__scors_styles_pane" style="width:320px;max-width:45vw;overflow:auto;background:#202124;"></div>' +
      '</div>' +

      // Panel: Console
      '<div data-dev-panel="console" style="flex:1;display:none;flex-direction:column;overflow:hidden;">' +
        '<div id="__scors_console_list" style="flex:1;overflow-y:auto;"></div>' +
        '<div style="display:flex;align-items:center;border-top:1px solid #3c4043;padding:4px 8px;background:#202124;">' +
          '<span style="color:#8ab4f8;margin-right:6px;font-weight:bold;">&gt;</span>' +
          '<input id="__scors_repl_input" type="text" placeholder="Evaluate JavaScript expression..." style="flex:1;background:transparent;border:none;color:#e8eaed;font-family:inherit;font-size:12px;outline:none;" />' +
        '</div>' +
      '</div>' +

      // Panel: Network
      '<div data-dev-panel="network" style="flex:1;display:none;overflow:auto;">' +
        '<table style="width:100%;border-collapse:collapse;text-align:left;font-size:12px;">' +
          '<thead><tr style="background:#292a2d;color:#9aa0a6;border-bottom:1px solid #3c4043;">' +
            '<th style="padding:4px 8px;width:65px;">Status</th>' +
            '<th style="padding:4px 8px;width:65px;">Method</th>' +
            '<th style="padding:4px 8px;">Name / URL</th>' +
            '<th style="padding:4px 8px;width:80px;text-align:right;">Time</th>' +
          '</tr></thead>' +
          '<tbody id="__scors_net_rows"></tbody>' +
        '</table>' +
      '</div>' +

      // Panel: Settings
      '<div data-dev-panel="settings" style="flex:1;display:none;padding:18px;overflow:auto;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;">' +
        '<div style="max-width:540px;display:flex;flex-direction:column;gap:14px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;background:#292a2d;border:1px solid #3c4043;border-radius:6px;padding:12px 16px;">' +
            '<div>' +
              '<div style="font-size:13px;font-weight:600;color:#e8eaed;">Load next website with developer mode on?</div>' +
              '<div style="font-size:11px;color:#9aa0a6;margin-top:3px;">Keeps your session unlocked and automatically opens DevTools on subsequent proxied websites.</div>' +
            '</div>' +
            '<button id="__scors_persist_btn" style="min-width:56px;padding:6px 14px;border-radius:9999px;border:none;font-size:12px;font-weight:700;cursor:pointer;"></button>' +
          '</div>' +
          '<div>' +
            '<button id="__scors_lock_btn" style="background:rgba(242,139,130,0.14);color:#f28b82;border:1px solid rgba(242,139,130,0.35);border-radius:4px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;">Lock &amp; Hide Developer Mode</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      // Panel: Placeholder for remaining Chrome DevTools tabs
      '<div data-dev-panel="placeholder" style="flex:1;display:none;align-items:center;justify-content:center;color:#9aa0a6;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;">' +
        'SCORS Lightweight DevTools &mdash; Switch to Elements, Console, Network, or Settings.' +
      '</div>';

    document.documentElement.appendChild(drawerEl);

    // Tab switching
    drawerEl.querySelectorAll("[data-dev-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-dev-tab")));
    });

    // Interactive element picker
    let picking = false;
    const pickBtn = drawerEl.querySelector("#__scors_pick_el");
    pickBtn.addEventListener("click", () => {
      picking = !picking;
      pickBtn.style.color = picking ? "#8ab4f8" : "#9aa0a6";
    });
    document.addEventListener("click", (e) => {
      if (!picking) return;
      if (drawerEl.contains(e.target) || e.target === ballBtn) return;
      e.preventDefault();
      e.stopPropagation();
      picking = false;
      pickBtn.style.color = "#9aa0a6";
      selectedDomEl = e.target;
      switchTab("elements");
    }, true);

    // Console REPL input
    const replInput = drawerEl.querySelector("#__scors_repl_input");
    replInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && replInput.value.trim()) {
        const code = replInput.value.trim();
        replInput.value = "";
        pushLog("info", "EVAL", ">", code);
        try {
          const result = (0, eval)(code);
          pushLog("info", "OUT", "<", typeof result === "object" ? JSON.stringify(result) : String(result));
        } catch (err) {
          pushLog("error", "ERR", "EvalError", err?.message || String(err));
        }
      }
    });

    // Clear & Close buttons
    drawerEl.querySelector("#__scors_clear_btn").addEventListener("click", () => {
      logs.length = 0;
      netLogs.length = 0;
      errorCount = 0;
      warnCount = 0;
      updateCounters();
      renderConsole();
      renderNetwork();
    });

    drawerEl.querySelector("#__scors_close_btn").addEventListener("click", () => {
      isOpen = false;
      drawerEl.style.display = "none";
    });

    // Settings persistence toggle
    const persistBtn = drawerEl.querySelector("#__scors_persist_btn");
    function syncPersistBtn() {
      const yes = isPersistEnabled();
      persistBtn.textContent = yes ? "Yes" : "No";
      persistBtn.style.background = yes ? "#8ab4f8" : "#3c4043";
      persistBtn.style.color = yes ? "#202124" : "#e8eaed";
    }
    syncPersistBtn();

    persistBtn.addEventListener("click", () => {
      const next = !isPersistEnabled();
      localStorage.setItem(PERSIST_KEY, String(next));
      const tok = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
      if (next && tok) {
        localStorage.setItem(TOKEN_KEY, tok);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        if (tok) sessionStorage.setItem(TOKEN_KEY, tok);
      }
      syncPersistBtn();
    });

    // Lock button
    drawerEl.querySelector("#__scors_lock_btn").addEventListener("click", () => {
      sessionStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.setItem(PERSIST_KEY, "false");
      isOpen = false;
      drawerEl.style.display = "none";
      if (ballBtn) ballBtn.remove();
      ballBtn = null;
    });

    updateCounters();
    switchTab("elements");
  }

  function switchTab(tabId) {
    activeTab = tabId;
    if (!drawerEl) return;

    drawerEl.querySelectorAll("[data-dev-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-dev-tab") === tabId;
      btn.style.color = active ? "#8ab4f8" : "#9aa0a6";
      btn.style.borderBottomColor = active ? "#8ab4f8" : "transparent";
    });

    const knownPanels = ["elements", "console", "network", "settings"];
    drawerEl.querySelectorAll("[data-dev-panel]").forEach((p) => {
      p.style.display = "none";
    });

    const targetPanel = knownPanels.includes(tabId) ? tabId : "placeholder";
    const panel = drawerEl.querySelector('[data-dev-panel="' + targetPanel + '"]');
    if (panel) {
      panel.style.display = targetPanel === "elements" || targetPanel === "console" || targetPanel === "placeholder" ? "flex" : "block";
    }

    if (tabId === "elements") renderElements();
    if (tabId === "console") renderConsole();
    if (tabId === "network") renderNetwork();
  }

  function openDrawer() {
    buildDrawerUI();
    injectToggleBall();
    isOpen = true;
    drawerEl.style.display = "flex";
    switchTab(activeTab);
  }

  function toggleDrawer() {
    if (!drawerEl || !isOpen) {
      openDrawer();
    } else {
      isOpen = false;
      drawerEl.style.display = "none";
    }
  }

  function showPasswordModal() {
    if (document.getElementById("__scors_dev_modal")) return;
    const overlay = document.createElement("div");
    overlay.id = "__scors_dev_modal";
    overlay.style.cssText =
      "position:fixed;inset:0;background:rgba(0,0,0,0.65);backdrop-filter:blur(3px);z-index:2147483647;" +
      "display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";

    overlay.innerHTML =
      '<form id="__scors_dev_form" style="background:#292a2d;border:1px solid #3c4043;border-radius:8px;padding:22px;width:330px;max-width:90vw;box-shadow:0 12px 32px rgba(0,0,0,0.65);color:#e8eaed;">' +
        '<div style="font-size:11px;font-weight:700;letter-spacing:0.05em;color:#8ab4f8;margin-bottom:4px;">SCORS DEVELOPER ACCESS</div>' +
        '<div style="font-size:15px;font-weight:600;margin-bottom:14px;">Enter Developer Password</div>' +
        '<input id="__scors_dev_input" type="password" placeholder="Password" autocomplete="off" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:4px;border:1px solid #5f6368;background:#202124;color:#e8eaed;font-size:13px;outline:none;margin-bottom:8px;" />' +
        '<div id="__scors_dev_err" style="color:#f28b82;font-size:12px;min-height:16px;margin-bottom:10px;"></div>' +
        '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
          '<button type="button" id="__scors_dev_cancel" style="background:transparent;color:#9aa0a6;border:1px solid #3c4043;border-radius:4px;padding:6px 12px;font-size:12px;cursor:pointer;">Cancel</button>' +
          '<button type="submit" style="background:#8ab4f8;color:#202124;border:none;border-radius:4px;padding:6px 14px;font-size:12px;font-weight:600;cursor:pointer;">Unlock</button>' +
        '</div>' +
      '</form>';

    document.documentElement.appendChild(overlay);
    const input = overlay.querySelector("#__scors_dev_input");
    const errEl = overlay.querySelector("#__scors_dev_err");
    input.focus();

    overlay.querySelector("#__scors_dev_cancel").addEventListener("click", () => overlay.remove());

    overlay.querySelector("#__scors_dev_form").addEventListener("submit", async (e) => {
      e.preventDefault();
      errEl.textContent = "Verifying...";
      try {
        const res = await origFetch("/__scors_dev_auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: input.value }),
        });
        const data = await res.json();
        if (data.ok && data.token) {
          sessionStorage.setItem(TOKEN_KEY, data.token);
          if (isPersistEnabled()) {
            localStorage.setItem(TOKEN_KEY, data.token);
          }
          overlay.remove();
          injectToggleBall();
          openDrawer();
        } else {
          errEl.textContent = data.error || "Incorrect password";
          input.select();
        }
      } catch (_) {
        errEl.textContent = "Authentication request failed";
      }
    });
  }

  // Shortcut: Ctrl + Shift + X
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "x") {
      e.preventDefault();
      if (isAuthenticated()) {
        toggleDrawer();
      } else {
        showPasswordModal();
      }
    }
  });

  // Restore toggle ball (and open drawer if persist is set to Yes) on page load
  function onReady() {
    if (isAuthenticated()) {
      injectToggleBall();
      if (isPersistEnabled()) {
        openDrawer();
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady);
  } else {
    onReady();
  }
})();
</script>`;
}
