# <div align="center"><img src="assets/logo.png" /><a href="https://deploy.workers.cloudflare.com/?url=https://github.com/z6sGD/SCORS/tree/main"><img src="https://img.shields.io/badge/Deploy_to-Cloudflare_Workers-F38020?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Deploy to Cloudflare Workers" height="45" /></a> <a href="https://cloud.digitalocean.com/apps/new?repo=https://github.com/z6sGD/SCORS/tree/main"><img src="https://img.shields.io/badge/Deploy_to-DigitalOcean-0080FF?style=for-the-badge&logo=digitalocean&logoColor=white" alt="Deploy to DigitalOcean" height="45" /></a> <a href="https://app.netlify.com/start/deploy?repository=https://github.com/z6sGD/SCORS/tree/main"><img src="https://img.shields.io/badge/Deploy_to-Netlify-00C7B7?style=for-the-badge&logo=netlify&logoColor=white" alt="Deploy to Netlify" height="45" /></a> <a href="https://vercel.com/new/clone?repository-url=https://github.com/z6sGD/SCORS/tree/main"><img src="https://img.shields.io/badge/Deploy_to-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Deploy to Vercel" height="45" /></a>
</div>

A free, high-performance, edge-accelerated, open-source CORS & protocol proxy powered by Cloudflare Workers and Cloudflare Pages. Built with an integrated stateless device fingerprinting engine, dynamic HTML/CSS/JS path rewriting, granular destination restrictions, outbound socket tunneling, and full WebSocket forwarding, SCORS enables seamless cross-origin web development while protecting target endpoints from abuse.

---

### What does SCORS stand for?

SCORS stands for **Script Craft / Cross-Origin Resource Sharing**.

---

## 🚀 Quickstart & Endpoints

To bypass CORS restrictions, browse websites, or stream WebSocket traffic, use any of the official endpoints:

### HTTP / HTTPS Proxying

```text
https://scors.scriptcraft.workers.dev/scors?url=https://your-target-website.com
```

### Shorthand URL

```text
https://scors.scriptcraft.workers.dev/?your-target-website.com
```

### SCORS built-in encryptor
<sup>i'm surprised nobody uses this</sup>
```text
https://scors.scriptcraft.workers.dev/scorsencrypted
```

### Interactive Interfaces & Health Check

* **Web Browser UI:** `https://scors.scriptcraft.workers.dev/browse`
* **API Status Check:** `https://scors.scriptcraft.workers.dev/scors?api`

### WebSocket Streaming

```text
wss://scors.scriptcraft.workers.dev/scors?ws=wss://echo.websocket.events
```

### Backup Endpoint (Cloudflare Pages)

```text
https://scorsbackup.pages.dev/scors?url=https://your-target-website.com
```

---

## ✨ Key Features & Capability Matrix

* **Full CORS & CSP Elimination**: Automatically strips restrictive headers (`X-Frame-Options`, `Content-Security-Policy`) and injects permissive `Access-Control-Allow-*` headers.
* **WebSocket Proxying (`?ws=`)**: Seamlessly handles HTTP `101 Switching Protocols` handshakes and bidirectionally streams WebSocket frames for real-time applications.
* **Outbound Residential Socket Tunneling**: Integrates with `cloudflare:sockets` to route traffic through external residential proxy gateways (`HTTP CONNECT`), bypassing datacenter IP flagging on strict targets.
* **Single-Page Application (SPA) Patching**: Injects a lightweight client-side script into `<head>` to monkey-patch `window.fetch`, `XMLHttpRequest`, `history.pushState`, `history.replaceState`, `window.Worker`, and `window.WebSocket` so client-side navigation stays on the proxy origin.
* **HTML, CSS & Form Rewriting**: Uses `HTMLRewriter` and stylesheet parsers to rewrite GET/POST forms, asset sources (`img`, `script`, `link`, `iframe`, `audio`, `video`), CSS `url()`/`@import` rules, and hyperlinks (`a[href]`) on the fly.
* **Granular Destination & Path Restrictions**: Blocks restricted websites, TLDs/domains, subdomains, exact URLs, and path keywords with customizable or preset block reasons and appeal links.
* **Multi-Tier Abuse Prevention**: Built-in dual-layer rate limiting (120 req/sec burst protection per IP with a 30s block, plus 1 req/10s cooldown per target page URL) along with stateless hardware fingerprinting (`SCORS-Unique-Device-ID`).
* **Built-In DevTools Overlay**: Password-protected (`SCORS_DEV_PASSWORD`) network and DOM inspection overlay accessible via `Ctrl + Shift + X`.
* **Banlist Management & Observability**: Automated synchronization with GitHub banlists (`banlist.json`) backed by Cloudflare KV (`SCORS_BANLIST`) and structured telemetry in Cloudflare Workers Logs.

---

## ⚠️ Known Technical Limitations

> * **Domain-Bound Captchas (Cloudflare Turnstile / reCAPTCHA):** Challenge widgets verify `window.location.hostname`. When loaded through a proxy domain, site key mismatches will cause widgets to fail validation unless routed through non-widget interfaces (e.g., `html.duckduckgo.com`).
> * **Datacenter IP Filtering:** Browsing strict target endpoints without configured socket proxy secrets (`PROXY_HOST`) routes traffic from Cloudflare edge IPs, which may trigger automated bot challenges.
> * **Complex Authenticated Sessions:** Cross-domain OAuth flows relying on `SameSite=Strict` HTTP-only cookies may require client-side credential adjustments.
> 
> 

