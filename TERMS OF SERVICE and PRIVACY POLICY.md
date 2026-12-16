# Terms of Service

**Last Updated: December 16, 2026**

Welcome to **SCORS CORS Proxy** ("the Service"). By accessing or using our primary endpoint (`scors.scriptcraft.workers.dev`), backup endpoint (`scorsbackup.pages.dev`), or interactive interfaces (`/browse` and `/scorsencrypted`), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, do not use the Service.

---

## 1. Description of Service

SCORS provides an edge-accelerated Cross-Origin Resource Sharing (CORS) and web proxy utility designed to assist web developers and users by rewriting cross-origin HTTP/HTTPS and WebSocket requests. The Service includes an automated device verification engine, multi-layer rate limiting, destination access controls, and diagnostic logging to maintain service stability and prevent abuse.

---

## 2. Acceptable Use Policy

You agree to use the Service strictly for lawful web development, educational, and operational purposes.

### Prohibited Activities

You may **NOT** use the Service to:

* **Engage in Illegal Activity:** Facilitate, transmit, or access content that violates local, national, or international laws.
* **Launch Attacks or Flooding:** Conduct Distributed Denial of Service (DDoS) attacks, automated brute-force attempts, or excessive high-volume web scraping that disrupts destination servers or proxy infrastructure.
* **Bypass Bot Protections:** Attempt to circumvent security measures, including Cloudflare Turnstile, CAPTCHAs, or web application firewalls (WAFs) protecting third-party websites.
* **Distribute Malware or Phishing:** Proxy traffic intended to distribute malicious software, phishing pages, or fraudulent content.
* **Spoof Identity Tokens:** Manually forge, manipulate, or tamper with the `SCORS-Unique-Device-ID` or other system-generated verification headers.
* **Access Restricted Destinations:** Attempt to bypass domain, TLD, subdomain, or administrative path restrictions enforced by SCORS.

---

## 3. Enforcement, Destination Restrictions & Edge Banning

To maintain service availability and protect target origin servers from abuse, SCORS employs automated edge-level security features:

