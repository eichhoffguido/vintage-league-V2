// CC-SITE-GATE — Passwortschutz vor der gesamten Website (genutzt von middleware.ts).
// Aktiv, sobald in Vercel die Umgebungsvariable SITE_PASSWORD gesetzt ist; ohne sie ist die Seite offen.
// Nur relative Imports / keine Vite-Abhängigkeiten, weil die Middleware diese Datei bündelt.

export const GATE_COOKIE = "cc_access";
export const GATE_PATH = "/__access";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Bleibt ohne Passwort erreichbar: Logo der Mails, Schrift der Passwortseite, Favicons. */
const PUBLIC_FILES = new Set([
  "/brand/mail-logo.png",
  "/brand/jost-700.woff2",
  "/favicon.svg",
  "/favicon.ico",
  "/favicon-32.png",
  "/apple-touch-icon.png",
]);

/** Cookie-Wert: aus dem Passwort abgeleitet — ein neues Passwort macht alle alten Cookies ungültig. */
export async function accessToken(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("calcio-classics-access-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Vergleich ohne vorzeitigen Abbruch (verrät nicht über die Laufzeit, wie viel stimmt). */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function readCookie(header: string | null, name: string): string {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

const PRIVATE_HEADERS = { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };

/**
 * Prüft den Zugang. undefined = durchlassen, sonst die Antwort (Passwortseite bzw. Ergebnis der Eingabe).
 */
export async function checkSiteGate(request: Request, password: string | undefined): Promise<Response | undefined> {
  if (!password) return undefined;
  const { pathname } = new URL(request.url);
  if (PUBLIC_FILES.has(pathname)) return undefined;

  const token = await accessToken(password);

  if (pathname === GATE_PATH && request.method === "POST") {
    const input = String((await request.formData().catch(() => null))?.get("password") ?? "");
    if (!sameText(await accessToken(input || " "), token)) {
      return new Response(null, { status: 403, headers: PRIVATE_HEADERS });
    }
    return new Response(null, {
      status: 204,
      headers: {
        ...PRIVATE_HEADERS,
        "set-cookie": `${GATE_COOKIE}=${token}; Path=/; Max-Age=${MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=Lax`,
      },
    });
  }

  if (sameText(readCookie(request.headers.get("cookie"), GATE_COOKIE), token)) return undefined;

  return new Response(renderGatePage(), {
    status: 401,
    headers: { ...PRIVATE_HEADERS, "content-type": "text/html; charset=utf-8" },
  });
}

/**
 * Passwortseite im cc-design (verde, gelber Kreis). Lädt nach der Eingabe dieselbe Adresse neu, damit der
 * #-Teil von Bestätigungs- und Passwort-Links aus Mails erhalten bleibt.
 */
export function renderGatePage(): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#1F6B43">
<title>Calcio Classics</title>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<style>
@font-face{font-family:Jost;font-weight:700;font-display:swap;src:url(/brand/jost-700.woff2) format("woff2")}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;overflow-x:hidden;background:#1F6B43;color:#F1EBDD;font-family:"Archivo Narrow","Arial Narrow",Arial,sans-serif;position:relative}
.tri{display:grid;grid-template-columns:1fr 1fr 1fr;height:6px;background:#F1EBDD}
.tri i:first-child{background:#1F6B43;border-bottom:1px solid #F1EBDD}.tri i:last-child{background:#D0281E}
.clip{position:absolute;inset:6px 0 0;overflow:hidden;pointer-events:none}
.clip i{position:absolute;right:-120px;bottom:-140px;width:420px;height:420px;border-radius:50%;background:#E3A72B}
main{position:relative;flex:1;display:flex;flex-direction:column;justify-content:center;width:100%;max-width:640px;margin:0 auto;padding:48px 16px}
.logo{display:flex;align-items:center;gap:12px;font:700 21px/1 Jost,Futura,sans-serif;letter-spacing:-.045em;text-transform:uppercase}
.logo svg{height:36px}
h1{margin:40px 0 36px;font:700 clamp(52px,14vw,104px)/.88 Jost,Futura,sans-serif;letter-spacing:-.055em;text-transform:uppercase}
.hollow{color:#1F6B43;-webkit-text-stroke:4px #F1EBDD;paint-order:stroke fill;letter-spacing:-.01em}
form{max-width:440px}
label{display:block;margin-bottom:8px;font-size:12px;font-weight:500;letter-spacing:.14em;text-transform:uppercase}
.row{display:flex}
input{flex:1;min-width:0;height:50px;padding:0 14px;border:1px solid #111;border-radius:0;background:#F7F2E6;color:#111;font:17px "Archivo Narrow","Arial Narrow",Arial,sans-serif}
button{height:50px;padding:0 24px;border:1px solid #111;border-radius:0;background:#111;color:#F1EBDD;font:500 12px "Archivo Narrow","Arial Narrow",Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
input:focus-visible,button:focus-visible{outline:2px solid #F1EBDD;outline-offset:2px}
button:disabled{opacity:.6}
#msg{display:inline-block;margin:12px 0 0;padding:6px 10px;background:#F7F2E6;color:#B01F16;font-size:16px}
#msg:empty{display:none}
</style>
</head>
<body>
<div class="tri" aria-hidden="true"><i></i><i></i><i></i></div>
<div class="clip" aria-hidden="true"><i></i></div>
<main>
<div class="logo"><svg viewBox="0 0 190 150" aria-hidden="true"><circle cx="70" cy="75" r="62" fill="none" stroke="#F1EBDD" stroke-width="14"/><circle cx="120" cy="75" r="62" fill="none" stroke="#F1EBDD" stroke-width="14"/><path fill="#1F6B43" d="M120 62h30v26h-30zM45 62h30v26H45z"/><circle cx="95" cy="75" r="10" fill="#D0281E"/></svg>Calcio Classics</div>
<h1>Bald geht’s <span class="hollow">los.</span></h1>
<form id="gate" method="post" action="${GATE_PATH}">
<label for="password">Passwort</label>
<div class="row"><input id="password" name="password" type="password" autocomplete="current-password" required autofocus><button type="submit">Eintreten</button></div>
<p id="msg" role="alert"></p>
</form>
</main>
<script>
var form=document.getElementById("gate"),msg=document.getElementById("msg"),btn=form.querySelector("button");
form.addEventListener("submit",function(e){
  e.preventDefault();msg.textContent="";btn.disabled=true;
  fetch("${GATE_PATH}",{method:"POST",body:new URLSearchParams(new FormData(form)),credentials:"same-origin"}).then(function(r){
    if(r.ok){location.reload();return}
    msg.textContent=r.status===403?"Das Passwort stimmt nicht.":"Das hat nicht geklappt. Bitte versuch es erneut.";
    btn.disabled=false;form.password.select();
  }).catch(function(){msg.textContent="Keine Verbindung. Bitte versuch es erneut.";btn.disabled=false});
});
</script>
</body>
</html>
`;
}