---

## ⚡ How SCORS Differs From Standard CORS Proxies

Standard public CORS proxies (e.g., `cors-anywhere`) operate as basic header pass-through services without payload transformation or intelligent request management.

```text
[ Client Browser ] ---> [ SCORS Edge Worker Engine ] ---> [ Residential Sockets / Target API ]
                         │
                         ├─► Injected Client Script (fetch / XHR / WebSocket / Worker / history)
                         ├─► HTMLRewriter & CSS Rewriter (Forms, Styles & Asset Paths)
                         ├─► Destination & Path Blocklist (Websites, TLDs, Subdomains & Paths)
                         ├─► Dual Rate Limiter (120 req/s IP Burst & 10s Target URL Cooldown)
                         └─► Stateless Hardware Signature & KV Banlist Validation

```

### Feature Comparison

| Feature | Standard Public Proxies | SCORS Proxy Engine |
| --- | --- | --- |
| **Protocol Support** | HTTP / HTTPS only | **HTTP, HTTPS, and WebSockets (`ws://`, `wss://`)** |
| **Abuse Mitigation** | Basic IP rate limits (easily bypassed via VPN) | **Hardware & `/64` IPv6 subnet fingerprinting + IP burst blockades** |
| **Single-Page App (SPA) Support** | Breaks on client-side JS routing | **Monkey-patches `fetch`, `XHR`, `Worker`, `history`, and `WebSocket**` |
| **Form & CSS Submissions** | GET parameters and relative CSS assets break | **Rewrites GET/POST forms, inline styles, and external stylesheets** |
| **Outbound IP Routing** | Cloudflare / Server Datacenter IPs only | **Supports `cloudflare:sockets` raw TCP/TLS proxy tunneling** |
| **Header Normalization** | Raw passthrough | **Strips identifying edge headers and normalizes `User-Agent**` |

---

## 💻 Code Examples

### 1. Standard HTTP Fetch (JavaScript)

```javascript
const PROXY_URL = "https://scors.scriptcraft.workers.dev/?";
const TARGET_API = "https://api.example.com/data";

async function fetchCorsData() {
  try {
    const response = await fetch(PROXY_URL + encodeURIComponent(TARGET_API), {
      method: "GET",
      headers: {
        "Accept": "application/json",
      },
    });

    if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
    const data = await response.json();
    console.log("Proxied Data:", data);
  } catch (error) {
    console.error("SCORS Proxy Fetch Failed:", error);
  }
}

fetchCorsData();
```

### 2. WebSocket Connection (JavaScript)

```javascript
const PROXY_WS_ENDPOINT = "wss://scors.scriptcraft.workers.dev/scors?ws=";
const TARGET_WS_SERVER = "wss://echo.websocket.events";

const socket = new WebSocket(PROXY_WS_ENDPOINT + encodeURIComponent(TARGET_WS_SERVER));

socket.onopen = () => {
  console.log("Connected to proxied WebSocket");
  socket.send("Hello via SCORS!");
};

socket.onmessage = (event) => {
  console.log("Received:", event.data);
};
```

### 3. Python (`requests`)

```python
import requests
import urllib.parse

proxy_url = "https://scors.scriptcraft.workers.dev/?"
target_api = "https://api.example.com/data"

full_request_url = f"{proxy_url}{urllib.parse.quote(target_api, safe='')}"
response = requests.get(full_request_url)

if response.status_code == 200:
    print("Proxied Response:", response.json())
else:
    print(f"Failed with status code: {response.status_code}")
```

---

## 🔧 Deployment & Configuration

### Directory Structure

```text
scors-proxy/
├── wrangler.json
└── src/
    ├── index.ts
    ├── scorsCore.js
    ├── scorsToken.js
    ├── socketProxy.js
    ├── tldRestrict.js
    ├── maintenance.js
    └── devMode.js (This is just inspect element)
```

### Environment Variables & Secrets

Configure the following secrets in Cloudflare Workers as needed:

```bash
npx wrangler secret put PROXY_HOST
npx wrangler secret put PROXY_PORT
npx wrangler secret put PROXY_USER
npx wrangler secret put PROXY_PASS
npx wrangler secret put SCORS_DEV_PASSWORD
npx wrangler secret put ADMIN_SECRET
```

### `wrangler.json`

```json
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "scors-proxy",
  "main": "src/index.ts",
  "compatibility_date": "2026-01-01",
  "compatibility_flags": [
    "nodejs_compat"
  ],
  "observability": {
    "enabled": true
  },
  "vars": {
    "ENVIRONMENT": "production"
  },
  "kv_namespaces": [
    {
      "binding": "SCORS_BANLIST",
      "id": "<YOUR_KV_NAMESPACE_ID>"
    }
  ],
  "triggers": {
    "crons": [
      "0 1,5,9,13,17,21 * * *"
    ]
  }
}
```

---

## 📄 License

This project is open-source and free for public use under the [GNU General Public License v3.0](https://www.google.com/search?q=LICENSE).