* **Device & Network Identification:** The Service computes a deterministic, non-invertible device signature (`SCORS-Unique-Device-ID`) for incoming traffic using network and header properties, and evaluates incoming IPv4 addresses, IPv6 addresses, and `/64` IPv6 network prefixes against active banlists.
* **Destination & Path Restrictions:** SCORS restricts access to certain top-level domains (such as `.gov`, `.mil`, and `.space`), administrative subdomains (such as `admin.`), sensitive paths (such as `/admin`, `/wp-admin`, and `/wp-login`), and specific domains or endpoints flagged for excessive bandwidth usage, security risks, or suspicious traffic. Blocked destinations display a `403` restriction notice with the applicable reason. Website owners or users may submit an appeal via our [GitHub Issues repository](https://github.com/z6sGD/SCORS/issues).
* **Access Revocation:** If a device signature, IPv4 address, IPv6 address, or `/64` subnet prefix is associated with abusive behavior or ToS violations, access to the Service will be terminated or restricted immediately at the edge without prior notice.
* **Header Verification:** Any request found carrying forged or tampered verification headers will be automatically rejected.

---

## 4. Service Availability & Limitations

* **"As-Is" Provision:** The Service is provided on an **"AS IS"** and **"AS AVAILABLE"** basis without warranties of any kind, whether express or implied.
* **No Guarantee of Compatibility:** Not every website is supported. Target servers implementing strict bot-mitigation frameworks or IP blocklists may reject proxied requests.
* **Maintenance & Service Changes:** We reserve the right to place the Service into temporary maintenance mode during deployments or updates, or to modify, suspend, or discontinue any portion of the Service and impose rate limits at any time without liability.

---

## 5. Limitation of Liability

In no event shall the operators, maintainers, or hosting providers of SCORS be liable for any direct, indirect, incidental, special, or consequential damages resulting from the use or inability to use the Service, unauthorized access to proxied data, or any performance degradation.

---

## 6. Changes to Terms

We reserve the right to update these Terms at any time. Continued use of the Service following posted modifications constitutes your acceptance of the updated Terms.

---

## 7. Usage Limits & Automated Rate Limiting

We, SCORS, can deny service to anyone who sends too many requests at a time to ensure our service remains available to everyone:

* **Burst Protection:** Exceeding **120 requests per second** from a single IP address triggers an automatic **30-second temporary block** (`403 Access Denied`).
* **Navigation Cooldown:** Repeating page requests to the exact same target URL within **10 seconds** is rate-limited (`429 Too Many Requests`).

---

# Privacy Policy

**Last Updated: December 16, 2026**

This Privacy Policy explains how **SCORS CORS Proxy** ("we," "us," or "the Service") collects, processes, and stores network traffic, telemetry, and request data when you utilize our proxy endpoints.

---

## 1. Architecture & Data Logging Overview

While SCORS does not require user accounts or login sessions, **the Service utilizes Cloudflare Observability Logs and edge key-value storage (Cloudflare KV) for security enforcement, rate limiting, diagnostics, and abuse prevention**.

### 1.1. Public Banlist Disclosure

If your `SCORS-Unique-Device-ID`, IPv4 address, IPv6 address, or `/64` IPv6 subnet prefix is flagged or reported for violating our Terms of Service, we reserve the full right to list that identifier and the reason for suspension publicly in our repository's `banlist.json`, which is viewable by everyone.

---

## 2. Information We Collect & Process

When you route a request through the Service, our edge workers process and record the following data:

* **Network Identifiers:** Your public IPv4 or IPv6 address (via standard proxy headers such as `cf-connecting-ip` or `x-forwarded-for`), local/private IP address, and MAC address (if explicitly supplied in request headers).
* **HTTP Context & Edge Diagnostics:** User-Agent string, request headers, target URL (`?url=` or `?ws=`), HTTP response status, and request payloads (`POST`/`PUT` bodies) processed through Cloudflare Workers Observability Logs.
* **Navigation Visit Logs:** When optional dedicated log storage (`SCORS_LOGS`) is enabled, SCORS records non-asset page navigations (excluding static subresources such as stylesheets, scripts, images, and fonts), including the requested target URL, timestamp, and a visit counter (`times visited`) grouped by your public IP address.
* **Transient Rate-Limit Counters:** Short-lived per-second request counts and 10-second target-URL cooldown timestamps held transiently in edge worker memory to prevent flooding.
* **Temporary One-Time User Survey (Active Through December 21, 2026):** Between December 14, 2026 and December 21, 2026, SCORS presents a voluntary, one-time 3-question popup survey asking how you found SCORS, what you use it for, and what feature you want added. Any question may be skipped. If submitted, your answers and public IP address are written to Cloudflare Observability Logs (subject to Cloudflare's standard 24-hour to 7-day log retention window) and are not written to permanent database storage.

---

## 3. How We Use Information

Collected and transient data is used to:

1. **Proxy & Rewrite Requests:** Forward your HTTP/HTTPS or WebSocket request to the requested target URL and return the response with required CORS and asset-rewriting headers.
2. **Compute Device Identities:** Generate a deterministic, non-invertible 200-character device identifier (`SCORS-Unique-Device-ID`) to detect abusive traffic and verify request integrity.
3. **Monitor Abuse & Enforce Banlists:** Enforce IPv4, IPv6, `/64` subnet, Device ID, and destination domain/path restrictions, and maintain per-IP navigation logs (capped at the most recent 500 URLs per IP address when enabled).
4. **Prevent Flooding & Improve SCORS:** Enforce burst rate limits and request cooldowns, and review aggregated, voluntary survey feedback to guide future updates.

---

## 4. Non-Invertibility & Upstream Anonymization

* **Mathematical One-Way Transformation:** The `SCORS-Unique-Device-ID` is computed using a lossy, nested polynomial reduction and 200-step work-factor stretching loop. It is computationally infeasible to reverse-engineer or extract raw IP addresses or MAC addresses from the resulting 200-character token.
* **Upstream Header Stripping:** Before forwarding your request to a destination website, SCORS strips identifying proxy headers (`cf-connecting-ip`, `cf-ray`, `cf-ipcountry`, etc.) and incoming `Cookie` headers, replacing them with your non-invertible `SCORS-Unique-Device-ID`.

---

## 5. Cookies and Client-Side Storage

* **No Tracking Cookies Placed by SCORS:** SCORS does not set advertising or cross-site tracking cookies on your browser.
* **Functional `localStorage` Flag:** During the 1-week survey window (ending December 21, 2026), SCORS stores a single boolean flag (`__scors_survey_v1_done`) in your browser's `localStorage` once you complete, skip, or dismiss the survey popup so that it is never shown to you again. You can clear this flag at any time via your browser's site data settings.
* **Stateless Cookie Stripping:** Incoming `Cookie` headers are stripped prior to upstream forwarding so session cookies are not persisted or tracked across proxied sessions.

---

## 6. Third-Party Web Services

When you request a target URL through SCORS, your request parameters (excluding stripped edge headers) are delivered to the destination website. Third-party target websites handle incoming traffic according to their own respective privacy policies.

---

## 7. Contact & Inquiries

For questions regarding these Terms, domain block appeals, or the privacy and logging practices of the SCORS engine, please open an issue or inquiry on our [official GitHub repository](https://github.com/z6sGD/SCORS/issues).
