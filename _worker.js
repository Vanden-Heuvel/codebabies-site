// Code Babies forms backend (Pages advanced-mode _worker.js). Proxies /api/* to the codebabies-forms Worker.
const ALLOWED_HOSTS = new Set(["codebabies.com", "www.codebabies.com", "codebabies-preview.pages.dev"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TO_ADDRESS = "john@codebabies.com";
const FROM_ADDRESS = { email: "forms@codebabies.com", name: "Code Babies Website" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

async function readBody(request) {
  const ct = (request.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("application/json")) {
    try { return await request.json(); } catch { return {}; }
  }
  try {
    const fd = await request.formData();
    const o = {};
    for (const [k, v] of fd.entries()) o[k] = typeof v === "string" ? v : "";
    return o;
  } catch { return {}; }
}

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return { ok: false, reason: "turnstile_not_configured" };
  if (!token) return { ok: false, reason: "missing_token" };
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const d = await r.json();
    return { ok: !!d.success, reason: (d["error-codes"] || []).join(",") };
  } catch (e) {
    return { ok: false, reason: "siteverify_error" };
  }
}

function originOk(request, url) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === url.host; } catch { return false; }
}

async function subscribe(request, env, url) {
  const b = await readBody(request);
  if (str(b.company_website || b.website || b.hp, 200)) return json({ ok: true, status: "subscribed", message: "You're on the list! Thanks for joining the Code Babies Club." });
  const email = str(b.email, 254).toLowerCase();
  const first = str(b.first_name || b.name, 80);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "invalid_email", message: "Please enter a valid email address." }, 400);
  const ts = await verifyTurnstile(env, str(b["cf-turnstile-response"] || b.turnstile_token, 4096), request.headers.get("cf-connecting-ip"));
  if (!ts.ok) return json({ ok: false, error: "turnstile_failed", message: "Verification failed. Please try again." }, 400);

  const existing = await env.DB.prepare("SELECT id, is_subscriber, consent_status FROM contacts WHERE email = ?").bind(email).first();
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO contacts (email, first_name, is_subscriber, consent_status, source, subscriber_source, subscribed_at) VALUES (?, ?, 1, 'subscribed', 'website_signup', 'website_signup', strftime('%Y-%m-%dT%H:%M:%SZ','now')) ON CONFLICT(email) DO NOTHING"
    ).bind(email, first || null).run();
    return json({ ok: true, status: "subscribed", message: "You're on the list! Thanks for joining the Code Babies Club." });
  }
  if (existing.is_subscriber === 1 && existing.consent_status === "subscribed") {
    return json({ ok: true, status: "already_subscribed", message: "You're already on the list!" });
  }
  await env.DB.prepare(
    "UPDATE contacts SET is_subscriber = 1, consent_status = 'subscribed', subscribed_at = strftime('%Y-%m-%dT%H:%M:%SZ','now'), first_name = COALESCE(NULLIF(first_name, ''), ?), updated_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?"
  ).bind(first || null, existing.id).run();
  return json({ ok: true, status: "resubscribed", message: "You're on the list! Thanks for joining the Code Babies Club." });
}

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function contact(request, env, url) {
  const b = await readBody(request);
  if (str(b.company_website || b.website || b.hp, 200)) return json({ ok: true, message: "Thanks! Your message has been sent." });
  const name = str(b.name, 120);
  const email = str(b.email, 254).toLowerCase();
  const subject = str(b.subject, 200);
  const message = str(b.message, 5000);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "invalid_email", message: "Please enter a valid email address." }, 400);
  if (!message) return json({ ok: false, error: "missing_message", message: "Please enter a message." }, 400);
  const ts = await verifyTurnstile(env, str(b["cf-turnstile-response"] || b.turnstile_token, 4096), request.headers.get("cf-connecting-ip"));
  if (!ts.ok) return json({ ok: false, error: "turnstile_failed", message: "Verification failed. Please try again." }, 400);

  const ins = await env.DB.prepare("INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)")
    .bind(name || null, email, subject || null, message).run();
  const id = ins.meta && ins.meta.last_row_id;

  let sent = 0, err = null;
  try {
    if (!env.EMAIL) throw new Error("EMAIL binding missing");
    const subj = "[Code Babies Contact] " + (subject || "New message from " + (name || email));
    const text = "New contact form message from codebabies.com\n\nName: " + (name || "(not given)") + "\nEmail: " + email + "\nSubject: " + (subject || "(none)") + "\n\n" + message + "\n";
    const html = "<p><strong>New contact form message from codebabies.com</strong></p><p>Name: " + esc(name || "(not given)") + "<br>Email: " + esc(email) + "<br>Subject: " + esc(subject || "(none)") + "</p><p>" + esc(message).replace(/\n/g, "<br>") + "</p>";
    await env.EMAIL.send({ to: TO_ADDRESS, from: FROM_ADDRESS, replyTo: name ? { email, name } : email, subject: subj, text, html });
    sent = 1;
  } catch (e) {
    err = String((e && e.code ? e.code + ": " : "") + (e && e.message ? e.message : e)).slice(0, 500);
  }
  if (id) {
    await env.DB.prepare("UPDATE contact_messages SET email_sent = ?, email_error = ? WHERE id = ?").bind(sent, err, id).run();
  }
  return json({ ok: true, emailed: !!sent, message: "Thanks! Your message has been sent." });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      if (env.FORMS) {
        try { return await env.FORMS.fetch(request); } catch (e) { /* fall through to local handling */ }
      }
      const path = url.pathname.replace(/\/+$/, "");
      if (request.method === "GET" && path === "/api/health") {
        return json({ ok: true, db: !!env.DB, email: !!env.EMAIL, turnstile: !!env.TURNSTILE_SECRET });
      }
      if (path === "/api/subscribe" || path === "/api/contact") {
        if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
        if (!originOk(request, url)) return json({ ok: false, error: "bad_origin" }, 403);
        try {
          return path === "/api/subscribe" ? await subscribe(request, env, url) : await contact(request, env, url);
        } catch (e) {
          return json({ ok: false, error: "server_error", message: "Something went wrong. Please try again later." }, 500);
        }
      }
      return json({ ok: false, error: "not_found" }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};
